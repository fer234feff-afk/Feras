import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DocumentData,
  QueryDocumentSnapshot,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coins,
  Copy,
  Crown,
  FileText,
  Flag,
  Gem,
  History,
  Lock,
  Megaphone,
  MoreHorizontal,
  Pin,
  Power,
  PowerOff,
  Radio,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  KeyRound,
  X,
  XCircle,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  STARTER_ROOM_IDS,
  adminDeleteRoom,
  adminGrantCoins,
  adminSetAllRoomsActive,
  adminSetUserRole,
  adminSetUserStaffBadge,
  adminSetUserVip,
  adminToggleUserBan,
  adminUpdatePublicIdSettings,
  adminUpdateReportStatus,
  adminUpdateRoomFlags,
  adminUpdateUserPublicId,
  subscribePublicIdSettings,
  subscribeSecurityConfig,
} from '../../services/firestoreService';
import { QuickAdminControlsSheet, QuickAdminMode } from './QuickAdminControlsSheet';
import { AdminSecurityTab } from './AdminSecurityTab';
import { IssueWarningSheet } from './IssueWarningSheet';
import {
  AdminAuditLog,
  DEFAULT_PUBLIC_ID_LENGTH,
  DEFAULT_SECURITY_CONFIG,
  PUBLIC_ID_LENGTH_OPTIONS,
  PUBLIC_ID_STYLES,
  PublicIdLength,
  PublicIdSettings,
  PublicIdStyleId,
  STAFF_BADGE_CATALOG,
  SecurityConfig,
  StaffBadgeId,
  UserProfile,
  UserReport,
  VIP_LEVELS,
  VoiceRoom,
  WarningCategory,
  formatNum,
  formatPublicId,
  formatShortRoomId,
  formatTimeAgo,
  generateRandomPublicId,
  matchesPublicIdQuery,
  normalizeAsciiDigits,
  resolvePublicIdStyle,
  resolveStaffBadge,
  tsMillis,
  validatePublicIdInput,
  vipLevelFor,
} from '../../types/app';
import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  GoldButton,
  PublicIdBadge,
  SecondaryButton,
  StaffProfileBanner,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';

export type AdminMemberStatus = 'online' | 'offline' | 'suspended';

export interface AdminDashboardMember {
  id: string;
  name: string;
  points: number;
  vipLevel: number;
  status: AdminMemberStatus;
  avatarUrl?: string;
  publicId: number;
  role: UserProfile['role'];
  userProfile: UserProfile;
}

export interface AdminDashboardStats {
  members: number;
  vip: number;
  reports: number;
  activeRooms: number;
}

export interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  actor: UserProfile;
  onOpenUserProfile?: (userId: string) => void;
}

type TabId = 'members' | 'reports' | 'rooms' | 'security' | 'log';
type MemberFilterId = 'all' | 'online' | 'offline' | 'vip' | 'suspended';
type ReportFilterId = 'pending' | 'all' | 'closed';
type RoomFilterId = 'all' | 'active' | 'featured' | 'inactive';
type LogFilterId = 'all' | 'economy' | 'moderation' | 'security' | 'content';

type ConfirmState =
  | {
      kind: 'delete_room';
      room: VoiceRoom;
    }
  | {
      kind: 'toggle_ban';
      user: UserProfile;
      nextBan: boolean;
    }
  | {
      kind: 'change_role';
      user: UserProfile;
      nextRole: UserProfile['role'];
    }
  | {
      kind: 'update_public_id';
      user: UserProfile;
      nextPublicId: number;
      nextStyle: PublicIdStyleId;
    }
  | {
      kind: 'disable_all_rooms';
    }
  | {
      kind: 'enable_all_rooms';
    };

const numberFormat = new Intl.NumberFormat('ar-SA');
const ADMIN_PAGE_SIZE = 40;

const adminTabs = [
  { id: 'members', label: 'الأعضاء', icon: Users },
  { id: 'reports', label: 'البلاغات', icon: Flag },
  { id: 'rooms', label: 'الغرف', icon: Radio },
  { id: 'security', label: 'الأمان', icon: ShieldAlert },
  { id: 'log', label: 'السجل', icon: FileText },
] as const;

const memberFilters = [
  { id: 'all', label: 'الكل' },
  { id: 'online', label: 'متصل' },
  { id: 'offline', label: 'غير متصل' },
  { id: 'vip', label: 'VIP' },
  { id: 'suspended', label: 'موقوف' },
] as const;

const statusLabels: Record<AdminMemberStatus, string> = {
  online: 'متصل',
  offline: 'غير متصل',
  suspended: 'موقوف',
};

const REASON_LABELS: Record<UserReport['reason'], string> = {
  spam: 'إزعاج / سبام',
  harassment: 'تحرش أو إساءة',
  hate: 'خطاب كراهية',
  sexual: 'محتوى غير لائق',
  violence: 'عنف أو تهديد',
  underage: 'قاصر',
  other: 'أخرى',
};

const REPORT_STATUS_META: Record<
  UserReport['status'],
  { label: string; badgeClass: string }
