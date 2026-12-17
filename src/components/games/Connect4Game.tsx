import React, { useEffect, useState } from 'react';
import { ArrowDown, Coins, Crown, RotateCcw, Sparkles } from 'lucide-react';
import { recordGameMatch } from '../../services/firestoreService';
import { UserProfile } from '../../types/app';
import { GoldButton, SegmentedTabs, useToast } from '../ui/LuxUI';
import { LiveDuelBoard } from './LiveDuelBoard';
import { playMoveFx, playWinFx } from './soundFx';

type Piece = 'X' | 'O' | null;

const ROWS = 6;
const COLS = 7;

function dropRow(board: Piece[], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r * COLS + col] === null) return r;
  }
  return -1;
}

function findWinnerLine(board: Piece[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] } {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r * COLS + c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        const cells = [r * COLS + c];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
          if (board[nr * COLS + nc] !== p) break;
          cells.push(nr * COLS + nc);
        }
        if (cells.length === 4) {
          return { winner: p, line: cells };
        }
      }
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

function chooseBotCol(board: Piece[]): number {
  const validCols = Array.from({ length: COLS }, (_, c) => c).filter((c) => dropRow(board, c) >= 0);
  if (validCols.length === 0) return -1;

  // 1. Immediate win for bot ('O')
  for (const col of validCols) {
    const r = dropRow(board, col);
    const copy = [...board];
    copy[r * COLS + col] = 'O';
    if (findWinnerLine(copy).winner === 'O') return col;
  }

  // 2. Block player's immediate win ('X')
  for (const col of validCols) {
    const r = dropRow(board, col);
    const copy = [...board];
    copy[r * COLS + col] = 'X';
    if (findWinnerLine(copy).winner === 'X') return col;
  }

  // 3. Avoid giving opponent an instant win directly above our move
  const safeCols = validCols.filter((col) => {
    const r = dropRow(board, col);
    if (r <= 0) return true;
    const copy = [...board];
    copy[r * COLS + col] = 'O';
    copy[(r - 1) * COLS + col] = 'X';
    return findWinnerLine(copy).winner !== 'X';
  });

  const pool = safeCols.length > 0 ? safeCols : validCols;
  const centerOrder = [3, 2, 4, 1, 5, 0, 6].filter((c) => pool.includes(c));
  if (centerOrder.length > 0 && Math.random() > 0.28) {
    return centerOrder[0];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export const Connect4Game: React.FC<{
  profile: UserProfile;
  roomId?: string;
  initialDuelId?: string | null;
}> = ({ profile, roomId, initialDuelId = null }) => {
  const [mode, setMode] = useState<'online' | 'bot'>(initialDuelId ? 'online' : 'bot');
  const [board, setBoard] = useState<Piece[]>(Array(ROWS * COLS).fill(null));
  const [turn, setTurn] = useState<'user' | 'bot'>('user');
  const [result, setResult] = useState<'X' | 'O' | 'draw' | null>(null);
  const [winLine, setWinLine] = useState<number[]>([]);
  const [rewardInfo, setRewardInfo] = useState<{ coins: number; vip: number } | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (initialDuelId) setMode('online');
  }, [initialDuelId]);

  const conclude = async (resVal: 'X' | 'O' | 'draw', line: number[]) => {
    setResult(resVal);
    setWinLine(line);
    if (resVal === 'X') playWinFx();
    const outcome = resVal === 'X' ? 'win' : resVal === 'draw' ? 'draw' : 'loss';
    try {
      const saved = await recordGameMatch({
        profile,
        gameType: 'connect4',
        outcome,
        roomId,
      });
      setRewardInfo({ coins: saved.coinsEarned, vip: saved.vipPointsEarned });
      showToast(
        `انتهت جولة الأربعة في صف! +${saved.coinsEarned} عملة`,
        outcome === 'win' ? 'success' : 'gold'
      );
    } catch {
      // ignore
    }
  };

  const handleDropCol = (col: number) => {
    if (mode !== 'bot' || result || turn !== 'user') return;
    const row = dropRow(board, col);
    if (row < 0) return;

    const next = [...board];
    next[row * COLS + col] = 'X';
    setBoard(next);
    playMoveFx();

    const check = findWinnerLine(next);
    if (check.winner) {
      void conclude(check.winner, check.line);
    } else {
      setTurn('bot');
    }
  };

  useEffect(() => {
    if (mode !== 'bot' || result || turn !== 'bot') return;
    const t = window.setTimeout(() => {
      const col = chooseBotCol(board);
      if (col < 0) return;
      const row = dropRow(board, col);
      if (row < 0) return;
      const next = [...board];
      next[row * COLS + col] = 'O';
      setBoard(next);
      playMoveFx();
      const check = findWinnerLine(next);
      if (check.winner) {
        void conclude(check.winner, check.line);
      } else {
        setTurn('user');
      }
    }, 420);
    return () => window.clearTimeout(t);
  });

  const reset = () => {
    setBoard(Array(ROWS * COLS).fill(null));
    setTurn('user');
    setResult(null);
    setWinLine([]);
    setRewardInfo(null);
  };

  return (
    <div className="space-y-4">
      <SegmentedTabs
        value={mode}
        onChange={(v) => setMode(v as 'online' | 'bot')}
        fullWidth
        options={[
          { id: 'bot', label: 'لعب سريع ضد البوت' },
          { id: 'online', label: 'تحدي أونلاين 1v1' },
        ]}
      />

      {mode === 'online' ? (
        <LiveDuelBoard
          profile={profile}
          roomId={roomId}
          initialDuelId={initialDuelId}
          initialGameType="connect4"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div
              className={`rounded-2xl p-2.5 border ${
                turn === 'user' && !result
                  ? 'bg-[#F5B82E]/15 border-[#F5B82E]'
                  : 'bg-[#1E1C27] border-white/10'
              }`}
            >
              <p className="text-xs font-black text-[#F5DE9A]">🟡 أنت</p>
            </div>
            <div
              className={`rounded-2xl p-2.5 border ${
                turn === 'bot' && !result
                  ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]'
                  : 'bg-[#1E1C27] border-white/10'
              }`}
            >
              <p className="text-xs font-black text-[#6EE7B7]">🔵 البوت الذكي</p>
            </div>
          </div>

          <div className="bg-[#121622] border border-[#2DD4BF]/30 rounded-3xl p-3 space-y-2 max-w-[360px] mx-auto">
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: COLS }, (_, col) => {
                const full = dropRow(board, col) < 0;
                const active = turn === 'user' && !result && !full;
                return (
                  <button
                    key={col}
                    type="button"
                    disabled={!active}
                    onClick={() => handleDropCol(col)}
                    aria-label={`إسقاط في العمود ${col + 1}`}
                    className={`h-8 rounded-xl flex items-center justify-center transition-all ${
                      active
                        ? 'bg-[#F5B82E]/20 border border-[#F5B82E]/50 text-[#F5B82E] hover:bg-[#F5B82E] hover:text-black active:scale-90 cursor-pointer'
                        : 'bg-white/[0.04] text-white/25'
                    }`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-7 gap-1.5 bg-[#0A0D16] p-2 rounded-2xl border border-white/[0.06]">
              {board.map((cell, idx) => {
                const col = idx % COLS;
                const canTap = turn === 'user' && !result && dropRow(board, col) >= 0;
                const isWinCell = winLine.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canTap}
                    onClick={() => handleDropCol(col)}
                    className={`aspect-square rounded-full border transition-all ${
                      cell === 'X'
                        ? `bg-gradient-to-br from-[#FEF08A] to-[#D97706] border-[#FDE68A] ${
                            isWinCell ? 'ring-2 ring-white scale-105 shadow-[0_0_16px_#FEF08A]' : ''
                          }`
                        : cell === 'O'
                          ? `bg-gradient-to-br from-[#99F6E4] to-[#0D9488] border-[#5EEAD4] ${
                              isWinCell ? 'ring-2 ring-white scale-105 shadow-[0_0_16px_#5EEAD4]' : ''
                            }`
                          : canTap
                            ? 'bg-[#191D2A] border-white/10 hover:border-[#F5B82E]/50 cursor-pointer'
                            : 'bg-[#191D2A] border-white/10'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {result && (
            <div className="bg-gradient-to-bl from-[#2B2310] to-[#15141C] border border-[#F5B82E]/50 rounded-3xl p-4 text-center space-y-3">
              <Crown className="w-8 h-8 text-[#F5B82E] mx-auto" />
              <h3 className="font-display text-base font-black text-[#F5DE9A]">
                {result === 'X'
                  ? 'مبروك! 4 في صف متصلة لك!'
                  : result === 'draw'
                    ? 'تعادل قوي بين الطرفين!'
                    : 'فاز البوت في هذه الجولة!'}
              </h3>
              {rewardInfo && (
                <div className="flex items-center justify-center gap-4 text-xs font-bold">
                  <span className="text-[#3DD68C] inline-flex items-center gap-1 tabular-nums">
                    <Coins className="w-4 h-4" /> +{rewardInfo.coins} عملة
                  </span>
                  <span className="text-[#F5B82E] inline-flex items-center gap-1 tabular-nums">
                    <Sparkles className="w-4 h-4" /> +{rewardInfo.vip} VIP
                  </span>
                </div>
              )}
              <GoldButton onClick={reset} className="w-full">
                <RotateCcw className="w-4 h-4" />
                <span>جولة جديدة</span>
              </GoldButton>
            </div>
          )}
        </>
      )}
    </div>
  );
};
