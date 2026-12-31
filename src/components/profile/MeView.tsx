import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ChevronLeft,
  Coins,
  Crown,
  Edit3,
  Eye,
  Gift,
  Heart,
  HelpCircle,
  Info,
  Mail,
  MessageCircle,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { OperationType, auth, db, handleFirestoreError } from '../../firebase';
import { deleteMyAccount, updateProfile } from '../../services/firestoreService';
import {
  Club,
  Friendship,
  ProfileVisit,
  Relationship,
  SUBSCRIPTION_PLANS,
  UserBlock,
  UserProfile,
  VIP_LEVELS,
  WalletData,
  formatNum,
  formatPublicId,
  isAppAdmin,
  matchesPublicIdQuery,
  tsMillis,
  vipLevelFor,
} from '../../types/app';
import { AdminPanelModal } from '../admin/AdminPanelModal';
import { MomentsView } from '../explore/MomentsView';
import { ClubsModal, DailyCheckInModal, LeaderboardModal } from '../games/TopTopSocialModals';
import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  GoldButton,
  MenuGroup,
  MenuListItem,
  PublicIdBadge,
  SecondaryButton,
  StaffProfileBanner,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import {
  StoreDecorationsModal,
  SubscriptionModal,
  VipModal,
  WalletModal,
} from '../wallet/WalletAndVipModals';
import {
  AboutSubView,
  AddFriendSheet,
  EditProfileModal,
  FriendsRelationsSubView,
  HelpSubView,
  InviteShareSheet,
  SettingsSubView,
  VisitorsSubView,
} from './MeSubViews';

export { UserProfileModal } from './UserProfileModal';

