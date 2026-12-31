import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Award,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  Lock,
  Megaphone,
  Mic,
  MicOff,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  ShieldOff,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  Volume2,
  Wallpaper,
} from 'lucide-react';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import {
  ROOM_COVER_BANNERS,
  ROOM_LOGO_PRESETS,
  compressRoomImageFile,
} from './RoomEditAppearanceModal';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  DEFAULT_ROOM_MOD_PERMISSIONS,
  RoomAuditLog,
  RoomBan,
  RoomChatPermission,
  RoomMember,
  RoomModPermissions,
  RoomSeatPermission,
  UserProfile,
  VoiceRoom,
  formatTimeAgo,
} from '../../types/app';
import { ConfirmDialogModal, GoldAvatar, GoldButton, SecondaryButton, VipBadge, VipUsername, useToast } from '../ui/LuxUI';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

export interface RoomBackgroundOption {
  id: string;
  label: string;
  desc: string;
  bgClass: string;
  swatchStyle: string;
}

export const ROOM_BACKGROUNDS: RoomBackgroundOption[] = [
  {
    id: 'default',
    label: 'داكن كلاسيكي',
    desc: 'خلفية هادئة داكنة مطابقة للتصميم الأساسي',
    bgClass: 'bg-[#141418]',
    swatchStyle: 'linear-gradient(135deg, #141418 0%, #24242E 100%)',
  },
  {
    id: 'emerald_night',
    label: 'ليل زمردي',
    desc: 'تدرج فيروزي عميق مريح للعين',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#0F3B36_0%,#11191D_55%,#0C0E12_100%)]',
    swatchStyle: 'linear-gradient(135deg, #0D9488 0%, #11191D 100%)',
  },
  {
    id: 'royal_gold',
    label: 'فخامة ذهبية',
    desc: 'لمعة كهرمانية دافئة للـ Rooms الراقية',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#3D2C10_0%,#181512_55%,#101014_100%)]',
    swatchStyle: 'linear-gradient(135deg, #D97706 0%, #181512 100%)',
  },
  {
    id: 'midnight_indigo',
    label: 'سماء منتصف الليل',
    desc: 'تدرج ليلي أزرق بنفسجي عميق',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#231B4B_0%,#141422_55%,#0E0E14_100%)]',
    swatchStyle: 'linear-gradient(135deg, #4F46E5 0%, #141422 100%)',
  },
  {
    id: 'crimson_velvet',
    label: 'مخمل قرمزي',
    desc: 'إضاءة دافئة لأمسيات الطرب والتحديات',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#451726_0%,#1A1217_55%,#111014_100%)]',
    swatchStyle: 'linear-gradient(135deg, #E11D48 0%, #1A1217 100%)',
  },
  {
    id: 'ocean_deep',
    label: 'أعماق المحيط',
    desc: 'أزرق سماوي هادئ مع تباين مريح',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#10324A_0%,#101A24_55%,#0D1016_100%)]',
    swatchStyle: 'linear-gradient(135deg, #0284C7 0%, #101A24 100%)',
  },
];

const ROOM_CATEGORIES = [
  'Room عام',
  'دردشة وسوالف',
  'موسيقى وطرب',
  'شعر وأدب',
  'فعاليات',
];

type SettingsSubView =
  | 'main'
  | 'announcements'
  | 'logo'
  | 'cover'
  | 'background'
  | 'seats'
  | 'lock'
  | 'members'
  | 'requests'
  | 'moderators'
  | 'muted'
  | 'mod_permissions'
  | 'audit_logs'
  | 'blacklist';

