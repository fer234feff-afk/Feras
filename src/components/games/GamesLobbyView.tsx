import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Coins,
  Compass,
  Crown,
  Flame,
  Gift,
  Headphones,
  Play,
  Radio,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import candyBackdropImg from '../../assets/images/candy_boom_backdrop_1798413640159.jpg';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import { CandyBoomGame } from './CandyBoomGame';
import { loadCandyBoomSave } from './candyBoomEngine';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  STARTER_ROOM_IDS,
  describeRoomJoinError,
  joinRoom,
} from '../../services/firestoreService';
import {
  UserProfile,
  VoiceRoom,
  WalletData,
  formatNum,
} from '../../types/app';
import { BottomSheetModal, GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';
import { ClubsModal, DailyCheckInModal, LeaderboardModal } from './TopTopSocialModals';

export const GamesLobbyView: React.FC<{
  profile: UserProfile;
  wallet: WalletData | null;
  embedded?: boolean;
  onEnterRoom: (room: VoiceRoom) => void;
  onOpenExplore: () => void;
  onOpenUserProfile: (uid: string) => void;
}> = ({ profile, wallet, embedded = false, onEnterRoom, onOpenExplore, onOpenUserProfile }) => {
  const [liveRooms, setLiveRooms] = useState<VoiceRoom[]>([]);

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [clubsOpen, setClubsOpen] = useState(false);
  const [candyBoomOpen, setCandyBoomOpen] = useState(false);
  const [passwordModalRoom, setPasswordModalRoom] = useState<VoiceRoom | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

  const candySave = useMemo(() => loadCandyBoomSave(), [candyBoomOpen]);
  const candyTotalStars = useMemo(
    () => Object.values(candySave.levelStars).reduce((a, b) => a + (b || 0), 0),
    [candySave.levelStars]
  );
  const { showToast } = useToast();

  useEffect(() => {
    const unsubRooms = onSnapshot(
      query(
        collection(db, 'voiceRooms'),
        where('isActive', '==', true),
        orderBy('memberCount', 'desc'),
        limit(24)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as VoiceRoom), id: d.id }))
          .filter((r) => !STARTER_ROOM_IDS.includes(r.id))
          .sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
        setLiveRooms(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'voiceRooms')
    );

    return () => {
      unsubRooms();
    };
  }, []);

  const handleQuickJoinRoom = async (room: VoiceRoom, pw?: string) => {
    if (joiningRoomId) return;
    setJoiningRoomId(room.id);
    try {
      const status = await joinRoom({
        roomId: room.id,
        profile,
        password: pw,
        isPrivate: room.isPrivate,
        ownerId: room.ownerId,
      });
      if (status === 'ok') {
        setPasswordModalRoom(null);
        setPasswordInput('');
        onEnterRoom(room);
      } else if (status === 'password_required') {
        setPasswordModalRoom(room);
      } else if (status === 'wrong_password') {
        showToast('كلمة المرور غير صحيحة.', 'error');
      } else if (status === 'too_many_attempts') {
        showToast('تجاوزت عدد المحاولات المسموحة. انتظر 10 دقائق.', 'error');
      } else if (status === 'banned') {
        showToast('أنت محظور من دخول هذه الغرفة.', 'error');
      }
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setJoiningRoomId(null);
    }
  };

  const handleEnterTopRoom = () => {
    const target = liveRooms.find((r) => !r.isPrivate) || liveRooms[0];
    if (!target) {
      showToast('لا توجد غرف نشطة حالياً، يمكنك فتح غرفة من تبويب الرومات.', 'gold');
      return;
    }
    void handleQuickJoinRoom(target);
  };

  return (
    <div className="pb-28 lg:pb-10">
      {!embedded ? (
        <header className="sticky top-0 z-30 lux-glass border-b border-white/[0.08] pt-[env(safe-area-inset-top)]">
          <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl lux-gold-gradient flex items-center justify-center shadow-[0_0_18px_rgba(245,184,46,0.35),inset_0_1px_0_rgba(255,255,255,0.5)] shrink-0">
                <Crown className="w-5 h-5 text-black" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg md:text-2xl font-black tracking-wider lux-gold-text leading-none">
                  FFF KSA
                </h1>
                <p className="text-[11px] text-[#9A9AA6] hidden sm:block mt-0.5">
                  ساحة الغرف الصوتية والحفلات المباشرة
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCheckInOpen(true)}
                title="المكافأة اليومية"
                className="min-h-[42px] px-2.5 sm:px-3 rounded-2xl lux-surface text-[#FDE68A] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#F5B82E]/50 cursor-pointer whitespace-nowrap"
              >
                <Gift className="w-4 h-4 text-[#F5B82E]" />
                <span className="hidden sm:inline">يومي</span>
              </button>

              <button
                type="button"
                onClick={() => setLeaderboardOpen(true)}
                title="المتصدرين"
                className="min-h-[42px] px-2.5 sm:px-3 rounded-2xl lux-surface text-[#F7F3E8] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#F5B82E]/45 cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-4 h-4 text-[#F5B82E]" />
                <span className="hidden sm:inline">المتصدرين</span>
              </button>

              <button
                type="button"
                onClick={() => setClubsOpen(true)}
                title="الأندية"
                className="min-h-[42px] px-2.5 sm:px-3 rounded-2xl lux-surface text-[#F7F3E8] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#2DD4BF]/45 cursor-pointer whitespace-nowrap"
              >
                <Shield className="w-4 h-4 text-[#2DD4BF]" />
                <span className="hidden sm:inline">الأندية</span>
              </button>

              <button
                type="button"
                onClick={onOpenExplore}
                title="استكشاف اللحظات"
                className="lg:hidden min-h-[42px] px-2.5 rounded-2xl lux-surface text-[#F7F3E8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-[#4FC3FF]" />
              </button>

              <div className="min-h-[40px] px-3 rounded-2xl lux-surface-elevated border-[#F5B82E]/30 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-[#F5B82E]" />
                <span className="text-xs font-black text-[#FDE68A] tabular-nums">
                  {formatNum(wallet?.balance ?? 0)}
                </span>
              </div>
            </div>
          </div>
        </header>
      ) : (
        <div className="max-w-7xl mx-auto px-4 md:px-6 pt-3 flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setCheckInOpen(true)}
              className="min-h-[38px] px-3 rounded-2xl lux-surface text-[#FDE68A] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#F5B82E]/50 cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-3.5 h-3.5 text-[#F5B82E]" />
              <span>مكافأة اليوم</span>
            </button>
            <button
              type="button"
              onClick={() => setLeaderboardOpen(true)}
              className="min-h-[38px] px-3 rounded-2xl lux-surface text-[#F7F3E8] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#F5B82E]/45 cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-3.5 h-3.5 text-[#F5B82E]" />
              <span>المتصدرين</span>
            </button>
            <button
              type="button"
              onClick={() => setClubsOpen(true)}
              className="min-h-[38px] px-3 rounded-2xl lux-surface text-[#F7F3E8] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#2DD4BF]/45 cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>الأندية</span>
            </button>
          </div>
          <div className="min-h-[38px] px-3 rounded-2xl lux-surface-elevated border-[#F5B82E]/30 flex items-center gap-1.5 shrink-0">
            <Coins className="w-4 h-4 text-[#F5B82E]" />
            <span className="text-xs font-black text-[#FDE68A] tabular-nums">
              {formatNum(wallet?.balance ?? 0)}
            </span>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 md:px-6 pt-4 space-y-6">
        {/* Hero Quick-Join Banner */}
        <section className="relative rounded-3xl overflow-hidden border border-[#F5B82E]/35 min-h-[172px] flex items-center shadow-[0_14px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <img
            src={partyImg}
            alt="ساحة حفلات FFF KSA الصوتية"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#07070A]/95 via-[#07070A]/80 to-[#07070A]/45" />

          <div className="relative z-10 p-5 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
            <div className="max-w-lg space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FDE68A]">
                <Flame className="w-4 h-4 text-[#F5B82E]" />
                <span>حفلات الصوت والتفاعل المباشر</span>
              </div>
              <h2 className="font-display text-2xl md:text-3xl font-black text-[#F7F3E8] leading-tight">
                تواصل، دردش، واكتشف غرف VIP يومياً
              </h2>
              <p className="text-xs md:text-sm text-[#D6D2E0]">
                ادخل غرف الحفلات الصوتية المباشرة وشارك الأنشطة والفعاليات مع أصدقائك.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <GoldButton size="lg" onClick={handleEnterTopRoom} disabled={joiningRoomId !== null}>
                <Radio className="w-4 h-4" />
                <span>دخول أسرع غرفة</span>
              </GoldButton>
              <button
                type="button"
                onClick={() => setCandyBoomOpen(true)}
                className="min-h-[48px] px-4 rounded-2xl lux-glass border border-[#FF4D8D]/55 text-[#FFE4EC] text-sm font-black inline-flex items-center gap-2 hover:bg-[#FF4D8D]/20 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#FF4D8D]" />
                <span>العب كاندي بوم</span>
              </button>
              <button
                type="button"
                onClick={() => setCheckInOpen(true)}
                className="min-h-[48px] px-4 rounded-2xl lux-glass border border-[#F5B82E]/45 text-[#FDE68A] text-sm font-bold inline-flex items-center gap-2 hover:bg-[#F5B82E]/15 cursor-pointer"
              >
                <Gift className="w-4 h-4 text-[#F5B82E]" />
                <span>مكافأة اليوم</span>
              </button>
            </div>
          </div>
        </section>

        {/* Featured Candy Boom Showcase Card */}
        <section className="relative rounded-3xl overflow-hidden border border-[#FF4D8D]/35 bg-[#120A1E] shadow-[0_14px_38px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)]">
          <img
            src={candyBackdropImg}
            alt="لعبة كاندي بوم"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#120A1E]/95 via-[#120A1E]/78 to-[#120A1E]/45" />
          <div className="relative z-10 p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#FF85B3]">
                <Sparkles className="w-4 h-4 text-[#F5B82E]" />
                <span>لعبة الألغاز والانفجار السكري</span>
              </div>
              <h2 className="font-display text-2xl md:text-3xl font-black text-[#FEF08A]">
                كاندي بوم
              </h2>
              <p className="text-xs sm:text-sm text-[#E9D5FF]/85 max-w-md">
                طابق الحلوى المضيئة، اصنع القنابل المخططة وجوهرة الطيف، وافتح المراحل المتتالية!
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3 text-xs font-bold text-[#FDE68A]/90">
                <span className="tabular-nums">المرحلة الحالية: {candySave.currentLevel}</span>
                <span className="opacity-40">•</span>
                <span className="tabular-nums">
                  النجوم: {candyTotalStars} ★
                </span>
                <span className="opacity-40">•</span>
                <span className="tabular-nums">أعلى نتيجة: {candySave.bestScore.toLocaleString('en-US')}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCandyBoomOpen(true)}
              className="min-h-[50px] px-6 rounded-2xl lux-gold-gradient text-black font-display text-base font-black shadow-[0_8px_24px_rgba(245,184,46,0.42)] hover:brightness-105 active:scale-95 transition-transform inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-black" />
              <span>ابدأ كاندي بوم</span>
            </button>
          </div>
        </section>

        {/* Live Voice Party Rooms Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Headphones className="w-5 h-5 text-[#2DD4BF]" />
              <h2 className="font-display text-lg md:text-xl font-extrabold text-[#F7F3E8]">
                غرف الحفلات المباشرة
              </h2>
            </div>
            <span className="text-xs text-[#9A9AA6] tabular-nums">{liveRooms.length} غرفة نشطة</span>
          </div>

          {liveRooms.length === 0 ? (
            <div className="lux-surface rounded-3xl p-5 text-center text-sm text-[#9A9AA6]">
              لا توجد غرف نشطة حالياً — افتح غرفتك من تبويب الرومات!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {liveRooms.slice(0, 9).map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => void handleQuickJoinRoom(room)}
                  className="lux-surface hover:border-[#2DD4BF]/50 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-right transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-bl from-[#F5B82E]/25 to-[#1A1A23] border border-[#F5B82E]/30 flex items-center justify-center shrink-0">
                      <Headphones className="w-5 h-5 text-[#F5B82E]" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-[#F7F3E8] truncate">{room.title}</p>
                      <p className="text-xs text-[#9A9AA6] truncate">
                        {room.category} • {room.ownerName}
                      </p>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] text-xs font-extrabold tabular-nums">
                      {formatNum(room.memberCount)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Quick Social Shortcut Strip */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => setLeaderboardOpen(true)}
            className="lux-surface hover:border-[#F5B82E]/60 rounded-2xl p-3.5 flex items-center gap-3 text-right cursor-pointer transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-[#F5B82E]/15 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-[#F5B82E]" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-xs sm:text-sm text-[#F7F3E8] truncate">المتصدرين</p>
              <p className="text-[11px] text-[#9A9AA6] hidden sm:block">ترتيب VIP والغرف</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setClubsOpen(true)}
            className="lux-surface hover:border-[#2DD4BF]/60 rounded-2xl p-3.5 flex items-center gap-3 text-right cursor-pointer transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-[#2DD4BF]/15 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-[#2DD4BF]" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-xs sm:text-sm text-[#F7F3E8] truncate">الأندية</p>
              <p className="text-[11px] text-[#9A9AA6] hidden sm:block">انضم أو أسّس عائلتك</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenExplore}
            className="lux-surface hover:border-[#4FC3FF]/60 rounded-2xl p-3.5 flex items-center gap-3 text-right cursor-pointer transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-[#4FC3FF]/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#4FC3FF]" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-xs sm:text-sm text-[#F7F3E8] truncate">المجتمع</p>
              <p className="text-[11px] text-[#9A9AA6] hidden sm:block">اللحظات والتفاعل</p>
            </div>
          </button>
        </section>
      </main>

      {/* Modals */}
      <DailyCheckInModal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        profile={profile}
      />
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        onSelectUser={onOpenUserProfile}
        onSelectRoom={(r) => void handleQuickJoinRoom(r)}
      />
      <ClubsModal
        open={clubsOpen}
        onClose={() => setClubsOpen(false)}
        profile={profile}
      />
      <BottomSheetModal
        open={Boolean(passwordModalRoom)}
        onClose={() => {
          setPasswordModalRoom(null);
          setPasswordInput('');
        }}
        title="غرفة مقفلة بكلمة مرور"
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton
              variant="neutral"
              onClick={() => {
                setPasswordModalRoom(null);
                setPasswordInput('');
              }}
            >
              إلغاء
            </SecondaryButton>
            <GoldButton
              disabled={!passwordInput.trim() || joiningRoomId !== null}
              onClick={() => {
                if (passwordModalRoom) void handleQuickJoinRoom(passwordModalRoom, passwordInput);
              }}
            >
              {joiningRoomId ? 'جاري التحقق...' : 'دخول الغرفة'}
            </GoldButton>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[#9A9AA6]">
            أدخل كلمة مرور غرفة <strong className="text-white">{passwordModalRoom?.title}</strong>
          </p>
          <input
            type="password"
            maxLength={12}
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="أدخل كلمة المرور..."
            className="w-full min-h-[46px] bg-[#1F1F26] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white outline-none"
          />
        </div>
      </BottomSheetModal>

      <CandyBoomGame
        open={candyBoomOpen}
        onClose={() => setCandyBoomOpen(false)}
      />
    </div>
  );
};
