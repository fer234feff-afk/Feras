import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  AudioLines,
  ChevronLeft,
  Filter,
  Lock,
  Plus,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import acousticBannerImg from '../../assets/images/rooms_acoustic_poetry_banner_1797281551066.jpg';
import diwaniyaBannerImg from '../../assets/images/rooms_diwaniya_challenge_banner_1797281551724.jpg';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import { OperationType, auth, db, handleFirestoreError } from '../../firebase';
import {
  STARTER_ROOM_IDS,
  createVoiceRoom,
  deleteStarterRoomsIfOwned,
  describeRoomJoinError,
  joinRoom,
} from '../../services/firestoreService';
import {
  UserProfile,
  VoiceRoom,
  formatNum,
  formatRoomDisplayTitle,
  formatShortRoomId,
  isAppAdmin,
  roomLevelFor,
  tsMillis,
} from '../../types/app';
import { QuickAdminControlsSheet } from '../admin/QuickAdminControlsSheet';
import { LeaderboardModal } from '../games/TopTopSocialModals';
import {
  BottomSheetModal,
  GoldButton,
  PickerSheet,
  SecondaryButton,
  useToast,
} from '../ui/LuxUI';
import { RoomCard } from './RoomCard';

type MainRoomMode = 'popular' | 'my_rooms';
type MySubTab = 'following' | 'joined' | 'recent';
type PopularSubTab = 'suggested' | 'events';

const ROOM_CATEGORIES = ['الكل', 'Room عام', 'موسيقى وطرب', 'شعر وأدب', 'فعاليات'];

interface RoomBannerSlide {
  id: 'stage' | 'challenges' | 'acoustic';
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  image: string;
  accentHex: string;
}

const BANNER_SLIDES: RoomBannerSlide[] = [
  {
    id: 'stage',
    kicker: 'سهرات مباشرة',
    title: 'حفلات FFF KSA الصوتية',
    subtitle: 'غرف حية ومسابقات أسبوعية مع نخبة المضيفين',
    ctaLabel: 'انضم لأقوى Room',
    image: partyImg,
    accentHex: '#2DD4BF',
  },
  {
    id: 'challenges',
    kicker: 'فعاليات الأسبوع',
    title: 'ديوانيات السوالف والمسابقات المباشرة',
    subtitle: 'فعاليات صوتية وتحديات PK فورية مع جوائز يومية',
    ctaLabel: 'تصفح الفعاليات',
    image: diwaniyaBannerImg,
    accentHex: '#F5B82E',
  },
  {
    id: 'acoustic',
    kicker: 'طرب وشعر',
    title: 'أمسيات العود والشعر الخليجي',
    subtitle: 'مايكات مفتوحة وجودة صوت نقية على مدار الساعة',
    ctaLabel: 'جلسات الطرب',
    image: acousticBannerImg,
    accentHex: '#C084FC',
  },
];

