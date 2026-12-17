import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Castle,
  Check,
  ChevronLeft,
  Compass,
  Flag,
  Hammer,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Wheat,
  Zap,
} from 'lucide-react';
import dominoImg from '../../assets/images/toptop_domino_game_1796691410078.jpg';
import ludoImg from '../../assets/images/toptop_ludo_game_1796691409070.jpg';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import unoImg from '../../assets/images/toptop_uno_cards_1796691410598.jpg';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import { createVoiceRoom, describeRoomJoinError, joinRoom } from '../../services/firestoreService';
import { Club, GameType, UserProfile, VoiceRoom, WalletData, formatNum } from '../../types/app';
import { GamesLobbyView } from '../games/GamesLobbyView';
import { GamesModal } from '../games/GamesModal';
import { ClubsModal } from '../games/TopTopSocialModals';
import {
  BottomSheetModal,
  GoldAvatar,
  GoldButton,
  SecondaryButton,
  SegmentedTabs,
  SurfaceCard,
  useToast,
} from '../ui/LuxUI';
import { MomentsView } from './MomentsView';

interface TownBattleLog {
  id: string;
  opponent: string;
  mode: 'هجوم' | 'دفاع';
  result: 'win' | 'loss';
  troopsLost: number;
  timeLabel: string;
}

interface TownState {
  level: number;
  energy: number;
  troops: number;
  shieldActiveUntilMs: number;
  food: number;
  wood: number;
  stone: number;
  workshopLevel: number;
  dailyWins: number;
  dailyReinforce: number;
  dailyCoord: number;
  dailyTrained: number;
  dailyDonate: number;
  weeklyWins: number;
  weeklyBuildings: number;
  weeklyDefense: number;
  battles: TownBattleLog[];
}

const DEFAULT_TOWN_STATE: TownState = {
  level: 60,
  energy: 34000,
  troops: 10500,
  shieldActiveUntilMs: 0,
  food: 1125504,
  wood: 1142323,
  stone: 617168,
  workshopLevel: 19,
  dailyWins: 0,
  dailyReinforce: 0,
  dailyCoord: 0,
  dailyTrained: 0,
  dailyDonate: 0,
  weeklyWins: 5,
  weeklyBuildings: 4,
  weeklyDefense: 0,
  battles: [
    {
      id: 'b_init_1',
      opponent: 'Sok',
      mode: 'هجوم',
      result: 'loss',
      troopsLost: 4200,
      timeLabel: 'قبل ساعة واحدة',
    },
  ],
};

interface OtherGameItem {
  id: string;
  title: string;
  gameType: GameType;
  image?: string;
  badgeColor: string;
  tagline: string;
}

const OTHER_GAMES: OtherGameItem[] = [
  { id: 'ludo_royale', title: 'لودو الملكي', gameType: 'ludo', image: ludoImg, badgeColor: '#F5B82E', tagline: 'العب' },
  { id: 'connect4_duel', title: 'الأربعة في صف', gameType: 'connect4', badgeColor: '#2DD4BF', tagline: '1v1 / بوت' },
  { id: 'domino_pro', title: 'دومينو النخبة', gameType: 'domino', image: dominoImg, badgeColor: '#10B981', tagline: 'العب' },
  { id: 'uno_colors', title: 'كروت الألوان', gameType: 'uno', image: unoImg, badgeColor: '#8B5CF6', tagline: 'العب' },
  { id: 'xo_duel', title: 'راس براس XO', gameType: 'xo', badgeColor: '#EF4444', tagline: '1v1 / بوت' },
  { id: 'baloot_party', title: 'جلسة اللعب', gameType: 'ludo', image: partyImg, badgeColor: '#2DD4BF', tagline: 'العب' },
];