export const RoomSettingsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  room: VoiceRoom;
  profile: UserProfile;
  isOwner: boolean;
  members: RoomMember[];
  bans: RoomBan[];
  globalMutedSeats: number[];
  firstOpenSeatIdx: number | null;
  seatsLockedAll?: boolean;
  canMuteAll?: boolean;
  canLockAllSeats?: boolean;
  canClearStage?: boolean;
  onMuteAllSeats?: () => Promise<void>;
  onClearStage?: () => Promise<void>;
  onToggleLockAllSeats?: () => Promise<void>;
  onSaveSettings: (params: {
    title: string;
    logoUrl: string;
    category: string;
    announcement: string;
    isFeatured: boolean;
    coverUrl: string;
    backgroundId: string;
    seatCount: 4 | 8 | 12 | 16;
    seatPermission: RoomSeatPermission;
    chatPermission: RoomChatPermission;
    modPermissions: RoomModPermissions;
    hostSeatReserved: boolean;
    vipSeatIndex: number;
    vipSeatMinLevel: number;
  }) => Promise<void>;
  onSetPassword: (password: string | null) => Promise<void>;
  onToggleSeatLock: (seatIndex: number) => Promise<void>;
  onToggleGlobalSeatMute: (seatIndex: number) => Promise<void>;
  onModerateMember: (
    member: RoomMember,
    action: 'mute' | 'unmute' | 'remove_from_seat' | 'kick' | 'ban' | 'make_moderator' | 'remove_moderator'
  ) => Promise<void>;
  onInviteToSeat: (member: RoomMember, seatIndex: number) => Promise<void>;
  onDismissHandRaise: (userId: string) => Promise<void>;
  onUnbanUser: (userId: string) => Promise<void>;
  onClearChat: () => Promise<void>;
}> = ({
  open,
  onClose,
  room,
  isOwner,
  members,
  bans,
  globalMutedSeats,
  firstOpenSeatIdx,
  seatsLockedAll = false,
  canMuteAll,
  canLockAllSeats,
  canClearStage,
  onMuteAllSeats,
  onClearStage,
  onToggleLockAllSeats,
  onSaveSettings,
  onSetPassword,
  onToggleSeatLock,
  onToggleGlobalSeatMute,
  onModerateMember,
  onInviteToSeat,
  onDismissHandRaise,
  onUnbanUser,
  onClearChat,
}) => {
  const [subView, setSubView] = useState<SettingsSubView>('main');

  // Editable draft state (mirrors Firestore room doc when opened)
  const [editTitle, setEditTitle] = useState(room.title);
  const [editLogoUrl, setEditLogoUrl] = useState(room.logoUrl || '');
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [editCategory, setEditCategory] = useState(room.category);
  const [editAnnouncement, setEditAnnouncement] = useState(room.announcement);
  const [editFeatured, setEditFeatured] = useState(room.isFeatured);
  const [editCoverUrl, setEditCoverUrl] = useState(room.coverUrl || '');
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [editBackgroundId, setEditBackgroundId] = useState(room.backgroundId || 'default');
  const [editSeatCount, setEditSeatCount] = useState<4 | 8 | 12 | 16>(room.seatCount || 16);
  const [editSeatPermission, setEditSeatPermission] = useState<RoomSeatPermission>(
    room.seatPermission || 'all'
  );
  const [editChatPermission, setEditChatPermission] = useState<RoomChatPermission>(
    room.chatPermission || 'all'
  );
  const [editModPerms, setEditModPerms] = useState<RoomModPermissions>(
    room.modPermissions || DEFAULT_ROOM_MOD_PERMISSIONS
  );
  const [editHostSeatReserved, setEditHostSeatReserved] = useState<boolean>(
    Boolean(room.hostSeatReserved)
  );
  const [editVipSeatIndex, setEditVipSeatIndex] = useState<number>(
    typeof room.vipSeatIndex === 'number' ? room.vipSeatIndex : -1
  );
  const [editVipSeatMinLevel, setEditVipSeatMinLevel] = useState<number>(
    typeof room.vipSeatMinLevel === 'number' && room.vipSeatMinLevel >= 1
      ? room.vipSeatMinLevel
      : 3
  );

  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [quickActionBusy, setQuickActionBusy] = useState<'mute' | 'clear' | 'lock' | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoPreviewError, setLogoPreviewError] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [clearChatConfirmOpen, setClearChatConfirmOpen] = useState(false);
  const [clearStageConfirmOpen, setClearStageConfirmOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<RoomAuditLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const { showToast } = useToast();
  useBodyScrollLock(open);

  // Sync draft state whenever settings opens
  useEffect(() => {
    if (!open) return;
    setSubView('main');
    setEditTitle(room.title);
    setEditLogoUrl(room.logoUrl || '');
    setLogoUrlInput(room.logoUrl && room.logoUrl.startsWith('http') ? room.logoUrl : '');
    setLogoPreviewError(false);
    setEditCategory(room.category);
    setEditAnnouncement(room.announcement);
    setEditFeatured(room.isFeatured);
    setEditCoverUrl(room.coverUrl || '');
    setCoverUrlInput(room.coverUrl && room.coverUrl.startsWith('http') ? room.coverUrl : '');
    setCoverPreviewError(false);
    setEditBackgroundId(room.backgroundId || 'default');
    setEditSeatCount(room.seatCount || 16);
    setEditSeatPermission(room.seatPermission || 'all');
    setEditChatPermission(room.chatPermission || 'all');
    setEditModPerms(room.modPermissions || DEFAULT_ROOM_MOD_PERMISSIONS);
    setEditHostSeatReserved(Boolean(room.hostSeatReserved));
    setEditVipSeatIndex(typeof room.vipSeatIndex === 'number' ? room.vipSeatIndex : -1);
    setEditVipSeatMinLevel(
      typeof room.vipSeatMinLevel === 'number' && room.vipSeatMinLevel >= 1
        ? room.vipSeatMinLevel
        : 3
    );
    setNewPassword('');
    setMemberSearch('');
  }, [
    open,
    room.title,
    room.logoUrl,
    room.category,
    room.announcement,
    room.isFeatured,
    room.coverUrl,
    room.backgroundId,
    room.seatCount,
    room.seatPermission,
    room.chatPermission,
    room.modPermissions,
    room.hostSeatReserved,
    room.vipSeatIndex,
    room.vipSeatMinLevel,
  ]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Escape key closes subview or modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (subView !== 'main') setSubView('main');
        else onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, subView]);

  // Live audit logs listener when viewing audit_logs
  useEffect(() => {
    if (!open || subView !== 'audit_logs') return;
    setLoadingLogs(true);
    const q = query(
      collection(db, 'voiceRooms', room.id, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({ ...(d.data() as Omit<RoomAuditLog, 'id'>), id: d.id }))
        );
        setLoadingLogs(false);
      },
      (err) => {
        setLoadingLogs(false);
        handleFirestoreError(err, OperationType.LIST, `voiceRooms/${room.id}/auditLogs`);
      }
    );
    return unsub;
  }, [open, subView, room.id]);

  const effectiveModPerms = room.modPermissions || DEFAULT_ROOM_MOD_PERMISSIONS;
  const canLockSeats = isOwner || effectiveModPerms.canLockSeats;
  const canMuteMembers = isOwner || effectiveModPerms.canMuteMembers;
  const canKickBan = isOwner || effectiveModPerms.canKickBan;
  const canClearChat = isOwner || effectiveModPerms.canClearChat;
  const allowMuteAll = canMuteAll ?? canMuteMembers;
  const allowLockAll = canLockAllSeats ?? canLockSeats;
  const allowClearStage = canClearStage ?? canKickBan;
  const removableSeatedCount = useMemo(
    () =>
      members.filter(
        (m) => m.seatNumber !== null && m.userId !== room.ownerId && m.role !== 'host'
      ).length,
    [members, room.ownerId]
  );

  const isDirty = useMemo(() => {
    const baseMod = room.modPermissions || DEFAULT_ROOM_MOD_PERMISSIONS;
    const baseHostReserved = Boolean(room.hostSeatReserved);
    const baseVipIdx = typeof room.vipSeatIndex === 'number' ? room.vipSeatIndex : -1;
    const baseVipMin =
      typeof room.vipSeatMinLevel === 'number' && room.vipSeatMinLevel >= 1
        ? room.vipSeatMinLevel
        : 3;
    return (
      editTitle.trim() !== room.title.trim() ||
      editLogoUrl !== (room.logoUrl || '') ||
      editCategory !== room.category ||
      editAnnouncement.trim() !== room.announcement.trim() ||
      editFeatured !== room.isFeatured ||
      editCoverUrl !== (room.coverUrl || '') ||
      editBackgroundId !== (room.backgroundId || 'default') ||
      editSeatCount !== (room.seatCount || 16) ||
      editSeatPermission !== (room.seatPermission || 'all') ||
      editChatPermission !== (room.chatPermission || 'all') ||
      editHostSeatReserved !== baseHostReserved ||
      editVipSeatIndex !== baseVipIdx ||
      editVipSeatMinLevel !== baseVipMin ||
      JSON.stringify(editModPerms) !== JSON.stringify(baseMod)
    );
  }, [
    editTitle,
    editLogoUrl,
    editCategory,
    editAnnouncement,
    editFeatured,
    editCoverUrl,
    editBackgroundId,
    editSeatCount,
    editSeatPermission,
    editChatPermission,
    editHostSeatReserved,
    editVipSeatIndex,
    editVipSeatMinLevel,
    editModPerms,
    room,
  ]);

  const raisedRequests = useMemo(() => members.filter((m) => m.handRaised), [members]);
  const roomModerators = useMemo(
    () => members.filter((m) => m.userId === room.ownerId || m.role === 'host' || m.role === 'moderator'),
    [members, room.ownerId]
  );
  const mutedMembers = useMemo(
    () => members.filter((m) => m.mutedByModerator || (m.seatNumber !== null && m.isMuted)),
    [members]
  );

  const filteredMembers = useMemo(() => {
    const term = memberSearch.trim().toLowerCase();
    if (!term) return members;
    return members.filter((m) => m.displayName.toLowerCase().includes(term));
  }, [members, memberSearch]);

  if (!open) return null;

  const handleSaveAll = async () => {
    if (!isOwner) {
      onClose();
      return;
    }
    if (!editTitle.trim()) {
      showToast('اسم الغرفة لا يمكن أن يكون فارغاً.', 'error');
      return;
    }
    setSaving(true);
    try {
      const normalizedVipSeat =
        editVipSeatIndex >= 0 && editVipSeatIndex < editSeatCount ? editVipSeatIndex : -1;
      await onSaveSettings({
        title: editTitle.trim(),
        logoUrl: editLogoUrl,
        category: editCategory,
        announcement: editAnnouncement.trim(),
        isFeatured: editFeatured,
        coverUrl: editCoverUrl,
        backgroundId: editBackgroundId,
        seatCount: editSeatCount,
        seatPermission: editSeatPermission,
        chatPermission: editChatPermission,
        modPermissions: editModPerms,
        hostSeatReserved: editHostSeatReserved,
        vipSeatIndex: normalizedVipSeat,
        vipSeatMinLevel: editVipSeatMinLevel,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('الرجاء اختيار ملف صورة صالح.', 'error');
      return;
    }
    setUploadingLogo(true);
    try {
      const compressed = await compressRoomImageFile(file, 'square');
      setLogoPreviewError(false);
      setEditLogoUrl(compressed);
      setLogoUrlInput('');
      showToast('تم اختيار الشعار — اضغط «حفظ» لتطبيقه.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحميل الشعار.';
      showToast(msg, 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCoverFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('الرجاء اختيار ملف صورة صالح.', 'error');
      return;
    }
    setUploadingCover(true);
    try {
      const compressed = await compressRoomImageFile(file, 'wide');
      setCoverPreviewError(false);
      setEditCoverUrl(compressed);
      setCoverUrlInput('');
      showToast('تم اختيار الغلاف — اضغط «حفظ» لتطبيقه.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحميل الصورة.';
      showToast(msg, 'error');
    } finally {
      setUploadingCover(false);
    }
  };

  const activeBg =
    ROOM_BACKGROUNDS.find((b) => b.id === editBackgroundId) || ROOM_BACKGROUNDS[0];

  const subViewTitles: Record<SettingsSubView, string> = {
    main: 'إعدادات الغرفة',
    announcements: 'الإعلانات والتصنيف',
    logo: 'شعار الغرفة',
    cover: 'صورة الغلاف',
    background: 'خلفية الغرفة',
    seats: 'عدد المقاعد والأقفال',
    lock: 'قفل الغرفة',
    members: `الأعضاء (${members.length})`,
    requests: `الطلبات (${raisedRequests.length})`,
    moderators: `المشرفون (${roomModerators.length})`,
    muted: `المكتومون (${mutedMembers.length + globalMutedSeats.length})`,
    mod_permissions: 'صلاحيات المشرفين',
    audit_logs: 'سجل إجراءات المشرفين',
    blacklist: `القائمة السوداء (${bans.length})`,
  };

  const requireOwnerToast = () => {
    showToast('هذا الإعداد متاح لمالك الغرفة فقط.', 'error');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إعدادات الغرفة"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#121217] md:bg-black/75 md:backdrop-blur-sm animate-[fadeIn_0.18s_ease-out]"
    >
      <div className="w-full h-full md:h-[88dvh] md:max-w-lg bg-[#121217] md:border md:border-white/[0.08] md:rounded-3xl flex flex-col overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)] animate-[pushSlideInRTL_0.24s_cubic-bezier(0.22,1,0.36,1)] md:animate-[modalScaleIn_0.2s_cubic-bezier(0.16,1,0.3,1)]">
        {/* Top Bar matching reference video */}
        <header className="shrink-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.85rem,env(safe-area-inset-top))] pb-3 border-b border-white/[0.06] bg-[#16161C]/95 flex items-center justify-between gap-3">
          {subView === 'main' ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[48px] min-h-[36px] text-sm font-bold text-[#D4D4DC] hover:text-white text-right cursor-pointer"
              >
                إلغاء
              </button>
              <h3 className="text-base font-extrabold text-white truncate">إعدادات الغرفة</h3>
              <button
                type="button"
                disabled={!isOwner || !isDirty || saving}
                onClick={() => void handleSaveAll()}
                className={`min-w-[48px] min-h-[36px] text-sm font-extrabold text-left transition-colors ${
                  isOwner && isDirty && !saving
                    ? 'text-[#2DD4BF] hover:text-[#5EEAD4] cursor-pointer'
                    : 'text-[#5A5A66] cursor-default'
                }`}
              >
                {saving ? '...' : 'حفظ'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSubView('main')}
                className="min-w-[48px] min-h-[36px] inline-flex items-center gap-1 text-sm font-bold text-[#2DD4BF] hover:text-[#5EEAD4] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
                <span>رجوع</span>
              </button>
              <h3 className="text-base font-extrabold text-white truncate">
                {subViewTitles[subView]}
              </h3>
              <button
                type="button"
                onClick={() => setSubView('main')}
                className="min-w-[48px] min-h-[36px] text-sm font-bold text-[#D4D4DC] hover:text-white text-left cursor-pointer"
              >
                تم
              </button>
            </>
          )}
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
          {subView === 'main' && (
            <>
              {/* 0. تحكم سريع بالمايكات والصوت */}
              {(onMuteAllSeats || onClearStage || onToggleLockAllSeats) && (
                <div>
                  <p className="text-xs font-semibold text-[#8E8E9B] px-1.5 mb-1.5">
                    التحكم السريع بالمايكات
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {onMuteAllSeats && (
                      <button
                        type="button"
                        disabled={quickActionBusy !== null}
                        onClick={async () => {
                          if (!allowMuteAll) {
                            showToast('ليس لديك صلاحية كتم المايكات.', 'error');
                            return;
                          }
                          setQuickActionBusy('mute');
                          try {
                            await onMuteAllSeats();
                          } finally {
                            setQuickActionBusy(null);
                          }
                        }}
                        className={`min-h-[70px] rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-[0.97] disabled:opacity-60 ${
                          globalMutedSeats.length > 0
                            ? 'bg-[#F0516B]/15 border-[#F0516B]/40 text-[#FF8599]'
                            : 'bg-[#1E1E26] border-white/[0.06] text-white hover:bg-[#252530]'
                        }`}
                      >
                        {globalMutedSeats.length > 0 ? (
                          <Volume2 className="w-5 h-5 text-[#FF8599]" />
                        ) : (
                          <MicOff className="w-5 h-5 text-[#2DD4BF]" />
                        )}
                        <span className="text-[11px] font-bold leading-tight text-center">
                          {globalMutedSeats.length > 0 ? 'فك كتم الكل' : 'كتم الجميع'}
                        </span>
                      </button>
                    )}

                    {onClearStage && (
                      <button
                        type="button"
                        disabled={quickActionBusy !== null}
                        onClick={() => {
                          if (!allowClearStage) {
                            showToast('ليس لديك صلاحية إنزال الأعضاء.', 'error');
                            return;
                          }
                          if (removableSeatedCount === 0) {
                            showToast('لا يوجد متحدثون على المقاعد لإنزالهم.', 'gold');
                            return;
                          }
                          setClearStageConfirmOpen(true);
                        }}
                        className="min-h-[70px] rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1.5 border bg-[#1E1E26] border-white/[0.06] text-white hover:bg-[#252530] transition-all cursor-pointer active:scale-[0.97] disabled:opacity-60"
                      >
                        <UserMinus className="w-5 h-5 text-[#F5B82E]" />
                        <span className="text-[11px] font-bold leading-tight text-center">
                          إنزال الكل
                          {removableSeatedCount > 0 ? ` (${removableSeatedCount})` : ''}
                        </span>
                      </button>
                    )}

                    {onToggleLockAllSeats && (
                      <button
                        type="button"
                        disabled={quickActionBusy !== null}
                        onClick={async () => {
                          if (!allowLockAll) {
                            showToast('ليس لديك صلاحية قفل المقاعد.', 'error');
                            return;
                          }
                          setQuickActionBusy('lock');
                          try {
                            await onToggleLockAllSeats();
                          } finally {
                            setQuickActionBusy(null);
                          }
                        }}
                        className={`min-h-[70px] rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-[0.97] disabled:opacity-60 ${
                          seatsLockedAll
                            ? 'bg-[#F5B82E]/15 border-[#F5B82E]/45 text-[#F6E3A1]'
                            : 'bg-[#1E1E26] border-white/[0.06] text-white hover:bg-[#252530]'
                        }`}
                      >
                        {seatsLockedAll ? (
                          <Unlock className="w-5 h-5 text-[#F5B82E]" />
                        ) : (
                          <Lock className="w-5 h-5 text-[#2DD4BF]" />
                        )}
                        <span className="text-[11px] font-bold leading-tight text-center">
                          {seatsLockedAll ? 'فتح المقاعد' : 'قفل المقاعد'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 1. الغرفة (Room Title + الإعلانات) */}
              <div>
                <p className="text-xs font-semibold text-[#8E8E9B] px-1.5 mb-1.5">الغرفة</p>
                <div className="bg-[#1E1E26] rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
                  <div className="px-4 py-1">
                    <input
                      type="text"
                      maxLength={60}
                      disabled={!isOwner}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="اسم الغرفة..."
                      className="w-full min-h-[44px] bg-transparent text-sm font-bold text-white placeholder:text-[#6E6E7C] outline-none disabled:opacity-70"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('announcements')}
                    className="w-full min-h-[50px] px-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-sm font-bold text-white">
                      <Megaphone className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                      <span>الإعلانات</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-sm text-[#8E8E9B] tabular-nums">
                      <span>{editAnnouncement.trim() ? '1' : '0'}</span>
                      <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                    </span>
                  </button>
                </div>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5">
                  الجميع في الغرفة سيرى الاسم الجديد.
                </p>
              </div>

              {/* 2. شعار الغرفة وصورة الغلاف */}
              <div className="bg-[#1E1E26] rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
                <button
                  type="button"
                  onClick={() => (isOwner ? setSubView('logo') : requireOwnerToast())}
                  className="w-full min-h-[54px] hover:bg-white/[0.03] px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <Camera className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>شعار الغرفة</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <img
                      src={editLogoUrl || editCoverUrl || partyImg}
                      alt="شعار الغرفة"
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-lg object-cover bg-[#2A2A35] border border-white/10"
                    />
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => (isOwner ? setSubView('cover') : requireOwnerToast())}
                  className="w-full min-h-[54px] hover:bg-white/[0.03] px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <ImageIcon className="w-4 h-4 text-[#F5B82E] shrink-0" />
                    <span>صورة الغلاف</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {editCoverUrl ? (
                      <img
                        src={editCoverUrl}
                        alt="صورة الغلاف"
                        referrerPolicy="no-referrer"
                        className="w-12 h-8 rounded-lg object-cover bg-[#2A2A35] border border-white/10"
                      />
                    ) : (
                      <span className="text-xs text-[#8E8E9B]">غير محددة</span>
                    )}
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>
              </div>

              {/* 3. خلفية الغرفة */}
              <div>
                <button
                  type="button"
                  onClick={() => (isOwner ? setSubView('background') : requireOwnerToast())}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#24242E] rounded-2xl px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <Wallpaper className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>خلفية الغرفة</span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-[#8E8E9B]">
                    <span
                      className="w-5 h-5 rounded-md border border-white/15 shrink-0"
                      style={{ background: activeBg.swatchStyle }}
                    />
                    <span>{activeBg.label}</span>
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5">
                  الصورة أو التدرج خلف الغرفة. يراها كل من في الغرفة.
                </p>
              </div>

              {/* 4. عدد المقاعد */}
              <div>
                <button
                  type="button"
                  onClick={() => setSubView('seats')}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#24242E] rounded-2xl px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <LayoutGrid className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>عدد المقاعد</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-[#8E8E9B] tabular-nums">
                    <span>{editSeatCount} مقاعد</span>
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>
              </div>

              {/* 5. من يمكنه الجلوس */}
              <div>
                <p className="text-xs font-semibold text-[#8E8E9B] px-1.5 mb-1.5">
                  من يمكنه الجلوس
                </p>
                <div className="bg-[#1E1E26] p-1 rounded-2xl grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'all', label: 'الجميع' },
                      { id: 'members', label: 'الأعضاء فقط' },
                    ] as const
                  ).map((opt) => {
                    const active = editSeatPermission === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (!isOwner) return requireOwnerToast();
                          setEditSeatPermission(opt.id);
                        }}
                        className={`min-h-[40px] rounded-xl text-sm transition-all cursor-pointer ${
                          active
                            ? 'bg-[#353542] text-white font-bold shadow-sm'
                            : 'text-[#C8C8D4] hover:text-white font-semibold'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5b. حجز المقاعد (مقعد المضيف ومقعد VIP) */}
              <div>
                <p className="text-xs font-semibold text-[#8E8E9B] px-1.5 mb-1.5">
                  حجز المقاعد الخاصة
                </p>
                <div className="bg-[#1E1E26] rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isOwner) return requireOwnerToast();
                      setEditHostSeatReserved((prev) => {
                        const next = !prev;
                        if (next && editVipSeatIndex === 0) {
                          setEditVipSeatIndex(editSeatCount >= 2 ? 1 : -1);
                        }
                        return next;
                      });
                    }}
                    className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-right">
                      <Crown className="w-4 h-4 text-[#F5B82E] shrink-0" />
                      <span className="flex flex-col">
                        <span className="text-sm font-bold text-white">حجز مقعد المضيف (1)</span>
                        <span className="text-[11px] text-[#8E8E9B]">
                          لا يجلس عليه إلا المالك والمشرفون
                        </span>
                      </span>
                    </span>
                    <span
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                        editHostSeatReserved ? 'bg-[#F5B82E]' : 'bg-[#353542]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                          editHostSeatReserved ? 'left-0.5' : 'right-0.5'
                        }`}
                      />
                    </span>
                  </button>

                  <div className="px-4 py-3 space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isOwner) return requireOwnerToast();
                        setEditVipSeatIndex((prev) =>
                          prev >= 0 ? -1 : editSeatCount >= 2 ? 1 : 0
                        );
                      }}
                      className="w-full flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-right">
                        <Shield className="w-4 h-4 text-[#C084FC] shrink-0" />
                        <span className="flex flex-col">
                          <span className="text-sm font-bold text-white">تخصيص مقعد VIP</span>
                          <span className="text-[11px] text-[#8E8E9B]">
                            {editVipSeatIndex >= 0
                              ? `المقعد ${editVipSeatIndex + 1} · VIP ${editVipSeatMinLevel}+`
                              : 'معطّل حالياً'}
                          </span>
                        </span>
                      </span>
                      <span
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                          editVipSeatIndex >= 0 ? 'bg-[#C084FC]' : 'bg-[#353542]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                            editVipSeatIndex >= 0 ? 'left-0.5' : 'right-0.5'
                          }`}
                        />
                      </span>
                    </button>

                    {editVipSeatIndex >= 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                        <div>
                          <p className="text-[11px] font-semibold text-[#A0A0B0] mb-1.5">
                            رقم المقعد المحجوز
                          </p>
                          <div className="grid grid-cols-8 gap-1">
                            {Array.from({ length: editSeatCount }).map((_, idx) => {
                              const selected = editVipSeatIndex === idx;
                              const isHostReserved = editHostSeatReserved && idx === 0;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={!isOwner || isHostReserved}
                                  onClick={() => setEditVipSeatIndex(idx)}
                                  className={`h-8 rounded-lg text-xs font-bold tabular-nums transition-all cursor-pointer disabled:opacity-35 ${
                                    selected
                                      ? 'bg-[#C084FC] text-[#180E24] shadow-sm'
                                      : 'bg-white/[0.05] text-[#D4D4E0] hover:bg-white/[0.1]'
                                  }`}
                                >
                                  {idx + 1}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <p className="text-[11px] font-semibold text-[#A0A0B0] mb-1.5">
                            أقل مستوى VIP مسموح
                          </p>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 3, 5, 7, 10, 15, 21, 23].map((lvl) => {
                              const selected = editVipSeatMinLevel === lvl;
                              return (
                                <button
                                  key={lvl}
                                  type="button"
                                  disabled={!isOwner}
                                  onClick={() => setEditVipSeatMinLevel(lvl)}
                                  className={`h-8 rounded-lg text-xs font-bold tabular-nums transition-all cursor-pointer disabled:opacity-60 ${
                                    selected
                                      ? lvl === 23
                                        ? 'bg-black text-white border border-white/85 shadow-[0_0_12px_rgba(255,255,255,0.38)]'
                                        : 'bg-[#C084FC] text-[#180E24] shadow-sm'
                                      : 'bg-white/[0.05] text-[#D4D4E0] hover:bg-white/[0.1]'
                                  }`}
                                >
                                  V{lvl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5">
                  تُطبَّق قواعد الحجز تلقائياً للجميع — المشرفون والمالك مستثنون.
                </p>
              </div>

              {/* 6. من يمكنه الدردشة */}
              <div>
                <p className="text-xs font-semibold text-[#8E8E9B] px-1.5 mb-1.5">
                  من يمكنه الدردشة
                </p>
                <div className="bg-[#1E1E26] p-1 rounded-2xl grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'all', label: 'الجميع' },
                      { id: 'members', label: 'الأعضاء فقط' },
                      { id: 'moderators', label: 'المشرفون فقط' },
                    ] as const
                  ).map((opt) => {
                    const active = editChatPermission === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (!isOwner) return requireOwnerToast();
                          setEditChatPermission(opt.id);
                        }}
                        className={`min-h-[40px] rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${
                          active
                            ? 'bg-[#353542] text-white font-bold shadow-sm'
                            : 'text-[#C8C8D4] hover:text-white font-semibold'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 7. قفل الغرفة */}
              <div>
                <button
                  type="button"
                  onClick={() => (isOwner ? setSubView('lock') : requireOwnerToast())}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#24242E] rounded-2xl px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <Lock className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>قفل الغرفة</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-[#8E8E9B]">
                    <span>
                      {room.isPrivate ? 'مقفلة بكلمة مرور' : 'يمكن لأي شخص الدخول'}
                    </span>
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>
              </div>

              {/* 8. الأعضاء / الطلبات / المشرفون / المكتومون */}
              <div className="bg-[#1E1E26] rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setSubView('members')}
                  className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <Users className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>الأعضاء</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-[#8E8E9B] tabular-nums">
                    <span>{members.length}</span>
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('requests')}
                  className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <UserPlus className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>الطلبات</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs tabular-nums">
                    {raisedRequests.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F5B82E]/20 text-[#F5B82E] font-extrabold">
                        {raisedRequests.length}
                      </span>
                    )}
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('moderators')}
                  className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <Award className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>المشرفون</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-[#8E8E9B] tabular-nums">
                    <span>{roomModerators.length}</span>
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('muted')}
                  className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <MicOff className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>المكتومون</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-[#8E8E9B] tabular-nums">
                    <span>{mutedMembers.length + globalMutedSeats.length}</span>
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>
              </div>

              {/* 9. صلاحيات المشرفين */}
              <div>
                <button
                  type="button"
                  onClick={() => setSubView('mod_permissions')}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#24242E] rounded-2xl px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <SlidersHorizontal className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>صلاحيات المشرفين</span>
                  </span>
                  <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                </button>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5 leading-relaxed">
                  أضبط لكل إجراء على مستوى الغرفة كلها، وليس لكل شخص.
                </p>
              </div>

              {/* 10. سجل إجراءات المشرفين */}
              <div>
                <button
                  type="button"
                  onClick={() => setSubView('audit_logs')}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#24242E] rounded-2xl px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <ScrollText className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>سجل إجراءات المشرفين</span>
                  </span>
                  <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                </button>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5">
                  من فعل ماذا في هذه الغرفة، ومتى.
                </p>
              </div>

              {/* 11. القائمة السوداء */}
              <div>
                <button
                  type="button"
                  onClick={() => setSubView('blacklist')}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#24242E] rounded-2xl px-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-sm font-bold text-white">
                    <UserX className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                    <span>القائمة السوداء</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-[#8E8E9B] tabular-nums">
                    {bans.length > 0 && <span>{bans.length}</span>}
                    <ChevronLeft className="w-4 h-4 text-[#6E6E7C]" />
                  </span>
                </button>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5 leading-relaxed">
                  الأشخاص المحظورون من هذه الغرفة، منفصلة عن قائمتك السوداء الشخصية في حسابي ← الإعدادات.
                </p>
              </div>

              {/* 12. مسح المحادثة */}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    if (!canClearChat) {
                      showToast('صلاحية مسح المحادثة معطلة من مالك الغرفة.', 'error');
                      return;
                    }
                    setClearChatConfirmOpen(true);
                  }}
                  className="w-full min-h-[52px] bg-[#1E1E26] hover:bg-[#2A1D24] rounded-2xl px-4 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-[#FB7185] shrink-0" />
                  <span className="text-sm font-bold text-[#FB7185]">مسح المحادثة</span>
                </button>
                <p className="text-xs text-[#7C7C88] px-1.5 mt-1.5">
                  يحذف كل الرسائل للجميع في الغرفة.
                </p>
              </div>
            </>
          )}

          {/* SUBVIEW: الإعلانات والتصنيف */}
          {subView === 'announcements' && (
            <div className="space-y-4">
              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-2.5">
                <label className="block text-xs font-bold text-[#9A9AA6]">نص إعلان الغرفة</label>
                <textarea
                  maxLength={300}
                  rows={4}
                  disabled={!isOwner}
                  value={editAnnouncement}
                  onChange={(e) => setEditAnnouncement(e.target.value)}
                  placeholder="اكتب إعلان الغرفة الترحيبي الذي يظهر للجميع عند الدخول..."
                  className="w-full bg-[#121217] border border-white/10 focus:border-[#2DD4BF] rounded-xl p-3 text-sm text-white outline-none resize-none disabled:opacity-70"
                />
                <p className="text-[11px] text-[#7C7C88] tabular-nums text-left">
                  {editAnnouncement.length} / 300
                </p>
              </div>

              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-2.5">
                <label className="block text-xs font-bold text-[#9A9AA6]">تصنيف الغرفة</label>
                <div className="flex flex-wrap gap-2">
                  {ROOM_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      disabled={!isOwner}
                      onClick={() => setEditCategory(cat)}
                      className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        editCategory === cat
                          ? 'bg-[#2DD4BF]/20 text-[#2DD4BF] border border-[#2DD4BF]/45'
                          : 'bg-[#121217] text-[#9A9AA6] border border-white/[0.06]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {isOwner && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={editFeatured}
                  onClick={() => setEditFeatured((v) => !v)}
                  className="w-full bg-[#1E1E26] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="text-sm font-bold text-white">تمييز الغرفة في الواجهة الرئيسية</span>
                  <span
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      editFeatured ? 'bg-[#2DD4BF] justify-start' : 'bg-white/15 justify-end'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow" />
                  </span>
                </button>
              )}

              {isOwner && isDirty && (
                <GoldButton
                  size="lg"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="w-full"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                </GoldButton>
              )}
            </div>
          )}

          {/* SUBVIEW: شعار الغرفة */}
          {subView === 'logo' && (
            <div className="space-y-4">
              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="relative w-24 h-24 rounded-2xl overflow-hidden bg-[#121217] border border-white/10 shrink-0">
                    <img
                      src={logoPreviewError ? partyImg : editLogoUrl || partyImg}
                      alt="معاينة شعار الغرفة"
                      referrerPolicy="no-referrer"
                      onLoad={() => setLogoPreviewError(false)}
                      onError={() => {
                        if (editLogoUrl) setLogoPreviewError(true);
                      }}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1.5 left-1.5 w-7 h-7 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white">
                      <Camera className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <input
                      ref={logoFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleLogoFilePicked(e)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoFileInputRef.current?.click()}
                      className="w-full min-h-[42px] px-4 rounded-xl bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/25 border border-[#2DD4BF]/35 text-[#2DD4BF] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>{uploadingLogo ? 'جاري التحميل...' : 'اختيار شعار من الجهاز'}</span>
                    </button>

                    {editLogoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditLogoUrl('');
                          setLogoUrlInput('');
                          setLogoPreviewError(false);
                        }}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-[#121217] hover:bg-white/[0.06] text-[#9A9AA6] hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة الشعار الافتراضي</span>
                      </button>
                    )}
                  </div>
                </div>

                {logoPreviewError && editLogoUrl && (
                  <p className="text-xs font-bold text-[#FF8C90]">
                    تعذّر عرض الرابط — تأكد من أنه رابط صورة مباشر (JPG / PNG) أو اختر صورة من جهازك.
                  </p>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#9A9AA6]">رابط شعار مباشر</label>
                  <input
                    type="text"
                    inputMode="url"
                    maxLength={2000}
                    dir="ltr"
                    value={logoUrlInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLogoPreviewError(false);
                      setLogoUrlInput(val);
                      setEditLogoUrl(val.trim());
                    }}
                    placeholder="https://..."
                    className="w-full min-h-[42px] bg-[#121217] border border-white/10 focus:border-[#2DD4BF] rounded-xl px-3.5 text-xs text-white placeholder:text-[#6E6E7C] outline-none"
                  />
                </div>
              </div>

              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#9A9AA6]">شعارات جاهزة سريعة</p>
                <div className="grid grid-cols-4 gap-2.5">
                  {ROOM_LOGO_PRESETS.map((preset) => {
                    const active = editLogoUrl === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setLogoPreviewError(false);
                          setEditLogoUrl(preset.url);
                          setLogoUrlInput('');
                        }}
                        className={`relative h-16 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                          active
                            ? 'border-[#2DD4BF] ring-2 ring-[#2DD4BF]/40'
                            : 'border-white/10 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={preset.url || partyImg}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[10px] font-bold text-white py-0.5 text-center">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isDirty && (
                <GoldButton
                  size="lg"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="w-full"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ الشعار'}
                </GoldButton>
              )}
            </div>
          )}

          {/* SUBVIEW: صورة الغلاف */}
          {subView === 'cover' && (
            <div className="space-y-4">
              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="relative w-32 h-20 rounded-2xl overflow-hidden bg-[#121217] border border-white/10 shrink-0 flex items-center justify-center">
                    {editCoverUrl && !coverPreviewError ? (
                      <img
                        src={editCoverUrl}
                        alt="معاينة صورة الغلاف"
                        referrerPolicy="no-referrer"
                        onLoad={() => setCoverPreviewError(false)}
                        onError={() => setCoverPreviewError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] font-bold text-[#7C7C88]">بدون غلاف</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleCoverFilePicked(e)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploadingCover}
                      onClick={() => coverFileInputRef.current?.click()}
                      className="w-full min-h-[42px] px-4 rounded-xl bg-[#F5B82E]/15 hover:bg-[#F5B82E]/25 border border-[#F5B82E]/35 text-[#F5B82E] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>{uploadingCover ? 'جاري التحميل...' : 'اختيار غلاف من الجهاز'}</span>
                    </button>

                    {editCoverUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditCoverUrl('');
                          setCoverUrlInput('');
                          setCoverPreviewError(false);
                        }}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-[#121217] hover:bg-white/[0.06] text-[#9A9AA6] hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إزالة الغلاف</span>
                      </button>
                    )}
                  </div>
                </div>

                {coverPreviewError && editCoverUrl && (
                  <p className="text-xs font-bold text-[#FF8C90]">
                    تعذّر عرض الرابط — تأكد من أنه رابط صورة مباشر (JPG / PNG) أو اختر صورة من جهازك.
                  </p>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#9A9AA6]">رابط صورة الغلاف المباشر</label>
                  <input
                    type="text"
                    inputMode="url"
                    maxLength={2000}
                    dir="ltr"
                    value={coverUrlInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCoverPreviewError(false);
                      setCoverUrlInput(val);
                      setEditCoverUrl(val.trim());
                    }}
                    placeholder="https://..."
                    className="w-full min-h-[42px] bg-[#121217] border border-white/10 focus:border-[#F5B82E] rounded-xl px-3.5 text-xs text-white placeholder:text-[#6E6E7C] outline-none"
                  />
                </div>
              </div>

              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#9A9AA6]">أغلفة جاهزة سريعة</p>
                <div className="grid grid-cols-4 gap-2.5">
                  {ROOM_COVER_BANNERS.map((preset) => {
                    const active = editCoverUrl === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setCoverPreviewError(false);
                          setEditCoverUrl(preset.url);
                          setCoverUrlInput('');
                        }}
                        className={`relative h-16 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                          active
                            ? 'border-[#F5B82E] ring-2 ring-[#F5B82E]/40'
                            : 'border-white/10 opacity-80 hover:opacity-100'
                        }`}
                      >
                        {preset.url ? (
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#1C2A2E] to-[#141418]" />
                        )}
                        <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[10px] font-bold text-white py-0.5 text-center">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isDirty && (
                <GoldButton
                  size="lg"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="w-full"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ الغلاف'}
                </GoldButton>
              )}
            </div>
          )}

          {/* SUBVIEW: خلفية الغرفة */}
          {subView === 'background' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {ROOM_BACKGROUNDS.map((bg) => {
                  const active = editBackgroundId === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setEditBackgroundId(bg.id)}
                      className={`rounded-2xl p-3 text-right border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#24242E] border-[#2DD4BF] ring-2 ring-[#2DD4BF]/30'
                          : 'bg-[#1E1E26] border-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      <div
                        className="h-20 rounded-xl mb-2.5 border border-white/10 flex items-start justify-end p-2"
                        style={{ background: bg.swatchStyle }}
                      >
                        {active && (
                          <span className="w-6 h-6 rounded-full bg-[#2DD4BF] text-black flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-extrabold text-white">{bg.label}</p>
                      <p className="text-[11px] text-[#8E8E9B] mt-0.5 leading-snug">{bg.desc}</p>
                    </button>
                  );
                })}
              </div>

              {isOwner && isDirty && (
                <GoldButton
                  size="lg"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="w-full"
                >
                  {saving ? 'جاري الحفظ...' : 'تطبيق الخلفية وحفظها'}
                </GoldButton>
              )}
            </div>
          )}

          {/* SUBVIEW: عدد المقاعد والأقفال */}
          {subView === 'seats' && (
            <div className="space-y-4">
              {isOwner && (
                <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-2.5">
                  <p className="text-xs font-bold text-[#9A9AA6]">عدد مقاعد المايك في الغرفة</p>
                  <div className="grid grid-cols-4 gap-2">
                    {([4, 8, 12, 16] as const).map((count) => {
                      const active = editSeatCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setEditSeatCount(count)}
                          className={`min-h-[44px] rounded-xl text-sm font-extrabold tabular-nums border cursor-pointer ${
                            active
                              ? 'bg-[#2DD4BF]/20 border-[#2DD4BF] text-[#2DD4BF]'
                              : 'bg-[#121217] border-white/10 text-white'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#9A9AA6]">
                  قفل وفتح المقاعد (1–{editSeatCount})
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {Array.from({ length: editSeatCount }, (_, s) => s).map((s) => {
                    const locked = room.lockedSeats?.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={!canLockSeats}
                        onClick={() => void onToggleSeatLock(s)}
                        className={`h-11 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                          locked
                            ? 'bg-[#E5484D]/20 border-[#E5484D]/50 text-[#FF8C90]'
                            : 'bg-[#121217] border-white/10 text-white hover:border-[#2DD4BF]/40'
                        }`}
                      >
                        {locked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-[#2DD4BF]" />
                        )}
                        <span className="tabular-nums">{s + 1}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isOwner && isDirty && (
                <GoldButton
                  size="lg"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="w-full"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ عدد المقاعد'}
                </GoldButton>
              )}
            </div>
          )}

          {/* SUBVIEW: قفل الغرفة */}
          {subView === 'lock' && (
            <div className="space-y-4">
              <div className="bg-[#1E1E26] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-white">حالة قفل الغرفة</span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      room.isPrivate
                        ? 'bg-[#F5B82E]/20 text-[#F5B82E]'
                        : 'bg-[#2DD4BF]/15 text-[#2DD4BF]'
                    }`}
                  >
                    {room.isPrivate ? 'مقفلة بكلمة مرور' : 'مفتوحة للجميع'}
                  </span>
                </div>

                <input
                  type="password"
                  maxLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="أدخل كلمة مرور جديدة (4 إلى 12 حرفاً)"
                  className="w-full min-h-[44px] bg-[#121217] border border-white/10 focus:border-[#2DD4BF] rounded-xl px-3.5 text-sm text-white outline-none"
                />

                <div className="flex items-center gap-2.5">
                  <GoldButton
                    size="md"
                    disabled={newPassword.trim().length < 4}
                    onClick={async () => {
                      await onSetPassword(newPassword.trim());
                      setNewPassword('');
                    }}
                    className="flex-1"
                  >
                    {room.isPrivate ? 'تحديث كلمة المرور' : 'قفل الغرفة بكلمة مرور'}
                  </GoldButton>

                  {room.isPrivate && (
                    <SecondaryButton
                      variant="teal"
                      onClick={() => void onSetPassword(null)}
                    >
                      فتح الغرفة
                    </SecondaryButton>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUBVIEW: الأعضاء */}
          {subView === 'members' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="ابحث عن عضو..."
                  className="w-full min-h-[42px] bg-[#1E1E26] border border-white/[0.06] focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
                />
              </div>

              <div className="space-y-2">
                {filteredMembers.map((m) => {
                  const isHostM = m.userId === room.ownerId || m.role === 'host';
                  const isModM = m.role === 'moderator';
                  return (
                    <div
                      key={m.userId}
                      className="bg-[#1E1E26] rounded-2xl p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <GoldAvatar
                          url={m.avatarUrl}
                          name={m.displayName}
                          size="sm"
                          frameId={m.activeFrameId}
                          vipLevel={m.vipLevel}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <VipUsername
                              name={m.displayName}
                              vipLevel={m.vipLevel}
                              className="text-sm font-bold"
                            />
                            <VipBadge level={m.vipLevel} size="sm" />
                          </div>
                          <p className="text-[11px] text-[#8E8E9B]">
                            {isHostM
                              ? 'المالك'
                              : isModM
                                ? 'مشرف'
                                : m.seatNumber !== null
                                  ? `مقعد ${m.seatNumber + 1}`
                                  : 'مستمع'}
                          </p>
                        </div>
                      </div>

                      {!isHostM && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canMuteMembers && (
                            <button
                              type="button"
                              onClick={() =>
                                void onModerateMember(
                                  m,
                                  m.mutedByModerator ? 'unmute' : 'mute'
                                )
                              }
                              aria-label={m.mutedByModerator ? 'فك الكتم' : 'كتم'}
                              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                                m.mutedByModerator
                                  ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                                  : 'bg-[#121217] text-[#F5B82E]'
                              }`}
                            >
                              {m.mutedByModerator ? (
                                <Mic className="w-4 h-4" />
                              ) : (
                                <MicOff className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          {canKickBan && (
                            <button
                              type="button"
                              onClick={() => void onModerateMember(m, 'kick')}
                              aria-label="طرد"
                              className="w-9 h-9 rounded-xl bg-[#E5484D]/15 text-[#FB7185] flex items-center justify-center cursor-pointer"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredMembers.length === 0 && (
                  <p className="text-center text-xs text-[#7C7C88] py-8">
                    لا يوجد أعضاء مطابقون.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SUBVIEW: الطلبات (رفع اليد لطلب المايك) */}
          {subView === 'requests' && (
            <div className="space-y-2.5">
              {raisedRequests.length === 0 ? (
                <div className="bg-[#1E1E26] rounded-2xl p-8 text-center space-y-1.5">
                  <UserPlus className="w-8 h-8 text-[#2DD4BF]/60 mx-auto" />
                  <p className="text-sm font-bold text-white">لا توجد طلبات صعود حالياً</p>
                  <p className="text-xs text-[#7C7C88]">
                    عندما يرفع المستمعون أيديهم لطلب المايك سيظهرون هنا.
                  </p>
                </div>
              ) : (
                raisedRequests.map((m) => (
                  <div
                    key={m.userId}
                    className="bg-[#1E1E26] rounded-2xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GoldAvatar url={m.avatarUrl} name={m.displayName} size="sm" frameId={m.activeFrameId} vipLevel={m.vipLevel} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VipUsername name={m.displayName} vipLevel={m.vipLevel} className="text-sm font-bold" />
                          <VipBadge level={m.vipLevel} size="xs" />
                        </div>
                        <p className="text-[11px] text-[#F5B82E] font-semibold">
                          يطلب الجلوس على المايك
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {firstOpenSeatIdx !== null && (
                        <button
                          type="button"
                          onClick={() => void onInviteToSeat(m, firstOpenSeatIdx)}
                          className="min-h-[34px] px-3 rounded-xl lux-teal-gradient text-black text-xs font-black cursor-pointer"
                        >
                          دعوة ({firstOpenSeatIdx + 1})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDismissHandRaise(m.userId)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-[#121217] text-xs font-bold text-[#9A9AA6] hover:text-white cursor-pointer"
                      >
                        تجاهل
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SUBVIEW: المشرفون */}
          {subView === 'moderators' && (
            <div className="space-y-3">
              <div className="bg-[#1E1E26] rounded-2xl p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#9A9AA6]">إدارة الغرفة الحاليون</p>
                {roomModerators.map((m) => {
                  const isHostM = m.userId === room.ownerId || m.role === 'host';
                  return (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GoldAvatar url={m.avatarUrl} name={m.displayName} size="sm" frameId={m.activeFrameId} vipLevel={m.vipLevel} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <VipUsername name={m.displayName} vipLevel={m.vipLevel} className="text-sm font-bold" />
                            <VipBadge level={m.vipLevel} size="xs" />
                          </div>
                          <p className="text-[11px] text-[#2DD4BF]">
                            {isHostM ? 'المالك' : 'مشرف غرفة'}
                          </p>
                        </div>
                      </div>
                      {isOwner && !isHostM && (
                        <button
                          type="button"
                          onClick={() => void onModerateMember(m, 'remove_moderator')}
                          className="min-h-[34px] px-3 rounded-xl bg-[#E5484D]/15 text-[#FB7185] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                          <span>إزالة</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {isOwner && members.some((m) => m.userId !== room.ownerId && m.role !== 'moderator') && (
                <div className="bg-[#1E1E26] rounded-2xl p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-[#9A9AA6]">تعيين مشرف جديد من المتواجدين</p>
                  {members
                    .filter((m) => m.userId !== room.ownerId && m.role !== 'moderator')
                    .map((m) => (
                      <div
                        key={m.userId}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GoldAvatar url={m.avatarUrl} name={m.displayName} size="sm" frameId={m.activeFrameId} vipLevel={m.vipLevel} />
                          <VipUsername name={m.displayName} vipLevel={m.vipLevel} className="text-sm font-bold" />
                          <VipBadge level={m.vipLevel} size="xs" />
                        </div>
                        <button
                          type="button"
                          onClick={() => void onModerateMember(m, 'make_moderator')}
                          className="min-h-[34px] px-3 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>تعيين مشرف</span>
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* SUBVIEW: المكتومون */}
          {subView === 'muted' && (
            <div className="space-y-3">
              {globalMutedSeats.length > 0 && (
                <div className="bg-[#1E1E26] rounded-2xl p-3.5 space-y-2">
                  <p className="text-xs font-bold text-[#9A9AA6]">مقاعد مكتومة للجميع</p>
                  <div className="flex flex-wrap gap-2">
                    {globalMutedSeats.map((sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        disabled={!canMuteMembers}
                        onClick={() => void onToggleGlobalSeatMute(sIdx)}
                        className="min-h-[36px] px-3 rounded-xl bg-[#F5B82E]/15 border border-[#F5B82E]/35 text-[#F5B82E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Mic className="w-3.5 h-3.5" />
                        <span>فك كتم مقعد {sIdx + 1}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {mutedMembers.map((m) => (
                  <div
                    key={m.userId}
                    className="bg-[#1E1E26] rounded-2xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GoldAvatar url={m.avatarUrl} name={m.displayName} size="sm" frameId={m.activeFrameId} vipLevel={m.vipLevel} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VipUsername name={m.displayName} vipLevel={m.vipLevel} className="text-sm font-bold" />
                          <VipBadge level={m.vipLevel} size="xs" />
                        </div>
                        <p className="text-[11px] text-[#8E8E9B]">
                          {m.mutedByModerator ? 'مكتوم بواسطة الإدارة' : 'كتم ذاتي'}
                        </p>
                      </div>
                    </div>
                    {canMuteMembers && m.mutedByModerator && (
                      <button
                        type="button"
                        onClick={() => void onModerateMember(m, 'unmute')}
                        className="min-h-[34px] px-3 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] text-xs font-bold cursor-pointer"
                      >
                        فك الكتم
                      </button>
                    )}
                  </div>
                ))}

                {mutedMembers.length === 0 && globalMutedSeats.length === 0 && (
                  <div className="bg-[#1E1E26] rounded-2xl p-8 text-center space-y-1.5">
                    <Mic className="w-8 h-8 text-[#2DD4BF]/60 mx-auto" />
                    <p className="text-sm font-bold text-white">لا يوجد مكتومون حالياً</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUBVIEW: صلاحيات المشرفين */}
          {subView === 'mod_permissions' && (
            <div className="space-y-4">
              <p className="text-xs text-[#8E8E9B] px-1 leading-relaxed">
                أضبط لكل إجراء على مستوى الغرفة كلها، وليس لكل شخص.
              </p>
              <div className="bg-[#1E1E26] rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
                {(
                  [
                    { key: 'canLockSeats', label: 'قفل وفتح المقاعد' },
                    { key: 'canMuteMembers', label: 'كتم وفك كتم المتحدثين' },
                    { key: 'canKickBan', label: 'الطرد والحظر من الغرفة' },
                    { key: 'canManageMedia', label: 'تشغيل الفيديو والموسيقى والمؤقت وPK' },
                    { key: 'canClearChat', label: 'حذف الرسائل ومسح المحادثة' },
                  ] as const
                ).map((perm) => {
                  const enabled = editModPerms[perm.key];
                  return (
                    <button
                      key={perm.key}
                      type="button"
                      onClick={() => {
                        if (!isOwner) return requireOwnerToast();
                        setEditModPerms((prev) => ({
                          ...prev,
                          [perm.key]: !prev[perm.key],
                        }));
                      }}
                      className="w-full min-h-[54px] px-4 flex items-center justify-between gap-3 text-right cursor-pointer"
                    >
                      <span className="text-sm font-bold text-white">{perm.label}</span>
                      <span
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                          enabled ? 'bg-[#2DD4BF] justify-start' : 'bg-white/15 justify-end'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {isOwner && isDirty && (
                <GoldButton
                  size="lg"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="w-full"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ صلاحيات المشرفين'}
                </GoldButton>
              )}
            </div>
          )}

          {/* SUBVIEW: سجل إجراءات المشرفين */}
          {subView === 'audit_logs' && (
            <div className="space-y-2.5">
              {loadingLogs ? (
                <div className="bg-[#1E1E26] rounded-2xl p-8 text-center text-xs text-[#8E8E9B]">
                  جاري تحميل سجل الإجراءات...
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="bg-[#1E1E26] rounded-2xl p-8 text-center space-y-1.5">
                  <ScrollText className="w-8 h-8 text-[#2DD4BF]/60 mx-auto" />
                  <p className="text-sm font-bold text-white">السجل فارغ حالياً</p>
                  <p className="text-xs text-[#7C7C88]">
                    ستظهر هنا جميع إجراءات الإدارة والمشرفين عند تنفيذها.
                  </p>
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-[#1E1E26] rounded-2xl px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-white">
                        {log.action}
                        {log.details ? (
                          <span className="text-[#2DD4BF] font-semibold"> · {log.details}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[#8E8E9B]">بواسطة: {log.actorName}</p>
                    </div>
                    <span className="text-[11px] text-[#7C7C88] shrink-0">
                      {formatTimeAgo(log.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SUBVIEW: القائمة السوداء */}
          {subView === 'blacklist' && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#8E8E9B] px-1 leading-relaxed">
                الأشخاص المحظورون من هذه الغرفة، منفصلة عن قائمتك السوداء الشخصية في حسابي ← الإعدادات.
              </p>
              {bans.length === 0 ? (
                <div className="bg-[#1E1E26] rounded-2xl p-8 text-center space-y-1.5">
                  <UserX className="w-8 h-8 text-[#2DD4BF]/60 mx-auto" />
                  <p className="text-sm font-bold text-white">القائمة السوداء فارغة</p>
                  <p className="text-xs text-[#7C7C88]">لا يوجد محظورون من هذه الغرفة.</p>
                </div>
              ) : (
                bans.map((b) => (
                  <div
                    key={b.userId}
                    className="bg-[#1E1E26] rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {b.reason && b.reason.startsWith('حظر: ')
                          ? b.reason.replace('حظر: ', '')
                          : b.userId.slice(0, 14)}
                      </p>
                      <p className="text-[11px] text-[#7C7C88]">{b.reason || 'محظور من الغرفة'}</p>
                    </div>
                    {canKickBan && (
                      <button
                        type="button"
                        onClick={() => void onUnbanUser(b.userId)}
                        className="min-h-[34px] px-3 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] text-xs font-bold shrink-0 cursor-pointer"
                      >
                        فك الحظر
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialogModal
        open={clearChatConfirmOpen}
        onClose={() => setClearChatConfirmOpen(false)}
        title="مسح المحادثة للجميع؟"
        message="سيتم حذف جميع الرسائل الموجودة في الغرفة بشكل نهائي لجميع الأعضاء."
        confirmLabel="مسح المحادثة"
        cancelLabel="إلغاء"
        tone="danger"
        onConfirm={async () => {
          setClearChatConfirmOpen(false);
          await onClearChat();
        }}
      />

      <ConfirmDialogModal
        open={clearStageConfirmOpen}
        onClose={() => setClearStageConfirmOpen(false)}
        title="إنزال جميع المتحدثين من المقاعد؟"
        message={`سيتم إنزال ${removableSeatedCount} من الأعضاء الموجودين على المقاعد (باستثناء المالك) إلى قائمة المستمعين.`}
        confirmLabel="إنزال الكل"
        cancelLabel="إلغاء"
        tone="danger"
        onConfirm={async () => {
          setClearStageConfirmOpen(false);
          if (!onClearStage) return;
          setQuickActionBusy('clear');
          try {
            await onClearStage();
          } finally {
            setQuickActionBusy(null);
          }
        }}
      />
    </div>
  );
};
