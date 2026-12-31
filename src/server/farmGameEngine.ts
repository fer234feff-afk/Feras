import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  FARM_CHIPS,
  FARM_COMBOS,
  FARM_DRAW_SECONDS,
  FARM_JACKPOT_CONFIG,
  FARM_MAX_ROUND_BET_COINS,
  FARM_MAX_SLOTS_PER_ROUND,
  FARM_OUTCOMES,
  FARM_RESULT_SECONDS,
  FARM_REVEAL_SECONDS,
  FARM_ROUND_SECONDS,
  type FarmBetKey,
  type FarmBetTicket,
  type FarmClaimVoucher,
  type FarmComboKey,
  type FarmGlobalSnapshot,
  type FarmOutcomeDef,
  type FarmOutcomeId,
  type FarmRoundHistoryItem,
  type FarmRoundPhase,
  type FarmRoundUserSummary,
} from '../types/farmGame';

export interface VerifiedFarmUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface FarmEngineDeps {
  verifyToken: (idToken: string) => Promise<VerifiedFarmUser>;
  fetchUserWalletBalance: (uid: string, idToken: string) => Promise<{
    ok: boolean;
    status: number;
    balance: number;
    isBanned: boolean;
  }>;
  isRateLimited: (key: string, maxRequests: number, windowMs: number) => boolean;
}

interface UserRoundLedger {
  bets: Partial<Record<FarmBetKey, number>>;
  totalBet: number;
  basePayout: number;
  jackpotWon: number;
  payout: number;
  claimed: boolean;
  voucherId?: string;
}

interface ActiveRoundState {
  roundId: number;
  phase: FarmRoundPhase;
  phaseStartedAtMs: number;
  phaseEndsAtMs: number;
  winningOutcome: FarmOutcomeId | null;
  totalsByKey: Partial<Record<FarmBetKey, number>>;
  users: Map<string, UserRoundLedger>;
  ticketsByIdempotencyKey: Map<string, FarmBetTicket>;
}

interface SettledRoundRecord {
  roundId: number;
  outcome: FarmOutcomeId;
  settledAtMs: number;
  users: Map<string, UserRoundLedger>;
}

interface PersistedFarmState {
  roundId: number;
  jackpotPool: number;
  lastJackpotHit: FarmGlobalSnapshot['lastJackpotHit'];
  history: FarmRoundHistoryItem[];
}

const OUTCOME_MAP = new Map<FarmOutcomeId, FarmOutcomeDef>(
  FARM_OUTCOMES.map((o) => [o.id, o])
);
const VALID_BET_KEYS = new Set<FarmBetKey>([
  ...FARM_OUTCOMES.map((o) => o.id),
  'salata',
  'pizza',
]);
const ALLOWED_CHIPS_SET = new Set<number>(FARM_CHIPS);
const TOTAL_OUTCOME_WEIGHT = FARM_OUTCOMES.reduce((acc, o) => acc + o.weight, 0);
const STATE_FILE_PATH = path.join(os.tmpdir(), 'fff_ksa_farm_engine_state.json');

function drawWeightedOutcome(): FarmOutcomeDef {
  let target = crypto.randomInt(TOTAL_OUTCOME_WEIGHT);
  for (const item of FARM_OUTCOMES) {
    if (target < item.weight) {
      return item;
    }
    target -= item.weight;
  }
  return FARM_OUTCOMES[FARM_OUTCOMES.length - 1];
}

