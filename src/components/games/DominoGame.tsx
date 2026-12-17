import React, { useEffect, useState } from 'react';
import { Coins, Crown, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { recordGameMatch } from '../../services/firestoreService';
import { UserProfile } from '../../types/app';
import { GoldButton, useToast } from '../ui/LuxUI';
import { playMoveFx, playWinFx } from './soundFx';

interface DominoTile {
  id: string;
  a: number;
  b: number;
}

function buildDeck(): DominoTile[] {
  const deck: DominoTile[] = [];
  for (let i = 0; i <= 6; i++) {
    for (let j = i; j <= 6; j++) {
      deck.push({ id: `${i}_${j}`, a: i, b: j });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const r = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[r]] = [deck[r], deck[i]];
  }
  return deck;
}

function tileSum(hand: DominoTile[]): number {
  return hand.reduce((acc, t) => acc + t.a + t.b, 0);
}

const TileView: React.FC<{
  tile: DominoTile;
  playable?: boolean;
  compact?: boolean;
  onClick?: () => void;
}> = ({ tile, playable = false, compact = false, onClick }) => (
  <button
    type="button"
    disabled={!onClick || !playable}
    onClick={onClick}
    className={`${
      compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
    } rounded-xl border font-black tabular-nums inline-flex items-center gap-1.5 transition-all ${
      playable
        ? 'bg-[#F7F3E8] text-[#0A0A0F] border-[#D4AF37] shadow-[0_4px_14px_rgba(212,175,55,0.35)] hover:-translate-y-0.5 cursor-pointer'
        : onClick
          ? 'bg-[#1E1C27] text-[#9A96A6] border-white/10 opacity-50'
          : 'bg-[#F7F3E8] text-[#0A0A0F] border-[#D4AF37]/60'
    }`}
  >
    <span>{tile.a}</span>
    <span className="w-[1px] h-3.5 bg-black/25" />
    <span>{tile.b}</span>
  </button>
);

export const DominoGame: React.FC<{
  profile: UserProfile;
  roomId?: string;
}> = ({ profile, roomId }) => {
  const [board, setBoard] = useState<DominoTile[]>([]);
  const [leftEnd, setLeftEnd] = useState<number | null>(null);
  const [rightEnd, setRightEnd] = useState<number | null>(null);
  const [userHand, setUserHand] = useState<DominoTile[]>([]);
  const [botHand, setBotHand] = useState<DominoTile[]>([]);
  const [boneyard, setBoneyard] = useState<DominoTile[]>([]);
  const [turn, setTurn] = useState<'user' | 'bot'>('user');
  const [passes, setPasses] = useState(0);
  const [statusMsg, setStatusMsg] = useState('اختر أول قطعة للبدء!');
  const [winner, setWinner] = useState<'user' | 'bot' | 'draw' | null>(null);
  const [rewardInfo, setRewardInfo] = useState<{ coins: number; vip: number } | null>(null);
  const [pendingChoice, setPendingChoice] = useState<DominoTile | null>(null);
  const { showToast } = useToast();

  const initMatch = () => {
    const deck = buildDeck();
    setUserHand(deck.slice(0, 7));
    setBotHand(deck.slice(7, 14));
    setBoneyard(deck.slice(14));
    setBoard([]);
    setLeftEnd(null);
    setRightEnd(null);
    setTurn('user');
    setPasses(0);
    setWinner(null);
    setRewardInfo(null);
    setPendingChoice(null);
    setStatusMsg('دورك للبدء — ضع أي قطعة على الطاولة!');
  };

  useEffect(() => {
    initMatch();
  }, []);

  const concludeMatch = async (outcome: 'user' | 'bot' | 'draw') => {
    setWinner(outcome);
    if (outcome === 'user') playWinFx();
    const mapped = outcome === 'user' ? 'win' : outcome === 'draw' ? 'draw' : 'loss';
    try {
      const res = await recordGameMatch({
        profile,
        gameType: 'domino',
        outcome: mapped,
        roomId,
      });
      setRewardInfo({ coins: res.coinsEarned, vip: res.vipPointsEarned });
      showToast(
        outcome === 'user' ? `فزت في الدومينو! +${res.coinsEarned} عملة` : `انتهت الجولة! +${res.coinsEarned} عملة`,
        outcome === 'user' ? 'success' : 'gold'
      );
    } catch {
      // ignore
    }
  };

  const canPlayTile = (t: DominoTile): boolean => {
    if (board.length === 0 || leftEnd === null || rightEnd === null) return true;
    return t.a === leftEnd || t.b === leftEnd || t.a === rightEnd || t.b === rightEnd;
  };

  const placeTile = (sideOwner: 'user' | 'bot', tile: DominoTile, endChoice?: 'left' | 'right') => {
    let nextBoard = [...board];
    let nextLeft = leftEnd;
    let nextRight = rightEnd;

    if (nextBoard.length === 0 || nextLeft === null || nextRight === null) {
      nextBoard = [tile];
      nextLeft = tile.a;
      nextRight = tile.b;
    } else {
      const fitsLeft = tile.a === nextLeft || tile.b === nextLeft;
      const fitsRight = tile.a === nextRight || tile.b === nextRight;
      const targetEnd =
        endChoice ||
        (fitsLeft && !fitsRight ? 'left' : !fitsLeft && fitsRight ? 'right' : 'right');

      if (targetEnd === 'left') {
        const oriented =
          tile.b === nextLeft ? tile : { id: tile.id, a: tile.b, b: tile.a };
        nextBoard = [oriented, ...nextBoard];
        nextLeft = oriented.a;
      } else {
        const oriented =
          tile.a === nextRight ? tile : { id: tile.id, a: tile.b, b: tile.a };
        nextBoard = [...nextBoard, oriented];
        nextRight = oriented.b;
      }
    }

    playMoveFx();
    setBoard(nextBoard);
    setLeftEnd(nextLeft);
    setRightEnd(nextRight);
    setPasses(0);
    setPendingChoice(null);

    if (sideOwner === 'user') {
      const rem = userHand.filter((t) => t.id !== tile.id);
      setUserHand(rem);
      if (rem.length === 0) {
        void concludeMatch('user');
        return;
      }
      setTurn('bot');
      setStatusMsg('دور البوت...');
    } else {
      const rem = botHand.filter((t) => t.id !== tile.id);
      setBotHand(rem);
      if (rem.length === 0) {
        void concludeMatch('bot');
        return;
      }
      setTurn('user');
      setStatusMsg('دورك الآن!');
    }
  };

  const handleUserTapTile = (tile: DominoTile) => {
    if (winner || turn !== 'user' || !canPlayTile(tile)) return;
    if (board.length === 0 || leftEnd === null || rightEnd === null) {
      placeTile('user', tile);
      return;
    }
    const fitsLeft = tile.a === leftEnd || tile.b === leftEnd;
    const fitsRight = tile.a === rightEnd || tile.b === rightEnd;
    if (fitsLeft && fitsRight && leftEnd !== rightEnd) {
      setPendingChoice(tile);
      return;
    }
    placeTile('user', tile);
  };

  const handleDrawOrPass = () => {
    if (winner || turn !== 'user') return;
    if (boneyard.length > 0) {
      const drawn = boneyard[0];
      setBoneyard(boneyard.slice(1));
      setUserHand((prev) => [...prev, drawn]);
      playMoveFx();
      setStatusMsg(`سحبت قطعة [${drawn.a}|${drawn.b}]`);
    } else {
      const nextPass = passes + 1;
      setPasses(nextPass);
      if (nextPass >= 2) {
        const uSum = tileSum(userHand);
        const bSum = tileSum(botHand);
        void concludeMatch(uSum < bSum ? 'user' : uSum > bSum ? 'bot' : 'draw');
      } else {
        setTurn('bot');
        setStatusMsg('لا توجد قطع للسحب — مررت الدور للبوت.');
      }
    }
  };

  // Bot turn
  useEffect(() => {
    if (winner || turn !== 'bot') return;
    const timer = setTimeout(() => {
      const playable = botHand.filter(
        (t) =>
          leftEnd === null ||
          rightEnd === null ||
          t.a === leftEnd ||
          t.b === leftEnd ||
          t.a === rightEnd ||
          t.b === rightEnd
      );
      if (playable.length > 0) {
        playable.sort((x, y) => y.a + y.b - (x.a + x.b));
        placeTile('bot', playable[0]);
        return;
      }
      if (boneyard.length > 0) {
        const drawn = boneyard[0];
        setBoneyard(boneyard.slice(1));
        setBotHand((prev) => [...prev, drawn]);
        setStatusMsg('البوت سحب قطعة من المخزون...');
      } else {
        const nextPass = passes + 1;
        setPasses(nextPass);
        if (nextPass >= 2) {
          const uSum = tileSum(userHand);
          const bSum = tileSum(botHand);
          void concludeMatch(uSum < bSum ? 'user' : uSum > bSum ? 'bot' : 'draw');
        } else {
          setTurn('user');
          setStatusMsg('البوت مرّر الدور — دورك الآن!');
        }
      }
    }, 700);
    return () => clearTimeout(timer);
  });

  const userHasPlayable = userHand.some(canPlayTile);

  return (
    <div className="space-y-4">
      {/* HUD */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-[#1E1C27] border border-white/10 rounded-2xl p-2.5">
          <p className="text-[11px] text-[#9A96A6]">قطعك</p>
          <p className="text-base font-black text-[#3DD68C] tabular-nums">{userHand.length}</p>
        </div>
        <div className="bg-[#1E1C27] border border-white/10 rounded-2xl p-2.5">
          <p className="text-[11px] text-[#9A96A6]">المخزون</p>
          <p className="text-base font-black text-[#D4AF37] tabular-nums">{boneyard.length}</p>
        </div>
        <div className="bg-[#1E1C27] border border-white/10 rounded-2xl p-2.5">
          <p className="text-[11px] text-[#9A96A6]">البوت</p>
          <p className="text-base font-black text-[#FF8C90] tabular-nums">{botHand.length}</p>
        </div>
      </div>

      {/* Board Chain */}
      <div className="bg-[#0F3D28]/60 border border-[#D4AF37]/30 rounded-3xl p-4 min-h-[140px] flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between text-xs text-[#F5DE9A]">
          <span>طاولة الدومينو</span>
          {leftEnd !== null && rightEnd !== null && (
            <span className="tabular-nums font-bold">
              الأطراف المفتوحة: {leftEnd} ⟷ {rightEnd}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 py-2" dir="ltr">
          {board.length === 0 ? (
            <p className="text-xs text-[#9A96A6]">الطاولة فارغة — ابدأ بأول قطعة</p>
          ) : (
            board.map((t, i) => <TileView key={`${t.id}_${i}`} tile={t} compact />)
          )}
        </div>

        <p className="text-center text-xs font-bold text-[#F5DE9A]">{statusMsg}</p>
      </div>

      {pendingChoice && (
        <div className="bg-[#1E1C27] border border-[#D4AF37] rounded-2xl p-3 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#F7F3E8]">اختر طرف الوضع للقطعة:</span>
          <div className="flex gap-2" dir="ltr">
            <GoldButton size="sm" onClick={() => placeTile('user', pendingChoice, 'left')}>
              اليسار ({leftEnd})
            </GoldButton>
            <GoldButton size="sm" onClick={() => placeTile('user', pendingChoice, 'right')}>
              اليمين ({rightEnd})
            </GoldButton>
          </div>
        </div>
      )}

      {winner ? (
        <div className="bg-gradient-to-bl from-[#2B2310] to-[#15141C] border border-[#D4AF37]/50 rounded-3xl p-5 text-center space-y-3">
          <Crown className="w-10 h-10 text-[#D4AF37] mx-auto" />
          <h3 className="font-display text-xl font-black text-[#F5DE9A]">
            {winner === 'user' ? 'فزت في جولة الدومينو!' : winner === 'draw' ? 'تعادل!' : 'فاز البوت في الجولة'}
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
        <div className="bg-[#15141C] border border-white/10 rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#F7F3E8]">يدك ({userHand.length} قطع)</span>
            {turn === 'user' && !userHasPlayable && (
              <GoldButton size="sm" onClick={handleDrawOrPass}>
                <Plus className="w-3.5 h-3.5" />
                <span>{boneyard.length > 0 ? 'سحب قطعة' : 'تمرير الدور'}</span>
              </GoldButton>
            )}
          </div>

          <div className="flex flex-wrap gap-2 justify-center" dir="ltr">
            {userHand.map((t) => (
              <TileView
                key={t.id}
                tile={t}
                playable={turn === 'user' && canPlayTile(t)}
                onClick={() => handleUserTapTile(t)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
