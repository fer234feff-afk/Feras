import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Coins, Crown, Dices, RotateCcw, Sparkles, Star } from 'lucide-react';
import { recordGameMatch } from '../../services/firestoreService';
import { UserProfile } from '../../types/app';
import { GoldButton, useToast } from '../ui/LuxUI';
import { playCaptureFx, playDiceFx, playMoveFx, playWinFx } from './soundFx';

// Simplified authentic 2-player TopTop Ludo:
// Each player has 4 tokens. Progress: -1 = in yard, 0..27 = shared outer loop (28 tiles),
// 28..31 = private home stretch, 32 = finished!
// Player starts at loop index 0; Bot starts opposite at loop index 14.
// Safe tiles on the 28-tile loop: 0, 7, 14, 21.
const LOOP_LEN = 28;
const SAFE_CELLS = new Set([0, 7, 14, 21]);
const FINISH_POS = 32;

function toLoopIndex(player: 'user' | 'bot', progress: number): number | null {
  if (progress < 0 || progress >= LOOP_LEN) return null;
  return player === 'user' ? progress : (progress + 14) % LOOP_LEN;
}

function canMoveToken(progress: number, roll: number): boolean {
  if (progress === FINISH_POS) return false;
  if (progress === -1) return roll === 6;
  return progress + roll <= FINISH_POS;
}

const DiceFace: React.FC<{ value: number; rolling: boolean }> = ({ value, rolling }) => {
  const pipsMap: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const pips = pipsMap[value] || [4];
  return (
    <div
      className={`w-14 h-14 rounded-2xl lux-gold-gradient p-2.5 grid grid-cols-3 grid-rows-3 gap-1 shadow-[0_6px_20px_rgba(212,175,55,0.4)] transition-transform ${
        rolling ? 'animate-spin' : ''
      }`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={`rounded-full ${pips.includes(i) ? 'bg-[#0A0A0F]' : 'bg-transparent'}`}
        />
      ))}
    </div>
  );
};