> = {
  open: {
    label: 'مفتوح',
    badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
  reviewing: {
    label: 'قيد المراجعة',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  resolved: {
    label: 'تم الحل',
    badgeClass: 'border-teal-500/40 bg-teal-500/15 text-teal-300',
  },
  dismissed: {
    label: 'مرفوض',
    badgeClass: 'border-white/10 bg-white/[0.06] text-white/50',
  },
};

const ROLE_META: Record<
  UserProfile['role'],
  { label: string; badgeClass: string }
> = {
  admin: {
    label: 'أدمن',
    badgeClass: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
  },
  moderator: {
    label: 'مشرف',
    badgeClass: 'border-teal-400/40 bg-teal-400/15 text-teal-300',
  },
  member: {
    label: 'عضو',
    badgeClass: 'border-white/10 bg-white/[0.06] text-white/50',
  },
};

function safeReportFirestoreError(
  err: unknown,
  op: OperationType,
  path: string
): void {
  try {
    handleFirestoreError(err, op, path);
  } catch {
    // Logged without crashing listener thread
  }
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  onClose,
  actor,
  onOpenUserProfile,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('members');
  const [memberFilter, setMemberFilter] = useState<MemberFilterId>('all');
  const [memberSearch, setMemberSearch] = useState('');

  const [liveUsers, setLiveUsers] = useState<UserProfile[]>([]);
  const [olderUsers, setOlderUsers] = useState<UserProfile[]>([]);
  const [searchedUsers, setSearchedUsers] = useState<UserProfile[]>([]);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const usersCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const usersPaginatedRef = useRef(false);

  const [liveReports, setLiveReports] = useState<UserReport[]>([]);
  const [olderReports, setOlderReports] = useState<UserReport[]>([]);
  const [hasMoreReports, setHasMoreReports] = useState(false);
  const [loadingMoreReports, setLoadingMoreReports] = useState(false);
  const reportsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const reportsPaginatedRef = useRef(false);

  const [liveRooms, setLiveRooms] = useState<VoiceRoom[]>([]);
  const [olderRooms, setOlderRooms] = useState<VoiceRoom[]>([]);
  const [hasMoreRooms, setHasMoreRooms] = useState(false);
  const [loadingMoreRooms, setLoadingMoreRooms] = useState(false);
  const roomsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const roomsPaginatedRef = useRef(false);

  const [liveLogs, setLiveLogs] = useState<AdminAuditLog[]>([]);
  const [olderLogs, setOlderLogs] = useState<AdminAuditLog[]>([]);
  const [hasMoreLogs, setHasMoreLogs] = useState(false);
  const [loadingMoreLogs, setLoadingMoreLogs] = useState(false);
  const logsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const logsPaginatedRef = useRef(false);

  const [kpiCounts, setKpiCounts] = useState<AdminDashboardStats | null>(null);
  const [statsRefreshTick, setStatsRefreshTick] = useState(0);

  const [extraUsersMap, setExtraUsersMap] = useState<Record<string, UserProfile>>({});
  const requestedProfileIdsRef = useRef<Set<string>>(new Set());
  const walletReqIdRef = useRef(0);
  const lastSyncedUserRef = useRef<UserProfile | null>(null);

  const [loadingState, setLoadingState] = useState({
    users: true,
    reports: true,
    rooms: true,
    logs: true,
  });

  // Additional tab search & filters
  const [reportFilter, setReportFilter] = useState<ReportFilterId>('pending');
  const [reportSearch, setReportSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<RoomFilterId>('all');
  const [roomSearch, setRoomSearch] = useState('');
  const [logFilter, setLogFilter] = useState<LogFilterId>('all');
  const [logSearch, setLogSearch] = useState('');

  // Target member editor state
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [selectedVipLevel, setSelectedVipLevel] = useState<number>(0);
  const [customPointsInput, setCustomPointsInput] = useState<string>('0');
  const [selectedRole, setSelectedRole] = useState<UserProfile['role']>('member');
  const [targetBalance, setTargetBalance] = useState<number | null>(null);
  const [balanceStatus, setBalanceStatus] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [customCoinsDelta, setCustomCoinsDelta] = useState<string>('50000');
  const [customPublicIdInput, setCustomPublicIdInput] = useState<string>('');
  const [selectedPublicIdLength, setSelectedPublicIdLength] = useState<PublicIdLength | 'custom'>(
    DEFAULT_PUBLIC_ID_LENGTH
  );
  const [selectedPublicIdStyle, setSelectedPublicIdStyle] = useState<PublicIdStyleId>('default');
  const [selectedStaffBadgeId, setSelectedStaffBadgeId] = useState<StaffBadgeId>('none');
  const [customStaffBadgeTitle, setCustomStaffBadgeTitle] = useState<string>('');
  const [staffPreviewVariant, setStaffPreviewVariant] = useState<'banner' | 'compact' | 'pill'>('compact');
  const [publicIdServerError, setPublicIdServerError] = useState<string>('');

  // Global publicId settings state
  const [publicIdSettings, setPublicIdSettings] = useState<PublicIdSettings>({
    defaultLength: DEFAULT_PUBLIC_ID_LENGTH,
    defaultStyle: 'default',
    updatedBy: '',
  });
  const [draftDefaultLength, setDraftDefaultLength] = useState<PublicIdLength>(
    DEFAULT_PUBLIC_ID_LENGTH
  );
  const [draftDefaultStyle, setDraftDefaultStyle] = useState<PublicIdStyleId>('default');
  const [savingIdSettings, setSavingIdSettings] = useState(false);

  // Busy & confirmation states
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [quickSheetMode, setQuickSheetMode] = useState<QuickAdminMode>('broadcast');
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(DEFAULT_SECURITY_CONFIG);
  const [warningTarget, setWarningTarget] = useState<{
    user: UserProfile;
    initialCategory?: WarningCategory;
    initialReason?: string;
  } | null>(null);

  const { showToast } = useToast();

  // Merged deduplicated lists
  const users = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of liveUsers) map.set(u.id, u);
    for (const u of olderUsers) {
      if (!map.has(u.id)) map.set(u.id, u);
    }
    for (const u of searchedUsers) {
      if (!map.has(u.id)) map.set(u.id, u);
    }
    const list = Array.from(map.values());
    list.sort((a, b) => (b.vipPoints || 0) - (a.vipPoints || 0) || a.publicId - b.publicId);
    return list;
  }, [liveUsers, olderUsers, searchedUsers]);

  const reports = useMemo(() => {
    const map = new Map<string, UserReport>();
    for (const r of liveReports) map.set(r.id, r);
    for (const r of olderReports) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values()).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  }, [liveReports, olderReports]);

  const rooms = useMemo(() => {
    const map = new Map<string, VoiceRoom>();
    for (const r of liveRooms) map.set(r.id, r);
    for (const r of olderRooms) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        Number(b.isFeatured) - Number(a.isFeatured) || (b.memberCount || 0) - (a.memberCount || 0)
    );
  }, [liveRooms, olderRooms]);

  const logs = useMemo(() => {
    const map = new Map<string, AdminAuditLog>();
    for (const l of liveLogs) map.set(l.id, l);
    for (const l of olderLogs) {
      if (!map.has(l.id)) map.set(l.id, l);
    }
    return Array.from(map.values()).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  }, [liveLogs, olderLogs]);

  // Escape key to close
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editingUser && !confirmState && !quickSheetOpen && !warningTarget) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, editingUser, confirmState, quickSheetOpen, warningTarget]);

  useEffect(() => {
    if (!open) return;
    const unsub = subscribeSecurityConfig((cfg) => {
      setSecurityConfig(cfg);
    });
    return () => unsub();
  }, [open]);

  // Global publicId settings listener + reset paginated state on close
  useEffect(() => {
    if (!open) {
      requestedProfileIdsRef.current.clear();
      usersCursorRef.current = null;
      usersPaginatedRef.current = false;
      reportsCursorRef.current = null;
      reportsPaginatedRef.current = false;
      roomsCursorRef.current = null;
      roomsPaginatedRef.current = false;
      logsCursorRef.current = null;
      logsPaginatedRef.current = false;
      setOlderUsers([]);
      setSearchedUsers([]);
      setOlderReports([]);
      setOlderRooms([]);
      setOlderLogs([]);
      return;
    }

    return subscribePublicIdSettings((cfg) => {
      setPublicIdSettings(cfg);
      setDraftDefaultLength(cfg.defaultLength);
      setDraftDefaultStyle(cfg.defaultStyle);
    });
  }, [open]);

  // Lightweight KPI count aggregation (avoids downloading 450 docs just for header counts)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.allSettled([
      getCountFromServer(collection(db, 'profiles')),
      getCountFromServer(
        query(collection(db, 'profiles'), where('vipPoints', '>=', VIP_LEVELS[0].totalPoints))
      ),
      getCountFromServer(
        query(collection(db, 'userReports'), where('status', 'in', ['open', 'reviewing']))
      ),
      getCountFromServer(query(collection(db, 'voiceRooms'), where('isActive', '==', true))),
    ]).then(([membersRes, vipRes, reportsRes, roomsRes]) => {
      if (cancelled) return;
      setKpiCounts((prev) => ({
        members:
          membersRes.status === 'fulfilled' ? membersRes.value.data().count : prev?.members ?? 0,
        vip: vipRes.status === 'fulfilled' ? vipRes.value.data().count : prev?.vip ?? 0,
        reports:
          reportsRes.status === 'fulfilled' ? reportsRes.value.data().count : prev?.reports ?? 0,
        activeRooms:
          roomsRes.status === 'fulfilled' ? roomsRes.value.data().count : prev?.activeRooms ?? 0,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [open, statsRefreshTick]);

  // Active-tab-only Firestore listener (limit 40 per tab + startAfter pagination)
  useEffect(() => {
    if (!open) return;

    if (activeTab === 'members') {
      setLoadingState((prev) => ({ ...prev, users: true }));
      return onSnapshot(
        query(collection(db, 'profiles'), orderBy('vipPoints', 'desc'), limit(ADMIN_PAGE_SIZE)),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as UserProfile), id: d.id }));
          setLiveUsers(list);
          if (!usersPaginatedRef.current) {
            usersCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
            setHasMoreUsers(snap.docs.length === ADMIN_PAGE_SIZE);
          }
          setLoadingState((prev) => ({ ...prev, users: false }));
        },
        (err) => {
          safeReportFirestoreError(err, OperationType.LIST, 'profiles');
          setLoadingState((prev) => ({ ...prev, users: false }));
        }
      );
    }

    if (activeTab === 'reports') {
      setLoadingState((prev) => ({ ...prev, reports: true }));
      return onSnapshot(
        query(collection(db, 'userReports'), orderBy('createdAt', 'desc'), limit(ADMIN_PAGE_SIZE)),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as Omit<UserReport, 'id'>), id: d.id }));
          setLiveReports(list);
          if (!reportsPaginatedRef.current) {
            reportsCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
            setHasMoreReports(snap.docs.length === ADMIN_PAGE_SIZE);
          }
          setLoadingState((prev) => ({ ...prev, reports: false }));
        },
        (err) => {
          safeReportFirestoreError(err, OperationType.LIST, 'userReports');
          setLoadingState((prev) => ({ ...prev, reports: false }));
        }
      );
    }

    if (activeTab === 'rooms') {
      setLoadingState((prev) => ({ ...prev, rooms: true }));
      return onSnapshot(
        query(collection(db, 'voiceRooms'), orderBy('memberCount', 'desc'), limit(ADMIN_PAGE_SIZE)),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as Omit<VoiceRoom, 'id'>), id: d.id }));
          setLiveRooms(list);
          if (!roomsPaginatedRef.current) {
            roomsCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
            setHasMoreRooms(snap.docs.length === ADMIN_PAGE_SIZE);
          }
          setLoadingState((prev) => ({ ...prev, rooms: false }));
        },
        (err) => {
          safeReportFirestoreError(err, OperationType.LIST, 'voiceRooms');
          setLoadingState((prev) => ({ ...prev, rooms: false }));
        }
      );
    }

    setLoadingState((prev) => ({ ...prev, logs: true }));
    return onSnapshot(
      query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(ADMIN_PAGE_SIZE)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<AdminAuditLog, 'id'>), id: d.id }));
        setLiveLogs(list);
        if (!logsPaginatedRef.current) {
          logsCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
          setHasMoreLogs(snap.docs.length === ADMIN_PAGE_SIZE);
        }
        setLoadingState((prev) => ({ ...prev, logs: false }));
      },
      (err) => {
        safeReportFirestoreError(err, OperationType.LIST, 'adminLogs');
        setLoadingState((prev) => ({ ...prev, logs: false }));
      }
    );
  }, [open, activeTab]);

  // Targeted server-side publicId lookup when searching by numeric ID on Members tab
  useEffect(() => {
    if (!open || activeTab !== 'members') return;
    const raw = normalizeAsciiDigits(memberSearch.trim()).replace(/^id\s*:?\s*/i, '');
    if (!/^\d{3,10}$/.test(raw)) {
      setSearchedUsers([]);
      return;
    }
    const targetNum = Number(raw);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void getDocs(
        query(collection(db, 'profiles'), where('publicId', '==', targetNum), limit(5))
      )
        .then((snap) => {
          if (cancelled) return;
          setSearchedUsers(snap.docs.map((d) => ({ ...(d.data() as UserProfile), id: d.id })));
        })
        .catch(() => {
          // non-blocking
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, activeTab, memberSearch]);

  const handleLoadMoreUsers = async () => {
    if (loadingMoreUsers || !hasMoreUsers || !usersCursorRef.current) return;
    setLoadingMoreUsers(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'profiles'),
          orderBy('vipPoints', 'desc'),
          startAfter(usersCursorRef.current),
          limit(ADMIN_PAGE_SIZE)
        )
      );
      usersPaginatedRef.current = true;
      const next = snap.docs.map((d) => ({ ...(d.data() as UserProfile), id: d.id }));
      setOlderUsers((prev) => [...prev, ...next]);
      usersCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
      setHasMoreUsers(snap.docs.length === ADMIN_PAGE_SIZE);
    } catch {
      showToast('تعذر تحميل المزيد من الأعضاء.', 'error');
    } finally {
      setLoadingMoreUsers(false);
    }
  };

  const handleLoadMoreReports = async () => {
    if (loadingMoreReports || !hasMoreReports || !reportsCursorRef.current) return;
    setLoadingMoreReports(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'userReports'),
          orderBy('createdAt', 'desc'),
          startAfter(reportsCursorRef.current),
          limit(ADMIN_PAGE_SIZE)
        )
      );
      reportsPaginatedRef.current = true;
      const next = snap.docs.map((d) => ({ ...(d.data() as Omit<UserReport, 'id'>), id: d.id }));
      setOlderReports((prev) => [...prev, ...next]);
      reportsCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
      setHasMoreReports(snap.docs.length === ADMIN_PAGE_SIZE);
    } catch {
      showToast('تعذر تحميل المزيد من البلاغات.', 'error');
    } finally {
      setLoadingMoreReports(false);
    }
  };

  const handleLoadMoreRooms = async () => {
    if (loadingMoreRooms || !hasMoreRooms || !roomsCursorRef.current) return;
    setLoadingMoreRooms(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'voiceRooms'),
          orderBy('memberCount', 'desc'),
          startAfter(roomsCursorRef.current),
          limit(ADMIN_PAGE_SIZE)
        )
      );
      roomsPaginatedRef.current = true;
      const next = snap.docs.map((d) => ({ ...(d.data() as Omit<VoiceRoom, 'id'>), id: d.id }));
      setOlderRooms((prev) => [...prev, ...next]);
      roomsCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
      setHasMoreRooms(snap.docs.length === ADMIN_PAGE_SIZE);
    } catch {
      showToast('تعذر تحميل المزيد من الغرف.', 'error');
    } finally {
      setLoadingMoreRooms(false);
    }
  };

  const handleLoadMoreLogs = async () => {
    if (loadingMoreLogs || !hasMoreLogs || !logsCursorRef.current) return;
    setLoadingMoreLogs(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'adminLogs'),
          orderBy('createdAt', 'desc'),
          startAfter(logsCursorRef.current),
          limit(ADMIN_PAGE_SIZE)
        )
      );
      logsPaginatedRef.current = true;
      const next = snap.docs.map((d) => ({ ...(d.data() as Omit<AdminAuditLog, 'id'>), id: d.id }));
      setOlderLogs((prev) => [...prev, ...next]);
      logsCursorRef.current = snap.docs[snap.docs.length - 1] ?? null;
      setHasMoreLogs(snap.docs.length === ADMIN_PAGE_SIZE);
    } catch {
      showToast('تعذر تحميل المزيد من السجل.', 'error');
    } finally {
      setLoadingMoreLogs(false);
    }
  };

  const usersById = useMemo(() => {
    const map: Record<string, UserProfile> = { ...extraUsersMap };
    for (const u of users) map[u.id] = u;
    return map;
  }, [users, extraUsersMap]);

  const roomsById = useMemo(() => {
    const map: Record<string, VoiceRoom> = {};
    for (const r of rooms) map[r.id] = r;
    return map;
  }, [rooms]);

  // Fetch missing reporter / target profiles
  useEffect(() => {
    if (!open || reports.length === 0 || loadingState.users) return;

    const missingIds = new Set<string>();
    for (const rep of reports) {
      if (rep.reporterId && !usersById[rep.reporterId] && !requestedProfileIdsRef.current.has(rep.reporterId)) {
        missingIds.add(rep.reporterId);
      }
      if (rep.targetUserId && !usersById[rep.targetUserId] && !requestedProfileIdsRef.current.has(rep.targetUserId)) {
        missingIds.add(rep.targetUserId);
      }
    }
    if (missingIds.size === 0) return;

    const idsToFetch = Array.from(missingIds).slice(0, 15);
    idsToFetch.forEach((id) => requestedProfileIdsRef.current.add(id));

    let cancelled = false;
    void Promise.all(
      idsToFetch.map(async (uid) => {
        try {
          const snap = await getDoc(doc(db, 'profiles', uid));
          if (snap.exists()) {
            return { ...(snap.data() as UserProfile), id: snap.id };
          }
        } catch {
          // non-blocking
        }
        return null;
      })
    ).then((fetched) => {
      if (cancelled) return;
      const updates: Record<string, UserProfile> = {};
      for (const item of fetched) {
        if (item) updates[item.id] = item;
      }
      if (Object.keys(updates).length > 0) {
        setExtraUsersMap((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, reports, usersById, loadingState.users]);

  // Sync editing user only when Firestore delivers a newer snapshot with changed fields
  useEffect(() => {
    if (!editingUser) {
      lastSyncedUserRef.current = null;
      return;
    }
    const latest = usersById[editingUser.id];
    if (!latest || latest === lastSyncedUserRef.current) return;
    const prev = lastSyncedUserRef.current;
    lastSyncedUserRef.current = latest;
    if (latest !== editingUser) {
      setEditingUser(latest);
    }
    if (!prev || prev.id !== latest.id) return;
    if (latest.role !== prev.role) {
      setSelectedRole(latest.role);
    }
    if ((latest.staffBadgeId || 'none') !== (prev.staffBadgeId || 'none')) {
      setSelectedStaffBadgeId(latest.staffBadgeId || 'none');
    }
    if ((latest.staffBadgeTitle || '') !== (prev.staffBadgeTitle || '')) {
      setCustomStaffBadgeTitle(latest.staffBadgeTitle || '');
    }
    if (latest.publicId !== prev.publicId) {
      setCustomPublicIdInput(String(latest.publicId || ''));
      const len = String(latest.publicId || '').length;
      if (PUBLIC_ID_LENGTH_OPTIONS.includes(len as PublicIdLength)) {
        setSelectedPublicIdLength(len as PublicIdLength);
      } else {
        setSelectedPublicIdLength('custom');
      }
      setPublicIdServerError('');
    }
    if (resolvePublicIdStyle(latest.publicIdStyle).id !== resolvePublicIdStyle(prev.publicIdStyle).id) {
      setSelectedPublicIdStyle(resolvePublicIdStyle(latest.publicIdStyle).id);
    }
  }, [usersById, editingUser]);

  // Determine status for member
  const getMemberStatus = (u: UserProfile): AdminMemberStatus => {
    if (u.isBanned) return 'suspended';
    if (u.id === actor.id) return 'online';
    const updatedMs = tsMillis(u.updatedAt);
    if (updatedMs > 0 && Date.now() - updatedMs < 30 * 60 * 1000) return 'online';
    return 'offline';
  };

  // Convert UserProfile to AdminDashboardMember
  const dashboardMembers = useMemo<AdminDashboardMember[]>(() => {
    return users.map((u) => ({
      id: u.id,
      publicId: u.publicId,
      name: u.displayName || `مستخدم ${formatPublicId(u.publicId)}`,
      points: u.vipPoints || 0,
      vipLevel: vipLevelFor(u.vipPoints || 0),
      status: getMemberStatus(u),
      avatarUrl: u.avatarUrl,
      role: u.role,
      userProfile: u,
    }));
  }, [users, actor.id]);

  const memberCounts = useMemo(
    () => ({
      all: dashboardMembers.length,
      online: dashboardMembers.filter((m) => m.status === 'online').length,
      offline: dashboardMembers.filter((m) => m.status === 'offline').length,
      vip: dashboardMembers.filter((m) => m.vipLevel > 0).length,
      suspended: dashboardMembers.filter((m) => m.status === 'suspended').length,
    }),
    [dashboardMembers]
  );

  const visibleMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();

    return dashboardMembers.filter((m) => {
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        matchesPublicIdQuery(m.publicId, q) ||
        m.id.toLowerCase().includes(q);

      const matchesFilter =
        memberFilter === 'all' ||
        (memberFilter === 'vip' && m.vipLevel > 0) ||
        (memberFilter === 'suspended' && m.status === 'suspended') ||
        m.status === memberFilter;

      return matchesSearch && matchesFilter;
    });
  }, [dashboardMembers, memberSearch, memberFilter]);

  const reportCounts = useMemo(() => {
    let pending = 0;
    let closed = 0;
    for (const r of reports) {
      if (r.status === 'open' || r.status === 'reviewing') pending++;
      else closed++;
    }
    return { all: reports.length, pending, closed };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((rep) => {
      const isPending = rep.status === 'open' || rep.status === 'reviewing';
      if (reportFilter === 'pending' && !isPending) return false;
      if (reportFilter === 'closed' && isPending) return false;
      if (!q) return true;
      const reporterName = usersById[rep.reporterId]?.displayName?.toLowerCase() || '';
      const targetName = rep.targetUserId
        ? usersById[rep.targetUserId]?.displayName?.toLowerCase() || ''
        : '';
      const reasonText = (REASON_LABELS[rep.reason] || rep.reason).toLowerCase();
      return (
        reasonText.includes(q) ||
        (rep.details || '').toLowerCase().includes(q) ||
        reporterName.includes(q) ||
        targetName.includes(q) ||
        rep.reporterId.toLowerCase().includes(q) ||
        (rep.targetUserId || '').toLowerCase().includes(q)
      );
    });
  }, [reports, reportFilter, reportSearch, usersById]);

  const roomCounts = useMemo(() => {
    let active = 0;
    let featured = 0;
    let inactive = 0;
    for (const r of rooms) {
      if (r.isActive) active++;
      else inactive++;
      if (r.isFeatured) featured++;
    }
    return { all: rooms.length, active, featured, inactive };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((rm) => {
      if (roomFilter === 'active' && !rm.isActive) return false;
      if (roomFilter === 'featured' && !rm.isFeatured) return false;
      if (roomFilter === 'inactive' && rm.isActive) return false;
      if (!q) return true;
      const idTerm = q.replace(/^id\s*:?\s*/i, '');
      return (
        rm.title.toLowerCase().includes(q) ||
        rm.ownerName.toLowerCase().includes(q) ||
        rm.category.toLowerCase().includes(q) ||
        rm.id.toLowerCase().includes(q) ||
        (idTerm.length > 0 && formatShortRoomId(rm.id).includes(idTerm))
      );
    });
  }, [rooms, roomFilter, roomSearch]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((lg) => {
      if (logFilter === 'economy') {
        if (!lg.action.includes('VIP') && !lg.action.includes('عملات')) return false;
      } else if (logFilter === 'moderation') {
        if (
          !lg.action.includes('رتبة') &&
          !lg.action.includes('إيقاف') &&
          !lg.action.includes('ID') &&
          !lg.action.includes('publicId')
        ) {
          return false;
        }
      } else if (logFilter === 'security') {
        if (
          !lg.action.includes('إنذار') &&
          !lg.action.includes('تنبيه') &&
          !lg.action.includes('مخالفة') &&
          !lg.action.includes('حماية') &&
          !lg.action.includes('صلاحيات') &&
          !lg.action.includes('إيقاف مؤقت')
        ) {
          return false;
        }
      } else if (logFilter === 'content') {
        if (
          !lg.action.includes('بلاغ') &&
          !lg.action.includes('غرفة') &&
          !lg.action.includes('غرف') &&
          !lg.action.includes('إشعار')
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        lg.action.toLowerCase().includes(q) ||
        lg.targetName.toLowerCase().includes(q) ||
        lg.actorName.toLowerCase().includes(q) ||
        lg.details.toLowerCase().includes(q)
      );
    });
  }, [logs, logFilter, logSearch]);

  // Overall statistics matching AdminDashboardStats (server-aggregated when available)
  const stats: AdminDashboardStats = useMemo(() => {
    return {
      members: kpiCounts?.members ?? users.length,
      vip: kpiCounts?.vip ?? memberCounts.vip,
      reports: kpiCounts?.reports ?? reportCounts.pending,
      activeRooms: kpiCounts?.activeRooms ?? roomCounts.active,
    };
  }, [kpiCounts, users.length, memberCounts.vip, reportCounts.pending, roomCounts.active]);

  // User editor actions
  const openEditorForUser = useCallback((u: UserProfile) => {
    const lvl = vipLevelFor(u.vipPoints || 0);
    lastSyncedUserRef.current = u;
    setEditingUser(u);
    setSelectedVipLevel(lvl);
    setCustomPointsInput(String(u.vipPoints || 0));
    setSelectedRole(u.role);
    setSelectedStaffBadgeId(u.staffBadgeId || 'none');
    setCustomStaffBadgeTitle(u.staffBadgeTitle || '');
    setCustomPublicIdInput(String(u.publicId || ''));
    setSelectedPublicIdStyle(resolvePublicIdStyle(u.publicIdStyle).id);
    const curLen = String(u.publicId || '').length;
    setSelectedPublicIdLength(
      PUBLIC_ID_LENGTH_OPTIONS.includes(curLen as PublicIdLength)
        ? (curLen as PublicIdLength)
        : 'custom'
    );
    setPublicIdServerError('');
    setTargetBalance(null);
    setBalanceStatus('loading');
    const reqId = ++walletReqIdRef.current;
    void getDoc(doc(db, 'wallets', u.id))
      .then((snap) => {
        if (walletReqIdRef.current !== reqId) return;
        if (snap.exists()) {
          setTargetBalance((snap.data().balance as number) ?? 0);
          setBalanceStatus('ready');
        } else {
          setTargetBalance(null);
          setBalanceStatus('missing');
        }
      })
      .catch(() => {
        if (walletReqIdRef.current !== reqId) return;
        setBalanceStatus('missing');
      });
  }, []);

  const handleSelectVipPreset = (lvl: number) => {
    setSelectedVipLevel(lvl);
    const pts = lvl === 0 ? 0 : VIP_LEVELS[lvl - 1].totalPoints;
    setCustomPointsInput(String(pts));
  };

  const parsedCustomPoints = useMemo(() => {
    const digits = customPointsInput.replace(/[^0-9]/g, '');
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) ? Math.max(0, Math.min(1000000000, Math.floor(n))) : null;
  }, [customPointsInput]);

  const vipChanged = useMemo(() => {
    if (!editingUser) return false;
    const presetPts = selectedVipLevel === 0 ? 0 : VIP_LEVELS[selectedVipLevel - 1].totalPoints;
    const effectivePoints = parsedCustomPoints ?? presetPts;
    return effectivePoints !== (editingUser.vipPoints || 0);
  }, [editingUser, selectedVipLevel, parsedCustomPoints]);

  const handleSaveVip = async () => {
    if (!editingUser || !vipChanged) return;
    setBusyKey('vip');
    try {
      const presetPts =
        selectedVipLevel === 0 ? 0 : VIP_LEVELS[selectedVipLevel - 1].totalPoints;
      const useCustom =
        parsedCustomPoints !== null && parsedCustomPoints !== presetPts;

      const { newLevel } = await adminSetUserVip({
        actor,
        target: editingUser,
        level: selectedVipLevel,
        customPoints: useCustom ? parsedCustomPoints : undefined,
      });
      setStatsRefreshTick((t) => t + 1);
      showToast(
        `تم تحديث مستوى ${editingUser.displayName} إلى VIP ${newLevel}`,
        'success'
      );
    } catch {
      showToast('تعذر حفظ مستوى VIP، تحقق من الصلاحيات.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const publicIdValidation = useMemo(() => {
    if (!editingUser) return null;
    const trimmed = normalizeAsciiDigits(customPublicIdInput).trim();
    if (trimmed === String(editingUser.publicId)) {
      return { ok: true as const, value: editingUser.publicId, isUnchangedId: true };
    }
    const res = validatePublicIdInput(trimmed, { allowCustom: true });
    if (res.ok === false) {
      return { ok: false as const, error: res.error, isUnchangedId: false };
    }
    return { ok: true as const, value: res.value, isUnchangedId: false };
  }, [editingUser, customPublicIdInput]);

  const publicIdChanged = useMemo(() => {
    if (!editingUser) return false;
    const curStyle = resolvePublicIdStyle(editingUser.publicIdStyle).id;
    const idDiff = normalizeAsciiDigits(customPublicIdInput).trim() !== String(editingUser.publicId);
    const styleDiff = selectedPublicIdStyle !== curStyle;
    return idDiff || styleDiff;
  }, [editingUser, customPublicIdInput, selectedPublicIdStyle]);

  const handleSaveGlobalIdSettings = async () => {
    setSavingIdSettings(true);
    try {
      await adminUpdatePublicIdSettings({
        actor,
        defaultLength: draftDefaultLength,
        defaultStyle: draftDefaultStyle,
      });
      showToast(
        `تم حفظ إعدادات الأرقام الجديدة (${draftDefaultLength} أرقام) — تُطبق على الحسابات الجديدة فقط.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر حفظ إعدادات أرقام الحسابات.', 'error');
    } finally {
      setSavingIdSettings(false);
    }
  };

  const executePublicIdUpdate = async (params: {
    targetUser: UserProfile;
    nextPublicId: number;
    nextStyle: PublicIdStyleId;
  }) => {
    const { targetUser, nextPublicId, nextStyle } = params;
    setBusyKey('publicId');
    setPublicIdServerError('');
    try {
      const updated = await adminUpdateUserPublicId({
        actor,
        target: targetUser,
        newPublicId: nextPublicId,
        newStyle: nextStyle,
      });
      setExtraUsersMap((prev) =>
        prev[targetUser.id]
          ? {
              ...prev,
              [targetUser.id]: {
                ...prev[targetUser.id],
                publicId: updated.publicId,
                publicIdStyle: updated.publicIdStyle,
              },
            }
          : prev
      );
      setEditingUser({
        ...targetUser,
        publicId: updated.publicId,
        publicIdStyle: updated.publicIdStyle,
      });
      setCustomPublicIdInput(String(updated.publicId));
      setSelectedPublicIdStyle(updated.publicIdStyle);
      showToast(
        updated.publicId !== targetUser.publicId
          ? `تم تحديث رقم الحساب للعضو ${targetUser.displayName} إلى ${updated.publicId} بنجاح`
          : `تم تحديث نمط شارة الـ ID للعضو ${targetUser.displayName} بنجاح`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحديث رقم الحساب.';
      setPublicIdServerError(msg);
      showToast(msg, 'error');
      throw err;
    } finally {
      setBusyKey(null);
    }
  };

  const handleSavePublicId = async () => {
    if (!editingUser || !publicIdValidation) return;
    setPublicIdServerError('');
    if (publicIdValidation.ok === false) {
      setPublicIdServerError(publicIdValidation.error);
      showToast(publicIdValidation.error, 'error');
      return;
    }
    const targetNum = publicIdValidation.value;
    if (!publicIdValidation.isUnchangedId) {
      setConfirmState({
        kind: 'update_public_id',
        user: editingUser,
        nextPublicId: targetNum,
        nextStyle: selectedPublicIdStyle,
      });
      return;
    }
    try {
      await executePublicIdUpdate({
        targetUser: editingUser,
        nextPublicId: targetNum,
        nextStyle: selectedPublicIdStyle,
      });
    } catch {
      // toast & inline error already shown
    }
  };

  const handleGenerateRandomPublicId = (
    lenChoice: PublicIdLength | 'custom' = selectedPublicIdLength
  ) => {
    const len: PublicIdLength =
      lenChoice === 'custom' ? publicIdSettings.defaultLength : lenChoice;
    const usedIds = new Set(users.map((u) => u.publicId));
    let candidate = generateRandomPublicId(len);
    for (let i = 0; i < 40; i++) {
      if (!usedIds.has(candidate)) break;
      candidate = generateRandomPublicId(len);
    }
    setCustomPublicIdInput(String(candidate));
    setPublicIdServerError('');
  };

  const executeRoleChange = async (user: UserProfile, nextRole: UserProfile['role']) => {
    setSelectedRole(nextRole);
    setBusyKey('role');
    try {
      await adminSetUserRole({ actor, target: user, role: nextRole });
      setExtraUsersMap((prev) =>
        prev[user.id] ? { ...prev, [user.id]: { ...prev[user.id], role: nextRole } } : prev
      );
      showToast(`تم تغيير رتبة ${user.displayName} إلى ${ROLE_META[nextRole].label}`, 'success');
    } catch (err) {
      setSelectedRole(user.role);
      showToast(err instanceof Error ? err.message : 'تعذر تعديل الرتبة.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequestRoleChange = (nextRole: UserProfile['role']) => {
    if (!editingUser || nextRole === editingUser.role) return;
    if (editingUser.id === actor.id && nextRole !== 'admin') {
      showToast('لا يمكنك خفض رتبة حسابك الإداري بنفسك.', 'error');
      return;
    }
    if (nextRole === 'admin' || editingUser.role === 'admin') {
      setConfirmState({ kind: 'change_role', user: editingUser, nextRole });
      return;
    }
    void executeRoleChange(editingUser, nextRole);
  };

  const staffBadgeChanged = useMemo(() => {
    if (!editingUser) return false;
    const curId: StaffBadgeId = editingUser.staffBadgeId || 'none';
    const curTitle = (editingUser.staffBadgeTitle || '').trim();
    const nextTitle = selectedStaffBadgeId === 'none' ? '' : customStaffBadgeTitle.trim();
    return selectedStaffBadgeId !== curId || nextTitle !== curTitle;
  }, [editingUser, selectedStaffBadgeId, customStaffBadgeTitle]);

  const handleSaveStaffBadge = async () => {
    if (!editingUser || !staffBadgeChanged) return;
    setBusyKey('staffBadge');
    try {
      const nextTitle = selectedStaffBadgeId === 'none' ? '' : customStaffBadgeTitle.trim().slice(0, 32);
      await adminSetUserStaffBadge({
        actor,
        target: editingUser,
        staffBadgeId: selectedStaffBadgeId,
        staffBadgeTitle: nextTitle,
      });
      setExtraUsersMap((prev) =>
        prev[editingUser.id]
          ? {
              ...prev,
              [editingUser.id]: {
                ...prev[editingUser.id],
                staffBadgeId: selectedStaffBadgeId,
                staffBadgeTitle: nextTitle,
              },
            }
          : prev
      );
      setEditingUser((prev) =>
        prev && prev.id === editingUser.id
          ? { ...prev, staffBadgeId: selectedStaffBadgeId, staffBadgeTitle: nextTitle }
          : prev
      );
      const resolved = resolveStaffBadge(selectedStaffBadgeId, nextTitle);
      showToast(
        resolved
          ? `تم منح ${editingUser.displayName} البنر الرسمي: ${resolved.displayTitle}`
          : `تمت إزالة البنر الإداري عن ${editingUser.displayName}`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تحديث البنر الإداري.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const executeBanToggle = async (user: UserProfile, nextBan: boolean) => {
    setBusyKey('ban');
    try {
      await adminToggleUserBan({ actor, target: user, ban: nextBan });
      setExtraUsersMap((prev) =>
        prev[user.id] ? { ...prev, [user.id]: { ...prev[user.id], isBanned: nextBan } } : prev
      );
      if (editingUser?.id === user.id) {
        setEditingUser({ ...user, isBanned: nextBan });
      }
      showToast(
        nextBan
          ? `تم إيقاف حساب ${user.displayName}`
          : `تمت إعادة تفعيل حساب ${user.displayName}`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تغيير حالة الحساب.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequestBanToggle = () => {
    if (!editingUser) return;
    if (editingUser.id === actor.id) {
      showToast('لا يمكنك إيقاف حسابك الشخصي.', 'error');
      return;
    }
    setConfirmState({
      kind: 'toggle_ban',
      user: editingUser,
      nextBan: !editingUser.isBanned,
    });
  };

  const handleGrantCoins = async (delta: number) => {
    if (!editingUser || !delta) return;
    if (balanceStatus === 'missing') {
      showToast('لم يتم تهيئة محفظة هذا المستخدم بعد.', 'error');
      return;
    }
    setBusyKey('coins');
    try {
      const nextBal = await adminGrantCoins({
        actor,
        target: editingUser,
        deltaCoins: delta,
      });
      setTargetBalance(nextBal);
      setBalanceStatus('ready');
      showToast(
        `تم تحديث رصيد ${editingUser.displayName} إلى ${formatNum(nextBal)} عملة`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تعديل الرصيد.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateReport = async (
    rep: UserReport,
    newStatus: 'reviewing' | 'resolved' | 'dismissed'
  ) => {
    if (rep.status === newStatus || busyReportId) return;
    setBusyReportId(rep.id);
    try {
      await adminUpdateReportStatus({
        actor,
        reportId: rep.id,
        status: newStatus,
        summary: REASON_LABELS[rep.reason] || rep.reason,
      });
      setStatsRefreshTick((t) => t + 1);
      const msg =
        newStatus === 'reviewing'
          ? 'تم وضع البلاغ قيد المراجعة'
          : newStatus === 'resolved'
            ? 'تم إغلاق البلاغ كمحلول'
            : 'تم رفض البلاغ';
      showToast(msg, newStatus === 'dismissed' ? 'gold' : 'success');
    } catch {
      showToast('تعذر تحديث حالة البلاغ، حاول مرة أخرى.', 'error');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleToggleRoomFeature = async (rm: VoiceRoom) => {
    if (busyRoomId) return;
    setBusyRoomId(rm.id);
    try {
      const nextFeatured = !rm.isFeatured;
      await adminUpdateRoomFlags({
        actor,
        room: rm,
        patch: { isFeatured: nextFeatured },
        actionLabel: nextFeatured ? 'تمييز الغرفة' : 'إلغاء التمييز',
      });
      showToast(
        nextFeatured ? 'تم تمييز الغرفة في الصدارة' : 'تم إلغاء تمييز الغرفة',
        'success'
      );
    } catch {
      showToast('تعذر تحديث حالة تمييز الغرفة.', 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleToggleRoomActive = async (rm: VoiceRoom) => {
    if (busyRoomId) return;
    setBusyRoomId(rm.id);
    try {
      const nextActive = !rm.isActive;
      await adminUpdateRoomFlags({
        actor,
        room: rm,
        patch: { isActive: nextActive },
        actionLabel: nextActive ? 'تنشيط الغرفة' : 'إيقاف الغرفة',
      });
      setStatsRefreshTick((t) => t + 1);
      showToast(
        nextActive ? 'تم تنشيط الغرفة بنجاح' : 'تم إيقاف الغرفة مؤقتاً',
        nextActive ? 'success' : 'gold'
      );
    } catch {
      showToast('تعذر تغيير حالة تشغيل الغرفة.', 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      if (confirmState.kind === 'delete_room') {
        setBusyRoomId(confirmState.room.id);
        await adminDeleteRoom({ actor, room: confirmState.room });
        setStatsRefreshTick((t) => t + 1);
        showToast(`تم حذف غرفة "${confirmState.room.title}"`, 'success');
      } else if (confirmState.kind === 'toggle_ban') {
        await executeBanToggle(confirmState.user, confirmState.nextBan);
      } else if (confirmState.kind === 'change_role') {
        await executeRoleChange(confirmState.user, confirmState.nextRole);
      } else if (confirmState.kind === 'update_public_id') {
        await executePublicIdUpdate({
          targetUser: confirmState.user,
          nextPublicId: confirmState.nextPublicId,
          nextStyle: confirmState.nextStyle,
        });
      } else if (confirmState.kind === 'disable_all_rooms') {
        const { updatedCount } = await adminSetAllRoomsActive({
          actor,
          isActive: false,
        });
        setStatsRefreshTick((t) => t + 1);
        showToast(
          updatedCount > 0
            ? `تم تعطيل ${formatNum(updatedCount)} غرفة نشطة مؤقتاً`
            : 'لا توجد غرف نشطة حالياً.',
          'gold'
        );
      } else if (confirmState.kind === 'enable_all_rooms') {
        const { updatedCount } = await adminSetAllRoomsActive({
          actor,
          isActive: true,
        });
        setStatsRefreshTick((t) => t + 1);
        showToast(
          updatedCount > 0
            ? `تم إعادة تفعيل ${formatNum(updatedCount)} غرفة بنجاح`
            : 'لا توجد غرف متوقفة حالياً.',
          'success'
        );
      }
      setConfirmState(null);
    } catch (err) {
      if (confirmState.kind !== 'update_public_id') {
        showToast(
          err instanceof Error
            ? err.message
            : 'تعذر إتمام الإجراء، تحقق من الصلاحيات وحاول مجدداً.',
          'error'
        );
      }
    } finally {
      setBusyRoomId(null);
      setConfirmBusy(false);
    }
  };

  const confirmDialogConfig = useMemo(() => {
    if (!confirmState) return null;
    if (confirmState.kind === 'delete_room') {
      const isStarter = STARTER_ROOM_IDS.includes(confirmState.room.id);
      return {
        title: 'تأكيد حذف الغرفة',
        message: isStarter
          ? `الغرفة "${confirmState.room.title}" من الغرف الرئيسية للمنصة (المالك: ${confirmState.room.ownerName}). سيتم حذف الغرفة نهائياً وتسجيل الإجراء في السجل.`
          : `هل تريد حذف غرفة "${confirmState.room.title}" للمالك ${confirmState.room.ownerName} نهائياً؟ هذا الإجراء لا يمكن التراجع عنه.`,
        confirmLabel: 'حذف الغرفة نهائياً',
        tone: 'danger' as const,
      };
    }
    if (confirmState.kind === 'toggle_ban') {
      return confirmState.nextBan
        ? {
            title: 'تأكيد إيقاف الحساب',
            message: `سيتم تعليق حساب "${confirmState.user.displayName}" (ID ${formatPublicId(confirmState.user.publicId)}) ومنعه من استخدام التطبيق حتى يتم فك الإيقاف.`,
            confirmLabel: 'إيقاف الحساب',
            tone: 'danger' as const,
          }
        : {
            title: 'تأكيد فك الإيقاف',
            message: `هل تريد إعادة تفعيل حساب "${confirmState.user.displayName}" (ID ${formatPublicId(confirmState.user.publicId)})؟`,
            confirmLabel: 'إعادة التفعيل',
            tone: 'teal' as const,
          };
    }
    if (confirmState.kind === 'update_public_id') {
      return {
        title: 'تأكيد استبدال رقم الحساب (publicId)',
        message: `سيتم استبدال رقم "${confirmState.user.displayName}" من ${formatPublicId(confirmState.user.publicId)} إلى ${confirmState.nextPublicId} مع الإبقاء على Firebase UID والعلاقات والمحادثات دون تغيير. هل تريد المتابعة؟`,
        confirmLabel: 'تأكيد الاستبدال',
        tone: 'gold' as const,
      };
    }
    if (confirmState.kind === 'disable_all_rooms') {
      return {
        title: 'تأكيد تعطيل جميع الغرف النشطة',
        message: `سيتم تعطيل جميع الغرف النشطة مؤقتاً (${numberFormat.format(stats.activeRooms)} غرفة) وإخفاؤها عن الأعضاء حتى تعيد تفعيلها.`,
        confirmLabel: 'تعطيل الجميع',
        tone: 'danger' as const,
      };
    }
    if (confirmState.kind === 'enable_all_rooms') {
      return {
        title: 'تأكيد إعادة تفعيل الغرف المتوقفة',
        message: 'سيتم إعادة تنشيط جميع الغرف المتوقفة وإظهارها مجدداً لجميع الأعضاء.',
        confirmLabel: 'تفعيل الجميع',
        tone: 'teal' as const,
      };
    }
    return {
      title: 'تأكيد تغيير الصلاحية الإدارية',
      message: `هل تريد تغيير رتبة "${confirmState.user.displayName}" (ID ${formatPublicId(confirmState.user.publicId)}) إلى "${ROLE_META[confirmState.nextRole].label}"؟ سيتم إشعار العضو وتوثيق العملية في السجل.`,
      confirmLabel: 'تأكيد التغيير',
      tone: 'gold' as const,
    };
  }, [confirmState, stats.activeRooms]);

  const renderedMembersList = useMemo(() => {
    return visibleMembers.map((m) => {
      const roleMeta = ROLE_META[m.role] || ROLE_META.member;

      return (
        <article
          key={m.id}
          className="group flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.09] bg-gradient-to-l from-white/[0.045] to-white/[0.018] p-3 transition hover:border-white/20 hover:bg-white/[0.055] sm:flex-nowrap sm:px-4"
        >
          {/* Avatar & Info Button */}
          <button
            type="button"
            onClick={() => openEditorForUser(m.userProfile)}
            className="flex min-w-0 flex-1 items-center gap-3 text-right cursor-pointer"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-white/25 bg-white/[0.08] text-sm font-bold text-white/75">
              {m.avatarUrl ? (
                <img
                  src={m.avatarUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                m.name.slice(0, 1)
              )}
            </span>

            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-bold text-white/90">
                  {m.name}
                </span>
                {m.vipLevel > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/75">
                    <Crown className="h-3 w-3 text-amber-300" />
                    VIP {numberFormat.format(m.vipLevel)}
                  </span>
                )}
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${roleMeta.badgeClass}`}
                >
                  {roleMeta.label}
                </span>
                {m.userProfile.staffBadgeId && m.userProfile.staffBadgeId !== 'none' && (
                  <StaffProfileBanner
                    badgeId={m.userProfile.staffBadgeId}
                    customTitle={m.userProfile.staffBadgeTitle}
                    variant="pill"
                  />
                )}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-white/40">
                <PublicIdBadge
                  publicId={m.publicId}
                  styleId={m.userProfile.publicIdStyle}
                  size="xs"
                />
                <span>{numberFormat.format(m.points)} نقطة</span>
              </span>
            </span>
          </button>

          {/* Status Indicator */}
          <span
            className={`inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-[11px] ${
              m.status === 'online'
                ? 'border-white/20 bg-white/[0.07] text-white/80'
                : m.status === 'suspended'
                  ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                  : 'border-white/[0.09] bg-white/[0.025] text-white/45'
            }`}
          >
            {m.status === 'suspended' ? (
              <Ban className="h-3.5 w-3.5" />
            ) : (
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  m.status === 'online' ? 'bg-emerald-400' : 'bg-white/25'
                }`}
              />
            )}
            {statusLabels[m.status]}
          </span>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditorForUser(m.userProfile)}
              className="flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.035] px-3 text-xs font-semibold text-white/70 hover:border-white/25 hover:bg-white/[0.08] hover:text-white cursor-pointer transition"
            >
              <span>إجراءات</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenUserProfile) {
                  onOpenUserProfile(m.id);
                } else {
                  openEditorForUser(m.userProfile);
                }
              }}
              aria-label={`المزيد عن ${m.name}`}
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.10] bg-white/[0.025] text-white/55 hover:bg-white/[0.08] hover:text-white cursor-pointer transition"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </article>
      );
    });
  }, [visibleMembers, openEditorForUser, onOpenUserProfile]);

  const hasOverlayOpen = Boolean(editingUser || quickSheetOpen || warningTarget || confirmState);

  if (!open) return null;

  const panel = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="لوحة تحكم الإدارة"
      dir="rtl"
      className="fixed inset-0 z-[60] overflow-y-auto bg-[#080809] text-white"
      style={{ colorScheme: 'dark' }}
    >
      <div
        className={`mx-auto w-full max-w-6xl px-4 pb-12 pt-5 sm:px-6 lg:px-8 ${
          hasOverlayOpen ? 'admin-pause-anims' : ''
        }`}
      >
        {/* Luxury Charcoal/Black Header */}
        <header className="mb-6 flex items-center justify-between border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-white/[0.04] text-white/85 shadow-sm">
              <ShieldCheck className="h-5 w-5 text-white/90" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl text-white">
                  لوحة تحكم الإدارة
                </h1>
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold tracking-[0.16em] text-white/70">
                  ADMIN
                </span>
              </div>
              <p className="mt-1 text-xs text-white/40">
                إدارة الأعضاء والغرف والبلاغات
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs tracking-[0.3em] text-white/35 sm:block font-medium">
              FFF KSA
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق لوحة الإدارة"
              className="flex items-center gap-1.5 h-10 px-3.5 rounded-2xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-white/75 hover:text-white transition cursor-pointer active:scale-95 text-xs font-bold"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">إغلاق</span>
            </button>
          </div>
        </header>

        {/* 4 Luxury Stat Cards */}
        <section
          aria-label="إحصائيات الإدارة"
          className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          {[
            {
              label: 'الأعضاء',
              value: stats.members,
              icon: Users,
              tab: 'members' as TabId,
              filter: 'all' as MemberFilterId,
            },
            {
              label: 'VIP',
              value: stats.vip,
              icon: Gem,
              tab: 'members' as TabId,
              filter: 'vip' as MemberFilterId,
            },
            {
              label: 'البلاغات المفتوحة',
              value: stats.reports,
              icon: Flag,
              tab: 'reports' as TabId,
              filter: null,
            },
            {
              label: 'الغرف النشطة',
              value: stats.activeRooms,
              icon: Radio,
              tab: 'rooms' as TabId,
              filter: null,
            },
          ].map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.tab;

            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setActiveTab(item.tab);
                  if (item.filter) setMemberFilter(item.filter);
                }}
                className={`rounded-2xl border text-right p-4 shadow-[0_12px_32px_rgba(0,0,0,0.22)] transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? 'border-white/25 bg-gradient-to-br from-white/[0.09] to-white/[0.03]'
                    : 'border-white/[0.10] bg-gradient-to-br from-white/[0.065] to-white/[0.02] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-white/55">{item.label}</span>
                  <Icon className="h-[18px] w-[18px] text-white/60" />
                </div>
                <p className="mt-4 text-2xl font-bold tabular-nums text-white">
                  {numberFormat.format(item.value)}
                </p>
              </button>
            );
          })}
        </section>

        {/* Quick Admin Action Bar */}
        <section
          aria-label="أدوات التحكم الإدارية السريعة"
          className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          <button
            type="button"
            onClick={() => {
              setQuickSheetMode('broadcast');
              setQuickSheetOpen(true);
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-gradient-to-l from-amber-500/[0.12] via-white/[0.03] to-transparent hover:border-amber-400/55 px-4 py-3 text-right transition cursor-pointer active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-amber-400/18 border border-amber-400/35 text-amber-300 grid place-items-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                  إرسال إشعار عام للجميع
                </p>
                <p className="text-[11px] text-white/50 truncate">
                  بث فوري لجميع الأعضاء أو أعضاء VIP
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-amber-300 shrink-0 px-2.5 py-1 rounded-full bg-amber-400/12 border border-amber-400/25">
              بث سريع
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickSheetMode('rooms');
              setQuickSheetOpen(true);
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-gradient-to-l from-rose-500/[0.12] via-white/[0.03] to-transparent hover:border-rose-500/55 px-4 py-3 text-right transition cursor-pointer active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-rose-500/18 border border-rose-500/35 text-rose-300 grid place-items-center shrink-0">
                <PowerOff className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                  تعطيل الغرف السريع
                </p>
                <p className="text-[11px] text-white/50 truncate tabular-nums">
                  {numberFormat.format(stats.activeRooms)} غرفة نشطة الآن
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-rose-300 shrink-0 px-2.5 py-1 rounded-full bg-rose-500/12 border border-rose-500/25">
              تحكم فوري
            </span>
          </button>
        </section>

        {/* Navigation Tabs */}
        <nav
          aria-label="أقسام الإدارة"
          className="mb-5 grid grid-cols-5 rounded-2xl border border-white/[0.10] bg-white/[0.025] p-1 gap-0.5"
        >
          {adminTabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-xs font-semibold transition cursor-pointer ${
                  selected
                    ? 'border border-white/20 bg-white/[0.10] text-white shadow-inner'
                    : 'text-white/45 hover:bg-white/[0.04] hover:text-white/80'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {tab.id === 'reports' && stats.reports > 0 && (
                  <span className="rounded-full bg-rose-500/80 px-1.5 py-0.2 text-[10px] font-black text-white tabular-nums">
                    {stats.reports}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: MEMBERS */}
        {activeTab === 'members' && (
          <section className="space-y-4">
            {/* Global publicId Configuration Card (New Accounts Only) */}
            <div className="rounded-2xl border border-white/[0.10] bg-gradient-to-br from-white/[0.045] to-white/[0.015] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-extrabold text-teal-300 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-teal-400" />
                    <span>إعدادات أرقام الحسابات الجديدة (publicId)</span>
                  </h3>
                  <p className="text-[11px] text-white/45">
                    يُطبّق طول الرقم والنمط الافتراضي على الحسابات الجديدة فقط دون تغيير الحسابات الحالية.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-1.5">
                  <span className="text-[10px] text-white/45">معاينة:</span>
                  <PublicIdBadge
                    publicId={
                      draftDefaultLength === 3
                        ? 842
                        : draftDefaultLength === 4
                          ? 8429
                          : draftDefaultLength === 5
                            ? 84291
                            : draftDefaultLength === 6
                              ? 842915
                              : draftDefaultLength === 8
                                ? 84291537
                                : 8429153720
                    }
                    styleId={draftDefaultStyle}
                    size="xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5 space-y-1.5">
                  <span className="block text-[11px] font-bold text-white/60">
                    عدد أرقام الحسابات الجديدة
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {PUBLIC_ID_LENGTH_OPTIONS.map((len) => {
                      const active = draftDefaultLength === len;
                      return (
                        <button
                          key={len}
                          type="button"
                          onClick={() => setDraftDefaultLength(len)}
                          className={`min-h-[38px] rounded-xl border text-[11px] font-extrabold tabular-nums transition cursor-pointer ${
                            active
                              ? 'border-teal-400 bg-teal-500/20 text-teal-300'
                              : 'border-white/[0.08] bg-white/[0.03] text-white/60 hover:text-white'
                          }`}
                        >
                          {len} أرقام
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-5 space-y-1.5">
                  <span className="block text-[11px] font-bold text-white/60">
                    النمط الافتراضي للشارة
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PUBLIC_ID_STYLES.map((st) => {
                      const active = draftDefaultStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setDraftDefaultStyle(st.id)}
                          className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                            active
                              ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                              : 'border-white/[0.08] bg-white/[0.03] text-white/65 hover:text-white'
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              st.id === 'monochrome' ? 'border border-white/60' : ''
                            }`}
                            style={
                              st.id === 'monochrome'
                                ? { background: 'linear-gradient(135deg, #FFFFFF 50%, #09090B 50%)' }
                                : { backgroundColor: st.previewSwatch }
                            }
                          />
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <GoldButton
                    size="sm"
                    className="w-full"
                    disabled={
                      savingIdSettings ||
                      (draftDefaultLength === publicIdSettings.defaultLength &&
                        draftDefaultStyle === publicIdSettings.defaultStyle)
                    }
                    onClick={() => void handleSaveGlobalIdSettings()}
                  >
                    {savingIdSettings ? 'جاري الحفظ...' : 'حفظ الإعداد'}
                  </GoldButton>
                </div>
              </div>
            </div>

            {/* Search & Action Bar */}
            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="relative flex-1">
                <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input
                  value={memberSearch}
                  onChange={(event) => setMemberSearch(event.target.value)}
                  placeholder="ابحث بالاسم أو رقم الحساب (publicId)..."
                  className="h-12 w-full rounded-2xl border border-white/[0.10] bg-white/[0.035] pr-11 pl-11 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30 focus:bg-white/[0.055]"
                />
                {memberSearch && (
                  <button
                    type="button"
                    onClick={() => setMemberSearch('')}
                    aria-label="مسح البحث"
                    className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-white/45 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </label>
            </div>

            {/* Filter Pills */}
            <div
              aria-label="تصفية الأعضاء"
              className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
            >
              {memberFilters.map((filter) => {
                const selected = memberFilter === filter.id;
                const count = memberCounts[filter.id];

                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setMemberFilter(filter.id)}
                    className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'border-white/35 bg-white/[0.12] text-white'
                        : 'border-white/[0.09] bg-white/[0.025] text-white/50 hover:border-white/20 hover:text-white/80'
                    }`}
                  >
                    <span>{filter.label}</span>
                    <span className="tabular-nums text-white/40">
                      {numberFormat.format(count)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Members List Header */}
            <div className="flex items-center justify-between pt-1">
              <h2 className="text-sm font-bold text-white/85">قائمة الأعضاء</h2>
              <span className="text-xs text-white/40">
                {numberFormat.format(visibleMembers.length)} عضو
              </span>
            </div>

            {/* Members List Content */}
            {loadingState.users ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-20 rounded-2xl border border-white/[0.08] bg-white/[0.03] animate-pulse"
                  />
                ))}
              </div>
            ) : visibleMembers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 px-4 py-12 text-center">
                <Users className="mx-auto h-7 w-7 text-white/30" />
                <p className="mt-3 text-sm font-semibold text-white/70">
                  ما لقينا أعضاء
                </p>
                <p className="mt-1 text-xs text-white/35">
                  جرّب تغيير البحث أو الفلتر.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {renderedMembersList}
                {hasMoreUsers && (
                  <div className="pt-2 flex justify-center">
                    <SecondaryButton
                      size="sm"
                      disabled={loadingMoreUsers}
                      onClick={() => void handleLoadMoreUsers()}
                    >
                      {loadingMoreUsers ? 'جاري التحميل...' : 'تحميل المزيد من الأعضاء'}
                    </SecondaryButton>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: REPORTS */}
        {activeTab === 'reports' && (
          <section className="space-y-4">
            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
              <input
                value={reportSearch}
                onChange={(event) => setReportSearch(event.target.value)}
                placeholder="ابحث في البلاغات بالسبب أو اسم العضو..."
                className="h-12 w-full rounded-2xl border border-white/[0.10] bg-white/[0.035] pr-11 pl-11 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30 focus:bg-white/[0.055]"
              />
              {reportSearch && (
                <button
                  type="button"
                  onClick={() => setReportSearch('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-white/45 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'pending' as ReportFilterId, label: 'المفتوحة والمراجعة', count: reportCounts.pending },
                { id: 'all' as ReportFilterId, label: 'الكل', count: reportCounts.all },
                { id: 'closed' as ReportFilterId, label: 'المحلولة والمرفوضة', count: reportCounts.closed },
              ].map((f) => {
                const selected = reportFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportFilter(f.id)}
                    className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'border-white/35 bg-white/[0.12] text-white'
                        : 'border-white/[0.09] bg-white/[0.025] text-white/50 hover:border-white/20 hover:text-white/80'
                    }`}
                  >
                    <span>{f.label}</span>
                    <span className="tabular-nums text-white/40">
                      {numberFormat.format(f.count)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Reports List */}
            {loadingState.reports ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-2xl border border-white/[0.08] bg-white/[0.03] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 px-4 py-12 text-center">
                <Flag className="mx-auto h-7 w-7 text-white/30" />
                <p className="mt-3 text-sm font-semibold text-white/70">
                  لا توجد بلاغات
                </p>
                <p className="mt-1 text-xs text-white/35">
                  لا توجد بلاغات تطابق الفلتر أو البحث المختار.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredReports.map((rep) => {
                  const reporter = usersById[rep.reporterId];
                  const targetUser = rep.targetUserId ? usersById[rep.targetUserId] : null;
                  const linkedRoom = rep.roomId ? roomsById[rep.roomId] : undefined;
                  const statusMeta = REPORT_STATUS_META[rep.status] || REPORT_STATUS_META.open;
                  const isBusy = busyReportId === rep.id;

                  return (
                    <article
                      key={rep.id}
                      className="rounded-2xl border border-white/[0.09] bg-gradient-to-l from-white/[0.045] to-white/[0.018] p-4 transition hover:border-white/20 hover:bg-white/[0.055] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-white">
                              {REASON_LABELS[rep.reason] || rep.reason}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="text-[11px] text-white/40 tabular-nums">
                              {formatTimeAgo(rep.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-white/75 leading-relaxed">
                            {rep.details || 'بدون تفاصيل إضافية'}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap text-[11px] text-white/40">
                            <span>
                              المبلِّغ: {reporter ? `${reporter.displayName} (${formatPublicId(reporter.publicId)})` : rep.reporterId}
                            </span>
                            {rep.targetUserId && (
                              <>
                                <span>·</span>
                                <span>
                                  ضد:{' '}
                                  {targetUser
                                    ? `${targetUser.displayName} (${formatPublicId(targetUser.publicId)})`
                                    : rep.targetUserId}
                                </span>
                              </>
                            )}
                            {rep.roomId && (
                              <>
                                <span>·</span>
                                <span>
                                  الغرفة: {linkedRoom ? linkedRoom.title : rep.roomId}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-white/[0.06]">
                        {targetUser && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditorForUser(targetUser)}
                              className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                            >
                              <Shield className="w-3.5 h-3.5 text-amber-300" />
                              <span>إدارة الحساب</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setWarningTarget({
                                  user: targetUser,
                                  initialCategory:
                                    rep.reason === 'underage' ? 'other' : rep.reason,
                                  initialReason:
                                    rep.details?.trim() ||
                                    `بلاغ: ${REASON_LABELS[rep.reason] || rep.reason}`,
                                })
                              }
                              className="h-9 px-3 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 text-orange-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>إصدار إنذار</span>
                            </button>
                          </>
                        )}

                        {linkedRoom && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveTab('rooms');
                              setRoomFilter('all');
                              setRoomSearch(linkedRoom.title);
                            }}
                            className="h-9 px-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                          >
                            <Radio className="w-3.5 h-3.5" />
                            <span>عرض الغرفة</span>
                          </button>
                        )}

                        {rep.status === 'open' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateReport(rep, 'reviewing')}
                            className="h-9 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>قيد المراجعة</span>
                          </button>
                        )}

                        {rep.status !== 'resolved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateReport(rep, 'resolved')}
                            className="h-9 px-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'جاري التحديث...' : 'تم الحل'}</span>
                          </button>
                        )}

                        {rep.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateReport(rep, 'dismissed')}
                            className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] text-white/50 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>رفض</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
                {hasMoreReports && (
                  <div className="pt-2 flex justify-center">
                    <SecondaryButton
                      size="sm"
                      disabled={loadingMoreReports}
                      onClick={() => void handleLoadMoreReports()}
                    >
                      {loadingMoreReports ? 'جاري التحميل...' : 'تحميل المزيد من البلاغات'}
                    </SecondaryButton>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: ROOMS */}
        {activeTab === 'rooms' && (
          <section className="space-y-4">
            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
              <input
                value={roomSearch}
                onChange={(event) => setRoomSearch(event.target.value)}
                placeholder="ابحث باسم الغرفة أو رقم الـ ID أو المالك..."
                className="h-12 w-full rounded-2xl border border-white/[0.10] bg-white/[0.035] pr-11 pl-11 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30 focus:bg-white/[0.055]"
              />
              {roomSearch && (
                <button
                  type="button"
                  onClick={() => setRoomSearch('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-white/45 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Filter Pills + Quick Bulk Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {[
                  { id: 'all' as RoomFilterId, label: 'الكل', count: roomCounts.all },
                  { id: 'active' as RoomFilterId, label: 'النشطة', count: roomCounts.active },
                  { id: 'featured' as RoomFilterId, label: 'المميزة', count: roomCounts.featured },
                  { id: 'inactive' as RoomFilterId, label: 'المتوقفة', count: roomCounts.inactive },
                ].map((f) => {
                  const selected = roomFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRoomFilter(f.id)}
                      className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? 'border-white/35 bg-white/[0.12] text-white'
                          : 'border-white/[0.09] bg-white/[0.025] text-white/50 hover:border-white/20 hover:text-white/80'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="tabular-nums text-white/40">
                        {numberFormat.format(f.count)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {stats.activeRooms > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'disable_all_rooms' })}
                    className="min-h-10 px-3.5 rounded-xl border border-rose-500/35 bg-rose-500/12 hover:bg-rose-500/20 text-rose-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <PowerOff className="w-3.5 h-3.5" />
                    <span>تعطيل جميع النشطة</span>
                  </button>
                )}
                {roomCounts.inactive > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'enable_all_rooms' })}
                    className="min-h-10 px-3.5 rounded-xl border border-teal-500/35 bg-teal-500/12 hover:bg-teal-500/20 text-teal-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>تفعيل المتوقفة</span>
                  </button>
                )}
              </div>
            </div>

            {/* Rooms List */}
            {loadingState.rooms ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-20 rounded-2xl border border-white/[0.08] bg-white/[0.03] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 px-4 py-12 text-center">
                <Radio className="mx-auto h-7 w-7 text-white/30" />
                <p className="mt-3 text-sm font-semibold text-white/70">
                  لا توجد غرف
                </p>
                <p className="mt-1 text-xs text-white/35">
                  لا توجد غرف تطابق البحث أو الفلتر المختار.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRooms.map((rm) => {
                  const isStarter = STARTER_ROOM_IDS.includes(rm.id);
                  const isBusy = busyRoomId === rm.id;

                  return (
                    <article
                      key={rm.id}
                      className="rounded-2xl border border-white/[0.09] bg-gradient-to-l from-white/[0.045] to-white/[0.018] p-3.5 sm:px-4 flex items-center justify-between gap-3 transition hover:border-white/20 hover:bg-white/[0.055]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-white truncate">
                            {rm.title}
                          </span>
                          {rm.isPrivate && (
                            <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          )}
                          {isStarter && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-sky-400/35 bg-sky-400/15 text-sky-300">
                              رئيسية
                            </span>
                          )}
                          {rm.isFeatured && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-400/35 bg-amber-400/15 text-amber-300">
                              مميزة
                            </span>
                          )}
                          {!rm.isActive && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-rose-500/35 bg-rose-500/15 text-rose-300">
                              متوقفة
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/40 mt-1 tabular-nums truncate">
                          ID {formatShortRoomId(rm.id)} · المالك: {rm.ownerName} · الأعضاء: {numberFormat.format(rm.memberCount || 0)} · {rm.category}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          title={rm.isFeatured ? 'إلغاء التمييز' : 'تمييز الغرفة'}
                          aria-label={rm.isFeatured ? 'إلغاء التمييز' : 'تمييز الغرفة'}
                          onClick={() => void handleToggleRoomFeature(rm)}
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer transition disabled:opacity-50 ${
                            rm.isFeatured
                              ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                              : 'bg-white/[0.04] border-white/[0.08] text-white/50 hover:text-white hover:bg-white/[0.08]'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          title={rm.isActive ? 'تعطيل الغرفة' : 'تنشيط الغرفة'}
                          aria-label={rm.isActive ? 'تعطيل الغرفة' : 'تنشيط الغرفة'}
                          onClick={() => void handleToggleRoomActive(rm)}
                          className={`h-10 px-2.5 sm:px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold cursor-pointer transition disabled:opacity-50 ${
                            rm.isActive
                              ? 'bg-rose-500/12 border-rose-500/35 text-rose-300 hover:bg-rose-500/22'
                              : 'bg-teal-500/15 border-teal-500/40 text-teal-300 hover:bg-teal-500/25'
                          }`}
                        >
                          {rm.isActive ? (
                            <PowerOff className="w-3.5 h-3.5" />
                          ) : (
                            <Power className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden sm:inline">
                            {rm.isActive ? 'تعطيل' : 'تفعيل'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          title="حذف الغرفة"
                          aria-label="حذف الغرفة"
                          onClick={() => setConfirmState({ kind: 'delete_room', room: rm })}
                          className="w-10 h-10 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 flex items-center justify-center cursor-pointer transition disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
                {hasMoreRooms && (
                  <div className="pt-2 flex justify-center">
                    <SecondaryButton
                      size="sm"
                      disabled={loadingMoreRooms}
                      onClick={() => void handleLoadMoreRooms()}
                    >
                      {loadingMoreRooms ? 'جاري التحميل...' : 'تحميل المزيد من الغرف'}
                    </SecondaryButton>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: SECURITY & PERMISSIONS */}
        {activeTab === 'security' && (
          <AdminSecurityTab
            actor={actor}
            securityConfig={securityConfig}
            usersById={usersById}
          />
        )}

        {/* TAB 5: AUDIT LOGS */}
        {activeTab === 'log' && (
          <section className="space-y-4">
            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
              <input
                value={logSearch}
                onChange={(event) => setLogSearch(event.target.value)}
                placeholder="ابحث في السجل بالعملية أو اسم العضو أو المنفّذ..."
                className="h-12 w-full rounded-2xl border border-white/[0.10] bg-white/[0.035] pr-11 pl-11 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/30 focus:bg-white/[0.055]"
              />
              {logSearch && (
                <button
                  type="button"
                  onClick={() => setLogSearch('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-white/45 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Filter Pills & Summary Copy */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {[
                  { id: 'all' as LogFilterId, label: 'الكل' },
                  { id: 'economy' as LogFilterId, label: 'VIP والعملات' },
                  { id: 'moderation' as LogFilterId, label: 'الرتب والحظر' },
                  { id: 'security' as LogFilterId, label: 'الأمان والإنذارات' },
                  { id: 'content' as LogFilterId, label: 'البلاغات والغرف' },
                ].map((f) => {
                  const selected = logFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLogFilter(f.id)}
                      className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? f.id === 'security'
                            ? 'border-rose-500/45 bg-rose-500/18 text-rose-200'
                            : 'border-white/35 bg-white/[0.12] text-white'
                          : 'border-white/[0.09] bg-white/[0.025] text-white/50 hover:border-white/20 hover:text-white/80'
                      }`}
                    >
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>

              {filteredLogs.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const summary = filteredLogs
                      .slice(0, 50)
                      .map(
                        (lg) =>
                          `[${formatTimeAgo(lg.createdAt)}] ${lg.action} · ${lg.targetName} — ${lg.details} (بواسطة: ${lg.actorName})`
                      )
                      .join('\n');
                    try {
                      await navigator.clipboard.writeText(summary);
                      showToast('تم نسخ ملخص السجل إلى الحافظة.', 'success');
                    } catch {
                      showToast('تعذر النسخ التلقائي للسجل.', 'error');
                    }
                  }}
                  className="min-h-[38px] px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-bold text-white/80 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5 text-teal-400" />
                  <span>نسخ ملخص السجل</span>
                </button>
              )}
            </div>

            {/* Logs List */}
            {loadingState.logs ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-20 rounded-2xl border border-white/[0.08] bg-white/[0.03] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 px-4 py-12 text-center">
                <History className="mx-auto h-7 w-7 text-white/30" />
                <p className="mt-3 text-sm font-semibold text-white/70">
                  سجل الإجراءات الإدارية فارغ
                </p>
                <p className="mt-1 text-xs text-white/35">
                  لا توجد قيود مطابقة للبحث أو الفلتر المختار.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLogs.map((lg) => (
                  <article
                    key={lg.id}
                    className="rounded-2xl border border-white/[0.09] bg-gradient-to-l from-white/[0.045] to-white/[0.018] p-3.5 sm:px-4 space-y-1.5 transition hover:border-white/20"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-amber-300 truncate">
                        {lg.action} · {lg.targetName}
                      </span>
                      <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                        {formatTimeAgo(lg.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-white/80 leading-relaxed">{lg.details}</p>
                    <p className="text-[11px] text-white/40">بواسطة: {lg.actorName}</p>
                  </article>
                ))}
                {hasMoreLogs && (
                  <div className="pt-2 flex justify-center">
                    <SecondaryButton
                      size="sm"
                      disabled={loadingMoreLogs}
                      onClick={() => void handleLoadMoreLogs()}
                    >
                      {loadingMoreLogs ? 'جاري التحميل...' : 'تحميل المزيد من السجل'}
                    </SecondaryButton>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Member VIP & Permissions Editor Modal (Restyled in Charcoal & Luxury Black) */}
      <BottomSheetModal
        open={Boolean(editingUser)}
        backdropBlur={false}
        onClose={() => {
          if (!confirmState) setEditingUser(null);
        }}
        title={editingUser ? `إدارة ${editingUser.displayName}` : 'إدارة العضو'}
        footer={
          <SecondaryButton
            variant="neutral"
            className="w-full"
            onClick={() => setEditingUser(null)}
          >
            إغلاق
          </SecondaryButton>
        }
      >
        {editingUser && (
          <div className="space-y-4 text-white">
            {/* Live User Preview Card */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GoldAvatar
                  url={editingUser.avatarUrl}
                  name={editingUser.displayName}
                  size="md"
                  frameId={editingUser.activeFrameId}
                  vipLevel={selectedVipLevel}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <VipUsername
                      name={editingUser.displayName}
                      vipLevel={selectedVipLevel}
                      className="font-extrabold text-sm text-white"
                    />
                    <VipBadge level={selectedVipLevel} size="sm" />
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        (ROLE_META[editingUser.role] || ROLE_META.member).badgeClass
                      }`}
                    >
                      {(ROLE_META[editingUser.role] || ROLE_META.member).label}
                    </span>
                    {editingUser.isBanned && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/40">
                        موقوف
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-white/40 tabular-nums">
                    <PublicIdBadge
                      publicId={editingUser.publicId}
                      styleId={editingUser.publicIdStyle}
                      size="xs"
                    />
                    <span>
                      VIP {vipLevelFor(editingUser.vipPoints || 0)} (
                      {numberFormat.format(editingUser.vipPoints || 0)} نقطة)
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-left shrink-0">
                {balanceStatus === 'loading' ? (
                  <span className="text-[11px] text-white/40">جاري التحميل...</span>
                ) : balanceStatus === 'missing' ? (
                  <span className="text-[11px] text-white/40">محفظة غير مفعّلة</span>
                ) : (
                  <span className="text-xs font-extrabold text-amber-300 tabular-nums">
                    {numberFormat.format(targetBalance ?? 0)} عملة
                  </span>
                )}
              </div>
            </div>

            {/* Public ID Management Card */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-teal-300 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-teal-400" />
                  <span>إدارة رقم الحساب الظاهر ومظهره (publicId)</span>
                </h4>
                <span
                  className="text-[10px] text-white/40 font-mono truncate max-w-[180px]"
                  title={`Firebase UID: ${editingUser.id}`}
                >
                  UID: {editingUser.id.slice(0, 10)}...
                </span>
              </div>
              <p className="text-[11px] text-[#9A9AA6] leading-relaxed">
                يمكنك اختيار طول للتوليد السريع (مثل 3 أرقام) أو كتابة أي رقم مخصص تريده مباشرة (من 1 إلى 10 أرقام). تبقى جميع العلاقات والمحادثات والغرف مرتبطة بـ Firebase UID الثابت.
              </p>

              {/* Digit Length Selector for Editing / Generating */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-white/60 ml-1">الطول / التخصيص:</span>
                {PUBLIC_ID_LENGTH_OPTIONS.map((len) => {
                  const active = selectedPublicIdLength === len;
                  return (
                    <button
                      key={len}
                      type="button"
                      onClick={() => {
                        setSelectedPublicIdLength(len);
                        setPublicIdServerError('');
                      }}
                      className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-extrabold tabular-nums transition cursor-pointer ${
                        active
                          ? 'border-teal-400 bg-teal-500/20 text-teal-300'
                          : 'border-white/[0.08] bg-white/[0.03] text-white/60 hover:text-white'
                      }`}
                    >
                      {len} أرقام
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPublicIdLength('custom');
                    setPublicIdServerError('');
                  }}
                  className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${
                    selectedPublicIdLength === 'custom'
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/[0.08] bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  تخصيص حر
                </button>
              </div>

              {/* Number Input + Random Generator */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={10}
                  value={customPublicIdInput}
                  onChange={(e) => {
                    const normalized = normalizeAsciiDigits(e.target.value)
                      .replace(/[^0-9]/g, '')
                      .slice(0, 10);
                    setCustomPublicIdInput(normalized);
                    if (PUBLIC_ID_LENGTH_OPTIONS.includes(normalized.length as PublicIdLength)) {
                      setSelectedPublicIdLength(normalized.length as PublicIdLength);
                    } else if (normalized.length > 0) {
                      setSelectedPublicIdLength('custom');
                    }
                    setPublicIdServerError('');
                  }}
                  placeholder={
                    selectedPublicIdLength === 'custom'
                      ? 'اكتب أي رقم مخصص (1 إلى 10 أرقام)...'
                      : `أدخل رقماً مخصصاً أو ولّد ${selectedPublicIdLength} أرقام...`
                  }
                  className="flex-1 min-w-[160px] min-h-[42px] px-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-bold font-mono text-white tabular-nums text-right focus:outline-none focus:border-teal-400"
                />
                <button
                  type="button"
                  onClick={() => handleGenerateRandomPublicId(selectedPublicIdLength)}
                  className="min-h-[42px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-teal-300 cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {selectedPublicIdLength === 'custom'
                      ? 'توليد رقم عشوائي'
                      : `توليد ${selectedPublicIdLength} أرقام`}
                  </span>
                </button>
              </div>

              {/* Preset Style Selector */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-white/60">نمط الشارة (ألوان محددة مسبقاً):</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {PUBLIC_ID_STYLES.map((st) => {
                    const active = selectedPublicIdStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedPublicIdStyle(st.id)}
                        className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          active
                            ? 'border-amber-400/75 bg-amber-400/15 text-amber-200'
                            : 'border-white/[0.08] bg-white/[0.03] text-white/65 hover:text-white'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            st.id === 'monochrome' ? 'border border-white/60' : ''
                          }`}
                          style={
                            st.id === 'monochrome'
                              ? { background: 'linear-gradient(135deg, #FFFFFF 50%, #09090B 50%)' }
                              : { backgroundColor: st.previewSwatch }
                          }
                        />
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Instant Preview */}
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0B10] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-white/50">المعاينة الفورية:</span>
                  <span className="text-[10px] font-bold text-teal-300/80 tabular-nums">
                    ({(customPublicIdInput.trim() || String(editingUser.publicId)).length} أرقام)
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <VipUsername
                    name={editingUser.displayName}
                    vipLevel={selectedVipLevel}
                    className="text-xs font-extrabold text-white"
                  />
                  <PublicIdBadge
                    publicId={customPublicIdInput.trim() || editingUser.publicId}
                    styleId={selectedPublicIdStyle}
                    size="md"
                  />
                </div>
              </div>

              {/* Validation or Server Conflict Error */}
              {(publicIdServerError ||
                (publicIdValidation && !publicIdValidation.ok && customPublicIdInput.trim() !== '')) && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>
                    {publicIdServerError ||
                      (publicIdValidation && !publicIdValidation.ok ? publicIdValidation.error : '')}
                  </span>
                </div>
              )}

              <div className="flex justify-end">
                <GoldButton
                  size="sm"
                  disabled={
                    busyKey === 'publicId' ||
                    !publicIdChanged ||
                    (publicIdValidation !== null && !publicIdValidation.ok)
                  }
                  onClick={() => void handleSavePublicId()}
                >
                  {busyKey === 'publicId' ? 'جاري الحفظ...' : 'حفظ الـ ID والنمط'}
                </GoldButton>
              </div>
            </div>

            {/* VIP Level Selector */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>تغيير مستوى الـ VIP</span>
                </h4>
                <span className="text-xs font-bold text-teal-300 tabular-nums">
                  المختار: VIP {selectedVipLevel}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[220px] overflow-y-auto p-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => handleSelectVipPreset(0)}
                  className={`min-h-[44px] px-2 rounded-xl border flex items-center justify-center text-xs font-bold transition cursor-pointer ${
                    selectedVipLevel === 0
                      ? 'border-teal-400 bg-teal-500/20 text-teal-300'
                      : 'border-white/[0.08] bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  VIP 0
                </button>
                {VIP_LEVELS.map((v) => {
                  const active = selectedVipLevel === v.level;
                  return (
                    <button
                      key={v.level}
                      type="button"
                      onClick={() => handleSelectVipPreset(v.level)}
                      className={`min-h-[44px] px-2 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                        active
                          ? 'border-teal-400 bg-teal-500/20 scale-[1.02]'
                          : 'border-white/[0.08] bg-white/[0.03] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <VipBadge level={v.level} size="sm" staticMode />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  max={1000000000}
                  value={customPointsInput}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setCustomPointsInput(raw);
                    const n = Number(raw);
                    if (Number.isFinite(n) && n >= 0) {
                      setSelectedVipLevel(vipLevelFor(n));
                    }
                  }}
                  placeholder="نقاط VIP مخصصة"
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-bold text-white tabular-nums text-right focus:outline-none focus:border-white/30"
                />
                <GoldButton
                  size="sm"
                  disabled={busyKey === 'vip' || !vipChanged}
                  onClick={() => void handleSaveVip()}
                >
                  {busyKey === 'vip' ? 'جاري الحفظ...' : `حفظ VIP ${selectedVipLevel}`}
                </GoldButton>
              </div>
            </div>

            {/* Role / Rank Selector */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-teal-400" />
                  <span>رتبة العضو في التطبيق</span>
                </h4>
                {editingUser.id === actor.id && (
                  <span className="text-[10px] text-white/40">حسابك الحالي</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['member', 'moderator', 'admin'] as const).map((r) => {
                  const active = selectedRole === r;
                  const selfDemoteLocked = editingUser.id === actor.id && r !== 'admin';
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={busyKey === 'role' || selfDemoteLocked}
                      onClick={() => handleRequestRoleChange(r)}
                      className={`min-h-[42px] rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'border-teal-400 bg-teal-500/20 text-teal-300'
                          : 'border-white/[0.08] bg-white/[0.03] text-white/50 hover:text-white'
                      }`}
                    >
                      {ROLE_META[r].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Official Staff / Admin Profile Banner Control */}
            <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-b from-amber-500/[0.06] to-white/[0.02] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>البنر الإداري الرسمي على البروفايل</span>
                </h4>
                <span className="text-[10px] font-semibold text-white/45">
                  يُمنح من الإدارة فقط
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStaffBadgeId('none');
                    setCustomStaffBadgeTitle('');
                  }}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                    selectedStaffBadgeId === 'none'
                      ? 'border-white/45 bg-white/15 text-white'
                      : 'border-white/[0.08] bg-white/[0.03] text-white/55 hover:text-white'
                  }`}
                >
                  بدون بنر
                </button>
                {STAFF_BADGE_CATALOG.map((preset) => {
                  const active = selectedStaffBadgeId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedStaffBadgeId(preset.id)}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        active
                          ? 'scale-[1.02] text-white'
                          : 'border-white/[0.08] bg-white/[0.03] text-white/70 hover:text-white'
                      }`}
                      style={
                        active
                          ? {
                              borderColor: preset.accentHex,
                              background: `${preset.secondaryHex}35`,
                              boxShadow: `0 0 12px ${preset.accentHex}33`,
                            }
                          : undefined
                      }
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: preset.accentHex }}
                      />
                      <span className="truncate">{preset.title}</span>
                    </button>
                  );
                })}
              </div>

              {selectedStaffBadgeId !== 'none' && (() => {
                const activePreset = STAFF_BADGE_CATALOG.find(
                  (p) => p.id === selectedStaffBadgeId
                );
                return (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-white/60 mb-1">
                        مسمى مخصص للبنر (اختياري — حتى 32 حرفاً)
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={customStaffBadgeTitle}
                        onChange={(e) => setCustomStaffBadgeTitle(e.target.value)}
                        placeholder={activePreset?.title || 'مثال: رئيس الرقابة العامة'}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                      />
                      {activePreset?.titlePresets && activePreset.titlePresets.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {activePreset.titlePresets.map((presetLabel) => {
                            const isSelected = customStaffBadgeTitle.trim() === presetLabel;
                            return (
                              <button
                                key={presetLabel}
                                type="button"
                                onClick={() => setCustomStaffBadgeTitle(presetLabel)}
                                className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer ${
                                  isSelected
                                    ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                                    : 'border-white/10 bg-white/[0.04] text-white/65 hover:text-white hover:border-white/25'
                                }`}
                              >
                                {presetLabel}
                              </button>
                            );
                          })}
                          {customStaffBadgeTitle && (
                            <button
                              type="button"
                              onClick={() => setCustomStaffBadgeTitle('')}
                              className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.02] text-[10.5px] font-bold text-white/45 hover:text-white transition cursor-pointer"
                            >
                              الافتراضي
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-white/50">
                          معاينة حية كما سيظهر للجميع:
                        </span>
                        <div className="inline-flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5 gap-0.5">
                          {(
                            [
                              { id: 'banner', label: 'بنر كامل' },
                              { id: 'compact', label: 'مختصر' },
                              { id: 'pill', label: 'شارة' },
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setStaffPreviewVariant(mode.id)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                                staffPreviewVariant === mode.id
                                  ? 'bg-amber-400/20 text-amber-200'
                                  : 'text-white/45 hover:text-white/80'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-black/30 p-3 flex items-center justify-center">
                        <StaffProfileBanner
                          badgeId={selectedStaffBadgeId}
                          customTitle={customStaffBadgeTitle}
                          variant={staffPreviewVariant}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="flex justify-end">
                <GoldButton
                  size="sm"
                  disabled={busyKey === 'staffBadge' || !staffBadgeChanged}
                  onClick={() => void handleSaveStaffBadge()}
                >
                  {busyKey === 'staffBadge'
                    ? 'جاري الحفظ...'
                    : selectedStaffBadgeId === 'none'
                      ? 'إزالة البنر'
                      : 'حفظ البنر الإداري'}
                </GoldButton>
              </div>
            </div>

            {/* Coins Grant & Ban Toggle */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>الرصيد والحالة الإدارية</span>
              </h4>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busyKey === 'coins' || balanceStatus === 'missing'}
                  onClick={() => void handleGrantCoins(10000)}
                  className="min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/10 text-white text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 transition"
                >
                  +10,000
                </button>
                <button
                  type="button"
                  disabled={busyKey === 'coins' || balanceStatus === 'missing'}
                  onClick={() => void handleGrantCoins(100000)}
                  className="min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/10 text-white text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 transition"
                >
                  +100,000
                </button>
                <button
                  type="button"
                  disabled={busyKey === 'coins' || balanceStatus === 'missing'}
                  onClick={() => void handleGrantCoins(1000000)}
                  className="min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/10 text-white text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 transition"
                >
                  +1,000,000
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  dir="ltr"
                  value={customCoinsDelta}
                  onChange={(e) => setCustomCoinsDelta(e.target.value)}
                  placeholder="مبلغ مخصص (+ أو -)"
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-bold text-white tabular-nums text-right focus:outline-none focus:border-white/30"
                />
                <SecondaryButton
                  size="sm"
                  disabled={busyKey === 'coins' || balanceStatus === 'missing'}
                  onClick={() => {
                    const val = Math.trunc(Number(customCoinsDelta));
                    if (!Number.isFinite(val) || val === 0) {
                      showToast('أدخل مبلغاً صحيحاً غير صفري.', 'error');
                      return;
                    }
                    void handleGrantCoins(val);
                  }}
                >
                  {busyKey === 'coins' ? 'جاري التنفيذ...' : 'تطبيق'}
                </SecondaryButton>
              </div>

              {editingUser.id !== actor.id && (
                <button
                  type="button"
                  disabled={busyKey === 'ban'}
                  onClick={handleRequestBanToggle}
                  className={`w-full min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50 ${
                    editingUser.isBanned
                      ? 'border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                  }`}
                >
                  {editingUser.isBanned ? (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>إلغاء إيقاف الحساب</span>
                    </>
                  ) : (
                    <>
                      <Ban className="w-4 h-4" />
                      <span>إيقاف وحظر الحساب</span>
                    </>
                  )}
                </button>
              )}
              {editingUser.id !== actor.id && (
                <button
                  type="button"
                  onClick={() =>
                    setWarningTarget({
                      user: editingUser,
                      initialCategory: 'other',
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-orange-500/40 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>إصدار إنذار متدرج للعضو</span>
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheetModal>

      <IssueWarningSheet
        open={Boolean(warningTarget)}
        onClose={() => setWarningTarget(null)}
        actor={actor}
        target={warningTarget?.user || null}
        autoBanStrikeLimit={securityConfig.autoBanStrikeLimit}
        initialCategory={warningTarget?.initialCategory}
        initialReason={warningTarget?.initialReason}
        onIssued={(res) => {
          if (res.autoBanned && editingUser && warningTarget?.user.id === editingUser.id) {
            setEditingUser({ ...editingUser, isBanned: true });
          }
        }}
      />

      <QuickAdminControlsSheet
        open={quickSheetOpen}
        onClose={() => setQuickSheetOpen(false)}
        actor={actor}
        initialMode={quickSheetMode}
        onChanged={() => setStatsRefreshTick((t) => t + 1)}
      />

      {/* Safety Confirmation Modal for Destructive / Privileged Actions */}
      <ConfirmDialogModal
        open={Boolean(confirmState && confirmDialogConfig)}
        onClose={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        title={confirmDialogConfig?.title || ''}
        message={confirmDialogConfig?.message || ''}
        confirmLabel={confirmDialogConfig?.confirmLabel || 'تأكيد'}
        tone={confirmDialogConfig?.tone || 'teal'}
        loading={confirmBusy}
        onConfirm={executeConfirmAction}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(panel, document.body) : panel;
};
