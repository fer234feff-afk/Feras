import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AudioLines,
  Castle,
  Compass,
  Crown,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import {
  describeRoomJoinError,
  ensurePersonalRoom,
  ensureUserInitialized,
  joinRoom,
  leaveRoom,
} from './services/firestoreService';
import {
  UserBlock,
  UserProfile,
  VoiceRoom,
  WalletData,
  formatNum,
  isAppAdmin,
  vipLevelFor,
} from './types/app';
import { AuthGate } from './components/auth/AuthGate';
import { ExploreView } from './components/explore/ExploreView';
import { MomentsView } from './components/explore/MomentsView';
import {
  BottomSheetModal,
  ErrorBoundary,
  GoldAvatar,
  GoldButton,
  SecondaryButton,
  ToastProvider,
  VipBadge,
  VipUsername,
  useToast,
} from './components/ui/LuxUI';
import { OfflineIndicator, PWAInstallButton } from './components/ui/PWAInstallButton';

const MessagesView = lazy(() =>
  import('./components/messages/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const MeView = lazy(() =>
  import('./components/profile/MeView').then((m) => ({ default: m.MeView }))
);
const UserProfileModal = lazy(() =>
  import('./components/profile/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const RoomsHomeView = lazy(() =>
  import('./components/rooms/RoomsHomeView').then((m) => ({ default: m.RoomsHomeView }))
);
const VoiceRoomModal = lazy(() =>
  import('./components/rooms/VoiceRoomModal').then((m) => ({ default: m.VoiceRoomModal }))
);
const AdminPanelModal = lazy(() =>
  import('./components/admin/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal }))
);

const LazyTabFallback: React.FC = () => (
  <div className="min-h-screen bg-[#07070A] flex items-center justify-center">
    <div className="w-8 h-8 rounded-full border-2 border-[#2DD4BF]/25 border-t-[#2DD4BF] animate-spin" />
  </div>
);

type MainTab = 'messages' | 'explore' | 'moments' | 'rooms' | 'me';

const AppContent: React.FC = () => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [blockedList, setBlockedList] = useState<UserBlock[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unclaimedGiftCount, setUnclaimedGiftCount] = useState(0);

  const [tab, setTab] = useState<MainTab>('explore');
  const [activeRoom, setActiveRoom] = useState<VoiceRoom | null>(null);
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [pendingDeepLinkRoom, setPendingDeepLinkRoom] = useState<VoiceRoom | null>(null);
  const [deepLinkPassword, setDeepLinkPassword] = useState('');
  const [joiningDeepLink, setJoiningDeepLink] = useState(false);

  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [pendingConv, setPendingConv] = useState<{ id: string; partnerName: string } | null>(null);
  const [openingMyRoom, setOpeningMyRoom] = useState(false);

  const { showToast } = useToast();

  // Capture ?room= immediately on load so it survives login/guest sign-in flow
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rawRoomId = (params.get('room') || '').trim();
    if (!rawRoomId) return;
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(rawRoomId)) {
      try {
        sessionStorage.setItem('fff_pending_room_id', rawRoomId);
      } catch {
        // ignore storage restrictions
      }
    }
    params.delete('room');
    const cleanQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    let active = true;
    try {
      localStorage.removeItem('fff_guest_profile');
      localStorage.removeItem('fff_guest_wallet');
    } catch {
      // ignore
    }

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setUser(u);
      if (u) {
        try {
          await ensureUserInitialized(u);
        } catch {
          window.setTimeout(() => {
            if (!active || !auth.currentUser) return;
            void auth.currentUser
              .getIdToken(true)
              .then(() => ensureUserInitialized(auth.currentUser!))
              .catch(() => {
                showToast('تعذر تهيئة الحساب مؤقتاً، تأكد من الاتصال بالإنترنت.', 'error');
              });
          }, 1500);
        }
      } else {
        setProfile(null);
        setWallet(null);
        setBlockedList([]);
        setUnreadNotifCount(0);
        setUnclaimedGiftCount(0);
        setActiveRoom(null);
      }
      if (active) setAuthReady(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [showToast]);

  // Recover user initialization automatically if client started offline
  useEffect(() => {
    if (!authReady || !user || profile) return;
    const handleOnline = () => {
      void ensureUserInitialized(user).catch(() => {});
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authReady, user, profile]);

  // Live Profile, Wallet, Blocks & Unread Counters
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `profiles/${uid}`)
    );

    const unsubWallet = onSnapshot(
      doc(db, 'wallets', uid),
      (snap) => {
        if (snap.exists()) setWallet(snap.data() as WalletData);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `wallets/${uid}`)
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'userBlocks'), where('blockerId', '==', uid), limit(100)),
      (snap) => {
        setBlockedList(snap.docs.map((d) => ({ ...(d.data() as Omit<UserBlock, 'id'>), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'userBlocks')
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('userId', '==', uid),
        where('isRead', '==', false),
        limit(30)
      ),
      (snap) => {
        setUnreadNotifCount(snap.size);
      },
      () => {
        // non-blocking counter
      }
    );

    const unsubGifts = onSnapshot(
      query(
        collection(db, 'gifts'),
        where('recipientId', '==', uid),
        where('claimed', '==', false),
        limit(30)
      ),
      (snap) => {
        setUnclaimedGiftCount(snap.size);
      },
      () => {
        // non-blocking counter
      }
    );

    return () => {
      unsubProfile();
      unsubWallet();
      unsubBlocks();
      unsubNotifs();
      unsubGifts();
    };
  }, [authReady, user]);

  const blockedIds = useMemo(() => new Set(blockedList.map((b) => b.blockedId)), [blockedList]);
  const unreadTotal = unreadNotifCount + unclaimedGiftCount;

  // Idle background prefetch of secondary views so tab transitions feel instantaneous
  useEffect(() => {
    if (!profile) return;
    const prefetch = () => {
      void import('./components/rooms/RoomsHomeView');
      void import('./components/messages/MessagesView');
      void import('./components/profile/MeView');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 1400);
    return () => window.clearTimeout(timer);
  }, [profile]);

  const handleEnterRoom = useCallback(
    (room: VoiceRoom) => {
      if (activeRoom && activeRoom.id !== room.id && profile) {
        void leaveRoom(activeRoom.id, profile.id).catch(() => {
          // Non-blocking cleanup for previously minimized room
        });
      }
      setActiveRoom(room);
      setRoomMinimized(false);
    },
    [activeRoom, profile]
  );

  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (!profile || deepLinkHandledRef.current || typeof window === 'undefined') return;
    let targetRoomId = '';
    try {
      targetRoomId = (sessionStorage.getItem('fff_pending_room_id') || '').trim();
      if (targetRoomId) sessionStorage.removeItem('fff_pending_room_id');
    } catch {
      // ignore
    }
    if (!targetRoomId) {
      const params = new URLSearchParams(window.location.search);
      targetRoomId = (params.get('room') || '').trim();
    }
    if (!targetRoomId || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetRoomId)) return;
    deepLinkHandledRef.current = true;

    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'voiceRooms', targetRoomId));
        if (!snap.exists()) {
          showToast('الغرفة المطلوبة غير موجودة أو أُغلقت.', 'error');
          return;
        }
        const roomData = { ...(snap.data() as Omit<VoiceRoom, 'id'>), id: snap.id };
        if (roomData.isPrivate && roomData.ownerId !== profile.id) {
          setDeepLinkPassword('');
          setPendingDeepLinkRoom(roomData);
          return;
        }
        const status = await joinRoom({
          roomId: roomData.id,
          profile,
          isPrivate: roomData.isPrivate,
          ownerId: roomData.ownerId,
        });
        if (status === 'ok') {
          setActiveRoom(roomData);
          setRoomMinimized(false);
        } else if (status === 'banned') {
          showToast('أنت محظور من دخول هذه الغرفة.', 'error');
        } else if (status === 'wrong_password') {
          setDeepLinkPassword('');
          setPendingDeepLinkRoom(roomData);
        } else {
          showToast('تعذر الدخول إلى الغرفة.', 'error');
        }
      } catch (err) {
        showToast(describeRoomJoinError(err), 'error');
      }
    })();
  }, [profile, showToast]);

  const handleJoinDeepLinkWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDeepLinkRoom || !profile) return;
    const pin = deepLinkPassword.trim();
    if (!pin) {
      showToast('أدخل كلمة مرور الغرفة.', 'error');
      return;
    }
    setJoiningDeepLink(true);
    try {
      const status = await joinRoom({
        roomId: pendingDeepLinkRoom.id,
        profile,
        password: pin,
        isPrivate: true,
        ownerId: pendingDeepLinkRoom.ownerId,
      });
      if (status === 'ok') {
        setActiveRoom(pendingDeepLinkRoom);
        setRoomMinimized(false);
        setPendingDeepLinkRoom(null);
        setDeepLinkPassword('');
      } else if (status === 'banned') {
        showToast('أنت محظور من دخول هذه الغرفة.', 'error');
        setPendingDeepLinkRoom(null);
      } else if (status === 'wrong_password' || status === 'password_required') {
        showToast('كلمة المرور غير صحيحة.', 'error');
      } else if (status === 'too_many_attempts') {
        showToast('تم قفل المحاولات مؤقتاً لكثرة الأخطاء.', 'error');
      } else {
        showToast('تعذر الدخول إلى الغرفة.', 'error');
      }
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setJoiningDeepLink(false);
    }
  };

  const handleCenterAction = useCallback(async () => {
    if (activeRoom && roomMinimized) {
      setRoomMinimized(false);
      return;
    }
    if (!profile || openingMyRoom) return;
    setOpeningMyRoom(true);
    try {
      const room = await ensurePersonalRoom(profile);
      const status = await joinRoom({
        roomId: room.id,
        profile,
        isPrivate: room.isPrivate,
        ownerId: room.ownerId,
      });
      if (status === 'ok') {
        handleEnterRoom(room);
      } else if (status === 'banned') {
        showToast('أنت محظور من دخول هذه الغرفة.', 'error');
      } else {
        showToast('تعذر فتح غرفتك حالياً.', 'error');
      }
    } catch (err) {
      showToast(describeRoomJoinError(err), 'error');
    } finally {
      setOpeningMyRoom(false);
    }
  }, [activeRoom, roomMinimized, profile, openingMyRoom, handleEnterRoom, showToast]);

  const handleOpenConversation = useCallback((conversationId: string, partnerName: string) => {
    setPendingConv({ id: conversationId, partnerName });
    setRoomMinimized(true);
    setTab('messages');
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#07070A] flex flex-col items-center justify-center gap-3">
        <div className="w-14 h-14 rounded-full p-[3px] lux-gold-gradient animate-pulse shadow-[0_0_28px_rgba(245,184,46,0.35)]">
          <div className="w-full h-full rounded-full bg-[#07070A] flex items-center justify-center">
            <Crown className="w-7 h-7 text-[#F5B82E]" />
          </div>
        </div>
        <p className="text-sm font-bold text-[#F5B82E]">جاري تجهيز FFF KSA...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }



  if (!profile) {
    return (
      <div className="min-h-screen bg-[#07070A] flex flex-col items-center justify-center gap-3">
        <Crown className="w-10 h-10 text-[#F5B82E] animate-bounce" />
        <p className="text-sm font-bold text-[#E4E4EA]">جاري إعداد ملفك الشخصي ومحفظتك...</p>
      </div>
    );
  }

  if (profile.isBanned) {
    return (
      <div className="min-h-screen bg-[#07070A] flex items-center justify-center p-6 text-center">
        <div className="lux-surface border-[#E5484D]/40 rounded-3xl p-8 max-w-md">
          <h2 className="font-display text-2xl font-bold text-[#FF8C90] mb-2">الحساب موقوف</h2>
          <p className="text-sm text-[#9A9AA6]">تم تعليق هذا الحساب لمخالفة شروط الاستخدام.</p>
        </div>
      </div>
    );
  }

  const myVip = vipLevelFor(profile.vipPoints);
  const canManageApp = isAppAdmin(profile, user?.email || auth.currentUser?.email);

  return (
    <div className="min-h-screen bg-[#07070A] text-[#F4F4F7] flex">
      {/* Desktop Sidebar Navigation Rail */}
      <aside className="hidden lg:flex flex-col justify-between w-64 shrink-0 bg-[#0D0D13]/95 backdrop-blur-xl border-l border-white/[0.07] sticky top-0 h-screen p-5">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-2xl lux-gold-gradient flex items-center justify-center shadow-[0_0_20px_rgba(245,184,46,0.3)]">
              <Crown className="w-5 h-5 text-black" />
            </div>
            <div>
              <span className="font-display text-2xl font-black tracking-widest lux-gold-text block leading-none">
                FFF KSA
              </span>
              <span className="text-[11px] text-[#7C7C88]">المدينة الصوتية والألعاب</span>
            </div>
          </div>

          <nav className="space-y-1.5">
            <SidebarItem
              active={tab === 'messages'}
              icon={<MessageCircle className="w-5 h-5" />}
              label="الرسائل"
              badge={unreadTotal > 0 ? unreadTotal : undefined}
              onClick={() => setTab('messages')}
            />
            <SidebarItem
              active={tab === 'explore'}
              icon={<Compass className="w-5 h-5" />}
              label="استكشاف"
              onClick={() => setTab('explore')}
            />
            <SidebarItem
              active={tab === 'moments'}
              icon={<Sparkles className="w-5 h-5" />}
              label="لحظاتي"
              onClick={() => setTab('moments')}
            />
            <SidebarItem
              active={tab === 'rooms'}
              icon={<AudioLines className="w-5 h-5" />}
              label="غرفي"
              onClick={() => setTab('rooms')}
            />
            <SidebarItem
              active={tab === 'me'}
              icon={<UserIcon className="w-5 h-5" />}
              label="حسابي"
              onClick={() => setTab('me')}
            />
            {canManageApp && (
              <SidebarItem
                active={adminOpen}
                icon={<ShieldCheck className="w-5 h-5 text-[#F5B82E]" />}
                label="لوحة الإدارة"
                onClick={() => setAdminOpen(true)}
              />
            )}
          </nav>

          <button
            type="button"
            onClick={() => void handleCenterAction()}
            className="w-full min-h-[48px] rounded-2xl lux-teal-gradient text-black font-black text-sm inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(45,212,191,0.3)] hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Castle className="w-5 h-5" />
            <span>دخول غرفتي</span>
          </button>
        </div>

        <div className="space-y-3">
          <PWAInstallButton variant="sidebar" />
          {/* User Summary Footer */}
          <button
            type="button"
            onClick={() => setTab('me')}
            className="w-full bg-[#1C1C23] border border-white/[0.06] rounded-2xl p-3 flex items-center gap-3 text-right hover:border-[#2DD4BF]/40 cursor-pointer"
          >
          <GoldAvatar
            url={profile.avatarUrl}
            name={profile.displayName}
            size="sm"
            frameId={profile.activeFrameId}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <VipUsername
                name={profile.displayName}
                vipLevel={myVip}
                className="font-bold text-xs"
              />
              <VipBadge level={myVip} size="sm" />
            </div>
            <p className="text-[11px] text-[#F5B82E] font-bold tabular-nums mt-0.5">
              {formatNum(wallet?.balance ?? 0)} عملة
            </p>
          </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area with smooth GPU entrance per tab */}
      <div key={tab} className="flex-1 min-w-0 lux-page-enter">
        {tab === 'explore' && (
          <ExploreView
            profile={profile}
            wallet={wallet}
            blockedIds={blockedIds}
            onEnterRoom={handleEnterRoom}
            onOpenUserProfile={(uid) => setInspectUserId(uid)}
            onOpenConversation={handleOpenConversation}
          />
        )}
        {tab === 'moments' && (
          <MomentsView
            profile={profile}
            blockedIds={blockedIds}
            onOpenUserProfile={(uid) => setInspectUserId(uid)}
            onOpenConversation={handleOpenConversation}
          />
        )}
        {tab !== 'explore' && tab !== 'moments' && (
          <Suspense fallback={<LazyTabFallback />}>
            {tab === 'rooms' && (
              <RoomsHomeView
                profile={profile}
                activeRoomId={activeRoom?.id || null}
                onEnterRoom={handleEnterRoom}
                onOpenUserProfile={(uid) => setInspectUserId(uid)}
              />
            )}
            {tab === 'messages' && (
              <MessagesView
                profile={profile}
                wallet={wallet}
                blockedIds={blockedIds}
                externalConversation={pendingConv}
                onClearExternalConversation={() => setPendingConv(null)}
                onOpenUserProfile={(uid) => setInspectUserId(uid)}
              />
            )}
            {tab === 'me' && (
              <MeView
                profile={profile}
                wallet={wallet}
                blockedList={blockedList}
                onOpenConversation={handleOpenConversation}
                onOpenUserProfile={(uid) => setInspectUserId(uid)}
              />
            )}
          </Suspense>
        )}
      </div>

      {/* Mobile 5-Item Bottom Bar — iPhone Safe-Area & Luxury Glass */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0e0d12]/88 backdrop-blur-xl border-t border-white/[0.08] shadow-[0_-8px_24px_rgba(0,0,0,0.4)] pb-[env(safe-area-inset-bottom)]">
        <div className="h-[64px] grid grid-cols-5 items-center relative">
          <BottomTabBtn
            active={tab === 'messages'}
            icon={<MessageCircle className="w-5 h-5" />}
            label="الرسائل"
            badge={unreadTotal > 0 ? unreadTotal : undefined}
            onClick={() => setTab('messages')}
          />
          <BottomTabBtn
            active={tab === 'explore'}
            icon={<Compass className="w-5 h-5" />}
            label="استكشاف"
            onClick={() => setTab('explore')}
          />

          {/* Center Raised Circular Emblem Button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void handleCenterAction()}
              aria-label="غرفتي"
              className="relative -top-2.5 min-w-[44px] min-h-[44px] w-[52px] h-[52px] rounded-full p-[2px] bg-gradient-to-tr from-[#62d0c3] via-[#F5B82E] to-[#FB7185] shadow-[0_6px_18px_rgba(98,208,195,0.22),0_0_12px_rgba(245,184,46,0.16)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] transition-transform cursor-pointer"
            >
              <div className="w-full h-full rounded-full bg-gradient-to-b from-[#1A1A24] to-[#0e0d12] flex items-center justify-center relative">
                <Castle className="w-6 h-6 text-[#F5B82E]" />
                {activeRoom && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#62d0c3] border-2 border-[#0e0d12] animate-pulse" />
                )}
              </div>
            </button>
          </div>

          <BottomTabBtn
            active={tab === 'rooms'}
            icon={<AudioLines className="w-5 h-5" />}
            label="غرفي"
            onClick={() => setTab('rooms')}
          />
          <BottomTabBtn
            active={tab === 'me'}
            icon={<UserIcon className="w-5 h-5" />}
            label="حسابي"
            onClick={() => setTab('me')}
          />
        </div>
      </nav>

      {/* Active Voice Room Overlay */}
      {activeRoom && (
        <Suspense fallback={<LazyTabFallback />}>
          <VoiceRoomModal
            key={activeRoom.id}
            room={activeRoom}
            profile={profile}
            wallet={wallet}
            minimized={roomMinimized}
            onMinimize={() => setRoomMinimized(true)}
            onRestore={() => setRoomMinimized(false)}
            onClose={() => {
              setActiveRoom(null);
              setRoomMinimized(false);
            }}
            onOpenUserProfile={(uid) => setInspectUserId(uid)}
          />
        </Suspense>
      )}

      {/* Inspect Any User's Public Profile */}
      {inspectUserId && (
        <Suspense fallback={null}>
          <UserProfileModal
            targetUserId={inspectUserId}
            me={profile}
            wallet={wallet}
            onClose={() => setInspectUserId(null)}
            onOpenConversation={handleOpenConversation}
            onEnterRoom={handleEnterRoom}
            onOpenOtherProfile={(uid) => setInspectUserId(uid)}
          />
        </Suspense>
      )}

      {canManageApp && adminOpen && (
        <Suspense fallback={null}>
          <AdminPanelModal
            open={adminOpen}
            onClose={() => setAdminOpen(false)}
            actor={profile}
            onOpenUserProfile={(uid) => setInspectUserId(uid)}
          />
        </Suspense>
      )}

      <BottomSheetModal
        open={Boolean(pendingDeepLinkRoom)}
        onClose={() => setPendingDeepLinkRoom(null)}
        title={`دخول غرفة خاصة: ${pendingDeepLinkRoom?.title || ''}`}
      >
        <form onSubmit={(e) => void handleJoinDeepLinkWithPassword(e)} className="space-y-4">
          <p className="text-xs text-[#9A9AA6]">
            هذه الغرفة محمية بكلمة مرور. أدخل الرمز للدخول مباشرة.
          </p>
          <input
            type="password"
            maxLength={12}
            autoFocus
            value={deepLinkPassword}
            onChange={(e) => setDeepLinkPassword(e.target.value)}
            placeholder="كلمة مرور الغرفة"
            className="w-full min-h-[44px] bg-[#1F1F26] border border-white/10 rounded-2xl px-4 text-sm text-white outline-none"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton variant="neutral" size="lg" onClick={() => setPendingDeepLinkRoom(null)}>
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg" disabled={joiningDeepLink}>
              {joiningDeepLink ? 'جاري الدخول...' : 'دخول الغرفة'}
            </GoldButton>
          </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};

