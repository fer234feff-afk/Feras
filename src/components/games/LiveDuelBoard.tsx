import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowDown,
  ChevronRight,
  Coins,
  Crown,
  Eye,
  Flame,
  Megaphone,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  claimLiveDuelReward,
  createLiveDuel,
  forfeitOrCancelLiveDuel,
  joinLiveDuel,
  playLiveDuelMove,
  rematchLiveDuel,
  sendRoomMessage,
} from '../../services/firestoreService';
import { LiveDuel, LiveDuelGameType, UserProfile } from '../../types/app';
import { GoldAvatar, GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';
import { playMoveFx, playWinFx } from './soundFx';

export const LiveDuelBoard: React.FC<{
  profile: UserProfile;
  roomId?: string;
  initialDuelId?: string | null;
  initialGameType?: LiveDuelGameType;
  onActiveDuelChange?: (duel: LiveDuel | null) => void;
}> = ({
  profile,
  roomId = '',
  initialDuelId = null,
  initialGameType = 'xo',
  onActiveDuelChange,
}) => {
  const [selectedGameType, setSelectedGameType] = useState<LiveDuelGameType>(initialGameType);
  const [activeDuelId, setActiveDuelId] = useState<string | null>(initialDuelId);
  const [activeDuel, setActiveDuel] = useState<LiveDuel | null>(null);
  const [openDuels, setOpenDuels] = useState<LiveDuel[]>([]);
  const [creating, setCreating] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [rewardInfo, setRewardInfo] = useState<{ coins: number; vip: number } | null>(null);
  const claimedDuelKeyRef = useRef<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (initialDuelId) {
      setActiveDuelId(initialDuelId);
    }
  }, [initialDuelId]);

  // Live open/active duels list
  useEffect(() => {
    const q = roomId
      ? query(collection(db, 'liveDuels'), where('roomId', '==', roomId), limit(20))
      : query(
          collection(db, 'liveDuels'),
          where('status', 'in', ['waiting', 'active']),
          limit(20)
        );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<LiveDuel, 'id'>), id: d.id }))
          .filter((d) => d.status === 'waiting' || d.status === 'active');
        setOpenDuels(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'liveDuels')
    );
    return unsub;
  }, [roomId]);

  // Active duel listener
  useEffect(() => {
    if (!activeDuelId) {
      setActiveDuel(null);
      onActiveDuelChange?.(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'liveDuels', activeDuelId),
      (snap) => {
        if (!snap.exists()) {
          setActiveDuel(null);
          setActiveDuelId(null);
          onActiveDuelChange?.(null);
          return;
        }
        const data = { ...(snap.data() as Omit<LiveDuel, 'id'>), id: snap.id };
        setActiveDuel(data);
        onActiveDuelChange?.(data);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `liveDuels/${activeDuelId}`)
    );
    return unsub;
  }, [activeDuelId, onActiveDuelChange]);

  // Reset local reward badge when a rematch starts
  useEffect(() => {
    if (activeDuel?.status === 'active' && activeDuel.moveCount === 0) {
      setRewardInfo(null);
      claimedDuelKeyRef.current = null;
    }
  }, [activeDuel?.status, activeDuel?.moveCount]);

  // Auto-claim match rewards when duel ends
  useEffect(() => {
    if (!activeDuel || activeDuel.status !== 'finished') return;
    const isPlayer =
      activeDuel.hostId === profile.id || activeDuel.guestId === profile.id;
    if (!isPlayer) return;
    if ((activeDuel.rewardClaimedBy || []).includes(profile.id)) return;

    const claimKey = `${activeDuel.id}_${activeDuel.moveCount}_${activeDuel.winner}`;
    if (claimedDuelKeyRef.current === claimKey) return;
    claimedDuelKeyRef.current = claimKey;

    const myPiece = activeDuel.hostId === profile.id ? 'X' : 'O';
    if (activeDuel.winner === myPiece) {
      playWinFx();
    }

    void claimLiveDuelReward({ duel: activeDuel, profile }).then((saved) => {
      if (saved) {
        setRewardInfo({ coins: saved.coinsEarned, vip: saved.vipPointsEarned });
        showToast(
          `انتهى التحدي! +${saved.coinsEarned} عملة`,
          activeDuel.winner === myPiece ? 'success' : 'gold'
        );
      }
    });
  }, [activeDuel, profile, showToast]);

  const handleCreate = async (gameType: LiveDuelGameType) => {
    if (creating) return;
    setCreating(true);
    try {
      const id = await createLiveDuel({ host: profile, gameType, roomId });
      setRewardInfo(null);
      setActiveDuelId(id);
      showToast('تم فتح طاولة التحدي! بانتظار خصمك الآن.', 'success');
    } catch {
      showToast('تعذر إنشاء طاولة التحدي.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (duelId: string) => {
    if (joiningId) return;
    setJoiningId(duelId);
    try {
      await joinLiveDuel(duelId, profile);
      setRewardInfo(null);
      setActiveDuelId(duelId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر الانضمام للتحدي.';
      showToast(msg, 'error');
    } finally {
      setJoiningId(null);
    }
  };

  const handleMove = async (indexOrCol: number) => {
    if (!activeDuel || activeDuel.status !== 'active' || moving) return;
    const myPiece =
      activeDuel.hostId === profile.id
        ? 'X'
        : activeDuel.guestId === profile.id
          ? 'O'
          : null;
    if (!myPiece || activeDuel.turn !== myPiece) return;

    setMoving(true);
    try {
      playMoveFx();
      await playLiveDuelMove({
        duelId: activeDuel.id,
        uid: profile.id,
        indexOrCol,
      });
    } finally {
      setMoving(false);
    }
  };

  if (activeDuel) {
    const myPiece: 'X' | 'O' | null =
      activeDuel.hostId === profile.id
        ? 'X'
        : activeDuel.guestId === profile.id
          ? 'O'
          : null;
    const isMyTurn = Boolean(myPiece && activeDuel.status === 'active' && activeDuel.turn === myPiece);
    const isSpectator = !myPiece;
    const chars = activeDuel.boardStr.split('');
    const isConnect4 = activeDuel.gameType === 'connect4';

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveDuelId(null)}
            className="min-h-[36px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-extrabold text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
            <span>الطاولات</span>
          </button>
          <span className="px-3 py-1 rounded-full bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[11px] font-black text-[#2DD4BF]">
            {isConnect4 ? 'الأربعة في صف (مباشر)' : 'تحدي XO المباشر'}
          </span>
        </div>

        {/* Players Header */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            className={`rounded-2xl p-3 border flex items-center gap-2.5 ${
              activeDuel.status === 'active' && activeDuel.turn === 'X'
                ? 'bg-[#F5B82E]/15 border-[#F5B82E]'
                : 'bg-[#1C1C24] border-white/10'
            }`}
          >
            <GoldAvatar url={activeDuel.hostAvatar} name={activeDuel.hostName} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-black text-white truncate">{activeDuel.hostName}</p>
              <p className="text-[10px] font-extrabold text-[#F5B82E]">
                {isConnect4 ? '🟡 الذهبي' : 'X (المضيف)'}
              </p>
            </div>
          </div>

          <div
            className={`rounded-2xl p-3 border flex items-center gap-2.5 ${
              activeDuel.status === 'active' && activeDuel.turn === 'O'
                ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]'
                : 'bg-[#1C1C24] border-white/10'
            }`}
          >
            {activeDuel.guestId ? (
              <>
                <GoldAvatar url={activeDuel.guestAvatar} name={activeDuel.guestName} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-black text-white truncate">{activeDuel.guestName}</p>
                  <p className="text-[10px] font-extrabold text-[#2DD4BF]">
                    {isConnect4 ? '🔵 الفيروزي' : 'O (الخصم)'}
                  </p>
                </div>
              </>
            ) : (
              <div className="w-full text-center py-1">
                <p className="text-xs font-black text-[#9A9AA6]">بانتظار خصم...</p>
              </div>
            )}
          </div>
        </div>

        {/* Status Banner */}
        {activeDuel.status === 'waiting' && (
          <div className="bg-[#1C1C24] border border-[#F5B82E]/40 rounded-2xl p-3.5 text-center space-y-2.5">
            {activeDuel.hostId === profile.id ? (
              <>
                <p className="text-xs font-bold text-[#F5DE9A]">
                  الطاولة مفتوحة الآن! يمكن لأي لاعب الضغط على انضمام لبدء التحدي فوراً.
                </p>
                <div className={`grid gap-2 ${roomId ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {roomId && (
                    <GoldButton
                      size="md"
                      onClick={async () => {
                        await sendRoomMessage({
                          roomId,
                          profile,
                          type: 'system',
                          text: `⚔️ فتح ${profile.displayName} طاولة تحدي ${
                            activeDuel.gameType === 'connect4' ? 'الأربعة في صف' : 'XO'
                          } — اضغط على التحدي أعلى المقاعد للانضمام!`,
                        });
                        showToast('تم إرسال الدعوة لدردشة الغرفة!', 'success');
                      }}
                    >
                      <Megaphone className="w-4 h-4" />
                      <span>دعوة الغرفة</span>
                    </GoldButton>
                  )}
                  <SecondaryButton
                    variant="danger"
                    onClick={() => void forfeitOrCancelLiveDuel(activeDuel.id, profile.id)}
                    className="w-full"
                  >
                    <X className="w-4 h-4" />
                    <span>إلغاء الطاولة</span>
                  </SecondaryButton>
                </div>
              </>
            ) : (
              <GoldButton
                size="lg"
                onClick={() => void handleJoin(activeDuel.id)}
                disabled={joiningId === activeDuel.id}
                className="w-full"
              >
                <Swords className="w-4 h-4" />
                <span>{joiningId === activeDuel.id ? 'جاري الدخول...' : 'انضم للتحدي الآن!'}</span>
              </GoldButton>
            )}
          </div>
        )}

        {activeDuel.status === 'active' && (
          <div className="flex items-center justify-between gap-2 px-1">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-black ${
                isMyTurn ? 'text-[#34D399]' : isSpectator ? 'text-[#2DD4BF]' : 'text-[#F5DE9A]'
              }`}
            >
              {isSpectator ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    مشاهدة حية · الدور على{' '}
                    {activeDuel.turn === 'X' ? activeDuel.hostName : activeDuel.guestName}
                  </span>
                </>
              ) : isMyTurn ? (
                <>
                  <Flame className="w-3.5 h-3.5" />
                  <span>دورك الآن! اختر حركتك</span>
                </>
              ) : (
                <span>بانتظار حركة {activeDuel.turn === 'X' ? activeDuel.hostName : activeDuel.guestName}...</span>
              )}
            </span>

            {!isSpectator && (
              <button
                type="button"
                onClick={() => void forfeitOrCancelLiveDuel(activeDuel.id, profile.id)}
                className="text-[11px] font-bold text-[#FF8C90] hover:underline cursor-pointer"
              >
                انسحاب
              </button>
            )}
          </div>
        )}

        {/* Game Board */}
        {!isConnect4 ? (
          <div className="max-w-[300px] mx-auto grid grid-cols-3 gap-2.5 bg-[#15141C] border border-[#F5B82E]/25 p-4 rounded-3xl">
            {chars.slice(0, 9).map((cell, idx) => {
              const ch = cell === '_' ? null : cell;
              const disabled = Boolean(ch) || !isMyTurn || moving;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => void handleMove(idx)}
                  className={`aspect-square rounded-2xl border text-3xl font-black flex items-center justify-center transition-all ${
                    ch === 'X'
                      ? 'bg-[#F5B82E]/20 border-[#F5B82E] text-[#F5DE9A]'
                      : ch === 'O'
                        ? 'bg-[#2DD4BF]/20 border-[#2DD4BF] text-[#6EE7B7]'
                        : isMyTurn
                          ? 'bg-[#1E1C27] border-white/15 hover:border-[#F5B82E] active:scale-95 cursor-pointer'
                          : 'bg-[#1A1A22] border-white/5 opacity-80'
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#121622] border border-[#2DD4BF]/30 rounded-3xl p-3 space-y-2 max-w-[360px] mx-auto">
            {/* Column drop indicators */}
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 7 }, (_, col) => {
                const colFull = chars[col] !== '_';
                return (
                  <button
                    key={col}
                    type="button"
                    disabled={!isMyTurn || colFull || moving}
                    onClick={() => void handleMove(col)}
                    aria-label={`إسقاط في العمود ${col + 1}`}
                    className={`h-8 rounded-xl flex items-center justify-center transition-all ${
                      isMyTurn && !colFull
                        ? 'bg-[#2DD4BF]/20 border border-[#2DD4BF]/50 text-[#2DD4BF] hover:bg-[#2DD4BF] hover:text-black active:scale-90 cursor-pointer'
                        : 'bg-white/[0.04] text-white/25'
                    }`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            {/* 6x7 Grid */}
            <div className="grid grid-cols-7 gap-1.5 bg-[#0A0D16] p-2 rounded-2xl border border-white/[0.06]">
              {chars.slice(0, 42).map((cell, idx) => {
                const col = idx % 7;
                const colFull = chars[col] !== '_';
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!isMyTurn || colFull || moving}
                    onClick={() => void handleMove(col)}
                    className={`aspect-square rounded-full border transition-all ${
                      cell === 'X'
                        ? 'bg-gradient-to-br from-[#FEF08A] to-[#D97706] border-[#FDE68A] shadow-[0_0_10px_rgba(245,184,46,0.55)]'
                        : cell === 'O'
                          ? 'bg-gradient-to-br from-[#99F6E4] to-[#0D9488] border-[#5EEAD4] shadow-[0_0_10px_rgba(45,212,191,0.55)]'
                          : 'bg-[#191D2A] border-white/10'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Finished Card */}
        {activeDuel.status === 'finished' && (
          <div className="bg-gradient-to-bl from-[#2B2310] to-[#15141C] border border-[#F5B82E]/50 rounded-3xl p-4 text-center space-y-3">
            <Crown className="w-8 h-8 text-[#F5B82E] mx-auto" />
            <h3 className="font-display text-base font-black text-[#F5DE9A]">
              {activeDuel.winner === 'draw'
                ? 'تعادل مثير بين اللاعبين!'
                : activeDuel.winner === 'X'
                  ? `فاز ${activeDuel.hostName}! 🏆`
                  : `فاز ${activeDuel.guestName}! 🏆`}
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
            {!isSpectator && activeDuel.guestId && (
              <GoldButton
                onClick={() => void rematchLiveDuel(activeDuel.id)}
                className="w-full"
              >
                <RotateCcw className="w-4 h-4" />
                <span>جولة إعادة فورية</span>
              </GoldButton>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Game Selector */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { id: 'xo', title: 'تحدي XO (1v1)', reward: '+180 عملة' },
            { id: 'connect4', title: 'الأربعة في صف', reward: '+240 عملة' },
          ] as const
        ).map((item) => {
          const active = selectedGameType === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedGameType(item.id)}
              className={`rounded-2xl p-3 text-right border transition-all cursor-pointer ${
                active
                  ? 'bg-[#252014] border-[#F5B82E] shadow-[0_0_18px_rgba(245,184,46,0.2)]'
                  : 'bg-[#1C1C24] border-white/10 hover:border-white/25'
              }`}
            >
              <p className="text-xs font-black text-white">{item.title}</p>
              <p className="text-[11px] font-bold text-[#2DD4BF] mt-0.5">{item.reward}</p>
            </button>
          );
        })}
      </div>

      <GoldButton
        size="lg"
        disabled={creating}
        onClick={() => void handleCreate(selectedGameType)}
        className="w-full"
      >
        <Plus className="w-4 h-4" />
        <span>
          {creating
            ? 'جاري فتح الطاولة...'
            : roomId
              ? 'إطلاق تحدي مباشر لأهل الغرفة'
              : 'إنشاء طاولة تحدي أونلاين'}
        </span>
      </GoldButton>

      {/* Open / Active Live Duels */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-black text-[#A8A8B6] inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#2DD4BF]" />
            <span>طاولات نشطة الآن ({openDuels.length})</span>
          </span>
        </div>

        {openDuels.length === 0 ? (
          <div className="bg-[#181822] border border-white/[0.06] rounded-2xl p-5 text-center text-xs text-[#9A9AA6]">
            لا توجد طاولات مفتوحة حالياً — افتح طاولتك بالأعلى وسينضم خصمك فوراً!
          </div>
        ) : (
          <div className="space-y-2 max-h-[260px] overflow-y-auto">
            {openDuels.map((d) => {
              const isMine = d.hostId === profile.id || d.guestId === profile.id;
              const isWaiting = d.status === 'waiting';
              return (
                <div
                  key={d.id}
                  className="bg-[#1B1B24] border border-white/[0.08] rounded-2xl p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GoldAvatar url={d.hostAvatar} name={d.hostName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white truncate">
                        {d.hostName}
                        {d.guestName ? ` × ${d.guestName}` : ''}
                      </p>
                      <p className="text-[10px] font-bold text-[#2DD4BF]">
                        {d.gameType === 'connect4' ? 'الأربعة في صف' : 'تحدي XO'} ·{' '}
                        {isWaiting ? 'بانتظار خصم' : 'مباراة جارية'}
                      </p>
                    </div>
                  </div>

                  {isMine ? (
                    <button
                      type="button"
                      onClick={() => setActiveDuelId(d.id)}
                      className="min-h-[36px] px-3 rounded-xl lux-teal-gradient text-black text-xs font-black shrink-0 cursor-pointer"
                    >
                      متابعة
                    </button>
                  ) : isWaiting ? (
                    <button
                      type="button"
                      disabled={joiningId === d.id}
                      onClick={() => void handleJoin(d.id)}
                      className="min-h-[36px] px-3 rounded-xl lux-gold-gradient text-black text-xs font-black shrink-0 cursor-pointer"
                    >
                      {joiningId === d.id ? '...' : 'العب ضده'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveDuelId(d.id)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#2DD4BF]" />
                      <span>شاهد</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
