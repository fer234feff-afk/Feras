import React, { useEffect, useState } from 'react';
import { Coins, Crown, RotateCcw, Sparkles } from 'lucide-react';
import { recordGameMatch } from '../../services/firestoreService';
import { UserProfile } from '../../types/app';
import { GoldButton, SegmentedTabs, useToast } from '../ui/LuxUI';
import { LiveDuelBoard } from './LiveDuelBoard';
import { playMoveFx, playWinFx } from './soundFx';

type Cell = 'X' | 'O' | null;

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Cell[]): 'X' | 'O' | 'draw' | null {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every((c) => c !== null)) return 'draw';
  return null;
}

function chooseBotMove(board: Cell[]): number {
  const empty = board.map((c, i) => (c === null ? i : -1)).filter((i) => i >= 0);
  // 1. Win if possible
  for (const i of empty) {
    const copy = [...board];
    copy[i] = 'O';
    if (checkWinner(copy) === 'O') return i;
  }
  // 2. Block player win
  for (const i of empty) {
    const copy = [...board];
    copy[i] = 'X';
    if (checkWinner(copy) === 'X') return i;
  }
  // 3. Center or corner
  if (board[4] === null && Math.random() > 0.25) return 4;
  return empty[Math.floor(Math.random() * empty.length)];
}

export const XoGame: React.FC<{
  profile: UserProfile;
  roomId?: string;
  initialDuelId?: string | null;
}> = ({ profile, roomId, initialDuelId = null }) => {
  const [mode, setMode] = useState<'online' | 'bot'>(
    initialDuelId || roomId ? 'online' : 'bot'
  );
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'user' | 'bot'>('user');
  const [result, setResult] = useState<'X' | 'O' | 'draw' | null>(null);
  const [rewardInfo, setRewardInfo] = useState<{ coins: number; vip: number } | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (initialDuelId) setMode('online');
  }, [initialDuelId]);

  const conclude = async (resVal: 'X' | 'O' | 'draw') => {
    setResult(resVal);
    if (resVal === 'X') playWinFx();
    const outcome = resVal === 'X' ? 'win' : resVal === 'draw' ? 'draw' : 'loss';
    try {
      const saved = await recordGameMatch({
        profile,
        gameType: 'xo',
        outcome,
        roomId,
      });
      setRewardInfo({ coins: saved.coinsEarned, vip: saved.vipPointsEarned });
      showToast(`انتهت جولة XO! +${saved.coinsEarned} عملة`, outcome === 'win' ? 'success' : 'gold');
    } catch {
      // ignore
    }
  };

  const handleTap = (idx: number) => {
    if (result || turn !== 'user' || board[idx] !== null) return;
    const next = [...board];
    next[idx] = 'X';
    setBoard(next);
    playMoveFx();
    const w = checkWinner(next);
    if (w) {
      void conclude(w);
    } else {
      setTurn('bot');
    }
  };

  useEffect(() => {
    if (mode !== 'bot' || result || turn !== 'bot') return;
    const t = setTimeout(() => {
      const move = chooseBotMove(board);
      if (move === undefined) return;
      const next = [...board];
      next[move] = 'O';
      setBoard(next);
      playMoveFx();
      const w = checkWinner(next);
      if (w) {
        void conclude(w);
      } else {
        setTurn('user');
      }
    }, 450);
    return () => clearTimeout(t);
  });

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn('user');
    setResult(null);
    setRewardInfo(null);
  };

  return (
    <div className="space-y-4">
      <SegmentedTabs
        value={mode}
        onChange={(v) => setMode(v as 'online' | 'bot')}
        fullWidth
        options={[
          { id: 'online', label: 'تحدي أونلاين 1v1' },
          { id: 'bot', label: 'لعب سريع ضد البوت' },
        ]}
      />

      {mode === 'online' ? (
        <LiveDuelBoard
          profile={profile}
          roomId={roomId}
          initialDuelId={initialDuelId}
          initialGameType="xo"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 text-center">
        <div
          className={`rounded-2xl p-3 border ${
            turn === 'user' && !result ? 'bg-[#D4AF37]/15 border-[#D4AF37]' : 'bg-[#1E1C27] border-white/10'
          }`}
        >
          <p className="text-xs font-bold text-[#F5DE9A]">أنت (X)</p>
        </div>
        <div
          className={`rounded-2xl p-3 border ${
            turn === 'bot' && !result ? 'bg-[#FF4FA3]/15 border-[#FF4FA3]' : 'bg-[#1E1C27] border-white/10'
          }`}
        >
          <p className="text-xs font-bold text-[#FF8C90]">البوت (O)</p>
        </div>
      </div>

      <div className="max-w-[300px] mx-auto grid grid-cols-3 gap-2.5 bg-[#15141C] border border-[#D4AF37]/25 p-4 rounded-3xl">
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            disabled={Boolean(cell || result || turn !== 'user')}
            onClick={() => handleTap(i)}
            className={`aspect-square rounded-2xl border text-3xl font-black flex items-center justify-center transition-all ${
              cell === 'X'
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5DE9A]'
                : cell === 'O'
                  ? 'bg-[#FF4FA3]/20 border-[#FF4FA3] text-[#FF8C90]'
                  : 'bg-[#1E1C27] border-white/10 hover:border-[#D4AF37]/50 cursor-pointer'
            }`}
          >
            {cell}
          </button>
        ))}
      </div>

      {result && (
        <div className="bg-gradient-to-bl from-[#2B2310] to-[#15141C] border border-[#D4AF37]/50 rounded-3xl p-5 text-center space-y-3">
          <Crown className="w-9 h-9 text-[#D4AF37] mx-auto" />
          <h3 className="font-display text-lg font-black text-[#F5DE9A]">
            {result === 'X' ? 'فزت في تحدي XO!' : result === 'draw' ? 'تعادل متكافئ!' : 'فاز البوت هذه المرة'}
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
          <GoldButton onClick={reset} className="w-full">
            <RotateCcw className="w-4 h-4" />
            <span>العب مجدداً</span>
          </GoldButton>
        </div>
      )}
        </>
      )}
    </div>
  );
};
