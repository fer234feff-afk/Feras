import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Coins,
  Compass,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  Gift,
  Headphones,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import ludoImg from '../../assets/images/toptop_ludo_game_1796691409070.jpg';
import dominoImg from '../../assets/images/toptop_domino_game_1796691410078.jpg';
import unoImg from '../../assets/images/toptop_uno_cards_1796691410598.jpg';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  STARTER_ROOM_IDS,
  describeRoomJoinError,
  joinLiveDuel,
  joinRoom,
} from '../../services/firestoreService';
import {
  GameMatch,
  GameType,
  LiveDuel,
  UserProfile,
  VoiceRoom,
  WalletData,
  formatNum,
  formatTimeAgo,
} from '../../types/app';
import { BottomSheetModal, GoldAvatar, GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';
import { GamesModal } from './GamesModal';
import { ClubsModal, DailyCheckInModal, LeaderboardModal } from './TopTopSocialModals';

interface GameCardSpec {
  id: GameType;
  title: string;
  subtitle: string;
  rewardCoins: number;
  image?: string;
  gradient: string;
  playersTag: string;
}

const GAMES_GRID: GameCardSpec[] = [
  {
    id: 'ludo',
    title: 'لودو الملكي',
    subtitle: 'نرد وقطع ملكية • تحدي سريع 1v1',
    rewardCoins: 350,
    image: ludoImg,
    gradient: 'from-[#8E6D18] via-[#2B2212] to-[#121118]',
    playersTag: '1 ضد 1',
  },
  {
    id: 'domino',
    title: 'دومينو النخبة',
    subtitle: 'دومينو كلاسيكي بالبلاطات الذهبية',
    rewardCoins: 300,
    image: dominoImg,
    gradient: 'from-[#185B45] via-[#122621] to-[#121118]',
    playersTag: '28 بلاطة',
  },
  {
    id: 'uno',
    title: 'كروت الألوان (UNO)',
    subtitle: 'كروت +2 وتخطي وتغيير اللون',
    rewardCoins: 280,
    image: unoImg,
    gradient: 'from-[#6A2A88] via-[#24162F] to-[#121118]',
    playersTag: 'حماسي',
  },
  {
    id: 'xo',
    title: 'تحدي XO أونلاين',
    subtitle: 'تحدي لاعب حقيقي 1v1 أو ضد البوت',
    rewardCoins: 180,
    gradient: 'from-[#1F568D] via-[#132234] to-[#121118]',
    playersTag: '1 ضد 1 مباشر',
  },
  {
    id: 'connect4',
    title: 'الأربعة في صف (1v1)',
    subtitle: 'أسقط الأقراص وتفوق أونلاين على خصمك',
    rewardCoins: 240,
    gradient: 'from-[#0D9488] via-[#12262E] to-[#121118]',
    playersTag: '1 ضد 1 مباشر',
  },
];

export const GamesLobbyView: React.FC<{
  profile: UserProfile;
  wallet: WalletData | null;
  embedded?: boolean;
  onEnterRoom: (room: VoiceRoom) => void;
  onOpenExplore: () => void;
  onOpenUserProfile: (uid: string) => void;
}> = ({ profile, wallet, embedded = false, onEnterRoom, onOpenExplore, onOpenUserProfile }) => {
  const [activeGame, setActiveGame] = useState<GameType | null>(null);
  const [activeDuelId, setActiveDuelId] = useState<string | null>(null);
  const [liveRooms, setLiveRooms] = useState<VoiceRoom[]>([]);
  const [openDuels, setOpenDuels] = useState<LiveDuel[]>([]);
  const [recentMatches, setRecentMatches] = useState<GameMatch[]>([]);

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [clubsOpen, setClubsOpen] = useState(false);
  const [passwordModalRoom, setPasswordModalRoom] = useState<VoiceRoom | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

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

    const unsubDuels = onSnapshot(
      query(
        collection(db, 'liveDuels'),
        where('status', 'in', ['waiting', 'active']),
        orderBy('createdAt', 'desc'),
        limit(12)
      ),
      (snap) => {
        setOpenDuels(
          snap.docs.map((d) => ({ ...(d.data() as Omit<LiveDuel, 'id'>), id: d.id }))
        );
      },
      () => {
        // non-blocking
      }
    );

    const unsubMatches = onSnapshot(
      query(
        collection(db, 'gameMatches'),
        where('userId', '==', profile.id),
        orderBy('createdAt', 'desc'),
        limit(6)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<GameMatch, 'id'>), id: d.id }));
        setRecentMatches(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'gameMatches')
    );

    return () => {
      unsubRooms();
      unsubDuels();
      unsubMatches();
    };
  }, [profile.id]);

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
        showToast('أنت محظور من هذه الغرفة.', 'error');
      }
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setJoiningRoomId(null);
    }
  };

  const handleQuickMatch = () => {
    const pool: GameType[] = ['ludo', 'domino', 'uno', 'xo'];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setActiveGame(pick);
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
                  ساحة الألعاب وحفلات الصوت المباشرة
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
        {/* Hero Quick-Match Banner */}
        <section className="relative rounded-3xl overflow-hidden border border-[#F5B82E]/35 min-h-[190px] flex items-center shadow-[0_14px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <img
            src={partyImg}
            alt="ساحة حفلات وألعاب FFF KSA"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#07070A]/95 via-[#07070A]/80 to-[#07070A]/45" />

          <div className="relative z-10 p-5 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
            <div className="max-w-lg space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FDE68A]">
                <Flame className="w-4 h-4 text-[#F5B82E]" />
                <span>موسم التحديات والمكافآت الفورية</span>
              </div>
              <h2 className="font-display text-2xl md:text-3xl font-black text-[#F7F3E8] leading-tight">
                العب، دردش، واربح عملات VIP يومياً
              </h2>
              <p className="text-xs md:text-sm text-[#D6D2E0]">
                اختر لعبتك المفضلة أو ابدأ مطابقة فورية، وادخل غرف الحفلات الصوتية لتحديات PK المباشرة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <GoldButton size="lg" onClick={handleQuickMatch}>
                <Play className="w-4 h-4 fill-black" />
                <span>مطابقة سريعة</span>
              </GoldButton>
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

        {/* Live 1v1 Multiplayer Duels Open Strip */}
        {openDuels.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Swords className="w-5 h-5 text-[#2DD4BF]" />
                <h2 className="font-display text-base md:text-lg font-extrabold text-[#F7F3E8]">
                  طاولات تحدي مباشر (1v1 أونلاين)
                </h2>
              </div>
              <span className="text-xs text-[#2DD4BF] font-bold tabular-nums">
                {openDuels.length} طاولة
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {openDuels.slice(0, 6).map((d) => {
                const isMine = d.hostId === profile.id || d.guestId === profile.id;
                const isWaiting = d.status === 'waiting';
                return (
                  <div
                    key={d.id}
                    className="lux-surface border border-[#2DD4BF]/30 rounded-2xl p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GoldAvatar url={d.hostAvatar} name={d.hostName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-black text-white truncate">
                          {d.hostName}
                          {d.guestName ? ` × ${d.guestName}` : ''}
                        </p>
                        <p className="text-[11px] font-bold text-[#2DD4BF]">
                          {d.gameType === 'connect4' ? 'الأربعة في صف' : 'تحدي XO'} ·{' '}
                          {isWaiting ? 'بانتظار خصم' : 'مباراة جارية'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!isMine && isWaiting) {
                          try {
                            await joinLiveDuel(d.id, profile);
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : 'تعذر الانضمام.',
                              'error'
                            );
                            return;
                          }
                        }
                        setActiveDuelId(d.id);
                        setActiveGame(d.gameType);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-black shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                        isMine
                          ? 'lux-teal-gradient text-black'
                          : isWaiting
                            ? 'lux-gold-gradient text-black'
                            : 'bg-white/[0.08] text-white'
                      }`}
                    >
                      {!isMine && !isWaiting && <Eye className="w-3.5 h-3.5 text-[#2DD4BF]" />}
                      <span>
                        {isMine ? 'متابعة' : isWaiting ? 'العب ضده' : 'شاهد'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Playable Games Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gamepad2 className="w-5 h-5 text-[#F5B82E]" />
              <h2 className="font-display text-lg md:text-xl font-extrabold text-[#F7F3E8]">
                ألعاب التحدي المباشرة
              </h2>
            </div>
            <span className="text-xs text-[#9A9AA6]">اربح عملات + نقاط VIP مع كل مباراة</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 md:gap-4">
            {GAMES_GRID.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setActiveDuelId(null);
                  setActiveGame(g.id);
                }}
                className="group relative text-right rounded-3xl overflow-hidden lux-surface hover:border-[#F5B82E]/55 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] flex flex-col cursor-pointer"
              >
                <div className={`relative h-36 sm:h-40 w-full overflow-hidden bg-gradient-to-bl ${g.gradient}`}>
                  {g.image ? (
                    <img
                      src={g.image}
                      alt={g.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : g.id === 'connect4' ? (
                    <div className="w-full h-full flex items-center justify-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-[#F5B82E] shadow-[0_0_12px_rgba(245,184,46,0.7)]" />
                      <span className="w-7 h-7 rounded-full bg-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.7)]" />
                      <span className="w-7 h-7 rounded-full bg-[#F5B82E] shadow-[0_0_12px_rgba(245,184,46,0.7)]" />
                    </div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center gap-3 text-4xl font-black">
                      <span className="text-[#F5B82E]">X</span>
                      <span className="text-[#2DD4BF]">O</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#121218] via-black/25 to-transparent" />

                  <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-xl bg-black/70 border border-[#F5B82E]/40 text-[11px] font-extrabold text-[#FDE68A] tabular-nums">
                    +{formatNum(g.rewardCoins)} عملة
                  </div>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between w-full">
                  <div>
                    <h3 className="font-extrabold text-sm sm:text-base text-[#F7F3E8] truncate">
                      {g.title}
                    </h3>
                    <p className="text-xs text-[#9A9AA6] mt-0.5 line-clamp-2">{g.subtitle}</p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between text-xs">
                    <span className="text-[#9A9AA6] font-bold">{g.playersTag}</span>
                    <span className="px-3 py-1 rounded-xl lux-gold-gradient text-black font-black text-[11px]">
                      العب الآن
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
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

        {/* Live Voice Party Rooms Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-[#F5B82E]" />
              <h2 className="font-display text-lg md:text-xl font-extrabold text-[#F7F3E8]">
                غرف الحفلات المباشرة
              </h2>
            </div>
            <span className="text-xs text-[#9A9AA6] tabular-nums">{liveRooms.length} غرفة نشطة</span>
          </div>

          {liveRooms.length === 0 ? (
            <div className="lux-surface rounded-3xl p-6 text-center text-sm text-[#9A9AA6]">
              لا توجد غرف نشطة حالياً — افتح غرفتك من الزر الذهبي بالأسفل!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {liveRooms.slice(0, 6).map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => void handleQuickJoinRoom(room)}
                  className="lux-surface hover:border-[#2DD4BF]/50 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-right transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-bl from-[#F5B82E]/25 to-[#1A1A23] border border-[#F5B82E]/30 flex items-center justify-center shrink-0">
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

        {/* Player's Recent Match History */}
        {recentMatches.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-base font-extrabold text-[#F5DE9A]">آخر مبارياتك</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {recentMatches.map((m) => (
                <div
                  key={m.id}
                  className="bg-[#15141C] border border-white/5 rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-[#F7F3E8] block">
                      {GAMES_GRID.find((g) => g.id === m.gameType)?.title || m.gameType}
                    </span>
                    <span className="text-[11px] text-[#9A96A6]">{formatTimeAgo(m.createdAt)}</span>
                  </div>
                  <div className="text-left">
                    <span
                      className={`font-black block ${
                        m.outcome === 'win'
                          ? 'text-[#3DD68C]'
                          : m.outcome === 'draw'
                            ? 'text-[#F5DE9A]'
                            : 'text-[#9A96A6]'
                      }`}
                    >
                      {m.outcome === 'win' ? 'فوز' : m.outcome === 'draw' ? 'تعادل' : 'مشاركة'}
                    </span>
                    <span className="text-[11px] text-[#D4AF37] font-bold tabular-nums">
                      +{formatNum(m.coinsEarned)} عملة
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Modals */}
      <GamesModal
        gameType={activeGame}
        profile={profile}
        initialDuelId={activeDuelId}
        onClose={() => {
          setActiveGame(null);
          setActiveDuelId(null);
        }}
      />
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
    </div>
  );
};