export const RoomsHomeView: React.FC<{
  profile: UserProfile;
  activeRoomId: string | null;
  onEnterRoom: (room: VoiceRoom) => void;
  onOpenUserProfile?: (uid: string) => void;
}> = ({ profile, activeRoomId, onEnterRoom, onOpenUserProfile }) => {
  const [mode, setMode] = useState<MainRoomMode>('popular');
  const [mySubTab, setMySubTab] = useState<MySubTab>('following');
  const [popSubTab, setPopSubTab] = useState<PopularSubTab>('suggested');

  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [rooms, setRooms] = useState<VoiceRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [bannerIndex, setBannerIndex] = useState(0);

  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`fff_recent_rooms_${profile.id}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Room عام');
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFeatured, setNewFeatured] = useState(true);
  const [creating, setCreating] = useState(false);

  const [passwordModalRoom, setPasswordModalRoom] = useState<VoiceRoom | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [quickAdminOpen, setQuickAdminOpen] = useState(false);
  const canManageApp = isAppAdmin(profile, auth.currentUser?.email);
  const [personalCoverFailed, setPersonalCoverFailed] = useState(false);
  const [bannerPaused, setBannerPaused] = useState(false);
  const bannerTouchXRef = useRef<number | null>(null);

  const modeNavRef = useRef<HTMLDivElement | null>(null);
  const myRoomsBtnRef = useRef<HTMLButtonElement | null>(null);
  const popularBtnRef = useRef<HTMLButtonElement | null>(null);
  const [modeIndicator, setModeIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const { showToast } = useToast();

  useEffect(() => {
    if (bannerPaused) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [bannerPaused]);

  useLayoutEffect(() => {
    const syncIndicator = () => {
      const activeBtn = mode === 'my_rooms' ? myRoomsBtnRef.current : popularBtnRef.current;
      if (!activeBtn || !modeNavRef.current) return;
      const nextLeft = activeBtn.offsetLeft;
      const nextWidth = activeBtn.offsetWidth;
      setModeIndicator((prev) =>
        prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth }
      );
    };
    syncIndicator();
    window.addEventListener('resize', syncIndicator);
    return () => window.removeEventListener('resize', syncIndicator);
  }, [mode]);

  useEffect(() => {
    setLoading(true);
    setError(false);
    const q = query(
      collection(db, 'voiceRooms'),
      where('isActive', '==', true),
      orderBy('memberCount', 'desc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rawList = snap.docs.map((d) => ({ ...(d.data() as VoiceRoom), id: d.id }));
        void deleteStarterRoomsIfOwned(rawList, profile.id);
        const list = rawList
          .filter((r) => !STARTER_ROOM_IDS.includes(r.id))
          .sort((a, b) => {
            const memberDiff = (b.memberCount || 0) - (a.memberCount || 0);
            if (memberDiff !== 0) return memberDiff;
            return tsMillis(b.createdAt) - tsMillis(a.createdAt);
          });
        setRooms(list);
        setLoading(false);
      },
      (err) => {
        setError(true);
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'voiceRooms');
      }
    );
    return unsub;
  }, [profile.id, retryTick]);

  const myPersonalRoom = useMemo(
    () => rooms.find((r) => r.ownerId === profile.id) || null,
    [rooms, profile.id]
  );

  const personalCoverUrl = myPersonalRoom?.logoUrl || myPersonalRoom?.coverUrl || profile.avatarUrl;
  useEffect(() => {
    setPersonalCoverFailed(false);
  }, [personalCoverUrl]);

  const filteredRooms = useMemo(() => {
    let list = [...rooms];

    if (mode === 'my_rooms') {
      if (mySubTab === 'joined') {
        list = list.filter((r) => r.ownerId === profile.id || recentIds.includes(r.id));
      } else if (mySubTab === 'recent') {
        const orderMap = new Map(recentIds.map((id, i) => [id, i]));
        list = list
          .filter((r) => orderMap.has(r.id))
          .sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));
      }
    } else {
      list.sort((a, b) => {
        const diff = (b.memberCount || 0) - (a.memberCount || 0);
        if (diff !== 0) return diff;
        if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) return b.isFeatured ? 1 : -1;
        return tsMillis(b.createdAt) - tsMillis(a.createdAt);
      });
      if (popSubTab === 'events') {
        list = list.filter((r) => r.isFeatured || r.category.includes('فعال'));
      }
    }

    if (selectedCategory !== 'الكل') {
      list = list.filter((r) =>
        selectedCategory === 'Room عام'
          ? r.category === 'Room عام' || r.category === 'مجلس عام'
          : r.category === selectedCategory
      );
    }

    const q = searchText.trim().toLowerCase();
    if (q) {
      const idTerm = q.replace(/^id\s*:?\s*/i, '');
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.ownerName.toLowerCase().includes(q) ||
          r.announcement.toLowerCase().includes(q) ||
          (idTerm.length > 0 && formatShortRoomId(r.id).includes(idTerm))
      );
    }

    return list;
  }, [rooms, mode, mySubTab, popSubTab, selectedCategory, searchText, profile.id, recentIds]);

  const quickJoinTarget = useMemo(() => {
    const candidate =
      filteredRooms.find((r) => !r.isPrivate && (r.memberCount || 0) > 0 && r.id !== activeRoomId) ||
      filteredRooms.find((r) => !r.isPrivate && r.id !== activeRoomId) ||
      null;
    return candidate;
  }, [filteredRooms, activeRoomId]);

  const recordRecentRoom = (roomId: string) => {
    setRecentIds((prev) => {
      const next = [roomId, ...prev.filter((id) => id !== roomId)].slice(0, 15);
      try {
        localStorage.setItem(`fff_recent_rooms_${profile.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleOpenRoom = async (room: VoiceRoom, pw?: string) => {
    if (activeRoomId === room.id && !pw) {
      recordRecentRoom(room.id);
      onEnterRoom(room);
      return;
    }
    setJoiningId(room.id);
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
        recordRecentRoom(room.id);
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
      setJoiningId(null);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      showToast('أدخل اسم الغرفة أولاً.', 'error');
      return;
    }
    if (newPassword.trim() && (newPassword.trim().length < 4 || newPassword.trim().length > 12)) {
      showToast('كلمة مرور الغرفة يجب أن تكون بين 4 و 12 حرفاً.', 'error');
      return;
    }
    setCreating(true);
    try {
      const id = await createVoiceRoom({
        owner: profile,
        title: newTitle,
        category: newCategory,
        announcement: newAnnouncement,
        isFeatured: newFeatured,
        password: newPassword.trim() || undefined,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewAnnouncement('');
      setNewPassword('');
      showToast('تم إنشاء الغرفة بنجاح!', 'success');
      const created: VoiceRoom = {
        id,
        title: newTitle.trim(),
        category: newCategory,
        coverUrl: '',
        announcement: newAnnouncement.trim(),
        ownerId: profile.id,
        ownerName: profile.displayName,
        isActive: true,
        isFeatured: newFeatured,
        isPrivate: Boolean(newPassword.trim()),
        lockedSeats: [],
        memberCount: 0,
      };
      await handleOpenRoom(created);
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const hasActiveFilter = selectedCategory !== 'الكل' || searchText.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('الكل');
    setSearchText('');
  };

  const sectionHeading = useMemo(() => {
    if (mode === 'my_rooms') {
      if (mySubTab === 'following') return 'غرفي والمتابعة';
      if (mySubTab === 'joined') return 'غرف انضممت إليها';
      return 'الغرف التي زرتها مؤخراً';
    }
    if (popSubTab === 'events') return 'الفعاليات المباشرة';
    return 'الغرف النشطة الآن';
  }, [mode, mySubTab, popSubTab]);

  const emptyStateCopy = useMemo(() => {
    if (searchText.trim() || selectedCategory !== 'الكل') {
      return {
        title: 'لا توجد غرف مطابقة للبحث أو التصنيف',
        hint: 'جرّب تغيير كلمات البحث أو إعادة ضبط الفلاتر لعرض جميع الغرف.',
      };
    }
    if (mode === 'my_rooms') {
      if (mySubTab === 'joined') {
        return {
          title: 'لم تنضم إلى أي غرفة بعد',
          hint: 'ادخل إلى إحدى الغرف أو أنشئ غرفتك الخاصة لتظهر هنا فوراً.',
        };
      }
      if (mySubTab === 'recent') {
        return {
          title: 'سجل الزيارات الأخيرة فارغ',
          hint: 'أي غرفة صوتية تزورها ستُحفظ هنا للوصول السريع لاحقاً.',
        };
      }
      return {
        title: 'لا توجد غرف نشطة في قائمة المتابعة',
        hint: 'تصفح تبويب «الأكثر» لاكتشاف غرف Room جديدة أو أنشئ غرفتك الآن.',
      };
    }
    if (popSubTab === 'events') {
      return {
        title: 'لا توجد فعاليات مباشرة حالياً',
        hint: 'تابع جدول الفعاليات أو أنشئ فعالية صوتية جديدة.',
      };
    }
    return {
      title: 'لا توجد غرف نشطة حالياً',
      hint: 'أنشئ غرفتك الصوتية الأولى وابدأ البث المباشر.',
    };
  }, [mode, mySubTab, popSubTab, searchText, selectedCategory]);

  const activeSlide = BANNER_SLIDES[bannerIndex] || BANNER_SLIDES[0];

  const handleBannerAction = (slide: RoomBannerSlide) => {
    if (slide.id === 'stage') {
      const hottest = [...rooms].sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0))[0];
      if (hottest) {
        void handleOpenRoom(hottest);
      } else {
        setCreateOpen(true);
      }
      return;
    }
    if (slide.id === 'challenges') {
      setMode('popular');
      setPopSubTab('events');
      setSelectedCategory('الكل');
      return;
    }
    setMode('popular');
    setPopSubTab('suggested');
    setSelectedCategory('موسيقى وطرب');
  };

  const leadRooms = !searchText.trim() && filteredRooms.length > 4 ? filteredRooms.slice(0, 4) : filteredRooms;
  const restRooms = !searchText.trim() && filteredRooms.length > 4 ? filteredRooms.slice(4) : [];

  const renderShowcaseBanner = () => (
    <section
      onMouseEnter={() => setBannerPaused(true)}
      onMouseLeave={() => setBannerPaused(false)}
      onTouchStart={(e) => {
        setBannerPaused(true);
        bannerTouchXRef.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const startX = bannerTouchXRef.current;
        bannerTouchXRef.current = null;
        setBannerPaused(false);
        if (startX === null) return;
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) < 36) return;
        if (dx < 0) {
          setBannerIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
        } else {
          setBannerIndex((prev) => (prev - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length);
        }
      }}
      className="relative rounded-[20px] overflow-hidden border border-black/[0.08] dark:border-white/[0.09] h-[132px] sm:h-[148px] bg-[#101017] select-none"
    >
      {BANNER_SLIDES.map((slide, idx) => (
        <img
          key={slide.id}
          src={slide.image}
          alt={slide.title}
          loading={idx === 0 ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
            bannerIndex === idx ? 'opacity-100 scale-[1.01]' : 'opacity-0 scale-105 pointer-events-none'
          }`}
        />
      ))}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-l from-[#07070A]/94 via-[#07070A]/76 to-[#07070A]/30"
      />

      <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span
              className="text-[11px] font-black tracking-wide block"
              style={{ color: activeSlide.accentHex }}
            >
              {activeSlide.kicker}
            </span>
            <h2 className="font-display text-base sm:text-xl font-black text-white leading-snug text-balance truncate mt-0.5">
              {activeSlide.title}
            </h2>
            <p className="text-xs text-[#C8C8D4] line-clamp-1 mt-0.5">
              {activeSlide.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleBannerAction(activeSlide)}
            className="min-h-[38px] px-3.5 rounded-xl bg-white/14 hover:bg-white/22 backdrop-blur-md border border-white/20 text-xs font-extrabold text-white inline-flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <span>{activeSlide.ctaLabel}</span>
            <ChevronLeft className="w-3.5 h-3.5" style={{ color: activeSlide.accentHex }} />
          </button>

          <div className="flex items-center gap-1" role="tablist" aria-label="شرائح العروض">
            {BANNER_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setBannerIndex(idx)}
                aria-label={s.kicker}
                aria-selected={bannerIndex === idx}
                role="tab"
                className="min-w-[24px] min-h-[28px] flex items-center justify-center cursor-pointer"
              >
                <span
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{
                    width: bannerIndex === idx ? '20px' : '6px',
                    backgroundColor:
                      bannerIndex === idx ? activeSlide.accentHex : 'rgba(255,255,255,0.38)',
                  }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );

  const subTabs =
    mode === 'popular'
      ? ([
          { id: 'suggested', label: 'الكل' },
          { id: 'events', label: 'فعاليات' },
        ] as const)
      : ([
          { id: 'following', label: 'المتابعة' },
          { id: 'joined', label: 'انضممت' },
          { id: 'recent', label: 'مؤخراً' },
        ] as const);

  return (
    <div className="min-h-screen bg-[#F5F3EE] dark:bg-[#07070A] pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12">
      {/* 1. Compact Single-Row Sticky Header (<= 56px, well under 15% mobile cap) */}
      <header className="sticky top-0 z-30 lux-glass border-b border-black/[0.07] dark:border-white/[0.08] pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-4 h-[56px] flex items-center justify-between gap-3">
          <div ref={modeNavRef} className="relative flex items-center gap-6 h-full">
            <button
              ref={popularBtnRef}
              type="button"
              onClick={() => setMode('popular')}
              className={`min-h-[44px] px-1 font-display transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                mode === 'popular'
                  ? 'text-[21px] font-black text-[#15161D] dark:text-white'
                  : 'text-[17px] font-bold text-[#6E7282] hover:text-[#15161D] dark:text-[#7C7C8A] dark:hover:text-white/80'
              }`}
            >
              الأكثر
            </button>
            <button
              ref={myRoomsBtnRef}
              type="button"
              onClick={() => setMode('my_rooms')}
              className={`min-h-[44px] px-1 font-display transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                mode === 'my_rooms'
                  ? 'text-[21px] font-black text-[#15161D] dark:text-white'
                  : 'text-[17px] font-bold text-[#6E7282] hover:text-[#15161D] dark:text-[#7C7C8A] dark:hover:text-white/80'
              }`}
            >
              غرفي
            </button>
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[3px] rounded-full bg-gradient-to-r from-[#0D9488] to-[#14B8A6] dark:from-[#2DD4BF] dark:to-[#5EEAD4] shadow-[0_0_10px_rgba(45,212,191,0.4)] transition-all duration-300 ease-out pointer-events-none"
              style={{
                width: `${modeIndicator.width}px`,
                transform: `translateX(${modeIndicator.left}px)`,
              }}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canManageApp && (
              <button
                type="button"
                onClick={() => setQuickAdminOpen(true)}
                aria-label="أدوات الإدارة السريعة"
                title="أدوات الإدارة السريعة"
                className="w-[44px] h-[44px] rounded-2xl border border-[#B47709]/30 bg-[#F5B82E]/12 text-[#92580A] hover:bg-[#F5B82E]/20 dark:border-amber-400/35 dark:bg-amber-400/14 dark:text-amber-300 dark:hover:bg-amber-400/22 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-[19px] h-[19px]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="بحث عن غرفة"
              className={`w-[44px] h-[44px] rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                searchOpen
                  ? 'bg-[#0D9488]/12 border-[#0D9488]/40 text-[#0F766E] dark:bg-[#2DD4BF]/16 dark:border-[#2DD4BF]/45 dark:text-[#2DD4BF]'
                  : 'bg-black/[0.04] border-black/[0.08] text-[#2D303A] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:border-white/[0.11] dark:text-white/90 dark:hover:bg-white/[0.1]'
              }`}
            >
              <Search className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="إنشاء غرفة"
              className="min-h-[44px] px-3.5 rounded-2xl bg-[#0D9488]/12 border border-[#0D9488]/35 text-[#0F766E] hover:bg-[#0D9488]/18 dark:bg-[#2DD4BF]/16 dark:border-[#2DD4BF]/45 dark:text-[#2DD4BF] dark:hover:bg-[#2DD4BF]/24 inline-flex items-center gap-1.5 text-xs font-extrabold active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">غرفة جديدة</span>
            </button>
          </div>
        </div>

        {/* Collapsible Animated Search Bar */}
        <div
          className={`grid transition-all duration-300 ease-out ${
            searchOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <div className="max-w-6xl mx-auto px-4 pt-1 pb-3 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#7C8090] dark:text-[#8E8E9B] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ابحث باسم الغرفة أو رقم الـ ID أو المضيف..."
                  className="w-full h-[46px] bg-white dark:bg-[#14141B] border border-black/[0.09] dark:border-white/[0.1] focus:border-[#0D9488]/60 dark:focus:border-[#2DD4BF]/70 rounded-2xl pr-11 pl-12 text-sm text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-[#7C7C8A] outline-none transition-all"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label="مسح البحث"
                    className="absolute left-0.5 top-1/2 -translate-y-1/2 w-[44px] h-[44px] rounded-full text-[#5C6070] hover:text-[#15161D] dark:text-[#9A9AA6] dark:hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-black/[0.06] dark:bg-white/[0.08] flex items-center justify-center">
                      <X className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between px-1 text-[11px] font-bold text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
                <span>{formatNum(filteredRooms.length)} غرفة</span>
                {searchText.trim() && (
                  <span className="text-[#0F766E] dark:text-[#2DD4BF]">نتائج البحث الفوري</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-3.5 space-y-4">
        {/* 2. Single Lightweight Filter & Category Strip (Scrolls naturally, zero sticky crowding) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-[#14141B] border border-black/[0.07] dark:border-white/[0.08] shrink-0">
            {subTabs.map((item) => {
              const active = mode === 'popular' ? popSubTab === item.id : mySubTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (mode === 'popular') {
                      setPopSubTab(item.id as PopularSubTab);
                    } else {
                      setMySubTab(item.id as MySubTab);
                    }
                  }}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#15161D] shadow-sm dark:bg-[#23232E] dark:text-white'
                      : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8E8E9B] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setCategoryPickerOpen(true)}
            className={`min-h-[44px] px-3.5 rounded-2xl border inline-flex items-center gap-1.5 text-xs font-extrabold shrink-0 whitespace-nowrap active:scale-[0.98] transition-colors cursor-pointer ${
              selectedCategory !== 'الكل'
                ? 'bg-[#0D9488]/10 border-[#0D9488]/40 text-[#0F766E] dark:bg-[#2DD4BF]/14 dark:border-[#2DD4BF]/50 dark:text-[#2DD4BF]'
                : 'bg-white border-black/[0.08] text-[#2D303A] hover:border-black/20 dark:bg-[#14141B] dark:border-white/[0.08] dark:text-white/90 dark:hover:border-white/20'
            }`}
          >
            <Filter className="w-3.5 h-3.5 shrink-0" />
            <span>{selectedCategory === 'الكل' ? 'التصنيف' : selectedCategory}</span>
          </button>

          <button
            type="button"
            onClick={() => setLeaderboardOpen(true)}
            aria-label="المتصدرين"
            className="min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#14141B] border border-[#B47709]/25 hover:border-[#B47709]/45 text-[#92580A] dark:border-[#F5B82E]/25 dark:hover:border-[#F5B82E]/50 dark:text-[#F5B82E] inline-flex items-center gap-1.5 text-xs font-extrabold shrink-0 whitespace-nowrap active:scale-[0.98] transition-colors cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>المتصدرين</span>
          </button>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-3 rounded-2xl bg-black/[0.045] border border-black/[0.09] hover:bg-black/[0.08] text-[#2D303A] dark:bg-white/[0.06] dark:border-white/[0.12] dark:hover:bg-white/[0.1] dark:text-[#E4E4EC] inline-flex items-center gap-1.5 text-xs font-bold shrink-0 whitespace-nowrap active:scale-[0.98] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
              <span>مسح</span>
            </button>
          )}
        </div>

        {/* 3. Personal Room Quick Broadcast Card (Compact & Immediate) */}
        {myPersonalRoom && (
          <button
            type="button"
            onClick={() => void handleOpenRoom(myPersonalRoom)}
            className="relative overflow-hidden w-full bg-gradient-to-l from-[#10262A] via-[#131821] to-[#111218] border border-[#2DD4BF]/35 hover:border-[#2DD4BF]/65 rounded-[20px] px-3.5 py-3 flex items-center justify-between gap-3 text-right active:scale-[0.985] transition-all cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="relative w-12 h-12 rounded-2xl overflow-hidden bg-[#1D1D28] border border-[#2DD4BF]/40 flex items-center justify-center shrink-0">
                {personalCoverUrl && !personalCoverFailed ? (
                  <img
                    src={personalCoverUrl}
                    alt={myPersonalRoom.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setPersonalCoverFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <AudioLines className="w-5 h-5 text-[#2DD4BF]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-sm text-white truncate">
                  {formatRoomDisplayTitle(myPersonalRoom.title)}
                </p>
                <p className="text-xs text-[#9AB8B4] mt-0.5 truncate tabular-nums">
                  <span className="text-[#2DD4BF] font-bold">غرفتك الشخصية</span>
                  <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                  <span>ID {formatShortRoomId(myPersonalRoom.id)}</span>
                  <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                  <span>{formatNum(myPersonalRoom.memberCount || 0)} متواجد</span>
                </p>
              </div>
            </div>

            <span className="min-h-[40px] px-3.5 rounded-xl lux-teal-gradient text-black text-xs font-black inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <span>ابدأ البث</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* 4. Active Rooms Section IMMEDIATELY Visible Above the Fold */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-extrabold text-[#15161D] dark:text-white truncate">
                {sectionHeading}
              </h2>
              <span className="text-xs font-bold text-[#5C6070] dark:text-[#8E8E9B] tabular-nums shrink-0">
                {formatNum(filteredRooms.length)}
              </span>
            </div>

            {quickJoinTarget ? (
              <button
                type="button"
                disabled={joiningId !== null}
                onClick={() => void handleOpenRoom(quickJoinTarget)}
                className="min-h-[36px] px-3 rounded-xl bg-[#0D9488]/10 border border-[#0D9488]/30 text-[#0F766E] hover:bg-[#0D9488]/16 dark:bg-[#2DD4BF]/12 dark:border-[#2DD4BF]/35 dark:text-[#2DD4BF] dark:hover:bg-[#2DD4BF]/20 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>دخول سريع</span>
              </button>
            ) : !loading && !error ? (
              <span className="text-[11px] font-bold text-[#6B7080] dark:text-[#7C7C8A] shrink-0">
                {mode === 'popular' ? 'مرتبة حسب التفاعل' : 'تحديث مباشر'}
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="w-full rounded-[20px] p-3.5 lux-surface flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-[58px] h-[58px] rounded-2xl fff-skeleton shrink-0" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-4 w-2/5 rounded-lg fff-skeleton" />
                      <div className="h-3 w-3/4 rounded-lg fff-skeleton" />
                      <div className="h-3 w-1/2 rounded-lg fff-skeleton" />
                    </div>
                  </div>
                  <div className="w-14 h-8 rounded-xl fff-skeleton shrink-0" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-12 px-6 text-center lux-surface rounded-[20px] space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#E5484D]/12 text-[#C82832] dark:text-[#FB7185] mx-auto flex items-center justify-center">
                <WifiOff className="w-7 h-7" />
              </div>
              <div>
                <p className="font-extrabold text-sm text-[#15161D] dark:text-white">تعذّر تحميل الغرف الصوتية</p>
                <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] mt-1">
                  تحقق من اتصالك بالإنترنت ثم حاول مرة أخرى.
                </p>
              </div>
              <SecondaryButton
                variant="teal"
                size="md"
                onClick={() => setRetryTick((t) => t + 1)}
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة المحاولة</span>
              </SecondaryButton>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="space-y-4">
              <div className="py-12 px-6 text-center lux-surface rounded-[20px] fff-tab-enter">
                <div className="w-14 h-14 rounded-2xl bg-[#0D9488]/10 text-[#0D9488] dark:bg-[#2DD4BF]/12 dark:text-[#2DD4BF] mx-auto mb-3 flex items-center justify-center">
                  <AudioLines className="w-7 h-7" />
                </div>
                <p className="font-extrabold text-base text-[#15161D] dark:text-white">{emptyStateCopy.title}</p>
                <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] mt-1.5 mb-5 max-w-xs mx-auto leading-relaxed">
                  {emptyStateCopy.hint}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilter && (
                    <SecondaryButton variant="neutral" size="md" onClick={resetFilters}>
                      <RotateCcw className="w-4 h-4" />
                      <span>إعادة ضبط</span>
                    </SecondaryButton>
                  )}
                  <GoldButton size="md" onClick={() => setCreateOpen(true)}>
                    <Plus className="w-4 h-4" />
                    <span>إنشاء غرفة جديدة</span>
                  </GoldButton>
                </div>
              </div>
              {renderShowcaseBanner()}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {leadRooms.map((room, idx) => (
                  <div
                    key={room.id}
                    className="fff-stagger"
                    style={{ animationDelay: `${Math.min(idx * 18, 90)}ms` }}
                  >
                    <RoomCard
                      room={room}
                      levelNum={roomLevelFor(room.roomXp, room.memberCount)}
                      isCurrent={activeRoomId === room.id}
                      disabled={joiningId === room.id}
                      onClick={() => void handleOpenRoom(room)}
                    />
                  </div>
                ))}
              </div>

              {!searchText.trim() && renderShowcaseBanner()}

              {restRooms.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {restRooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      levelNum={roomLevelFor(room.roomXp, room.memberCount)}
                      isCurrent={activeRoomId === room.id}
                      disabled={joiningId === room.id}
                      onClick={() => void handleOpenRoom(room)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <PickerSheet
        open={categoryPickerOpen}
        onClose={() => setCategoryPickerOpen(false)}
        title="التصنيفات"
        subtitle="اختر تصنيف الغرف الصوتية"
        options={ROOM_CATEGORIES}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />

      {/* 8. Create Room Modal with Live Simple Preview */}
      <BottomSheetModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء غرفة صوتية جديدة"
        subtitle="جهّز غرفتك وادعُ الأصدقاء للبث المباشر"
      >
        <form onSubmit={handleCreateRoom} className="space-y-4">
          {/* Simple Live Preview Card */}
          <div className="rounded-2xl bg-[#14141B] border border-[#2DD4BF]/25 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/30 flex items-center justify-center shrink-0 text-[#2DD4BF]">
                <AudioLines className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white truncate">
                  {newTitle.trim() || 'اسم غرفتك سيظهر هنا'}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#2DD4BF] mt-0.5">
                  <span>{newCategory}</span>
                  {newPassword.trim() && (
                    <>
                      <span className="text-white/25">·</span>
                      <span className="inline-flex items-center gap-1 text-[#F5B82E]">
                        <Lock className="w-3 h-3" />
                        <span>مقفلة</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-[#8E8E9B] shrink-0">معاينة</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-1.5">اسم الغرفة</label>
            <input
              type="text"
              maxLength={60}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="مثال: رويال الرياض"
              className="w-full min-h-[48px] bg-[#16161D] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white placeholder:text-[#6E6E7C] outline-none transition-colors"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-2">التصنيف</label>
            <div className="flex flex-wrap gap-2">
              {ROOM_CATEGORIES.filter((c) => c !== 'الكل').map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`min-h-[44px] px-4 rounded-2xl text-xs font-extrabold transition-all active:scale-[0.98] cursor-pointer ${
                    newCategory === cat
                      ? 'bg-[#2DD4BF] text-black shadow-[0_4px_14px_rgba(45,212,191,0.25)]'
                      : 'bg-[#16161D] border border-white/[0.08] text-[#9A9AA6] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-1.5">وصف الغرفة</label>
            <textarea
              maxLength={300}
              rows={2}
              value={newAnnouncement}
              onChange={(e) => setNewAnnouncement(e.target.value)}
              placeholder="مرحباً بالجميع..."
              className="w-full bg-[#16161D] border border-white/10 focus:border-[#2DD4BF] rounded-2xl p-3.5 text-sm text-white placeholder:text-[#6E6E7C] outline-none resize-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-1.5">
              كلمة مرور الغرفة (اختياري — 4 إلى 12 حرفاً)
            </label>
            <input
              type="password"
              maxLength={12}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="اتركه فارغاً لغرفة عامة"
              className="w-full min-h-[48px] bg-[#16161D] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white placeholder:text-[#6E6E7C] outline-none transition-colors"
            />
          </div>

          <label className="min-h-[48px] flex items-center justify-between bg-[#16161D] border border-white/[0.08] rounded-2xl px-4 py-3 cursor-pointer">
            <span className="text-sm font-bold text-white">إبراز في تبويب «الأكثر»</span>
            <input
              type="checkbox"
              checked={newFeatured}
              onChange={(e) => setNewFeatured(e.target.checked)}
              className="w-5 h-5 accent-[#2DD4BF]"
            />
          </label>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <SecondaryButton variant="neutral" className="min-h-[48px]" onClick={() => setCreateOpen(false)}>
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg" disabled={creating} className="col-span-2 min-h-[48px]">
              {creating ? 'جاري الإنشاء...' : 'إنشاء ودخول الغرفة'}
            </GoldButton>
          </div>
        </form>
      </BottomSheetModal>

      {/* Private Room Password Modal */}
      <BottomSheetModal
        open={Boolean(passwordModalRoom)}
        onClose={() => {
          setPasswordModalRoom(null);
          setPasswordInput('');
        }}
        title="غرفة مقفلة بكلمة مرور"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <SecondaryButton
              variant="neutral"
              className="min-h-[48px]"
              onClick={() => {
                setPasswordModalRoom(null);
                setPasswordInput('');
              }}
            >
              إلغاء
            </SecondaryButton>
            <GoldButton
              className="min-h-[48px]"
              disabled={!passwordInput.trim() || joiningId !== null}
              onClick={() => {
                if (passwordModalRoom) void handleOpenRoom(passwordModalRoom, passwordInput);
              }}
            >
              {joiningId ? 'جاري التحقق...' : 'دخول الغرفة'}
            </GoldButton>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#16161D] border border-white/[0.08] p-3.5 flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#F5B82E]/15 text-[#F5B82E] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </span>
            <p className="text-sm text-[#A1A1AE]">
              أدخل كلمة مرور غرفة <strong className="text-white">{passwordModalRoom?.title}</strong>
            </p>
          </div>
          <input
            type="password"
            maxLength={12}
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="أدخل كلمة المرور..."
            className="w-full min-h-[48px] bg-[#16161D] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white placeholder:text-[#6E6E7C] outline-none transition-colors"
          />
        </div>
      </BottomSheetModal>

      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        onSelectUser={onOpenUserProfile}
        onSelectRoom={(r) => void handleOpenRoom(r)}
      />

      {canManageApp && (
        <QuickAdminControlsSheet
          open={quickAdminOpen}
          onClose={() => setQuickAdminOpen(false)}
          actor={profile}
          initialMode="rooms"
        />
      )}
    </div>
  );
};