const SidebarItem: React.FC<{
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}> = React.memo(({ active, icon, label, badge, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full min-h-[46px] px-4 rounded-2xl flex items-center justify-between font-bold text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 transition-all cursor-pointer ${
      active
        ? 'bg-[#2DD4BF]/15 text-[#2DD4BF] border border-[#2DD4BF]/35'
        : 'text-[#9A9AA6] hover:text-white hover:bg-white/[0.03]'
    }`}
  >
    <div className="flex items-center gap-3">
      <span className={active ? 'text-[#2DD4BF]' : ''}>{icon}</span>
      <span>{label}</span>
    </div>
    {badge !== undefined && badge > 0 && (
      <span className="px-2 py-0.5 rounded-full bg-[#E5484D] text-white text-[11px] font-black tabular-nums">
        {badge > 99 ? '99+' : badge}
      </span>
    )}
  </button>
));

const BottomTabBtn: React.FC<{
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}> = React.memo(({ active, icon, label, badge, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative min-w-[44px] min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:text-[#62d0c3] active:scale-[0.97] transition-all cursor-pointer ${
      active ? 'text-[#62d0c3]' : 'text-[#8e8c96] hover:text-[#D4D4DC]'
    }`}
  >
    <div className="relative">
      {icon}
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-1.5 -left-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E5484D] text-white text-[9px] font-black flex items-center justify-center tabular-nums shadow">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </div>
    <span className="text-[11px] font-extrabold">{label}</span>
    <span
      aria-hidden="true"
      className={`h-[3px] rounded-full bg-[#62d0c3] transition-all duration-200 ${
        active ? 'w-4 opacity-100 mt-0.5' : 'w-0 opacity-0'
      }`}
    />
  </button>
));

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <OfflineIndicator />
        <AppContent />
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