export const MeView: React.FC<{
  profile: UserProfile;
  wallet: WalletData | null;
  blockedList: UserBlock[];
  onOpenConversation: (conversationId: string, partnerName: string) => void;
  onOpenUserProfile?: (userId: string) => void;
}> = ({ profile, wallet, blockedList, onOpenConversation, onOpenUserProfile }) => {
  const [walletOpen, setWalletOpen] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [storeModal, setStoreModal] = useState<'store' | 'decorations' | 'keepsakes' | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [visitorsOpen, setVisitorsOpen] = useState(false);
  const [visitors, setVisitors] = useState<ProfileVisit[]>([]);

  const [myMomentsOpen, setMyMomentsOpen] = useState(false);
  const [friendsModal, setFriendsModal] = useState<'friends' | 'relations' | 'invitations' | null>(
    null
  );
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, UserProfile>>({});
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [relationProfiles, setRelationProfiles] = useState<Record<string, UserProfile>>({});

  const [addFriendOpen, setAddFriendOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searchingFriends, setSearchingFriends] = useState(false);

  const [inviteShareOpen, setInviteShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [phoneValue, setPhoneValue] = useState(
    () => localStorage.getItem(`fff_phone_${profile.id}`) || ''
  );
  const [generalSoundOn, setGeneralSoundOn] = useState(
    () => localStorage.getItem(`fff_sound_${profile.id}`) !== 'off'
  );
  const [notifEnabled, setNotifEnabled] = useState(
    () => localStorage.getItem(`fff_notif_${profile.id}`) !== 'off'
  );
  const [pingResult, setPingResult] = useState<number | null>(null);
  const [testingPing, setTestingPing] = useState(false);

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [clubsOpen, setClubsOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [featuredClub, setFeaturedClub] = useState<Club | null>(null);

  const { showToast } = useToast();
  const canManageApp = isAppAdmin(profile, auth.currentUser?.email);
  const vip = vipLevelFor(profile.vipPoints);
  const points = profile.vipPoints || 0;
  const nextVip = VIP_LEVELS.find((v) => v.level === vip + 1) || null;
  const fromPoints = vip === 0 ? 0 : VIP_LEVELS[vip - 1].totalPoints;
  const vipProgressPct = nextVip
    ? Math.max(
        4,
        Math.min(100, Math.round(((points - fromPoints) / (nextVip.totalPoints - fromPoints)) * 100))
      )
    : 100;

  const activeSubPlan = useMemo(() => {
    if (!wallet || wallet.subscriptionTier === 'none') return null;
    if ((wallet.subscriptionExpiresAtMs || 0) <= Date.now()) return null;
    return SUBSCRIPTION_PLANS.find((p) => p.tier === wallet.subscriptionTier) || null;
  }, [wallet]);

  const blockedIds = useMemo(() => new Set(blockedList.map((b) => b.blockedId)), [blockedList]);

  useEffect(() => {
    const q = query(
      collection(db, 'friendships'),
      where('users', 'array-contains', profile.id),
      orderBy('updatedAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      async (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Friendship, 'id'>), id: d.id }));
        setFriendships(list);
        const otherIds = Array.from(
          new Set(list.map((f) => (f.requesterId === profile.id ? f.addresseeId : f.requesterId)))
        );
        const map: Record<string, UserProfile> = {};
        await Promise.all(
          otherIds.map(async (uid) => {
            try {
              const pSnap = await getDoc(doc(db, 'profiles', uid));
              if (pSnap.exists()) map[uid] = pSnap.data() as UserProfile;
            } catch {
              // ignore non-critical
            }
          })
        );
        setFriendProfiles(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
    );
    return unsub;
  }, [profile.id]);

  // Real-time mutual relationships listener
  useEffect(() => {
    const q = query(
      collection(db, 'relationships'),
      where('users', 'array-contains', profile.id),
      orderBy('updatedAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      async (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Relationship, 'id'>), id: d.id }));
        setRelationships(list);
        const otherIds = Array.from(
          new Set(list.map((r) => (r.requesterId === profile.id ? r.addresseeId : r.requesterId)))
        );
        const map: Record<string, UserProfile> = {};
        await Promise.all(
          otherIds.map(async (uid) => {
            try {
              const pSnap = await getDoc(doc(db, 'profiles', uid));
              if (pSnap.exists()) map[uid] = pSnap.data() as UserProfile;
            } catch {
              // ignore non-critical
            }
          })
        );
        setRelationProfiles(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'relationships')
    );
    return unsub;
  }, [profile.id]);

  useEffect(() => {
    const q = query(collection(db, 'clubs'), orderBy('totalScore', 'desc'), limit(10));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Club, 'id'>), id: d.id }));
        const mine = list.find((c) => c.ownerId === profile.id);
        setFeaturedClub(mine || list[0] || null);
      },
      () => {
        // non-blocking
      }
    );
    return unsub;
  }, [profile.id]);

  useEffect(() => {
    if (!visitorsOpen) return;
    const q = query(
      collection(db, 'profileVisits'),
      where('profileId', '==', profile.id),
      orderBy('lastVisitedAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setVisitors(
          snap.docs
            .map((d) => ({ ...(d.data() as Omit<ProfileVisit, 'id'>), id: d.id }))
            .filter((v) => !blockedIds.has(v.visitorId))
            .sort((a, b) => tsMillis(b.lastVisitedAt) - tsMillis(a.lastVisitedAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profileVisits')
    );
    return unsub;
  }, [visitorsOpen, profile.id, blockedIds]);

  const copyId = async () => {
    const shortId = formatPublicId(profile.publicId);
    try {
      await navigator.clipboard.writeText(shortId);
      showToast('تم نسخ رقم الـ ID', 'success');
    } catch {
      showToast(`رقم الـ ID: ${shortId}`, 'gold');
    }
  };

  const handleSaveProfile = async (params: {
    displayName: string;
    bio: string;
    avatarUrl: string;
  }) => {
    try {
      await updateProfile({
        uid: profile.id,
        displayName: params.displayName,
        bio: params.bio,
        avatarUrl: params.avatarUrl,
      });
      showToast('تم تحديث ملفك الشخصي بنجاح', 'success');
    } catch {
      showToast('تعذر حفظ تعديلات الملف.', 'error');
      throw new Error('Save profile failed');
    }
  };

  const handleSearchNewFriends = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearchingFriends(true);
    try {
      const term = addSearch.trim().toLowerCase();
      const normalizedDigits = term
        .replace(/^id\s*:?\s*/i, '')
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
      const isExactIdSearch = /^\d{3,10}$/.test(normalizedDigits);

      const [topSnap, regSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'profiles'),
            where('isBanned', '==', false),
            orderBy('vipPoints', 'desc'),
            limit(35)
          )
        ),
        isExactIdSearch
          ? getDoc(doc(db, 'publicIdRegistry', String(Number(normalizedDigits)))).catch(() => null)
          : Promise.resolve(null),
      ]);

      const byId = new Map<string, UserProfile>();
      for (const d of topSnap.docs) {
        const u = d.data() as UserProfile;
        if (!u.isBanned) byId.set(u.id, u);
      }
      if (regSnap && regSnap.exists()) {
        const regUid = (regSnap.data() as { uid?: string }).uid;
        if (regUid && !byId.has(regUid)) {
          const exactProfileSnap = await getDoc(doc(db, 'profiles', regUid)).catch(() => null);
          if (exactProfileSnap && exactProfileSnap.exists()) {
            const u = exactProfileSnap.data() as UserProfile;
            if (!u.isBanned) byId.set(u.id, u);
          }
        }
      }

      const list = Array.from(byId.values()).filter((u) => {
        if (u.id === profile.id || blockedIds.has(u.id)) return false;
        if (!term) return true;
        return (
          u.displayName.toLowerCase().includes(term) || matchesPublicIdQuery(u.publicId, term)
        );
      });
      setSearchResults(list);
    } catch {
      showToast('تعذر البحث عن الأعضاء حالياً.', 'error');
    } finally {
      setSearchingFriends(false);
    }
  };

  const handleRunPingTest = async () => {
    setTestingPing(true);
    const start = performance.now();
    try {
      await getDoc(doc(db, 'profiles', profile.id));
      const ms = Math.max(12, Math.round(performance.now() - start));
      setPingResult(ms);
      showToast(`الاتصال ممتاز: ${ms} مللي ثانية`, 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم، تحقق من الشبكة.', 'error');
    } finally {
      setTestingPing(false);
    }
  };

  const handleDeleteAccount = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setDeleting(true);
    try {
      await deleteMyAccount(user);
      showToast('تم حذف الحساب وجميع بياناته.', 'success');
    } catch {
      showToast('تعذر حذف الحساب، حاول إعادة تسجيل الدخول ثم الحذف.', 'error');
      setDeleting(false);
    }
  };

  const pendingIncoming = friendships.filter(
    (f) => f.status === 'pending' && f.addresseeId === profile.id
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');
  const activeRelations = relationships.filter((r) => r.status === 'active');
  const pendingRelIncoming = relationships.filter(
    (r) => r.status === 'pending' && r.addresseeId === profile.id
  );
  const combinedProfiles = useMemo(
    () => ({ ...friendProfiles, ...relationProfiles }),
    [friendProfiles, relationProfiles]
  );

  return (
    <div className="relative pb-28 lg:pb-10 min-h-screen bg-[#F5F3EE] dark:bg-[#07070A]">
      <div className="pointer-events-none absolute top-0 left-0 right-0 h-72 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.12),transparent_62%),radial-gradient(ellipse_at_top_left,rgba(245,184,46,0.1),transparent_58%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(45,212,191,0.13),transparent_62%),radial-gradient(ellipse_at_top_left,rgba(245,184,46,0.09),transparent_58%)]" />

      <div className="relative z-10 max-w-6xl mx-auto px-3.5 md:px-6 pt-[max(1rem,env(safe-area-inset-top))] space-y-4">
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-4 lg:space-y-0">
          {/* Right / Hero Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-5 space-y-3.5">
            {/* Identity & VIP Progress Card */}
            <section className="relative overflow-hidden rounded-3xl lux-profile-hero-card p-4 sm:p-5 space-y-4">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-[#F5B82E]/50 to-transparent"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-14 -right-12 w-36 h-36 rounded-full bg-[#2DD4BF]/[0.08] blur-2xl"
              />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => (onOpenUserProfile ? onOpenUserProfile(profile.id) : setEditOpen(true))}
                    className="relative shrink-0 cursor-pointer group rounded-full transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]"
                    aria-label="عرض الصفحة الشخصية"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1 rounded-full bg-gradient-to-br from-[#F5B82E]/25 via-transparent to-[#2DD4BF]/25 opacity-60 group-hover:opacity-100 blur-sm transition-opacity"
                    />
                    <GoldAvatar
                      url={profile.avatarUrl}
                      name={profile.displayName}
                      size="xl"
                      frameId={profile.activeFrameId}
                    />
                  </button>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <VipUsername
                        name={profile.displayName}
                        vipLevel={vip}
                        className="font-display text-xl sm:text-2xl font-black"
                      />
                      <VipBadge level={vip} size="sm" />
                      <PublicIdBadge
                        publicId={profile.publicId}
                        styleId={profile.publicIdStyle}
                        size="sm"
                        showCopy
                        bare
                        onClick={() => void copyId()}
                      />
                    </div>

                    {profile.staffBadgeId && profile.staffBadgeId !== 'none' && (
                      <div className="pt-0.5">
                        <StaffProfileBanner
                          badgeId={profile.staffBadgeId}
                          customTitle={profile.staffBadgeTitle}
                          variant="compact"
                        />
                      </div>
                    )}

                    {profile.bio && (
                      <p className="text-xs text-[#5C6070] dark:text-[#9A9AA6] line-clamp-2 leading-relaxed">
                        {profile.bio}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  aria-label="تعديل الملف الشخصي"
                  className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-gradient-to-b from-white to-[#F2EFE8] dark:from-[rgba(39,39,48,0.92)] dark:to-[rgba(24,24,30,0.95)] border border-black/[0.09] dark:border-white/[0.1] hover:border-[#0D9488]/50 dark:hover:border-[#2DD4BF]/50 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-[0_4px_12px_rgba(20,20,30,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_6px_16px_rgba(0,0,0,0.3)] active:scale-[0.97] transition-all"
                >
                  <Edit3 className="w-4 h-4" />
                  <span className="hidden sm:inline">تعديل</span>
                </button>
              </div>

              {/* VIP Progress Strip */}
              <button
                type="button"
                onClick={() => setVipOpen(true)}
                className="w-full rounded-2xl bg-[#F4F1EA]/90 dark:bg-[linear-gradient(180deg,rgba(20,20,26,0.9),rgba(13,13,18,0.96))] border border-black/[0.07] dark:border-white/[0.08] hover:border-[#D97706]/45 dark:hover:border-[#F5B82E]/45 p-3 text-right space-y-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] active:scale-[0.99] transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#B47709] dark:text-[#F5B82E] inline-flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5" />
                    <span>{vip === 0 ? 'VIP 0' : `VIP ${vip}`}</span>
                  </span>
                  <span className="text-[#5C6070] dark:text-[#A8A8B6] tabular-nums">
                    {nextVip
                      ? `متبقي ${formatNum(nextVip.totalPoints - points)} نقطة لـ V${nextVip.level}`
                      : 'المستوى الأعلى مكتمل'}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.07] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-[#F5B82E] via-[#F7CE68] to-[#2DD4BF] shadow-[0_0_10px_rgba(245,184,46,0.35)] transition-all duration-300"
                    style={{ width: `${vipProgressPct}%` }}
                  />
                </div>
              </button>

              {/* Wallet Quick Strip */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/[0.07] dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setWalletOpen(true)}
                  className="flex items-center gap-2.5 text-right cursor-pointer min-w-0 group"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#F5B82E]/16 dark:bg-[#F5B82E]/14 border border-[#D97706]/25 dark:border-[#F5B82E]/25 text-[#B47709] dark:text-[#F5B82E] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Coins className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-lg font-black text-[#15161D] dark:text-white tabular-nums leading-tight">
                      {formatNum(wallet?.balance ?? 0)}
                    </p>
                    <p className="text-[11px] text-[#5C6070] dark:text-[#9A9AA8] truncate">
                      {activeSubPlan
                        ? `اشتراك ${activeSubPlan.name} نشط`
                        : 'الرصيد المتاح · اضغط للشحن'}
                    </p>
                  </div>
                </button>
                <GoldButton size="sm" onClick={() => setWalletOpen(true)}>
                  شحن
                </GoldButton>
              </div>
            </section>

            {/* Tribe / Club Card */}
            <button
              type="button"
              onClick={() => setClubsOpen(true)}
              className="group w-full rounded-2xl lux-surface lux-card-interactive hover:border-[#0D9488]/40 dark:hover:border-[#2DD4BF]/40 px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#F5B82E] via-[#E5A01D] to-[#C26A06] flex items-center justify-center text-black font-black text-xs shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_rgba(245,184,46,0.22)]">
                  {featuredClub?.tag || 'KSA'}
                </div>
                <div className="text-right min-w-0">
                  <p className="font-extrabold text-sm text-[#15161D] dark:text-white truncate">
                    {featuredClub?.name || 'قبيلة ونادي FFF KSA'}
                  </p>
                  <p className="text-xs text-[#5C6070] dark:text-[#9A9AA8] truncate mt-0.5 tabular-nums">
                    {featuredClub
                      ? `رتبة R4 · ${featuredClub.memberCount} عضو`
                      : 'انضم لنادي أو أنشئ قبيلتك الخاصة'}
                  </p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-[#8C90A0] group-hover:text-[#0D9488] dark:text-[#7C7C88] dark:group-hover:text-[#2DD4BF] group-hover:-translate-x-0.5 transition-all shrink-0" />
            </button>

            {/* Compact Quick Shortcuts: Daily Rewards + Leaderboard */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCheckInOpen(true)}
                className="group min-h-[54px] rounded-2xl lux-surface lux-card-interactive hover:border-[#D97706]/45 dark:hover:border-[#F5B82E]/45 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#F5B82E]/16 dark:bg-[#F5B82E]/14 border border-[#D97706]/22 dark:border-[#F5B82E]/22 text-[#B47709] dark:text-[#F5B82E] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Gift className="w-4 h-4" />
                  </span>
                  <div className="text-right min-w-0">
                    <span className="text-xs font-extrabold text-[#15161D] dark:text-white block truncate">
                      المكافآت
                    </span>
                    <span className="text-[11px] font-bold text-[#0F766E] dark:text-[#2DD4BF]">الحضور اليومي</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLeaderboardOpen(true)}
                className="group min-h-[54px] rounded-2xl lux-surface lux-card-interactive hover:border-[#0D9488]/45 dark:hover:border-[#2DD4BF]/45 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#0D9488]/12 dark:bg-[#2DD4BF]/14 border border-[#0D9488]/20 dark:border-[#2DD4BF]/22 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Trophy className="w-4 h-4" />
                  </span>
                  <div className="text-right min-w-0">
                    <span className="text-xs font-extrabold text-[#15161D] dark:text-white block truncate">
                      المتصدرون
                    </span>
                    <span className="text-[11px] text-[#5C6070] dark:text-[#9A9AA8]">أعلى الترتيب</span>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-[#8C90A0] group-hover:text-[#0D9488] dark:text-[#7C7C88] dark:group-hover:text-[#2DD4BF] group-hover:-translate-x-0.5 transition-all shrink-0" />
              </button>
            </div>
          </div>

          {/* Left / Menus Workspace Column */}
          <div className="lg:col-span-7 space-y-4">
            {canManageApp && (
              <MenuGroup label="صلاحيات الإدارة">
                <MenuListItem
                  icon={<ShieldCheck className="w-5 h-5" />}
                  iconClass="text-[#F5B82E]"
                  iconBgClass="bg-[#F5B82E]/15"
                  title="لوحة تحكم الإدارة (الأدمن)"
                  subtitle="تعديل VIP للأعضاء (V0–V21)، الصلاحيات، البلاغات، والغرف"
                  rightBadge={
                    <span className="px-2 py-0.5 rounded-lg bg-[#F5B82E]/15 border border-[#F5B82E]/35 text-[#F5B82E] text-[10px] font-black">
                      ADMIN
                    </span>
                  }
                  onClick={() => setAdminOpen(true)}
                />
              </MenuGroup>
            )}

            {/* Group 1: الحساب والمزايا */}
            <MenuGroup label="المحفظة والمظهر">
              <MenuListItem
                icon={<Wallet className="w-5 h-5" />}
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
                title="محفظتي"
                subtitle="الشحن وسجل العمليات المالية"
                rightBadge={
                  <span className="text-xs font-extrabold text-[#F5B82E] tabular-nums">
                    {formatNum(wallet?.balance ?? 0)}
                  </span>
                }
                onClick={() => setWalletOpen(true)}
              />
              <MenuListItem
                icon={<Star className="w-5 h-5" />}
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title="الاشتراك الشهري"
                subtitle={activeSubPlan ? `مفعّل: ${activeSubPlan.name}` : 'باقات باس وبلس وماكس'}
                onClick={() => setSubOpen(true)}
              />
              <MenuListItem
                icon={<Crown className="w-5 h-5" />}
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
                title="VIP"
                subtitle="المزايا والجدول الكامل (1–21)"
                rightBadge={
                  <span className="text-xs font-extrabold text-[#9A9AA6] tabular-nums">
                    V{vip}
                  </span>
                }
                onClick={() => setVipOpen(true)}
              />
              <MenuListItem
                icon={<ShoppingBag className="w-5 h-5" />}
                iconClass="text-[#4FC3FF]"
                iconBgClass="bg-[#4FC3FF]/12"
                title="المتجر"
                subtitle="تأثيرات الدخول والموجات"
                onClick={() => setStoreModal('store')}
              />
              <MenuListItem
                icon={<Heart className="w-5 h-5" />}
                iconClass="text-[#F472B6]"
                iconBgClass="bg-[#EC4899]/12"
                title="متجر التذكارات"
                subtitle="حقائب، زهور، خواتم، وساعات العلاقات"
                onClick={() => setStoreModal('keepsakes')}
              />
              <MenuListItem
                icon={<Sparkles className="w-5 h-5" />}
                iconClass="text-[#C084FC]"
                iconBgClass="bg-[#C084FC]/12"
                title="الزينة"
                subtitle="إدارة مقتنياتك وتفعيلها"
                onClick={() => setStoreModal('decorations')}
              />
            </MenuGroup>

            {/* Group 2: المجتمع والتواصل */}
            <MenuGroup label="المجتمع والأصدقاء">
              <MenuListItem
                icon={<Eye className="w-5 h-5" />}
                iconClass="text-[#4FC3FF]"
                iconBgClass="bg-[#4FC3FF]/12"
                title="من زار حسابي"
                onClick={() => setVisitorsOpen(true)}
              />
              <MenuListItem
                icon={<Zap className="w-5 h-5" />}
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
                title="لحظاتي"
                onClick={() => setMyMomentsOpen(true)}
              />
              <MenuListItem
                icon={<Users className="w-5 h-5" />}
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title="الأصدقاء"
                rightBadge={
                  <span className="text-xs font-extrabold text-[#9A9AA6] tabular-nums">
                    {acceptedFriends.length}
                  </span>
                }
                onClick={() => setFriendsModal('friends')}
              />
              <MenuListItem
                icon={<Heart className="w-5 h-5" />}
                iconClass="text-[#FB7185]"
                iconBgClass="bg-[#FB7185]/12"
                title="العلاقات والتذكارات"
                subtitle="بطاقات الشريك، الأصدقاء، والمكافآت"
                rightBadge={
                  pendingRelIncoming.length > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#EC4899] text-white text-[11px] font-black tabular-nums">
                      {pendingRelIncoming.length}
                    </span>
                  ) : activeRelations.length > 0 ? (
                    <span className="text-xs font-extrabold text-[#F472B6] tabular-nums">
                      {activeRelations.length}
                    </span>
                  ) : undefined
                }
                onClick={() => setFriendsModal('relations')}
              />
              <MenuListItem
                icon={<Mail className="w-5 h-5" />}
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
                title="الدعوات"
                rightBadge={
                  pendingIncoming.length > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#E5484D] text-white text-[11px] font-black tabular-nums">
                      {pendingIncoming.length}
                    </span>
                  ) : undefined
                }
                onClick={() => setFriendsModal('invitations')}
              />
              <MenuListItem
                icon={<UserPlus className="w-5 h-5" />}
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title="دعوة الأصدقاء"
                onClick={() => setInviteShareOpen(true)}
              />
            </MenuGroup>

            {/* Group 3: الإعدادات، المساعدة، حول */}
            <MenuGroup label="النظام والدعم">
              <MenuListItem
                icon={<Settings className="w-5 h-5" />}
                iconClass="text-[#9A9AA6]"
                iconBgClass="bg-white/[0.06]"
                title="الإعدادات"
                subtitle="المظهر، الخصوصية، التنبيهات، وأدوات الشبكة"
                onClick={() => setSettingsOpen(true)}
              />
              <PWAInstallButton variant="menuItem" />
              <MenuListItem
                icon={<HelpCircle className="w-5 h-5" />}
                iconClass="text-[#4FC3FF]"
                iconBgClass="bg-[#4FC3FF]/12"
                title="المساعدة"
                onClick={() => setHelpOpen(true)}
              />
              <MenuListItem
                icon={<Info className="w-5 h-5" />}
                iconClass="text-[#9A9AA6]"
                iconBgClass="bg-white/[0.06]"
                title="حول التطبيق"
                onClick={() => setAboutOpen(true)}
              />
            </MenuGroup>

            <p className="text-center text-xs font-bold text-[#5E5E6A] pt-1 pb-2">FFF KSA</p>
          </div>
        </div>
      </div>

      {/* Wallet / Sub / VIP / Store Push Views */}
      <WalletModal
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        profile={profile}
        wallet={wallet}
        onOpenSubscription={() => setSubOpen(true)}
        onOpenLegal={(k) => setLegalModal(k)}
        onOpenVip={() => setVipOpen(true)}
        onOpenStore={() => setStoreModal('store')}
      />
      <SubscriptionModal
        open={subOpen}
        onClose={() => setSubOpen(false)}
        profile={profile}
        wallet={wallet}
      />
      <VipModal
        open={vipOpen}
        onClose={() => setVipOpen(false)}
        profile={profile}
        onOpenWallet={() => setWalletOpen(true)}
      />
      {storeModal && (
        <StoreDecorationsModal
          open={Boolean(storeModal)}
          onClose={() => setStoreModal(null)}
          initialTab={storeModal}
          profile={profile}
          wallet={wallet}
          onOpenVip={() => setVipOpen(true)}
          onOpenWallet={() => setWalletOpen(true)}
        />
      )}
      <DailyCheckInModal open={checkInOpen} onClose={() => setCheckInOpen(false)} profile={profile} />
      <ClubsModal open={clubsOpen} onClose={() => setClubsOpen(false)} profile={profile} />
      <LeaderboardModal open={leaderboardOpen} onClose={() => setLeaderboardOpen(false)} />
      {canManageApp && (
        <AdminPanelModal
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          actor={profile}
          onOpenUserProfile={onOpenUserProfile}
        />
      )}

      {/* Full Moments Overlay */}
      {myMomentsOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B0B0E] overflow-y-auto">
          <MomentsView
            profile={profile}
            blockedIds={blockedIds}
            onOpenUserProfile={(uid) => {
              setMyMomentsOpen(false);
              onOpenUserProfile?.(uid);
            }}
            onOpenConversation={(cid, pname) => {
              setMyMomentsOpen(false);
              onOpenConversation(cid, pname);
            }}
            onBack={() => setMyMomentsOpen(false)}
          />
        </div>
      )}

      {/* Modular Push Sub-Views */}
      <EditProfileModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        profile={profile}
        onSave={handleSaveProfile}
      />

      <VisitorsSubView
        open={visitorsOpen}
        onClose={() => setVisitorsOpen(false)}
        visitors={visitors}
        onOpenUserProfile={onOpenUserProfile}
      />

      <FriendsRelationsSubView
        mode={friendsModal}
        onChangeMode={setFriendsModal}
        profile={profile}
        friendships={friendships}
        friendProfiles={combinedProfiles}
        relationships={relationships}
        onOpenConversation={onOpenConversation}
        onOpenUserProfile={onOpenUserProfile}
        onOpenAddFriend={() => {
          setAddFriendOpen(true);
          void handleSearchNewFriends();
        }}
        onOpenKeepsakesStore={() => {
          setFriendsModal(null);
          setStoreModal('keepsakes');
        }}
      />

      <AddFriendSheet
        open={addFriendOpen}
        onClose={() => setAddFriendOpen(false)}
        profile={profile}
        friendships={friendships}
        searchTerm={addSearch}
        onChangeSearch={setAddSearch}
        onSubmitSearch={handleSearchNewFriends}
        searching={searchingFriends}
        results={searchResults}
        onOpenUserProfile={onOpenUserProfile}
      />

      <InviteShareSheet
        open={inviteShareOpen}
        onClose={() => setInviteShareOpen(false)}
        publicId={profile.publicId}
      />

      <SettingsSubView
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        profile={profile}
        blockedList={blockedList}
        generalSoundOn={generalSoundOn}
        onToggleSound={(next) => {
          setGeneralSoundOn(next);
          localStorage.setItem(`fff_sound_${profile.id}`, next ? 'on' : 'off');
        }}
        notifEnabled={notifEnabled}
        onToggleNotif={(next) => {
          setNotifEnabled(next);
          localStorage.setItem(`fff_notif_${profile.id}`, next ? 'on' : 'off');
        }}
        phoneValue={phoneValue}
        onSavePhone={(nextPhone) => {
          setPhoneValue(nextPhone);
          localStorage.setItem(`fff_phone_${profile.id}`, nextPhone);
        }}
        pingResult={pingResult}
        testingPing={testingPing}
        onRunPingTest={handleRunPingTest}
        onOpenEditProfile={() => setEditOpen(true)}
        onOpenSubscription={() => setSubOpen(true)}
      />

      <HelpSubView open={helpOpen} onClose={() => setHelpOpen(false)} />

      <AboutSubView
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onRequestDeleteAccount={() => {
          setAboutOpen(false);
          setDeleteConfirmOpen(true);
        }}
      />

      {/* Legal Modal */}
      <BottomSheetModal
        open={Boolean(legalModal)}
        onClose={() => setLegalModal(null)}
        title={legalModal === 'privacy' ? 'سياسة الخصوصية' : 'شروط الاستخدام'}
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setLegalModal(null)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-3 text-sm text-[#F7F3E8]/90 leading-relaxed">
          {legalModal === 'privacy' ? (
            <>
              <p>
                يحترم تطبيق <strong>FFF KSA</strong> خصوصيتك بالكامل. يتم استخدام حساب Google
                للمصادقة فقط ولا يتم عرض بريدك الإلكتروني للآخرين في الملف العام.
              </p>
              <p>
                يمكنك في أي وقت حظر المستخدمين أو حذف حسابك نهائياً من قائمة الإعدادات لإزالة
                ملفك وغرفتك ومقتنياتك.
              </p>
            </>
          ) : (
            <>
              <p>
                يلتزم أعضاء <strong>FFF KSA</strong> بالاحترام المتبادل داخل الغرف الصوتية واللحظات
                والمحادثات الخاصة.
              </p>
              <p>
                يُمنع منعاً باتاً التحرش أو نشر المحتوى المخالف، ويحق لمشرفي الغرف كتم أو طرد أو
                حظر أي مخالف مع إمكانية التبليغ الفوري.
              </p>
            </>
          )}
        </div>
      </BottomSheetModal>

      {/* Delete Account Confirmation Modal */}
      <ConfirmDialogModal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="حذف الحساب نهائياً"
        message="سيتم حذف حسابك وغرفتك الشخصية وبياناتك ولا يمكن التراجع عن هذا الإجراء. هل أنت متأكد؟"
        confirmLabel="احذف نهائياً"
        cancelLabel="إلغاء"
        tone="danger"
        loading={deleting}
        onConfirm={() => void handleDeleteAccount()}
      />
    </div>
  );
};
