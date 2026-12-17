import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheetModal, GoldButton, useToast } from '../ui/LuxUI';
import { UserProfile } from '../../types/app';
import { placeFfCatBet } from '../../services/firestoreService';
import { Coins, Dices, Flag, Flame, History, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';

interface CatRacer {
  id: 'teal' | 'gold' | 'crimson' | 'imperial';
  lane: number;
  name: string;
  badge: string;
  multiplier: number;
  chancePct: number;
  color: string;
}

const CAT_RACERS: CatRacer[] = [
  {
    id: 'teal',
    lane: 1,
    name: 'شهاب الفيروزي',
    badge: '⚡',
    multiplier: 2,
    chancePct: 45,
    color: '#2DD4BF',
  },
  {
    id: 'gold',
    lane: 2,
    name: 'كهرمان الملكي',
    badge: '👑',
    multiplier: 3,
    chancePct: 30,
    color: '#F5B82E',
  },
  {
    id: 'crimson',
    lane: 3,
    name: 'نمر القرمزي',
    badge: '🔥',
    multiplier: 5,
    chancePct: 18,
    color: '#FF5C93',
  },
  {
    id: 'imperial',
    lane: 4,
    name: 'إمبراطور الماس',
    badge: '💎',
    multiplier: 10,
    chancePct: 7,
    color: '#67E8F9',
  },
];

const BET_AMOUNTS = [50, 100, 250, 500, 1000, 2500] as const;

interface RoundHistoryItem {
  id: string;
  winner: CatRacer;
  pickedId: CatRacer['id'];
  betAmount: number;
  payout: number;
  won: boolean;
}

function pickWeightedWinner(): CatRacer {
  const roll = Math.random() * 100;
  let acc = 0;
  for (const cat of CAT_RACERS) {
    acc += cat.chancePct;
    if (roll <= acc) return cat;
  }
  return CAT_RACERS[0];
}

function playCatRaceTone(kind: 'start' | 'win' | 'loss', muted: boolean): void {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === 'start'
        ? [
            { f: 440, t: 0, d: 0.08 },
            { f: 587.33, t: 0.09, d: 0.1 },
          ]
        : kind === 'win'
          ? [
              { f: 523.25, t: 0, d: 0.12 },
              { f: 659.25, t: 0.1, d: 0.12 },
              { f: 783.99, t: 0.2, d: 0.14 },
              { f: 1046.5, t: 0.32, d: 0.3 },
            ]
          : [
              { f: 349.23, t: 0, d: 0.14 },
              { f: 277.18, t: 0.14, d: 0.22 },
            ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'loss' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.11, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // ignore audio restrictions
  }
}

interface FfCatBetModalProps {
  open: boolean;
  profile: UserProfile;
  walletBalance: number;
  roomId?: string;
  onClose: () => void;
  onPlaceBet: (amount: number, multiplier: number, won: boolean, catName: string) => void;
}

export const FfCatBetModal: React.FC<FfCatBetModalProps> = ({
  open,
  profile,
  walletBalance,
  roomId: _roomId,
  onClose,
  onPlaceBet,
}) => {
  const { showToast } = useToast();
  const [betAmount, setBetAmount] = useState<number>(100);
  const [selectedCatId, setSelectedCatId] = useState<CatRacer['id']>('teal');
  const [racing, setRacing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [laneProgress, setLaneProgress] = useState<Record<CatRacer['id'], number>>({
    teal: 0,
    gold: 0,
    crimson: 0,
    imperial: 0,
  });
  const [winnerId, setWinnerId] = useState<CatRacer['id'] | null>(null);
  const [lastResult, setLastResult] = useState<{
    won: boolean;
    payout: number;
    bet: number;
    winner: CatRacer;
  } | null>(null);
  const [history, setHistory] = useState<RoundHistoryItem[]>([]);

  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open && rafRef.current !== null && !racing) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, [open, racing]);

  const selectedCat = useMemo(
    () => CAT_RACERS.find((c) => c.id === selectedCatId) || CAT_RACERS[0],
    [selectedCatId]
  );

  const sessionNet = useMemo(
    () => history.reduce((acc, item) => acc + (item.payout - item.betAmount), 0),
    [history]
  );

  const potentialPayout = betAmount * selectedCat.multiplier;
  const canAfford = walletBalance >= betAmount && betAmount >= 10;

  const adjustBet = (nextVal: number) => {
    if (racing || submitting) return;
    const maxCap = Math.min(100000, Math.max(50, walletBalance || 50));
    const clamped = Math.max(10, Math.min(maxCap, Math.floor(nextVal)));
    setBetAmount(clamped);
  };

  const handleStartBet = async () => {
    if (racing || submitting) return;
    if (betAmount < 10) {
      showToast('الحد الأدنى للرهان هو 10 عملات', 'error');
      return;
    }
    if (walletBalance < betAmount) {
      showToast('رصيدك الحالي لا يكفي لهذا الرهان، اشحن المحفظة أو قلل المبلغ.', 'error');
      return;
    }

    const pickedCat = selectedCat;
    const chosenBet = betAmount;
    const winner = pickWeightedWinner();
    const won = winner.id === pickedCat.id;

    setSubmitting(true);
    let settledPayout = won ? chosenBet * pickedCat.multiplier : 0;

    try {
      const res = await placeFfCatBet({
        uid: profile.id,
        catName: pickedCat.name,
        betAmount: chosenBet,
        multiplier: pickedCat.multiplier,
        won,
      });
      settledPayout = res.payout;
    } catch (err) {
      setSubmitting(false);
      showToast(err instanceof Error ? err.message : 'تعذر تنفيذ الرهان حالياً.', 'error');
      return;
    }

    setSubmitting(false);
    setRacing(true);
    setWinnerId(null);
    setLastResult(null);
    setLaneProgress({ teal: 0, gold: 0, crimson: 0, imperial: 0 });
    playCatRaceTone('start', soundMuted);

    // Precompute smooth organic finish targets & mid-race wobble seeds for each lane
    const targets: Record<CatRacer['id'], number> = {
      teal: winner.id === 'teal' ? 100 : 72 + Math.random() * 21,
      gold: winner.id === 'gold' ? 100 : 72 + Math.random() * 21,
      crimson: winner.id === 'crimson' ? 100 : 72 + Math.random() * 21,
      imperial: winner.id === 'imperial' ? 100 : 72 + Math.random() * 21,
    };
    const phases: Record<CatRacer['id'], number> = {
      teal: Math.random() * Math.PI * 2,
      gold: Math.random() * Math.PI * 2,
      crimson: Math.random() * Math.PI * 2,
      imperial: Math.random() * Math.PI * 2,
    };

    const durationMs = 2100;
    const startMs = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      // Ease in-out cubic with exciting late sprint
      const baseEase = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const wobbleEnv = Math.sin(t * Math.PI); // zero at start & finish

      const nextProg: Record<CatRacer['id'], number> = {
        teal: Math.min(100, Math.max(0, targets.teal * baseEase + Math.sin(t * 9 + phases.teal) * 5.5 * wobbleEnv)),
        gold: Math.min(100, Math.max(0, targets.gold * baseEase + Math.sin(t * 9.5 + phases.gold) * 5.5 * wobbleEnv)),
        crimson: Math.min(100, Math.max(0, targets.crimson * baseEase + Math.sin(t * 10 + phases.crimson) * 5.5 * wobbleEnv)),
        imperial: Math.min(100, Math.max(0, targets.imperial * baseEase + Math.sin(t * 10.5 + phases.imperial) * 5.5 * wobbleEnv)),
      };

      setLaneProgress(nextProg);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
        return;
      }

      rafRef.current = null;
      setLaneProgress(targets);
      setRacing(false);
      setWinnerId(winner.id);
      setLastResult({
        won,
        payout: settledPayout,
        bet: chosenBet,
        winner,
      });
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          winner,
          pickedId: pickedCat.id,
          betAmount: chosenBet,
          payout: settledPayout,
          won,
        },
        ...prev.slice(0, 7),
      ]);

      playCatRaceTone(won ? 'win' : 'loss', soundMuted);
      onPlaceBet(chosenBet, pickedCat.multiplier, won, pickedCat.name);

      if (won) {
        showToast(
          `🎉 فاز ${winner.name}! ربحت +${settledPayout.toLocaleString('en-US')} عملة`,
          'success'
        );
      } else {
        showToast(
          `فاز ${winner.name} (${winner.badge}) — حظ أوفر الجولة القادمة!`,
          'error'
        );
      }
    };

    rafRef.current = requestAnimationFrame(step);
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={racing || submitting ? () => {} : onClose}
      title="سباق المراهنات (ff cat)"
      subtitle="اختر القط المتسابق، حدد رهانك، وراقب خط النهاية"
      maxWidthClass="md:max-w-lg"
    >
      <div className="space-y-4 text-white">
        {/* Live Wallet & Session Summary Bar */}
        <div className="rounded-2xl border border-[#F5B82E]/30 bg-gradient-to-l from-[#241B12] via-[#15131D] to-[#101016] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#F5B82E]/15 border border-[#F5B82E]/35 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-[#F5B82E]" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#9A9AA6]">رصيدك الحالي</p>
              <p className="text-base font-black text-[#F5DE9A] tabular-nums truncate">
                {walletBalance.toLocaleString('en-US')} عملة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {history.length > 0 && (
              <div className="text-left px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                <p className="text-[9px] font-bold text-[#8E8E9B]">صافي الجلسة</p>
                <p
                  dir="ltr"
                  className={`text-xs font-black tabular-nums ${
                    sessionNet >= 0 ? 'text-[#2DD4BF]' : 'text-[#FF7A85]'
                  }`}
                >
                  {sessionNet >= 0 ? `+${sessionNet.toLocaleString('en-US')}` : sessionNet.toLocaleString('en-US')}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSoundMuted((m) => !m)}
              aria-label={soundMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] flex items-center justify-center text-[#CBD5E1] cursor-pointer"
            >
              {soundMuted ? <VolumeX className="w-4 h-4 text-[#9A9AA6]" /> : <Volume2 className="w-4 h-4 text-[#2DD4BF]" />}
            </button>
          </div>
        </div>

        {/* Live 4-Lane Racing Track */}
        <div className="rounded-2xl border border-white/[0.09] bg-[#0B0C12] p-3.5 space-y-2.5 relative overflow-hidden">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#9A9AA6]">
            <span className="inline-flex items-center gap-1.5 text-[#F5DE9A]">
              <Flame className="w-3.5 h-3.5 text-[#F5B82E]" />
              مضمار السباق المباشر
            </span>
            <span className="inline-flex items-center gap-1 text-[#2DD4BF]">
              <Flag className="w-3.5 h-3.5" />
              خط النهاية
            </span>
          </div>

          <div className="space-y-2 relative">
            {CAT_RACERS.map((cat) => {
              const prog = laneProgress[cat.id] || 0;
              const isPicked = selectedCatId === cat.id;
              const isWinner = winnerId === cat.id;

              return (
                <div
                  key={cat.id}
                  style={{
                    borderColor: isWinner
                      ? cat.color
                      : isPicked
                        ? `${cat.color}66`
                        : 'rgba(255,255,255,0.06)',
                    background: isWinner
                      ? `${cat.color}1C`
                      : isPicked
                        ? 'rgba(255,255,255,0.04)'
                        : 'rgba(255,255,255,0.015)',
                  }}
                  className="rounded-xl border px-2.5 py-2 transition-colors"
                >
                  <div className="flex items-center justify-between text-[10px] font-extrabold mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{cat.badge}</span>
                      <span className="text-white truncate">{cat.name}</span>
                      {isPicked && (
                        <span
                          style={{ color: cat.color, borderColor: `${cat.color}55` }}
                          className="px-1.5 py-0.2 rounded-md border text-[9px] font-black"
                        >
                          رهانك
                        </span>
                      )}
                      {isWinner && (
                        <span className="px-1.5 py-0.2 rounded-md bg-[#F5B82E]/20 text-[#F5DE9A] text-[9px] font-black inline-flex items-center gap-0.5">
                          <Trophy className="w-2.5 h-2.5" />
                          الفائز
                        </span>
                      )}
                    </div>
                    <span style={{ color: cat.color }} className="tabular-nums font-black shrink-0">
                      ×{cat.multiplier}
                    </span>
                  </div>

                  {/* Horizontal Track */}
                  <div
                    dir="ltr"
                    className="relative h-6 rounded-lg bg-[#06070B] border border-white/[0.06] overflow-hidden flex items-center"
                  >
                    {/* Checkered finish line on right */}
                    <div
                      aria-hidden="true"
                      className="absolute right-1.5 top-0 bottom-0 w-1.5 bg-[repeating-linear-gradient(180deg,#fff_0px,#fff_3px,#111_3px,#111_6px)] opacity-55"
                    />
                    {/* Progress fill trail */}
                    <div
                      style={{
                        width: `${prog}%`,
                        background: `linear-gradient(90deg, transparent, ${cat.color}55)`,
                      }}
                      className="h-full transition-none"
                    />
                    {/* Cat Runner */}
                    <div
                      style={{
                        left: `calc(${Math.min(91, Math.max(1, prog * 0.88))}% )`,
                      }}
                      className={`absolute top-1/2 -translate-y-1/2 text-lg leading-none select-none ${
                        racing ? 'scale-110' : ''
                      }`}
                    >
                      <span className="inline-block -scale-x-100">🐈</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Result Status Banner */}
          {racing ? (
            <div className="pt-1 flex items-center justify-center gap-2 text-xs font-black text-[#F5B82E] animate-pulse">
              <Sparkles className="w-4 h-4" />
              <span>القطط تنطلق بأقصى سرعة نحو خط النهاية...</span>
            </div>
          ) : lastResult ? (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-black border text-center ${
                lastResult.won
                  ? 'bg-[#2DD4BF]/14 border-[#2DD4BF]/50 text-[#5EEAD4]'
                  : 'bg-[#E5484D]/14 border-[#E5484D]/45 text-[#FF9498]'
              }`}
            >
              {lastResult.won
                ? `🎉 مبروك! فاز ${lastResult.winner.name} وربحت +${lastResult.payout.toLocaleString('en-US')} عملة`
                : `🏁 فاز ${lastResult.winner.name} (${lastResult.winner.badge}) — حظاً أوفر في الجولة القادمة`}
            </div>
          ) : null}
        </div>

        {/* Step 1: Pick Your Cat Racer */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#9A9AA6]">1. اختر قطك المتسابق:</span>
            <span className="font-extrabold text-[#F5DE9A] tabular-nums">
              الربح المتوقع: {potentialPayout.toLocaleString('en-US')} عملة
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {CAT_RACERS.map((cat) => {
              const active = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={racing || submitting}
                  onClick={() => setSelectedCatId(cat.id)}
                  style={{
                    borderColor: active ? cat.color : 'rgba(255,255,255,0.08)',
                    background: active ? `${cat.color}1E` : '#16161B',
                    boxShadow: active ? `0 4px 16px ${cat.color}26` : undefined,
                  }}
                  className="min-h-[54px] px-3 py-2 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2 text-right disabled:opacity-60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg shrink-0">{cat.badge}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white truncate">{cat.name}</p>
                      <p className="text-[10px] text-[#8E8E9B] tabular-nums">
                        فرصة {cat.chancePct}%
                      </p>
                    </div>
                  </div>
                  <span
                    style={{ color: cat.color }}
                    className="text-sm font-black tabular-nums shrink-0"
                  >
                    ×{cat.multiplier}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Bet Amount + Quick Adjustments */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#9A9AA6]">2. مبلغ الرهان:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={racing || submitting}
                onClick={() => adjustBet(Math.max(10, Math.floor(betAmount / 2)))}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-black text-[#CBD5E1] cursor-pointer disabled:opacity-50"
              >
                ½
              </button>
              <button
                type="button"
                disabled={racing || submitting}
                onClick={() => adjustBet(betAmount * 2)}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-black text-[#F5DE9A] cursor-pointer disabled:opacity-50"
              >
                ×2
              </button>
              <button
                type="button"
                disabled={racing || submitting || walletBalance < 10}
                onClick={() => adjustBet(Math.min(100000, walletBalance))}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#F5B82E]/15 hover:bg-[#F5B82E]/25 border border-[#F5B82E]/35 text-[11px] font-black text-[#F5DE9A] cursor-pointer disabled:opacity-50"
              >
                الكل
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {BET_AMOUNTS.map((amt) => {
              const active = betAmount === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  disabled={racing || submitting}
                  onClick={() => setBetAmount(amt)}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-black tabular-nums transition cursor-pointer flex items-center justify-center gap-1 disabled:opacity-60 ${
                    active
                      ? 'border-[#F5B82E] bg-[#F5B82E]/20 text-[#F5DE9A] scale-[1.02]'
                      : 'border-white/[0.08] bg-[#16161B] text-white/75 hover:text-white'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 text-[#F5B82E]" />
                  <span>{amt.toLocaleString('en-US')}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Rounds History */}
        {history.length > 0 && (
          <div className="rounded-2xl border border-white/[0.07] bg-[#121218] px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#9A9AA6]">
              <span className="inline-flex items-center gap-1">
                <History className="w-3.5 h-3.5 text-[#2DD4BF]" />
                آخر الجولات
              </span>
              <span className="tabular-nums">{history.length} جولات</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {history.map((item) => (
                <span
                  key={item.id}
                  style={{ borderColor: `${item.winner.color}44` }}
                  className={`px-2 py-1 rounded-lg border text-[10px] font-black inline-flex items-center gap-1 shrink-0 tabular-nums ${
                    item.won
                      ? 'bg-[#2DD4BF]/12 text-[#5EEAD4]'
                      : 'bg-white/[0.03] text-[#CBD5E1]'
                  }`}
                >
                  <span>{item.winner.badge}</span>
                  <span>×{item.winner.multiplier}</span>
                  {item.won && <span>+{item.payout}</span>}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Primary Bet CTA */}
        <GoldButton
          disabled={racing || submitting || !canAfford}
          onClick={() => void handleStartBet()}
          size="lg"
          className="w-full"
        >
          <Dices className="w-4 h-4" />
          <span>
            {submitting
              ? 'جاري تأكيد الرهان...'
              : racing
                ? 'السباق جاري...'
                : !canAfford
                  ? 'الرصيد غير كافٍ للرهان'
                  : `راهن بـ ${betAmount.toLocaleString('en-US')} على ${selectedCat.name}`}
          </span>
        </GoldButton>
      </div>
    </BottomSheetModal>
  );
};
