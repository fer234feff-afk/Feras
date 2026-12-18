import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  AudioLines,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Globe,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import acousticBannerImg from '../../assets/images/rooms_acoustic_poetry_banner_1797281551066.jpg';
import diwaniyaBannerImg from '../../assets/images/rooms_diwaniya_challenge_banner_1797281551724.jpg';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import { OperationType, db, handleFirestoreError } from '../../firebase';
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
  roomLevelFor,
  tsMillis,
} from '../../types/app';
import { LeaderboardModal } from '../games/TopTopSocialModals';
import {
  BottomSheetModal,
  GoldButton,
  PickerSheet,
  SecondaryButton,
  SegmentedTabs,
  useToast,
} from '../ui/LuxUI';
import { RoomCard } from './RoomCard';

type MainRoomMode = 'my_rooms' | 'popular';
type MySubTab = 'following' | 'joined' | 'recent';
type PopularSubTab = 'suggested' | 'games' | 'events';

const ROOM_CATEGORIES = ['الكل', 'Room عام', 'موسيقى وطرب', 'ألعاب وتحديات', 'شعر وأدب', 'فعاليات'];
const COUNTRY_FILTERS = ['كل الدول', 'السعودية 🇸🇦', 'الإمارات 🇦🇪', 'الكويت 🇰🇼', 'قطر 🇶🇦', 'مصر 🇪🇬'];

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
    title: 'حين تصبح الكلمة دنيا · حفلات FFF KSA',
    subtitle: 'غرف Room صوتية حية ومسابقات أسبوعية مع نخبة المضيفين',
    ctaLabel: 'انضم لأقوى Room',
    image: partyImg,
    accentHex: '#2DD4BF',
  },
  {
    id: 'challenges',
    kicker: 'تحديات الأسبوع',
    title: 'ديوانيات اللعب والتحدي المباشر',
    subtitle: 'طاولات لودو وأونو وتحديات فورية مع جوائز يومية',
    ctaLabel: 'تصفح غرف الألعاب',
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
  const [mode, setMode] = useState<MainRoomMode>('my_rooms');
  const [mySubTab, setMySubTab] = useState<MySubTab>('following');
  const [popSubTab, setPopSubTab] = useState<PopularSubTab>('suggested');

  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [selectedCountry, setSelectedCountry] = useState('كل الدول');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);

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
      setModeIndicator({
        left: activeBtn.offsetLeft,
        width: activeBtn.offsetWidth,
      });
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
          .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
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
      list.sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
      if (popSubTab === 'games') {
        const gameFiltered = list.filter((r) => r.category.includes('ألعاب'));
        if (gameFiltered.length > 0) list = gameFiltered;
      } else if (popSubTab === 'events') {
        const eventFiltered = list.filter((r) => r.isFeatured || r.category.includes('فعال'));
        if (eventFiltered.length > 0) list = eventFiltered;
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

  const hasActiveFilter =
    selectedCategory !== 'الكل' ||
    (mode === 'popular' && selectedCountry !== 'كل الدول') ||
    searchText.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('الكل');
    setSelectedCountry('كل الدول');
    setSearchText('');
  };

  const sectionHeading = useMemo(() => {
    if (mode === 'my_rooms') {
      if (mySubTab === 'following') return 'غرف أتابعها';
      if (mySubTab === 'joined') return 'غرف انضممت إليها';
      return 'الغرف التي زرتها مؤخراً';
    }
    if (popSubTab === 'games') return 'غرف الألعاب والتحديات';
    if (popSubTab === 'events') return 'الفعاليات المباشرة';
    return 'الغرف المقترحة';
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
    if (popSubTab === 'games') {
      return {
        title: 'لا توجد غرف ألعاب مفتوحة الآن',
        hint: 'كن أول من يفتح غرفة ألعاب وتحديات وادعُ أصدقاءك.',
      };
    }
    if (popSubTab === 'events') {
      return {
        title: 'لا توجد فعاليات مباشرة حالياً',
        hint: 'تابع جدول الفعاليات أو أنشئ فعالية صوتية جديدة.',
      };
    }
    return {
      title: 'لا توجد غرف مقترحة حالياً',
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
      setPopSubTab('games');
      setSelectedCategory('الكل');
      return;
    }
    setMode('popular');
    setPopSubTab('suggested');
    setSelectedCategory('موسيقى وطرب');
  };

  return (
    <div className="min-h-screen bg-[#07070A] pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12">
      {/* 1. Sticky Glass Header: Mode Switcher with Sliding Indicator + 44px Glass Actions */}
      <header className="sticky top-0 z-30 bg-[#07070A]/85 backdrop-blur-xl border-b border-white/[0.08] pt-[env(safe-area-inset-top)] shadow-[0_8px_28px_rgba(0,0,0,0.35)]">
        <div className="max-w-6xl mx-auto px-4 h-[58px] flex items-center justify-between gap-3">
          <div ref={modeNavRef} className="relative flex items-center gap-6 h-full">
            <button
              ref={myRoomsBtnRef}
              type="button"
              onClick={() => setMode('my_rooms')}
              className={`min-h-[44px] px-1 font-display transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                mode === 'my_rooms'
                  ? 'text-[22px] font-black text-white'
                  : 'text-[18px] font-bold text-[#7C7C8A] hover:text-white/80'
              }`}
            >
              غرفي
            </button>
            <button
              ref={popularBtnRef}
              type="button"
              onClick={() => setMode('popular')}
              className={`min-h-[44px] px-1 font-display transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                mode === 'popular'
                  ? 'text-[22px] font-black text-white'
                  : 'text-[18px] font-bold text-[#7C7C8A] hover:text-white/80'
              }`}
            >
              الأكثر
            </button>
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[3px] rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4] shadow-[0_0_12px_rgba(45,212,191,0.55)] transition-all duration-300 ease-out pointer-events-none"
              style={{
                width: `${modeIndicator.width}px`,
                transform: `translateX(${modeIndicator.left}px)`,
              }}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('popular');
                setPopSubTab('events');
              }}
              aria-label="الفعاليات المباشرة"
              className={`w-[44px] h-[44px] rounded-2xl backdrop-blur-md border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                mode === 'popular' && popSubTab === 'events'
                  ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                  : 'bg-white/[0.06] border-white/[0.1] text-white/90 hover:bg-white/[0.1]'
              }`}
            >
              <Calendar className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="بحث عن غرفة"
              className={`w-[44px] h-[44px] rounded-2xl backdrop-blur-md border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                searchOpen
                  ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                  : 'bg-white/[0.06] border-white/[0.1] text-white/90 hover:bg-white/[0.1]'
              }`}
            >
              <Search className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="إضافة غرفة"
              className="w-[44px] h-[44px] rounded-2xl bg-[#2DD4BF]/18 backdrop-blur-md border border-[#2DD4BF]/40 text-[#2DD4BF] hover:bg-[#2DD4BF]/25 flex items-center justify-center shadow-[0_4px_16px_rgba(45,212,191,0.16)] active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2. Collapsible Animated Search Bar + Clear Button + Room Counter */}
        <div
          className={`grid transition-all duration-300 ease-out ${
            searchOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <div className="max-w-6xl mx-auto px-4 pt-1 pb-3 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8E9B] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ابحث باسم الغرفة أو رقم الـ ID أو المضيف..."
                  className="w-full h-[46px] bg-[#14141B] border border-white/[0.1] focus:border-[#2DD4BF]/70 focus:shadow-[0_0_0_3px_rgba(45,212,191,0.12)] rounded-2xl pr-11 pl-12 text-sm text-white placeholder:text-[#7C7C8A] outline-none transition-all"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label="مسح البحث"
                    className="absolute left-0.5 top-1/2 -translate-y-1/2 w-[44px] h-[44px] rounded-full text-[#9A9AA6] hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-white/[0.08] flex items-center justify-center">
                      <X className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between px-1 text-[11px] font-bold text-[#8E8E9B] tabular-nums">
                <span>{formatNum(filteredRooms.length)} غرفة</span>
                {searchText.trim() && (
                  <span className="text-[#2DD4BF]">نتائج البحث الفوري</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Filter Controls Strip */}
        <div className="max-w-6xl mx-auto px-4 pb-2.5 pt-1 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setLeaderboardOpen(true)}
            aria-label="المتصدرين"
            className="min-h-[44px] px-3.5 rounded-2xl bg-[#16161E] border border-[#F5B82E]/25 hover:border-[#F5B82E]/50 text-[#F5B82E] inline-flex items-center gap-1.5 text-xs font-extrabold shrink-0 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            <span>المتصدرين</span>
          </button>

          <button
            type="button"
            onClick={() => setCategoryPickerOpen(true)}
            className={`min-h-[44px] px-4 rounded-2xl border inline-flex items-center gap-2 text-xs font-extrabold shrink-0 active:scale-[0.98] transition-all cursor-pointer ${
              selectedCategory !== 'الكل'
                ? 'bg-[#2DD4BF]/14 border-[#2DD4BF]/50 text-[#2DD4BF]'
                : 'bg-[#16161E] border-white/[0.08] text-white/90 hover:border-white/20'
            }`}
          >
            {selectedCategory !== 'الكل' && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF]" aria-hidden="true" />
            )}
            <span>{selectedCategory === 'الكل' ? 'التصنيفات' : selectedCategory}</span>
          </button>

          {mode === 'popular' && (
            <button
              type="button"
              onClick={() => setCountryPickerOpen(true)}
              className={`min-h-[44px] px-4 rounded-2xl border inline-flex items-center gap-2 text-xs font-extrabold shrink-0 active:scale-[0.98] transition-all cursor-pointer ${
                selectedCountry !== 'كل الدول'
                  ? 'bg-[#2DD4BF]/14 border-[#2DD4BF]/50 text-[#2DD4BF]'
                  : 'bg-[#16161E] border-white/[0.08] text-white/90 hover:border-white/20'
              }`}
            >
              {selectedCountry !== 'كل الدول' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF]" aria-hidden="true" />
              )}
              <Globe className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>{selectedCountry}</span>
            </button>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white/[0.06] border border-white/[0.12] hover:bg-white/[0.1] text-[#E4E4EC] inline-flex items-center gap-1.5 text-xs font-bold shrink-0 active:scale-[0.98] transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>إعادة ضبط</span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-4 space-y-4">
        {/* 4. Interactive Real-Image Hero Banner */}
        {!searchText.trim() && (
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
            className="relative rounded-[24px] overflow-hidden border border-white/[0.1] h-[176px] sm:h-[212px] bg-[#101017] shadow-[0_14px_34px_rgba(0,0,0,0.45)] select-none"
          >
            {/* Crossfading Real Slide Images */}
            {BANNER_SLIDES.map((slide, idx) => (
              <img
                key={slide.id}
                src={slide.image}
                alt={slide.title}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                  bannerIndex === idx ? 'opacity-100 scale-[1.01]' : 'opacity-0 scale-105 pointer-events-none'
                }`}
              />
            ))}

            {/* Measured Contrast Scrim */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-l from-[#07070A]/95 via-[#07070A]/72 to-[#07070A]/25"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#07070A]/80 via-transparent to-black/25"
            />

            {/* Foreground Interactive Content */}
            <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] sm:text-xs font-black tracking-wide"
                  style={{ color: activeSlide.accentHex }}
                >
                  {activeSlide.kicker}
                </span>

                {/* Desktop/Mobile Prev-Next Arrows */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setBannerIndex((prev) => (prev - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length)
                    }
                    aria-label="الشريحة السابقة"
                    className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 border border-white/15 text-white/90 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerIndex((prev) => (prev + 1) % BANNER_SLIDES.length)}
                    aria-label="الشريحة التالية"
                    className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 border border-white/15 text-white/90 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="max-w-xl">
                <h2 className="font-display text-lg sm:text-2xl font-black text-white leading-snug text-balance">
                  {activeSlide.title}
                </h2>
                <p className="text-xs sm:text-[13px] text-[#C8C8D4] mt-1 line-clamp-1">
                  {activeSlide.subtitle}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleBannerAction(activeSlide)}
                  className="min-h-[40px] px-4 rounded-xl bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/20 text-xs font-extrabold text-white inline-flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>{activeSlide.ctaLabel}</span>
                  <ChevronLeft className="w-3.5 h-3.5" style={{ color: activeSlide.accentHex }} />
                </button>

                <div className="flex items-center gap-1" role="tablist" aria-label="شرائح البانر">
                  {BANNER_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setBannerIndex(idx)}
                      aria-label={s.kicker}
                      aria-selected={bannerIndex === idx}
                      role="tab"
                      className="min-w-[26px] min-h-[28px] flex items-center justify-center cursor-pointer"
                    >
                      <span
                        className="h-1.5 rounded-full transition-all duration-300"
                        style={{
                          width: bannerIndex === idx ? '22px' : '6px',
                          backgroundColor:
                            bannerIndex === idx ? activeSlide.accentHex : 'rgba(255,255,255,0.35)',
                        }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Sub-Tabs Row */}
        <div className="overflow-x-auto pb-0.5">
          {mode === 'my_rooms' ? (
            <SegmentedTabs
              accent="surface"
              value={mySubTab}
              onChange={setMySubTab}
              options={[
                { id: 'following', label: 'أتابع' },
                { id: 'joined', label: 'انضممت' },
                { id: 'recent', label: 'مؤخراً' },
              ]}
            />
          ) : (
            <SegmentedTabs
              accent="surface"
              value={popSubTab}
              onChange={setPopSubTab}
              options={[
                { id: 'suggested', label: 'مقترحة' },
                { id: 'games', label: 'ألعاب' },
                { id: 'events', label: 'فعاليات' },
              ]}
            />
          )}
        </div>

        {/* 5. Personal Room Broadcast Card */}
        {myPersonalRoom && (
          <button
            type="button"
            onClick={() => void handleOpenRoom(myPersonalRoom)}
            className="relative overflow-hidden w-full bg-gradient-to-l from-[#10262A] via-[#131821] to-[#111218] border border-[#2DD4BF]/35 hover:border-[#2DD4BF]/65 rounded-[20px] p-3.5 flex items-center justify-between gap-3 text-right shadow-[0_12px_28px_rgba(45,212,191,0.1)] active:scale-[0.985] transition-all cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-[#2DD4BF]/50 to-transparent"
            />
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-[#1D1D28] border border-[#2DD4BF]/40 flex items-center justify-center shrink-0">
                {personalCoverUrl && !personalCoverFailed ? (
                  <img
                    src={personalCoverUrl}
                    alt={myPersonalRoom.title}
                    referrerPolicy="no-referrer"
                    onError={() => setPersonalCoverFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <AudioLines className="w-6 h-6 text-[#2DD4BF]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-sm sm:text-base text-white truncate">
                  {formatRoomDisplayTitle(myPersonalRoom.title)}
                </p>
                <p className="text-xs text-[#9AB8B4] mt-1 truncate tabular-nums">
                  <span className="text-[#2DD4BF] font-bold">غرفتك الشخصية</span>
                  <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                  <span>ID {formatShortRoomId(myPersonalRoom.id)}</span>
                  <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                  <span>{formatNum(myPersonalRoom.memberCount || 0)} متواجد الآن</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="min-h-[42px] px-4 rounded-xl lux-teal-gradient text-black text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_18px_rgba(45,212,191,0.22)]">
                <span>ابدأ البث</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        )}

        {/* 6. Room List Section Header + Staggered Responsive Grid + 7. States */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
              <span>{sectionHeading}</span>
              <span className="text-xs font-bold text-[#8E8E9B] tabular-nums">
                ({formatNum(filteredRooms.length)})
              </span>
            </h2>
            {!loading && !error && (
              <span className="text-[11px] font-bold text-[#7C7C8A]">
                {mode === 'popular' ? 'مرتبة حسب التفاعل' : 'تحديث مباشر'}
              </span>
            )}
          </div>

          {loading ? (
            /* Skeleton matching RoomCard structure */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="w-full rounded-[20px] p-3.5 lux-surface flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-[62px] h-[62px] rounded-2xl fff-skeleton shrink-0" />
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
            <div className="py-14 px-6 text-center lux-surface rounded-[20px] space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#E5484D]/12 text-[#FB7185] mx-auto flex items-center justify-center">
                <WifiOff className="w-7 h-7" />
              </div>
              <div>
                <p className="font-extrabold text-sm text-white">تعذّر تحميل الغرف الصوتية</p>
                <p className="text-xs text-[#8E8E9B] mt-1">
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
            <div className="py-14 px-6 text-center lux-surface rounded-[20px] fff-tab-enter">
              <div className="w-14 h-14 rounded-2xl bg-[#2DD4BF]/12 text-[#2DD4BF] mx-auto mb-3 flex items-center justify-center">
                <AudioLines className="w-7 h-7" />
              </div>
              <p className="font-extrabold text-base text-white">{emptyStateCopy.title}</p>
              <p className="text-xs text-[#8E8E9B] mt-1.5 mb-5 max-w-xs mx-auto leading-relaxed">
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
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredRooms.map((room, idx) => (
                <div
                  key={room.id}
                  className="fff-stagger"
                  style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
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

      <PickerSheet
        open={countryPickerOpen}
        onClose={() => setCountryPickerOpen(false)}
        title="اختر الدولة"
        subtitle="تصفية الغرف حسب المنطقة"
        options={COUNTRY_FILTERS}
        selected={selectedCountry}
        onSelect={setSelectedCountry}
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
    </div>
  );
};
