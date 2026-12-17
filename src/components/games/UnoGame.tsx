import React, { useEffect, useState } from 'react';
import { Coins, Crown, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { recordGameMatch } from '../../services/firestoreService';
import { UserProfile } from '../../types/app';
import { GoldButton, useToast } from '../ui/LuxUI';
import { playCaptureFx, playMoveFx, playWinFx } from './soundFx';

type CardColor = 'red' | 'blue' | 'green' | 'gold' | 'wild';
type CardValue = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '+2' | 'تخطي' | 'لون';

interface UnoCard {
  id: string;
  color: CardColor;
  value: CardValue;
}

const COLORS: Exclude<CardColor, 'wild'>[] = ['red', 'blue', 'green', 'gold'];

const COLOR_STYLE: Record<CardColor, { bg: string; border: string; label: string }> = {
  red: { bg: 'bg-[#C92A35]', border: 'border-[#FF6B74]', label: 'أحمر' },
  blue: { bg: 'bg-[#1D5EC9]', border: 'border-[#5CA4FF]', label: 'أزرق' },
  green: { bg: 'bg-[#158A52]', border: 'border-[#3DD68C]', label: 'أخضر' },
  gold: { bg: 'bg-[#B8860B]', border: 'border-[#F5DE9A]', label: 'ذهبي' },
  wild: { bg: 'bg-[#2C2440]', border: 'border-[#D4AF37]', label: 'ملوّن' },
};

function makeUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let seq = 0;
  for (const c of COLORS) {
    const vals: CardValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '+2', 'تخطي'];
    for (const v of vals) {
      deck.push({ id: `u_${seq++}`, color: c, value: v });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u_${seq++}`, color: 'wild', value: 'لون' });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const r = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[r]] = [deck[r], deck[i]];
  }
  return deck;
}

export const UnoGame: React.FC<{
  profile: UserProfile;
  roomId?: string;
}> = ({ profile, roomId }) => {
  const [deck, setDeck] = useState<UnoCard[]>([]);
  const [userHand, setUserHand] = useState<UnoCard[]>([]);
  const [botHand, setBotHand] = useState<UnoCard[]>([]);
  const [topCard, setTopCard] = useState<UnoCard>({ id: 'init', color: 'gold', value: '5' });
  const [activeColor, setActiveColor] = useState<Exclude<CardColor, 'wild'>>('gold');
  const [turn, setTurn] = useState<'user' | 'bot'>('user');
  const [pendingWild, setPendingWild] = useState<UnoCard | null>(null);
  const [unoCalled, setUnoCalled] = useState(false);
  const [statusMsg, setStatusMsg] = useState('العب بطاقة مطابقة للون أو الرقم!');
  const [winner, setWinner] = useState<'user' | 'bot' | null>(null);
  const [rewardInfo, setRewardInfo] = useState<{ coins: number; vip: number } | null>(null);
  const { showToast } = useToast();

  const initMatch = () => {
    const d = makeUnoDeck();
    const firstNonWildIdx = d.findIndex((c) => c.color !== 'wild' && c.value !== '+2' && c.value !== 'تخطي');
    const firstCard = firstNonWildIdx >= 0 ? d.splice(firstNonWildIdx, 1)[0] : d[0];
    setUserHand(d.slice(0, 7));
    setBotHand(d.slice(7, 14));
    setDeck(d.slice(14));
    setTopCard(firstCard);
    setActiveColor(firstCard.color === 'wild' ? 'gold' : firstCard.color);
    setTurn('user');
    setPendingWild(null);
    setUnoCalled(false);
    setWinner(null);
    setRewardInfo(null);
    setStatusMsg('دورك الآن — طابق اللون أو الرمز!');
  };

  useEffect(() => {
    initMatch();
  }, []);

  const finishMatch = async (side: 'user' | 'bot') => {
    setWinner(side);
    if (side === 'user') playWinFx();
    try {
      const res = await recordGameMatch({
        profile,
        gameType: 'uno',
        outcome: side === 'user' ? 'win' : 'loss',
        roomId,
      });
      setRewardInfo({ coins: res.coinsEarned, vip: res.vipPointsEarned });
      showToast(
        side === 'user' ? `فزت في كروت الألوان! +${res.coinsEarned} عملة` : `انتهت الجولة! +${res.coinsEarned} عملة`,
        side === 'user' ? 'success' : 'gold'
      );
    } catch {
      // ignore
    }
  };

  const canPlay = (c: UnoCard): boolean => {
    if (c.color === 'wild') return true;
    return c.color === activeColor || c.value === topCard.value;
  };

  const drawCards = (count: number): UnoCard[] => {
    const pool = deck.length >= count ? [...deck] : [...deck, ...makeUnoDeck()];
    const drawn = pool.slice(0, count);
    setDeck(pool.slice(count));
    return drawn;
  };

  const playCard = (side: 'user' | 'bot', card: UnoCard, chosenWildColor?: Exclude<CardColor, 'wild'>) => {
    const nextColor: Exclude<CardColor, 'wild'> =
      card.color === 'wild' ? chosenWildColor || 'gold' : card.color;
    setTopCard(card);
    setActiveColor(nextColor);
    setPendingWild(null);

    if (card.value === '+2' || card.value === 'تخطي') playCaptureFx();
    else playMoveFx();

    if (side === 'user') {
      const rem = userHand.filter((c) => c.id !== card.id);
      setUserHand(rem);
      if (rem.length === 0) {
        void finishMatch('user');
        return;
      }
      if (card.value === '+2') {
        const extra = drawCards(2);
        setBotHand((prev) => [...prev, ...extra]);
        setTurn('user');
        setStatusMsg('لعبت +2! البوت سحب ورقتين والدور ما زال لك!');
      } else if (card.value === 'تخطي') {
        setTurn('user');
        setStatusMsg('تم تخطي البوت — العب ورقة أخرى!');
      } else {
        setTurn('bot');
        setStatusMsg('دور البوت...');
      }
    } else {
      const rem = botHand.filter((c) => c.id !== card.id);
      setBotHand(rem);
      if (rem.length === 0) {
        void finishMatch('bot');
        return;
      }
      if (card.value === '+2') {
        const extra = drawCards(2);
        setUserHand((prev) => [...prev, ...extra]);
        setTurn('bot');
        setStatusMsg('البوت لعب +2! سحبت ورقتين...');
      } else if (card.value === 'تخطي') {
        setTurn('bot');
        setStatusMsg('البوت تخطى دورك...');
      } else {
        setTurn('user');
        setStatusMsg(`دورك الآن! اللون النشط: ${COLOR_STYLE[nextColor].label}`);
      }
    }
  };

  const handleUserCardClick = (card: UnoCard) => {
    if (winner || turn !== 'user' || !canPlay(card)) return;
    if (card.color === 'wild') {
      setPendingWild(card);
      return;
    }
    playCard('user', card);
  };

  const handleUserDraw = () => {
    if (winner || turn !== 'user') return;
    const [drawn] = drawCards(1);
    setUserHand((prev) => [...prev, drawn]);
    playMoveFx();
    setTurn('bot');
    setStatusMsg('سحبت ورقة — ينتقل الدور للبوت.');
  };

  useEffect(() => {
    if (winner || turn !== 'bot') return;
    const t = setTimeout(() => {
      const valid = botHand.filter(canPlay);
      if (valid.length > 0) {
        const picked = valid.find((c) => c.color !== 'wild') || valid[0];
        const counts: Record<Exclude<CardColor, 'wild'>, number> = {
          red: 0,
          blue: 0,
          green: 0,
          gold: 0,
        };
        for (const c of botHand) {
          if (c.color !== 'wild') counts[c.color]++;
        }
        const bestWild = (Object.keys(counts) as Exclude<CardColor, 'wild'>[]).sort(
          (a, b) => counts[b] - counts[a]
        )[0];
        playCard('bot', picked, bestWild);
      } else {
        const [drawn] = drawCards(1);
        setBotHand((prev) => [...prev, drawn]);
        setTurn('user');
        setStatusMsg('البوت سحب ورقة — دورك الآن!');
      }
    }, 680);
    return () => clearTimeout(t);
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-[#1E1C27] border border-white/10 rounded-2xl p-3 flex items-center justify-between">
          <span className="text-xs font-bold text-[#3DD68C]">أنت</span>
          <span className="text-sm font-black tabular-nums text-[#F7F3E8]">{userHand.length} كروت</span>
        </div>
        <div className="bg-[#1E1C27] border border-white/10 rounded-2xl p-3 flex items-center justify-between">
          <span className="text-xs font-bold text-[#FF8C90]">البوت</span>
          <span className="text-sm font-black tabular-nums text-[#F7F3E8]">{botHand.length} كروت</span>
        </div>
      </div>

      {/* Arena Center */}
      <div className="bg-[#15141C] border border-[#D4AF37]/25 rounded-3xl p-5 flex flex-col items-center gap-3">
        <div className="flex items-center gap-5">
          {/* Top Card */}
          <div
            className={`w-20 h-28 rounded-2xl border-2 ${COLOR_STYLE[activeColor].bg} ${COLOR_STYLE[activeColor].border} flex flex-col items-center justify-center shadow-lg`}
          >
            <span className="text-xl font-black text-white">{topCard.value}</span>
            <span className="text-[10px] font-bold text-white/90 mt-1">
              {COLOR_STYLE[activeColor].label}
            </span>
          </div>

          {/* Draw Button */}
          <button
            type="button"
            disabled={turn !== 'user' || Boolean(winner)}
            onClick={handleUserDraw}
            className="w-20 h-28 rounded-2xl border-2 border-dashed border-[#D4AF37]/50 bg-[#1E1C27] hover:border-[#D4AF37] flex flex-col items-center justify-center gap-1.5 text-[#F5DE9A] cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-6 h-6 text-[#D4AF37]" />
            <span className="text-xs font-bold">سحب ورقة</span>
          </button>
        </div>

        <p className="text-xs font-bold text-[#F5DE9A] text-center">{statusMsg}</p>

        {userHand.length <= 2 && !winner && (
          <button
            type="button"
            onClick={() => {
              setUnoCalled(true);
              playWinFx();
              showToast('أونو!! باقي خطوة على الفوز!', 'gold');
            }}
            className={`px-5 py-1.5 rounded-xl font-black text-xs cursor-pointer ${
              unoCalled ? 'bg-[#3DD68C] text-black' : 'lux-gold-gradient text-black animate-bounce'
            }`}
          >
            {unoCalled ? 'تم نداء أونو ✓' : 'أونو!'}
          </button>
        )}
      </div>

      {pendingWild && (
        <div className="bg-[#1E1C27] border border-[#D4AF37] rounded-2xl p-3 space-y-2">
          <p className="text-xs font-bold text-[#F5DE9A] text-center">اختر اللون الجديد:</p>
          <div className="grid grid-cols-4 gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => playCard('user', pendingWild, c)}
                className={`min-h-[42px] rounded-xl font-bold text-xs text-white border ${COLOR_STYLE[c].bg} ${COLOR_STYLE[c].border} cursor-pointer`}
              >
                {COLOR_STYLE[c].label}
              </button>
            ))}
          </div>
        </div>
      )}

      {winner ? (
        <div className="bg-gradient-to-bl from-[#2B2310] to-[#15141C] border border-[#D4AF37]/50 rounded-3xl p-5 text-center space-y-3">
          <Crown className="w-10 h-10 text-[#D4AF37] mx-auto" />
          <h3 className="font-display text-xl font-black text-[#F5DE9A]">
            {winner === 'user' ? 'انتصار رائع في كروت الألوان!' : 'فاز البوت في هذه الجولة!'}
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
          <GoldButton onClick={initMatch} className="w-full">
            <RotateCcw className="w-4 h-4" />
            <span>جولة جديدة</span>
          </GoldButton>
        </div>
      ) : (
        <div className="bg-[#15141C] border border-white/10 rounded-3xl p-3.5">
          <p className="text-xs font-bold text-[#9A96A6] mb-2.5">كروتك (اضغط للعب):</p>
          <div className="flex flex-wrap gap-2 justify-center">
            {userHand.map((card) => {
              const playable = turn === 'user' && canPlay(card);
              const st = COLOR_STYLE[card.color];
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={!playable}
                  onClick={() => handleUserCardClick(card)}
                  className={`w-14 h-20 rounded-2xl border-2 ${st.bg} ${st.border} flex flex-col items-center justify-center text-white font-black shadow transition-all ${
                    playable
                      ? 'ring-2 ring-[#F5DE9A] hover:-translate-y-1 cursor-pointer'
                      : 'opacity-45'
                  }`}
                >
                  <span className="text-base">{card.value}</span>
                  <span className="text-[9px] font-bold opacity-90">{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