function loadPersistedState(): PersistedFarmState {
  try {
    if (fs.existsSync(STATE_FILE_PATH)) {
      const raw = fs.readFileSync(STATE_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedFarmState>;
      const roundId =
        typeof parsed.roundId === 'number' && Number.isFinite(parsed.roundId) && parsed.roundId >= 1
          ? Math.floor(parsed.roundId)
          : 361600;
      const jackpotPool =
        typeof parsed.jackpotPool === 'number' &&
        Number.isFinite(parsed.jackpotPool) &&
        parsed.jackpotPool >= FARM_JACKPOT_CONFIG.seedCoins
          ? Math.floor(parsed.jackpotPool)
          : FARM_JACKPOT_CONFIG.seedCoins;
      const history = Array.isArray(parsed.history) ? parsed.history.slice(0, 25) : [];
      return {
        roundId,
        jackpotPool,
        lastJackpotHit: parsed.lastJackpotHit ?? null,
        history,
      };
    }
  } catch {
    // Fallback cleanly to initial state
  }
  return {
    roundId: 361600,
    jackpotPool: FARM_JACKPOT_CONFIG.seedCoins,
    lastJackpotHit: null,
    history: [],
  };
}

function savePersistedState(state: PersistedFarmState): void {
  try {
    fs.writeFileSync(STATE_FILE_PATH, JSON.stringify(state), 'utf8');
  } catch {
    // Non-fatal in ephemeral containers
  }
}

export function attachFarmGameEngine(params: {
  app: Express;
  httpServer: http.Server;
  deps: FarmEngineDeps;
}): () => void {
  const { app, httpServer, deps } = params;
  const signingSecret =
    (process.env.FARM_SIGNING_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

  function signPayload(payload: string): string {
    return crypto.createHmac('sha256', signingSecret).update(payload).digest('hex');
  }

  const persisted = loadPersistedState();
  let jackpotPool = persisted.jackpotPool;
  let lastJackpotHit = persisted.lastJackpotHit;
  let history: FarmRoundHistoryItem[] = persisted.history;
  const settledRounds = new Map<number, SettledRoundRecord>();

  const now0 = Date.now();
  let currentRound: ActiveRoundState = {
    roundId: persisted.roundId + 1,
    phase: 'betting',
    phaseStartedAtMs: now0,
    phaseEndsAtMs: now0 + FARM_ROUND_SECONDS * 1000,
    winningOutcome: null,
    totalsByKey: {},
    users: new Map(),
    ticketsByIdempotencyKey: new Map(),
  };

  function createUserSummary(ledger: UserRoundLedger | undefined): FarmRoundUserSummary | null {
    if (!ledger) return null;
    return {
      bets: { ...ledger.bets },
      totalBet: ledger.totalBet,
      payout: ledger.payout,
      basePayout: ledger.basePayout,
      jackpotWon: ledger.jackpotWon,
      net: ledger.payout - ledger.totalBet,
      claimed: ledger.claimed,
    };
  }

  function buildSnapshot(uid?: string): FarmGlobalSnapshot {
    const ledger = uid ? currentRound.users.get(uid) : undefined;
    return {
      roundId: currentRound.roundId,
      phase: currentRound.phase,
      phaseStartedAtMs: currentRound.phaseStartedAtMs,
      phaseEndsAtMs: currentRound.phaseEndsAtMs,
      serverNowMs: Date.now(),
      jackpotPool,
      totalsByKey: { ...currentRound.totalsByKey },
      bettorsCount: currentRound.users.size,
      winningOutcome: currentRound.phase === 'betting' ? null : currentRound.winningOutcome,
      lastJackpotHit,
      history,
      me: createUserSummary(ledger),
    };
  }

  // WebSocket hub on /ws/farm sharing port 3000 without interfering with other upgrades
  const wss = new WebSocketServer({ noServer: true });
  const wsClients = new Map<WebSocket, { uid: string | null }>();

  function broadcastSnapshot(): void {
    if (wsClients.size === 0) return;
    const sharedSnapshot = buildSnapshot();
    const sharedJson = JSON.stringify({ type: 'snapshot', data: sharedSnapshot });

    for (const [socket, meta] of wsClients.entries()) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (meta.uid && currentRound.users.has(meta.uid)) {
        socket.send(
          JSON.stringify({ type: 'snapshot', data: buildSnapshot(meta.uid) })
        );
      } else {
        socket.send(sharedJson);
      }
    }
  }

  function settleCurrentRound(winning: FarmOutcomeDef, nowMs: number): void {
    let jackpotWinnersCount = 0;
    let jackpotPaidTotal = 0;
    const totalChickenBet = currentRound.totalsByKey[FARM_JACKPOT_CONFIG.triggerOutcome] || 0;
    const jackpotEligible =
      winning.id === FARM_JACKPOT_CONFIG.triggerOutcome &&
      totalChickenBet > 0 &&
      jackpotPool > 0;
    const availableJackpot = jackpotEligible ? jackpotPool : 0;

    for (const ledger of currentRound.users.values()) {
      let basePayout = 0;
      for (const [keyRaw, amt] of Object.entries(ledger.bets)) {
        if (!amt || amt <= 0) continue;
        const betKey = keyRaw as FarmBetKey;
        if (betKey === winning.id) {
          basePayout += Math.floor(amt * winning.multiplier);
        } else if (betKey === 'salata' || betKey === 'pizza') {
          const combo = FARM_COMBOS[betKey];
          if (combo.members.includes(winning.id)) {
            basePayout += Math.floor(amt * combo.multiplier);
          }
        }
      }

      let jackpotWon = 0;
      if (jackpotEligible) {
        const myTriggerBet = ledger.bets[FARM_JACKPOT_CONFIG.triggerOutcome] || 0;
        if (myTriggerBet > 0) {
          jackpotWon = Math.max(
            1,
            Math.floor((myTriggerBet / totalChickenBet) * availableJackpot)
          );
          jackpotWinnersCount += 1;
          jackpotPaidTotal += jackpotWon;
        }
      }

      ledger.basePayout = basePayout;
      ledger.jackpotWon = jackpotWon;
      ledger.payout = Math.min(10_000_000, basePayout + jackpotWon);
    }

    if (jackpotPaidTotal > 0) {
      lastJackpotHit = {
        roundId: currentRound.roundId,
        amount: jackpotPaidTotal,
        winnersCount: jackpotWinnersCount,
        atMs: nowMs,
      };
      jackpotPool = FARM_JACKPOT_CONFIG.seedCoins;
    }

    settledRounds.set(currentRound.roundId, {
      roundId: currentRound.roundId,
      outcome: winning.id,
      settledAtMs: nowMs,
      users: currentRound.users,
    });

    if (settledRounds.size > 40) {
      const oldestKey = settledRounds.keys().next().value;
      if (oldestKey !== undefined) settledRounds.delete(oldestKey);
    }

    history = [
      {
        roundId: currentRound.roundId,
        outcome: winning.id,
        jackpotTriggered: jackpotPaidTotal > 0,
        jackpotPaid: jackpotPaidTotal,
        settledAtMs: nowMs,
      },
      ...history,
    ].slice(0, 25);

    savePersistedState({
      roundId: currentRound.roundId,
      jackpotPool,
      lastJackpotHit,
      history,
    });
  }

  function advanceRoundState(): void {
    const now = Date.now();
    if (now < currentRound.phaseEndsAtMs) return;

    if (currentRound.phase === 'betting') {
      const winning = drawWeightedOutcome();
      currentRound.phase = 'drawing';
      currentRound.phaseStartedAtMs = now;
      currentRound.phaseEndsAtMs = now + FARM_DRAW_SECONDS * 1000;
      currentRound.winningOutcome = winning.id;
      settleCurrentRound(winning, now);
      broadcastSnapshot();
      return;
    }

    if (currentRound.phase === 'drawing') {
      currentRound.phase = 'revealing';
      currentRound.phaseStartedAtMs = now;
      currentRound.phaseEndsAtMs = now + FARM_REVEAL_SECONDS * 1000;
      broadcastSnapshot();
      return;
    }

    if (currentRound.phase === 'revealing') {
      currentRound.phase = 'result';
      currentRound.phaseStartedAtMs = now;
      currentRound.phaseEndsAtMs = now + FARM_RESULT_SECONDS * 1000;
      broadcastSnapshot();
      return;
    }

    // Start next global unified round
    currentRound = {
      roundId: currentRound.roundId + 1,
      phase: 'betting',
      phaseStartedAtMs: now,
      phaseEndsAtMs: now + FARM_ROUND_SECONDS * 1000,
      winningOutcome: null,
      totalsByKey: {},
      users: new Map(),
      ticketsByIdempotencyKey: new Map(),
    };
    savePersistedState({
      roundId: currentRound.roundId - 1,
      jackpotPool,
      lastJackpotHit,
      history,
    });
    broadcastSnapshot();
  }

  const tickTimer = setInterval(advanceRoundState, 250);

  const handleUpgrade = (req: http.IncomingMessage, socket: any, head: Buffer) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws/farm') return;

      wss.handleUpgrade(req, socket, head, async (ws) => {
        const token = (reqUrl.searchParams.get('token') || '').trim();
        let uid: string | null = null;
        if (token) {
          try {
            const verified = await deps.verifyToken(token);
            uid = verified.uid;
          } catch {
            uid = null;
          }
        }
        wsClients.set(ws, { uid });
        ws.send(JSON.stringify({ type: 'snapshot', data: buildSnapshot(uid || undefined) }));

        ws.on('message', async (raw) => {
          try {
            const msg = JSON.parse(raw.toString()) as { type?: string; token?: string };
            if (msg.type === 'auth' && typeof msg.token === 'string' && msg.token.trim()) {
              const verified = await deps.verifyToken(msg.token.trim());
              wsClients.set(ws, { uid: verified.uid });
              ws.send(JSON.stringify({ type: 'snapshot', data: buildSnapshot(verified.uid) }));
            } else if (msg.type === 'sync') {
              const cur = wsClients.get(ws);
              ws.send(
                JSON.stringify({ type: 'snapshot', data: buildSnapshot(cur?.uid || undefined) })
              );
            }
          } catch {
            // Ignore malformed client frames
          }
        });

        ws.on('close', () => {
          wsClients.delete(ws);
        });
      });
    } catch {
      socket.destroy();
    }
  };

  httpServer.on('upgrade', handleUpgrade);

  // HTTP API: Get current global unified state
  app.get('/api/farm/state', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (deps.isRateLimited(`farmstate:${clientIp}`, 60, 60_000)) {
      res.status(429).json({ ok: false, error: 'طلبات كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    let uid: string | undefined;
    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (bearerMatch) {
      try {
        const verified = await deps.verifyToken(bearerMatch[1].trim());
        uid = verified.uid;
      } catch {
        res.status(401).json({ ok: false, error: 'جلسة الدخول غير صالحة.' });
        return;
      }
    }

    res.json({ ok: true, snapshot: buildSnapshot(uid) });
  });

  // HTTP API: Authoritative verified bet submission
  app.post('/api/farm/bet', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (deps.isRateLimited(`farmbetip:${clientIp}`, 60, 60_000)) {
      res.status(429).json({ ok: false, error: 'طلبات رهان كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!bearerMatch) {
      res.status(401).json({ ok: false, error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const idToken = bearerMatch[1].trim();

    let verifiedUser: VerifiedFarmUser;
    try {
      verifiedUser = await deps.verifyToken(idToken);
    } catch {
      res.status(401).json({ ok: false, error: 'جلسة الدخول غير صالحة.' });
      return;
    }

    if (deps.isRateLimited(`farmbetuid:${verifiedUser.uid}`, 40, 60_000)) {
      res.status(429).json({ ok: false, error: 'تم تجاوز الحد المؤقت للرهانات.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const roundId = typeof body.roundId === 'number' ? Math.floor(body.roundId) : 0;
    const betKey = (typeof body.betKey === 'string' ? body.betKey.trim() : '') as FarmBetKey;
    const amount = typeof body.amount === 'number' ? Math.floor(body.amount) : 0;
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

    if (!/^[a-zA-Z0-9_-]{12,128}$/.test(idempotencyKey)) {
      res.status(400).json({ ok: false, error: 'معرف عدم التكرار غير صالح.' });
      return;
    }
    if (!VALID_BET_KEYS.has(betKey)) {
      res.status(400).json({ ok: false, error: 'خانة الرهان غير صالحة.' });
      return;
    }
    if (!ALLOWED_CHIPS_SET.has(amount) || amount < 10 || amount > 100_000) {
      res.status(400).json({ ok: false, error: 'قيمة شريحة الرهان غير صالحة.' });
      return;
    }

    advanceRoundState();
    const now = Date.now();
    if (
      roundId !== currentRound.roundId ||
      currentRound.phase !== 'betting' ||
      currentRound.phaseEndsAtMs - now < 200
    ) {
      res.status(409).json({ ok: false, error: 'انتهى وقت المراهنة لهذه الجولة، انتظر الجولة التالية.' });
      return;
    }

    const existingTicket = currentRound.ticketsByIdempotencyKey.get(idempotencyKey);
    if (existingTicket) {
      if (existingTicket.uid !== verifiedUser.uid) {
        res.status(403).json({ ok: false, error: 'معرف الطلب مخصص لمستخدم آخر.' });
        return;
      }
      res.json({ ok: true, ticket: existingTicket, snapshot: buildSnapshot(verifiedUser.uid) });
      return;
    }

    const existingLedger = currentRound.users.get(verifiedUser.uid);
    const activeSlotsCount = existingLedger
      ? Object.keys(existingLedger.bets).filter((k) => (existingLedger.bets[k as FarmBetKey] || 0) > 0)
          .length
      : 0;
    const isNewSlot = !existingLedger?.bets[betKey];
    if (isNewSlot && activeSlotsCount >= FARM_MAX_SLOTS_PER_ROUND) {
      res.status(400).json({ ok: false, error: 'الحد الأقصى 6 خيارات مختلفة في الجولة الواحدة.' });
      return;
    }
    const nextTotalBet = (existingLedger?.totalBet || 0) + amount;
    if (nextTotalBet > FARM_MAX_ROUND_BET_COINS) {
      res.status(400).json({ ok: false, error: 'تم بلوغ الحد الأقصى للرهان في هذه الجولة.' });
      return;
    }

    // Verify real Firestore wallet balance & ban state via caller's authenticated token
    const walletCheck = await deps.fetchUserWalletBalance(verifiedUser.uid, idToken);
    if (!walletCheck.ok) {
      res.status(walletCheck.status || 503).json({
        ok: false,
        error: 'تعذر التحقق من رصيد المحفظة حالياً، حاول مرة أخرى.',
      });
      return;
    }
    if (walletCheck.isBanned) {
      res.status(403).json({ ok: false, error: 'الحساب موقوف ولا يمكنه المشاركة.' });
      return;
    }
    if (walletCheck.balance < amount) {
      res.status(400).json({ ok: false, error: 'رصيد عملاتك لا يكفي لهذا الرهان.' });
      return;
    }

    // Double-check round phase after async balance check
    if (roundId !== currentRound.roundId || currentRound.phase !== 'betting') {
      res.status(409).json({ ok: false, error: 'أُغلق الرهان لهذه الجولة للتو، انتظر الجولة القادمة.' });
      return;
    }

    const ledger: UserRoundLedger = existingLedger || {
      bets: {},
      totalBet: 0,
      basePayout: 0,
      jackpotWon: 0,
      payout: 0,
      claimed: false,
    };
    ledger.bets[betKey] = (ledger.bets[betKey] || 0) + amount;
    ledger.totalBet += amount;
    currentRound.users.set(verifiedUser.uid, ledger);
    currentRound.totalsByKey[betKey] = (currentRound.totalsByKey[betKey] || 0) + amount;

    const jackpotAdd = Math.floor(amount * FARM_JACKPOT_CONFIG.contributionRate);
    if (jackpotAdd > 0) {
      jackpotPool = Math.min(50_000_000, jackpotPool + jackpotAdd);
    }

    const ticketId = `fbt_${currentRound.roundId}_${crypto.randomBytes(6).toString('hex')}`;
    const sig = signPayload(`${ticketId}:${currentRound.roundId}:${verifiedUser.uid}:${betKey}:${amount}`);
    const ticket: FarmBetTicket = {
      ticketId,
      roundId: currentRound.roundId,
      uid: verifiedUser.uid,
      betKey,
      amount,
      jackpotPool,
      sig,
    };
    currentRound.ticketsByIdempotencyKey.set(idempotencyKey, ticket);

    broadcastSnapshot();
    res.json({ ok: true, ticket, snapshot: buildSnapshot(verifiedUser.uid) });
  });

  // HTTP API: Authoritative idempotent settlement voucher for completed round
  app.post('/api/farm/claim', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (deps.isRateLimited(`farmclaimip:${clientIp}`, 60, 60_000)) {
      res.status(429).json({ ok: false, error: 'طلبات كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!bearerMatch) {
      res.status(401).json({ ok: false, error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }

    let verifiedUser: VerifiedFarmUser;
    try {
      verifiedUser = await deps.verifyToken(bearerMatch[1].trim());
    } catch {
      res.status(401).json({ ok: false, error: 'جلسة الدخول غير صالحة.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const roundId = typeof body.roundId === 'number' ? Math.floor(body.roundId) : 0;
    const settled = settledRounds.get(roundId);
    if (!settled) {
      res.status(404).json({ ok: false, error: 'نتيجة هذه الجولة غير متوفرة أو لم تُحسم بعد.' });
      return;
    }

    const ledger = settled.users.get(verifiedUser.uid);
    if (!ledger || ledger.totalBet <= 0) {
      res.status(404).json({ ok: false, error: 'لم تشارك برهان مسجل في هذه الجولة.' });
      return;
    }

    const alreadyClaimed = ledger.claimed;
    if (!ledger.voucherId) {
      ledger.voucherId = `fwv_${roundId}_${crypto.randomBytes(6).toString('hex')}`;
    }
    ledger.claimed = true;

    const sig = signPayload(
      `${ledger.voucherId}:${roundId}:${verifiedUser.uid}:${settled.outcome}:${ledger.payout}:${ledger.jackpotWon}`
    );
    const voucher: FarmClaimVoucher = {
      voucherId: ledger.voucherId,
      roundId,
      uid: verifiedUser.uid,
      outcome: settled.outcome,
      totalBet: ledger.totalBet,
      basePayout: ledger.basePayout,
      jackpotWon: ledger.jackpotWon,
      payout: ledger.payout,
      alreadyClaimed,
      sig,
    };

    res.json({ ok: true, voucher });
  });

  return () => {
    clearInterval(tickTimer);
    httpServer.off('upgrade', handleUpgrade);
    for (const sock of wsClients.keys()) {
      sock.close();
    }
    wsClients.clear();
    wss.close();
  };
}
