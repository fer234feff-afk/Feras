export type FarmOutcomeId =
  | 'corn'
  | 'tomato'
  | 'pepper'
  | 'carrot'
  | 'shrimp'
  | 'goat'
  | 'fish'
  | 'chicken';

export type FarmComboKey = 'salata' | 'pizza';
export type FarmBetKey = FarmOutcomeId | FarmComboKey;
export type FarmRoundPhase = 'betting' | 'drawing' | 'revealing' | 'result';

export interface FarmOutcomeDef {
  id: FarmOutcomeId;
  name: string;
  emoji: string;
  multiplier: number;
  weight: number;
  group: FarmComboKey;
}

export interface FarmComboDef {
  key: FarmComboKey;
  name: string;
  emoji: string;
  multiplier: number;
  description: string;
  members: FarmOutcomeId[];
}

export const FARM_OUTCOMES: readonly FarmOutcomeDef[] = [
  { id: 'chicken', name: 'دجاجة', emoji: '🐔', multiplier: 45, weight: 5, group: 'pizza' },
  { id: 'pepper', name: 'فلفل أحمر', emoji: '🌶️', multiplier: 5, weight: 18, group: 'salata' },
  { id: 'goat', name: 'ماعز', emoji: '🐐', multiplier: 15, weight: 7, group: 'pizza' },
  { id: 'tomato', name: 'طماطم', emoji: '🍅', multiplier: 5, weight: 18, group: 'salata' },
  { id: 'fish', name: 'سمك', emoji: '🐟', multiplier: 25, weight: 6, group: 'pizza' },
  { id: 'corn', name: 'ذرة', emoji: '🌽', multiplier: 5, weight: 18, group: 'salata' },
  { id: 'shrimp', name: 'روبيان', emoji: '🦐', multiplier: 10, weight: 10, group: 'pizza' },
  { id: 'carrot', name: 'جزر', emoji: '🥕', multiplier: 5, weight: 18, group: 'salata' },
] as const;

export const FARM_COMBOS: Record<FarmComboKey, FarmComboDef> = {
  salata: {
    key: 'salata',
    name: 'سلطة',
    emoji: '🥗',
    multiplier: 1.25,
    description: 'مجموعة الخضار: ذرة، طماطم، فلفل أحمر، جزر',
    members: ['corn', 'tomato', 'pepper', 'carrot'],
  },
  pizza: {
    key: 'pizza',
    name: 'بيتزا',
    emoji: '🍕',
    multiplier: 4,
    description: 'مجموعة اللحوم: روبيان، ماعز، سمك، دجاج',
    members: ['shrimp', 'goat', 'fish', 'chicken'],
  },
};

export const FARM_CHIPS = [10, 500, 6000, 30000, 100000] as const;

export const FARM_ROUND_SECONDS = 20;
export const FARM_DRAW_SECONDS = 5;
export const FARM_REVEAL_SECONDS = 1;
export const FARM_RESULT_SECONDS = 5;

export const FARM_MAX_SLOTS_PER_ROUND = 6;
export const FARM_MAX_ROUND_BET_COINS = 1_000_000;

export const FARM_JACKPOT_CONFIG = {
  contributionRate: 0.02, // 2% from verified bets feeds the progressive global pool
  seedCoins: 30_000, // Base pool when freshly seeded
  triggerOutcome: 'chicken' as FarmOutcomeId, // 45x rare slot triggers progressive jackpot split
  bigWinThreshold: 10_000, // Single-round payout threshold for room chat announcement
} as const;

export interface FarmRoundHistoryItem {
  roundId: number;
  outcome: FarmOutcomeId;
  jackpotTriggered: boolean;
  jackpotPaid: number;
  settledAtMs: number;
}

export interface FarmRoundUserSummary {
  bets: Partial<Record<FarmBetKey, number>>;
  totalBet: number;
  payout: number;
  basePayout: number;
  jackpotWon: number;
  net: number;
  claimed: boolean;
}

export interface FarmGlobalSnapshot {
  roundId: number;
  phase: FarmRoundPhase;
  phaseStartedAtMs: number;
  phaseEndsAtMs: number;
  serverNowMs: number;
  jackpotPool: number;
  totalsByKey: Partial<Record<FarmBetKey, number>>;
  bettorsCount: number;
  winningOutcome: FarmOutcomeId | null;
  lastJackpotHit: {
    roundId: number;
    amount: number;
    winnersCount: number;
    atMs: number;
  } | null;
  history: FarmRoundHistoryItem[];
  me?: FarmRoundUserSummary | null;
}

export interface FarmBetTicket {
  ticketId: string;
  roundId: number;
  uid: string;
  betKey: FarmBetKey;
  amount: number;
  jackpotPool: number;
  sig: string;
}

export interface FarmPlaceBetPayload {
  roundId: number;
  betKey: FarmBetKey;
  amount: number;
  idempotencyKey: string;
}

export interface FarmClaimVoucher {
  voucherId: string;
  roundId: number;
  uid: string;
  outcome: FarmOutcomeId;
  totalBet: number;
  basePayout: number;
  jackpotWon: number;
  payout: number;
  alreadyClaimed: boolean;
  sig: string;
}

export type FarmWsServerMessage =
  | { type: 'snapshot'; data: FarmGlobalSnapshot }
  | { type: 'error'; error: string };