export const LudoGame: React.FC<{
  profile: UserProfile;
  roomId?: string;
}> = ({ profile, roomId }) => {
  const [userTokens, setUserTokens] = useState<number[]>([-1, -1, -1, -1]);
  const [botTokens, setBotTokens] = useState<number[]>([-1, -1, -1, -1]);
  const [turn, setTurn] = useState<'user' | 'bot'>('user');
  const [dice, setDice] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [awaitingMove, setAwaitingMove] = useState(false);
  const [statusMsg, setStatusMsg] = useState('دورك! ارمِ النرد للبدء (تحتاج 6 لإخراج قطعة)');
  const [winner, setWinner] = useState<'user' | 'bot' | null>(null);
  const [rewardInfo, setRewardInfo] = useState<{ coins: number; vip: number } | null>(null);
  const { showToast } = useToast();

  const finishGame = useCallback(
    async (winSide: 'user' | 'bot') => {
      setWinner(winSide);
      if (winSide === 'user') playWinFx();
      try {
        const res = await recordGameMatch({
          profile,
          gameType: 'ludo',
          outcome: winSide === 'user' ? 'win' : 'loss',
          roomId,
        });
        setRewardInfo({ coins: res.coinsEarned, vip: res.vipPointsEarned });
        showToast(
          winSide === 'user'
            ? `فزت في لودو الملكي! +${res.coinsEarned} عملة`
            : `انتهت المباراة! +${res.coinsEarned} عملة مشاركة`,
          winSide === 'user' ? 'success' : 'gold'
        );
      } catch {
        // Already logged cleanly
      }
    },
    [profile, roomId, showToast]
  );

  const executeMove = useCallback(
    (side: 'user' | 'bot', tokenIdx: number, rollVal: number) => {
      const own = side === 'user' ? [...userTokens] : [...botTokens];
      const opp = side === 'user' ? [...botTokens] : [...userTokens];

      const prevPos = own[tokenIdx];
      const nextPos = prevPos === -1 ? 0 : prevPos + rollVal;
      own[tokenIdx] = nextPos;

      let captured = false;
      const landedLoop = toLoopIndex(side, nextPos);
      if (landedLoop !== null && !SAFE_CELLS.has(landedLoop)) {
        const oppSide = side === 'user' ? 'bot' : 'user';
        for (let i = 0; i < opp.length; i++) {
          const oppLoop = toLoopIndex(oppSide, opp[i]);
          if (oppLoop === landedLoop) {
            opp[i] = -1;
            captured = true;
          }
        }
      }

      if (captured) playCaptureFx();
      else playMoveFx();

      if (side === 'user') {
        setUserTokens(own);
        setBotTokens(opp);
      } else {
        setBotTokens(own);
        setUserTokens(opp);
      }

      if (own.every((p) => p === FINISH_POS)) {
        setAwaitingMove(false);
        void finishGame(side);
        return;
      }

      const bonusTurn = rollVal === 6 || captured || nextPos === FINISH_POS;
      setAwaitingMove(false);

      if (bonusTurn) {
        setTurn(side);
        setStatusMsg(
          side === 'user'
            ? captured
              ? 'أكلت قطعة الخصم! لديك رمية إضافية!'
              : 'حصلت على 6 أو وصلت للنهاية! ارمِ مجدداً'
            : 'البوت حصل على رمية إضافية...'
        );
      } else {
        const nextTurn = side === 'user' ? 'bot' : 'user';
        setTurn(nextTurn);
        setStatusMsg(nextTurn === 'user' ? 'دورك الآن! ارمِ النرد' : 'دور البوت الملكي...');
      }
    },
    [userTokens, botTokens, finishGame]
  );

  const handleUserRoll = () => {
    if (winner || turn !== 'user' || rolling || awaitingMove) return;
    setRolling(true);
    playDiceFx();
    setTimeout(() => {
      const roll = Math.floor(Math.random() * 6) + 1;
      setDice(roll);
      setRolling(false);
      const valid = userTokens
        .map((p, i) => (canMoveToken(p, roll) ? i : -1))
        .filter((i) => i >= 0);

      if (valid.length === 0) {
        setStatusMsg(`رميت ${roll} — لا توجد حركة متاحة، ينتقل الدور للبوت.`);
        setTurn('bot');
      } else if (valid.length === 1) {
        setStatusMsg(`رميت ${roll} — تحريك تلقائي للقطعة المتاحة`);
        executeMove('user', valid[0], roll);
      } else {
        setAwaitingMove(true);
        setStatusMsg(`رميت ${roll} — اختر قطعة لتحريكها`);
      }
    }, 340);
  };

  // Bot turn automation
  useEffect(() => {
    if (winner || turn !== 'bot' || rolling || awaitingMove) return;
    const t = setTimeout(() => {
      playDiceFx();
      const roll = Math.floor(Math.random() * 6) + 1;
      setDice(roll);

      const valid = botTokens
        .map((p, i) => (canMoveToken(p, roll) ? i : -1))
        .filter((i) => i >= 0);

      if (valid.length === 0) {
        setStatusMsg(`البوت رمى ${roll} ولم يجد حركة — دورك الآن!`);
        setTurn('user');
        return;
      }

      // Smart bot priority: capture > finish > exit base > advance furthest
      let chosen = valid[0];
      let bestScore = -999;
      for (const idx of valid) {
        const cur = botTokens[idx];
        const next = cur === -1 ? 0 : cur + roll;
        let score = next;
        const loopIdx = toLoopIndex('bot', next);
        if (loopIdx !== null && !SAFE_CELLS.has(loopIdx)) {
          const hitsUser = userTokens.some((up) => toLoopIndex('user', up) === loopIdx);
          if (hitsUser) score += 200;
        }
        if (next === FINISH_POS) score += 150;
        if (cur === -1) score += 100;
        if (score > bestScore) {
          bestScore = score;
          chosen = idx;
        }
      }
      executeMove('bot', chosen, roll);
    }, 750);
    return () => clearTimeout(t);
  }, [winner, turn, rolling, awaitingMove, botTokens, userTokens, executeMove]);

  const resetGame = () => {
    setUserTokens([-1, -1, -1, -1]);
    setBotTokens([-1, -1, -1, -1]);
    setTurn('user');
    setDice(6);
    setAwaitingMove(false);
    setWinner(null);
    setRewardInfo(null);
    setStatusMsg('مباراة جديدة! ارمِ النرد للبدء');
  };

  const userFinished = useMemo(() => userTokens.filter((p) => p === FINISH_POS).length, [userTokens]);
  const botFinished = useMemo(() => botTokens.filter((p) => p === FINISH_POS).length, [botTokens]);

  return (
    <div className="space-y-4">
      {/* Players HUD */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className={`rounded-2xl p-3 border flex items-center justify-between ${
            turn === 'user' && !winner
              ? 'bg-[#3DD68C]/15 border-[#3DD68C]'
              : 'bg-[#1E1C27] border-white/10'
          }`}
        >
          <div>
            <p className="font-extrabold text-xs text-[#3DD68C]">{profile.displayName} (أنت)</p>
            <p className="text-[11px] text-[#9A96A6] tabular-nums mt-0.5">
              وصلت للنهاية: {userFinished}/4
            </p>
          </div>
          <div className="flex gap-1">
            {userTokens.map((pos, i) => (
              <span
                key={i}
                className={`w-3 h-3 rounded-full ${
                  pos === FINISH_POS
                    ? 'bg-[#D4AF37]'
                    : pos >= 0
                      ? 'bg-[#3DD68C]'
                      : 'bg-[#3DD68C]/30 border border-[#3DD68C]'
                }`}
              />
            ))}
          </div>
        </div>

        <div
          className={`rounded-2xl p-3 border flex items-center justify-between ${
            turn === 'bot' && !winner
              ? 'bg-[#FF4FA3]/15 border-[#FF4FA3]'
              : 'bg-[#1E1C27] border-white/10'
          }`}
        >
          <div>
            <p className="font-extrabold text-xs text-[#FF8C90]">البوت الملكي</p>
            <p className="text-[11px] text-[#9A96A6] tabular-nums mt-0.5">
              وصلت للنهاية: {botFinished}/4
            </p>
          </div>
          <div className="flex gap-1">
            {botTokens.map((pos, i) => (
              <span
                key={i}
                className={`w-3 h-3 rounded-full ${
                  pos === FINISH_POS
                    ? 'bg-[#D4AF37]'
                    : pos >= 0
                      ? 'bg-[#FF4FA3]'
                      : 'bg-[#FF4FA3]/30 border border-[#FF4FA3]'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 28-Cell Outer Track Grid */}
      <div className="bg-[#15141C] border border-[#D4AF37]/25 rounded-3xl p-3.5 space-y-3">
        <div className="flex items-center justify-between text-[11px] text-[#9A96A6]">
          <span>مسار السباق (★ خانات آمنة)</span>
          <span className="text-[#F5DE9A] font-bold">هدف النهاية: 32 خطوة</span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: LOOP_LEN }, (_, cell) => {
            const isSafe = SAFE_CELLS.has(cell);
            const userHere = userTokens
              .map((p, idx) => (toLoopIndex('user', p) === cell ? idx : -1))
              .filter((x) => x >= 0);
            const botHere = botTokens
              .map((p, idx) => (toLoopIndex('bot', p) === cell ? idx : -1))
              .filter((x) => x >= 0);

            return (
              <div
                key={cell}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center relative ${
                  cell === 0
                    ? 'bg-[#3DD68C]/15 border-[#3DD68C]/50'
                    : cell === 14
                      ? 'bg-[#FF4FA3]/15 border-[#FF4FA3]/50'
                      : isSafe
                        ? 'bg-[#D4AF37]/12 border-[#D4AF37]/40'
                        : 'bg-[#1E1C27] border-white/5'
                }`}
              >
                {isSafe && userHere.length === 0 && botHere.length === 0 && (
                  <Star className="w-3 h-3 text-[#D4AF37]/60" />
                )}
                <div className="flex items-center gap-0.5 flex-wrap justify-center">
                  {userHere.map((idx) => {
                    const playable = awaitingMove && turn === 'user' && canMoveToken(userTokens[idx], dice);
                    return (
                      <button
                        key={`u_${idx}`}
                        type="button"
                        disabled={!playable}
                        onClick={() => playable && executeMove('user', idx, dice)}
                        className={`w-5 h-5 rounded-full bg-[#3DD68C] text-black text-[10px] font-black flex items-center justify-center border border-black ${
                          playable ? 'ring-2 ring-[#F5DE9A] scale-110 cursor-pointer animate-bounce' : ''
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                  {botHere.map((idx) => (
                    <span
                      key={`b_${idx}`}
                      className="w-4 h-4 rounded-full bg-[#FF4FA3] text-white text-[9px] font-black flex items-center justify-center border border-black"
                    >
                      B
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Home Stretches + Selectable User Pieces */}
        <div className="pt-2 border-t border-white/10">
          <p className="text-[11px] font-bold text-[#F5DE9A] mb-2">قطعك (اختر قطعة عند دورك):</p>
          <div className="grid grid-cols-4 gap-2">
            {userTokens.map((pos, idx) => {
              const playable = awaitingMove && turn === 'user' && canMoveToken(pos, dice);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!playable}
                  onClick={() => playable && executeMove('user', idx, dice)}
                  className={`min-h-[54px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center gap-1 transition-all ${
                    playable
                      ? 'bg-[#3DD68C]/20 border-[#D4AF37] shadow-[0_0_16px_rgba(212,175,55,0.35)] cursor-pointer'
                      : pos === FINISH_POS
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 opacity-90'
                        : 'bg-[#1E1C27] border-white/10 opacity-75'
                  }`}
                >
                  <span className="text-xs font-black text-[#F7F3E8]">قطعة {idx + 1}</span>
                  <span className="text-[10px] font-bold text-[#9A96A6] tabular-nums">
                    {pos === -1
                      ? 'في القاعدة'
                      : pos === FINISH_POS
                        ? 'وصلت 👑'
                        : pos >= LOOP_LEN
                          ? `خط الفوز ${pos - 27}/4`
                          : `خطوة ${pos}/${FINISH_POS}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dice & Controls */}
      {winner ? (
        <div className="bg-gradient-to-bl from-[#2B2310] to-[#15141C] border border-[#D4AF37]/50 rounded-3xl p-5 text-center space-y-3">
          <Crown className="w-10 h-10 text-[#D4AF37] mx-auto" />
          <h3 className="font-display text-xl font-black text-[#F5DE9A]">
            {winner === 'user' ? 'ألف مبروك الفوز في لودو الملكي!' : 'فاز البوت في هذه الجولة!'}
          </h3>
          {rewardInfo && (
            <div className="flex items-center justify-center gap-4 text-xs font-bold">
              <span className="text-[#3DD68C] inline-flex items-center gap-1 tabular-nums">
                <Coins className="w-4 h-4" /> +{rewardInfo.coins} عملة
              </span>
              <span className="text-[#D4AF37] inline-flex items-center gap-1 tabular-nums">
                <Sparkles className="w-4 h-4" /> +{rewardInfo.vip} VIP
              </span>
            </div>
          )}
          <GoldButton onClick={resetGame} className="w-full">
            <RotateCcw className="w-4 h-4" />
            <span>العب مجدداً</span>
          </GoldButton>
        </div>
      ) : (
        <div className="bg-[#15141C] border border-white/10 rounded-3xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <DiceFace value={dice} rolling={rolling} />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#F5DE9A] leading-relaxed">{statusMsg}</p>
              <p className="text-[11px] text-[#9A96A6] mt-0.5 tabular-nums">آخر رمية: {dice}</p>
            </div>
          </div>

          <GoldButton
            disabled={turn !== 'user' || rolling || awaitingMove}
            onClick={handleUserRoll}
            className="shrink-0"
          >
            <Dices className="w-4 h-4" />
            <span>{rolling ? 'يدور...' : 'ارمِ النرد'}</span>
          </GoldButton>
        </div>
      )}
    </div>
  );
};