export const ExploreView: React.FC<{
  profile: UserProfile;
  wallet?: WalletData | null;
  blockedIds: Set<string>;
  onOpenUserProfile: (userId: string) => void;
  onOpenConversation: (conversationId: string, partnerName: string) => void;
  onEnterRoom?: (room: VoiceRoom) => void;
}> = ({ profile, wallet = null, blockedIds, onOpenUserProfile, onOpenConversation, onEnterRoom }) => {
  const [section, setSection] = useState<'games' | 'town' | 'moments'>('games');
  const [town, setTown] = useState<TownState>(() => {
    try {
      const saved = localStorage.getItem(`fff_town_${profile.id}`);
      if (saved) return { ...DEFAULT_TOWN_STATE, ...(JSON.parse(saved) as Partial<TownState>) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_TOWN_STATE;
  });

  const [clubs, setClubs] = useState<Club[]>([]);
  const [friends, setFriends] = useState<UserProfile[]>([]);

  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [battlesOpen, setBattlesOpen] = useState(false);
  const [clubsOpen, setClubsOpen] = useState(false);
  const [privateRoomOpen, setPrivateRoomOpen] = useState(false);
  const [privateRoomTitle, setPrivateRoomTitle] = useState('');
  const [privateRoomPin, setPrivateRoomPin] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [activeGame, setActiveGame] = useState<GameType | null>(null);

  const { showToast } = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(`fff_town_${profile.id}`, JSON.stringify(town));
    } catch {
      // ignore
    }
  }, [town, profile.id]);

  // Live Clubs & Profiles
  useEffect(() => {
    const unsubClubs = onSnapshot(
      query(collection(db, 'clubs'), orderBy('totalScore', 'desc'), limit(15)),
      (snap) => {
        setClubs(snap.docs.map((d) => ({ ...(d.data() as Club), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'clubs')
    );

    const unsubUsers = onSnapshot(
      query(
        collection(db, 'profiles'),
        where('isBanned', '==', false),
        orderBy('vipPoints', 'desc'),
        limit(25)
      ),
      (snap) => {
        setFriends(snap.docs.map((d) => d.data() as UserProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
    );

    return () => {
      unsubClubs();
      unsubUsers();
    };
  }, []);

  const visibleFriends = useMemo(
    () => friends.filter((f) => f.id !== profile.id && !blockedIds.has(f.id)).slice(0, 12),
    [friends, profile.id, blockedIds]
  );

  const primaryClub = clubs[0] || null;
  const shieldActive = town.shieldActiveUntilMs > Date.now();

  const handleTrainTroops = () => {
    setTown((prev) => ({
      ...prev,
      troops: prev.troops + 500,
      energy: Math.max(0, prev.energy - 250),
      dailyTrained: Math.min(500, prev.dailyTrained + 500),
    }));
    showToast('تم تدريب +500 جندي بنجاح!', 'success');
  };

  const handleUpgradeWorkshop = () => {
    setTown((prev) => ({
      ...prev,
      workshopLevel: prev.workshopLevel + 1,
      food: Math.max(0, prev.food - 45000),
      wood: Math.max(0, prev.wood - 45000),
      weeklyBuildings: Math.min(5, prev.weeklyBuildings + 1),
    }));
    showToast('تمت ترقية الورشة وتحديث هدف البناء!', 'success');
  };

  const handleToggleShield = () => {
    setTown((prev) => ({
      ...prev,
      shieldActiveUntilMs: Date.now() + 8 * 3600 * 1000,
    }));
    showToast('تم تفعيل درع الحماية لمدة 8 ساعات!', 'success');
  };

  const handleRunBattle = () => {
    const opponents = ['Sok', 'Viper', 'KSA-77', 'Sultan', 'Falcon'];
    const opp = opponents[Math.floor(Math.random() * opponents.length)];
    const won = Math.random() > 0.35;
    const lostTroops = won ? 450 + Math.floor(Math.random() * 400) : 1800 + Math.floor(Math.random() * 1400);
    setTown((prev) => ({
      ...prev,
      troops: Math.max(1200, prev.troops - lostTroops + (won ? 800 : 0)),
      energy: prev.energy + (won ? 1500 : 300),
      dailyWins: won ? Math.min(1, prev.dailyWins + 1) : prev.dailyWins,
      weeklyWins: won ? prev.weeklyWins + 1 : prev.weeklyWins,
      battles: [
        {
          id: `bat_${Date.now()}`,
          opponent: opp,
          mode: 'هجوم',
          result: won ? 'win' : 'loss',
          troopsLost: lostTroops,
          timeLabel: 'الآن',
        },
        ...prev.battles.slice(0, 14),
      ],
    }));
    showToast(won ? `انتصرت على ${opp} وربحت +1,500 طاقة!` : `خسارة أمام ${opp}`, won ? 'success' : 'gold');
  };

  const handleDonateClan = () => {
    setTown((prev) => ({
      ...prev,
      wood: Math.max(0, prev.wood - 15000),
      dailyDonate: 1,
      dailyReinforce: 1,
    }));
    showToast('تم التبرع لصندوق القبيلة وإرسال التعزيزات!', 'success');
  };

  const handleCreatePrivateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = privateRoomTitle.trim() || `غرفة ${profile.displayName} الخاصة`;
    const pin = privateRoomPin.trim() || '1234';
    if (pin.length < 4 || pin.length > 12) {
      showToast('كلمة المرور يجب أن تكون 4 إلى 12 حرفاً.', 'error');
      return;
    }
    setCreatingRoom(true);
    try {
      const id = await createVoiceRoom({
        owner: profile,
        title,
        category: 'ألعاب وتحديات',
        announcement: 'غرفة ألعاب وتحدي خاصة',
        isFeatured: false,
        password: pin,
      });
      const newRoom: VoiceRoom = {
        id,
        title,
        category: 'ألعاب وتحديات',
        coverUrl: '',
        announcement: 'غرفة ألعاب وتحدي خاصة',
        ownerId: profile.id,
        ownerName: profile.displayName,
        isActive: true,
        isFeatured: false,
        isPrivate: true,
        lockedSeats: [],
        memberCount: 0,
      };
      const status = await joinRoom({
        roomId: id,
        profile,
        password: pin,
        isPrivate: true,
        ownerId: profile.id,
      });
      setPrivateRoomOpen(false);
      setPrivateRoomTitle('');
      setPrivateRoomPin('');
      if (status === 'ok' && onEnterRoom) {
        onEnterRoom(newRoom);
        showToast('تم إنشاء الغرفة الخاصة ودخولها!', 'success');
      } else {
        showToast('تم إنشاء الغرفة الخاصة.', 'success');
      }
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setCreatingRoom(false);
    }
  };

  if (section === 'moments') {
    return (
      <MomentsView
        profile={profile}
        blockedIds={blockedIds}
        onOpenUserProfile={onOpenUserProfile}
        onOpenConversation={onOpenConversation}
        onBack={() => setSection('games')}
      />
    );
  }

  const latestBattle = town.battles[0];

  return (
    <div className="min-h-screen bg-[#07070A] pb-28 lg:pb-10">
      {/* Compact Sticky Top Switcher */}
      <header className="sticky top-0 z-30 lux-glass border-b border-white/[0.07] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <Compass className="w-5 h-5 text-[#2DD4BF]" />
            <h1 className="font-display text-base sm:text-lg font-black text-white">استكشاف</h1>
          </div>

          <SegmentedTabs
            value={section}
            onChange={(v) => setSection(v)}
            options={[
              { id: 'games', label: 'الساحة' },
              { id: 'town', label: 'المدينة' },
              { id: 'moments', label: 'لحظاتي' },
            ]}
          />
        </div>
      </header>

      {section === 'games' ? (
        <GamesLobbyView
          embedded
          profile={profile}
          wallet={wallet}
          onEnterRoom={(room) => onEnterRoom?.(room)}
          onOpenExplore={() => setSection('moments')}
          onOpenUserProfile={onOpenUserProfile}
        />
      ) : (
        <main className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {/* 1. Top Town Banner + Gold "ادخل المدينة" CTA (Video 00:00) */}
        <section className="rounded-3xl overflow-hidden bg-[#16161B] border border-white/[0.07]">
          <div className="relative h-48 sm:h-56 w-full overflow-hidden">
            {/* Vibrant Illustrated Town Scene */}
            <div className="absolute inset-0 bg-gradient-to-b from-[#38BDF8] via-[#22C55E]/70 to-[#16161B]" />
            <img
              src={partyImg}
              alt="مدينة FFF تاون"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55 mix-blend-luminosity"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#16161B] via-[#16161B]/35 to-transparent" />

            {/* Stylized Town Illustration Badges */}
            <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-[#F5B82E]/20 border border-[#F5B82E]/50 backdrop-blur-md flex items-center justify-center">
                  <Castle className="w-7 h-7 text-[#FDE68A]" />
                </div>
                <span className="text-xs font-extrabold text-white/90 bg-black/45 px-3 py-1.5 rounded-xl backdrop-blur-md">
                  المستوى {town.level} · FFF
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-3xl sm:text-4xl font-black text-white drop-shadow">
                  FFF تاون
                </h2>
                <p className="text-xs font-bold text-[#D4D4DC]">
                  {town.level} المستوى · FFF
                </p>
              </div>
            </div>
          </div>

          <div className="p-3.5 pt-1">
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              className="w-full min-h-[48px] rounded-2xl lux-gold-gradient text-black font-black text-base shadow-[0_6px_22px_rgba(245,184,46,0.3)] hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
            >
              ادخل المدينة
            </button>
          </div>
        </section>

        {/* 2. Energy & Resource Strip (Video 00:01) */}
        <div className="bg-[#16161B] border border-white/[0.06] rounded-2xl px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setCityModalOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#9A9AA6] hover:text-white cursor-pointer"
          >
            <span>الآن</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-2 font-black text-sm tabular-nums">
            <span className="text-white">FFF</span>
            <span className="text-[#F5B82E] inline-flex items-center gap-1">
              {formatNum(town.energy)}
              <Zap className="w-4 h-4 fill-[#F5B82E]" />
            </span>
          </div>
        </div>

        {/* 3. 2x2 City Stats Bento Grid: Troops, Shield, Resources, Workshop (Video 00:01-00:02) */}
        <section className="grid grid-cols-2 gap-3">
          {/* Troops */}
          <button
            type="button"
            onClick={handleTrainTroops}
            className="bg-[#16161B] border border-white/[0.06] hover:border-[#22C55E]/40 rounded-2xl p-4 text-right space-y-2 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#9A9AA6]">
              <Users className="w-4 h-4 text-[#22C55E]" />
              <span>الجنود في المدينة</span>
            </div>
            <p className="font-display text-2xl font-black text-white tabular-nums">
              {formatNum(town.troops)}
            </p>
            <p className="text-[11px] text-[#2DD4BF] font-bold">اضغط لتدريب +500</p>
          </button>

          {/* Shield */}
          <button
            type="button"
            onClick={handleToggleShield}
            className="bg-[#16161B] border border-white/[0.06] hover:border-[#2DD4BF]/40 rounded-2xl p-4 text-right space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#9A9AA6]">
              {shieldActive ? (
                <ShieldCheck className="w-4 h-4 text-[#2DD4BF]" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-[#9A9AA6]" />
              )}
              <span>الدرع</span>
            </div>
            <p className={`font-display text-xl font-black ${shieldActive ? 'text-[#2DD4BF]' : 'text-[#EF4444]'}`}>
              {shieldActive ? 'الدرع مفعّل' : 'لا يوجد درع'}
            </p>
            <p className="text-[11px] text-[#9A9AA6]">
              {shieldActive ? 'مدينتك محمية لمدة 8 ساعات' : 'يمكن مهاجمة مدينتك'}
            </p>
          </button>

          {/* Resources (المؤن) */}
          <div className="bg-[#16161B] border border-white/[0.06] rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#9A9AA6]">
              <Wheat className="w-4 h-4 text-[#F5B82E]" />
              <span>المؤن</span>
            </div>
            <div className="space-y-1 text-sm font-extrabold text-white tabular-nums">
              <div className="flex items-center justify-between">
                <span>{formatNum(town.food)}</span>
                <span className="text-xs text-[#F5B82E]">قمح</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{formatNum(town.wood)}</span>
                <span className="text-xs text-[#22C55E]">خشب</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{formatNum(town.stone)}</span>
                <span className="text-xs text-[#38BDF8]">حجر</span>
              </div>
            </div>
          </div>

          {/* Workshop (الورشة) */}
          <button
            type="button"
            onClick={handleUpgradeWorkshop}
            className="bg-[#16161B] border border-white/[0.06] hover:border-[#F5B82E]/40 rounded-2xl p-4 text-right space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#9A9AA6]">
              <Hammer className="w-4 h-4 text-[#2DD4BF]" />
              <span>الورشة</span>
            </div>
            <p className="text-xs text-[#9A9AA6]">البناء</p>
            <p className="text-sm font-extrabold text-white">إلى المستوى {town.workshopLevel}</p>
            <p className="text-base font-black text-[#F5B82E] tabular-nums">4 س 56 د</p>
            <p className="text-[11px] text-[#737380]">+10 أخرى · اضغط للترقية</p>
          </button>
        </section>

        {/* 4. Tribe / Club Banner (Video 00:02) */}
        <button
          type="button"
          onClick={() => setClubsOpen(true)}
          className="w-full bg-[#16161B] border border-white/[0.06] hover:border-[#2DD4BF]/40 rounded-2xl p-3.5 flex items-center justify-between text-right cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-black font-black text-xs shrink-0"
              style={{ backgroundColor: primaryClub?.accentHex || '#22C55E' }}
            >
              {primaryClub?.tag || 'FFF'}
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-sm text-white truncate">
                {primaryClub?.name || 'Evil X · صقور FFF'}
              </p>
              <p className="text-xs text-[#9A9AA6] tabular-nums">
                القبائل: {Math.max(17, clubs.length)} · الأعضاء: {primaryClub ? formatNum(primaryClub.memberCount) : '289'}
              </p>
            </div>
          </div>
          <ChevronLeft className="w-5 h-5 text-[#9A9AA6] shrink-0" />
        </button>

        {/* 5. Goals Section (الأهداف اليومية والأسبوعية) (Video 00:03) */}
        <section className="space-y-3 pt-1">
          <h3 className="font-display text-lg font-extrabold text-white">الأهداف</h3>

          {/* Daily Goals */}
          <SurfaceCard className="overflow-hidden divide-y divide-white/[0.05]">
            <div className="px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-extrabold text-white text-sm">يومية</span>
              <span className="text-[#9A9AA6] tabular-nums">تتجدد خلال 20 س 36 د</span>
            </div>

            <GoalRow
              title="انتصر في معركة واحدة"
              progress={`${town.dailyWins}/1`}
              done={town.dailyWins >= 1}
              onClick={handleRunBattle}
            />
            <GoalRow
              title="أرسل تعزيزات مرة واحدة"
              progress={`${town.dailyReinforce}/1`}
              done={town.dailyReinforce >= 1}
              onClick={handleDonateClan}
            />
            <GoalRow
              title="انضم إلى هجوم منسق"
              progress={`${town.dailyCoord}/1`}
              done={town.dailyCoord >= 1}
              onClick={() => {
                setTown((p) => ({ ...p, dailyCoord: 1 }));
                handleRunBattle();
              }}
            />
            <GoalRow
              title="درّب 500 جندي"
              progress={`${town.dailyTrained}/500`}
              done={town.dailyTrained >= 500}
              onClick={handleTrainTroops}
            />
            <GoalRow
              title="تبرع لصندوق القبيلة"
              progress={`${town.dailyDonate}/1`}
              done={town.dailyDonate >= 1}
              onClick={handleDonateClan}
            />
          </SurfaceCard>

          {/* Weekly Goals */}
          <SurfaceCard className="overflow-hidden divide-y divide-white/[0.05]">
            <div className="px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-extrabold text-white text-sm">أسبوعية</span>
              <span className="text-[#9A9AA6] tabular-nums">تتجدد خلال 3 ي 20 س</span>
            </div>

            <GoalRow
              title="انتصر في 5 معارك هذا الأسبوع"
              progress="مكتمل"
              done={true}
              onClick={handleRunBattle}
            />
            <GoalRow
              title="أكمل 5 مبانٍ هذا الأسبوع"
              progress={`${town.weeklyBuildings}/5`}
              done={town.weeklyBuildings >= 5}
              onClick={handleUpgradeWorkshop}
            />
            <GoalRow
              title="اصمد أمام 3 هجمات هذا الأسبوع"
              progress={`${town.weeklyDefense}/3`}
              done={town.weeklyDefense >= 3}
              onClick={() => {
                setTown((p) => ({ ...p, weeklyDefense: Math.min(3, p.weeklyDefense + 1) }));
                showToast('صدّت مدينتك هجوماً بنجاح!', 'success');
              }}
            />
          </SurfaceCard>
        </section>

        {/* 6. Battle Log Card (سجل المعارك) (Video 00:04) */}
        <section className="bg-[#16161B] border border-white/[0.06] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setBattlesOpen(true)}
            className="w-full px-4 py-3.5 border-b border-white/[0.05] flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F5B82E]/20 flex items-center justify-center">
                <Swords className="w-4 h-4 text-[#F5B82E]" />
              </div>
              <span className="font-extrabold text-sm text-white">سجل المعارك</span>
            </div>
            <ChevronLeft className="w-5 h-5 text-[#9A9AA6]" />
          </button>

          {latestBattle && (
            <button
              type="button"
              onClick={() => setBattlesOpen(true)}
              className="w-full px-4 py-3.5 text-right hover:bg-white/[0.02] cursor-pointer space-y-1.5"
            >
              <p className="text-xs text-[#737380]">آخر معركة</p>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/[0.05] flex items-center justify-center shrink-0 mt-0.5">
                  <Flag className="w-4 h-4 text-[#9A9AA6]" />
                </div>
                <div>
                  <p className="font-extrabold text-sm text-white">
                    {latestBattle.result === 'win'
                      ? `انتصار على ${latestBattle.opponent}`
                      : `خسارة أمام ${latestBattle.opponent}`}
                  </p>
                  <p className="text-xs text-[#9A9AA6]">
                    {latestBattle.mode} · {latestBattle.timeLabel}
                  </p>
                  <p className="text-xs text-[#9A9AA6] tabular-nums">
                    الجنود المفقودون: {formatNum(latestBattle.troopsLost)}
                  </p>
                </div>
              </div>
            </button>
          )}
        </section>

        {/* 7. Other Games 3x2 Grid + "+ غرفة خاصة" (Video 00:05) */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-extrabold text-white">ألعاب أخرى</h3>
            <button
              type="button"
              onClick={() => setPrivateRoomOpen(true)}
              className="min-h-[36px] px-3.5 rounded-full bg-[#16161B] border border-white/10 hover:border-[#2DD4BF]/50 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>غرفة خاصة</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {OTHER_GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveGame(g.gameType)}
                className="group relative rounded-2xl overflow-hidden bg-[#16161B] border border-white/[0.07] hover:border-[#F5B82E]/50 aspect-square flex flex-col justify-end text-right cursor-pointer active:scale-[0.97] transition-all"
              >
                {g.image ? (
                  <img
                    src={g.image}
                    alt={g.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div
                    style={{ background: `linear-gradient(135deg, ${g.badgeColor}33, #16161B)` }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <span
                      style={{ color: g.badgeColor }}
                      className="font-display text-2xl sm:text-3xl font-black"
                    >
                      {g.title.slice(0, 3)}
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-transparent" />
                <div className="relative z-10 p-2.5 sm:p-3">
                  <p className="font-extrabold text-xs sm:text-sm text-white truncate">{g.title}</p>
                  <p className="text-[11px] font-bold text-[#9A9AA6]">{g.tagline}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 8. Join Friends Horizontal Strip (انضم للأصدقاء) (Video 00:05-00:06) */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-extrabold text-white">انضم للأصدقاء</h3>
            <button
              type="button"
              onClick={() => setSection('moments')}
              className="text-xs font-bold text-[#2DD4BF] cursor-pointer"
            >
              عرض الكل
            </button>
          </div>

          <div className="flex items-center gap-3.5 overflow-x-auto pb-2">
            {visibleFriends.length === 0 ? (
              <p className="text-xs text-[#9A9AA6]">لا يوجد أصدقاء متصلون حالياً.</p>
            ) : (
              visibleFriends.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onOpenUserProfile(f.id)}
                  className="flex flex-col items-center gap-1.5 w-16 shrink-0 cursor-pointer group"
                >
                  <GoldAvatar url={f.avatarUrl} name={f.displayName} size="md" frameId={f.activeFrameId} />
                  <span className="text-[11px] font-bold text-[#D4D4DC] group-hover:text-[#2DD4BF] truncate max-w-full">
                    {f.displayName}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>
      </main>
      )}

      {/* City / Town Management Modal */}
      <BottomSheetModal
        open={cityModalOpen}
        onClose={() => setCityModalOpen(false)}
        title="إدارة مدينة FFF تاون"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setCityModalOpen(false)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-4">
          <div className="bg-[#1F1F26] border border-[#F5B82E]/30 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <p className="font-display text-lg font-black text-white">المدينة مستوى {town.level}</p>
              <p className="text-xs text-[#9A9AA6] tabular-nums">
                القوات: {formatNum(town.troops)} · الطاقة: {formatNum(town.energy)}
              </p>
            </div>
            <Trophy className="w-8 h-8 text-[#F5B82E]" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleTrainTroops}
              className="min-h-[52px] rounded-2xl bg-[#1F1F26] border border-[#22C55E]/35 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#22C55E]" />
              <span>تدريب +500 جندي</span>
            </button>
            <button
              type="button"
              onClick={handleUpgradeWorkshop}
              className="min-h-[52px] rounded-2xl bg-[#1F1F26] border border-[#F5B82E]/35 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Hammer className="w-4 h-4 text-[#F5B82E]" />
              <span>ترقية الورشة</span>
            </button>
            <button
              type="button"
              onClick={handleToggleShield}
              className="min-h-[52px] rounded-2xl bg-[#1F1F26] border border-[#2DD4BF]/35 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Shield className="w-4 h-4 text-[#2DD4BF]" />
              <span>تفعيل الدرع</span>
            </button>
            <button
              type="button"
              onClick={handleRunBattle}
              className="min-h-[52px] rounded-2xl lux-gold-gradient text-black text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              <span>بدء معركة الآن</span>
            </button>
          </div>
        </div>
      </BottomSheetModal>

      {/* Battle Log Sheet */}
      <BottomSheetModal
        open={battlesOpen}
        onClose={() => setBattlesOpen(false)}
        title="سجل المعارك"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setBattlesOpen(false)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-3">
          <GoldButton size="md" className="w-full" onClick={handleRunBattle}>
            <Swords className="w-4 h-4" />
            <span>شن هجوم جديد الآن</span>
          </GoldButton>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {town.battles.map((b) => (
              <div
                key={b.id}
                className="bg-[#1F1F26] border border-white/[0.06] rounded-2xl p-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className={`font-extrabold text-sm ${b.result === 'win' ? 'text-[#2DD4BF]' : 'text-[#EF4444]'}`}>
                    {b.result === 'win' ? `انتصار على ${b.opponent}` : `خسارة أمام ${b.opponent}`}
                  </p>
                  <p className="text-[#9A9AA6] mt-0.5">
                    {b.mode} · {b.timeLabel}
                  </p>
                </div>
                <span className="text-[#9A9AA6] tabular-nums">
                  خسائر: {formatNum(b.troopsLost)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </BottomSheetModal>

      {/* Create Private Room Sheet */}
      <BottomSheetModal open={privateRoomOpen} onClose={() => setPrivateRoomOpen(false)} title="إنشاء غرفة لعب خاصة">
        <form onSubmit={handleCreatePrivateRoom} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-1">اسم الغرفة الخاصة</label>
            <input
              type="text"
              maxLength={60}
              value={privateRoomTitle}
              onChange={(e) => setPrivateRoomTitle(e.target.value)}
              placeholder={`غرفة ${profile.displayName} الخاصة`}
              className="w-full min-h-[44px] bg-[#1F1F26] border border-white/10 rounded-2xl px-4 text-sm text-white outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-1">كلمة المرور (4-12 حرفاً)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#9A9AA6] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={12}
                value={privateRoomPin}
                onChange={(e) => setPrivateRoomPin(e.target.value)}
                placeholder="1234"
                className="w-full min-h-[44px] bg-[#1F1F26] border border-white/10 rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton variant="neutral" size="lg" onClick={() => setPrivateRoomOpen(false)}>
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg" disabled={creatingRoom}>
              {creatingRoom ? 'جاري الإنشاء...' : 'إنشاء ودخول الغرفة'}
            </GoldButton>
          </div>
        </form>
      </BottomSheetModal>

      <GamesModal gameType={activeGame} profile={profile} onClose={() => setActiveGame(null)} />
      <ClubsModal open={clubsOpen} onClose={() => setClubsOpen(false)} profile={profile} />
    </div>
  );
};

const GoalRow: React.FC<{
  title: string;
  progress: string;
  done: boolean;
  onClick: () => void;
}> = ({ title, progress, done, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] text-right cursor-pointer"
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {done ? (
        <span className="w-5 h-5 rounded-full bg-[#22C55E] text-black flex items-center justify-center shrink-0">
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      ) : (
        <span className="w-5 h-5 rounded-full border-2 border-[#737380] shrink-0" />
      )}
      <span className="text-sm font-semibold text-white truncate">{title}</span>
    </div>
    <span
      className={`text-xs font-extrabold tabular-nums shrink-0 ${
        done ? 'text-[#2DD4BF]' : 'text-[#9A9AA6]'
      }`}
    >
      {progress}
    </span>
  </button>
);
