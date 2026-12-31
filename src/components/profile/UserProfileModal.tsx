import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { db } from '../../firebase';
import { isGifImageUrl, processProfileAvatarFile } from '../../services/avatarImageService';
import {
  acceptRelationRequest,
  blockUser,
  createMoment,
  deleteMoment,
  followDocId,
  followUser,
  getOrCreateConversation,
  pairId,
  recordProfileVisit,
  sendFriendRequest,
  sendGift,
  submitReport,
  unfollowUser,
  updateProfile,
} from '../../services/firestoreService';
import {
  Friendship,
  GIFT_CATALOG,
  GiftRecord,
  MomentPost,
  ProfileVisit,
  Relationship,
  UserProfile,
  VoiceRoom,
  WalletData,
  formatNum,
  formatPublicId,
  formatTimeAgo,
  getKeepsakeById,
  isAppAdmin,
  relationLevelProgress,
  relationTypeSpec,
  tsMillis,
  vipLevelFor,
} from '../../types/app';
import { CreateRelationSheet } from '../relations/CreateRelationSheet';
import { RelationDetailModal } from '../relations/RelationDetailModal';
import { ConfirmDialogModal, PublicIdBadge, StaffProfileBanner, VipUsername, useToast } from '../ui/LuxUI';

export interface FFFProfileBridge {
  set: (next: Record<string, unknown>) => void;
}

interface FFFProfileBridgeWindow extends Window {
  FFFProfile?: FFFProfileBridge;
  ReactNativeWebView?: { postMessage: (payload: string) => void };
  flutter_inappwebview?: { callHandler: (name: string, payload: unknown) => void };
}

interface ProfileBridgeOverride {
  name?: string;
  id?: string;
  h?: number;
  img?: string;
  cover?: string;
  verified?: boolean;
  chips?: string[];
  bio?: string;
  followers?: number;
  following?: number;
  visitors?: number;
  followed?: boolean;
  relations?: Array<[string, number]>;
  supporters?: Array<[string, string | number]>;
  rooms?: string[];
}

interface AggregatedSupporter {
  senderId: string;
  senderName: string;
  totalCoins: number;
  updatedAt?: unknown;
}

function dedupeActiveRelations(list: Relationship[], targetUid: string): Relationship[] {
  const byPair = new Map<string, Relationship>();
  const seenIds = new Set<string>();
  for (const rel of list) {
    if (!rel || !rel.id || seenIds.has(rel.id)) continue;
    if (rel.status !== 'active') continue;
    if (!rel.requesterId || !rel.addresseeId || rel.requesterId === rel.addresseeId) continue;
    if (!Array.isArray(rel.users) || !rel.users.includes(targetUid)) continue;
    seenIds.add(rel.id);
    const key = pairId(rel.requesterId, rel.addresseeId);
    const existing = byPair.get(key);
    if (!existing || (rel.interactionPoints || 0) > (existing.interactionPoints || 0)) {
      byPair.set(key, rel);
    }
  }
  return Array.from(byPair.values()).sort(
    (a, b) => (b.interactionPoints || 0) - (a.interactionPoints || 0)
  );
}

function dedupeAndSortSupporters(list: AggregatedSupporter[]): AggregatedSupporter[] {
  const bySender = new Map<string, AggregatedSupporter>();
  for (const item of list) {
    if (!item.senderId) continue;
    const coins = Number(item.totalCoins) || 0;
    if (coins <= 0) continue;
    const cleanName = (item.senderName || '').trim() || 'عضو';
    const prev = bySender.get(item.senderId);
    if (!prev) {
      bySender.set(item.senderId, {
        senderId: item.senderId,
        senderName: cleanName,
        totalCoins: coins,
        updatedAt: item.updatedAt,
      });
    } else {
      const prevMs = tsMillis(prev.updatedAt);
      const nextMs = tsMillis(item.updatedAt);
      bySender.set(item.senderId, {
        senderId: item.senderId,
        senderName: cleanName !== 'عضو' ? cleanName : prev.senderName,
        totalCoins: Math.max(prev.totalCoins, coins),
        updatedAt: nextMs >= prevMs ? item.updatedAt : prev.updatedAt,
      });
    }
  }
  return Array.from(bySender.values()).sort((a, b) => {
    const diff = b.totalCoins - a.totalCoins;
    if (diff !== 0) return diff;
    return tsMillis(b.updatedAt) - tsMillis(a.updatedAt);
  });
}

function dedupeAndSortRooms(list: VoiceRoom[]): VoiceRoom[] {
  const byId = new Map<string, VoiceRoom>();
  for (const room of list) {
    if (!room || !room.id || !room.isActive) continue;
    if (!byId.has(room.id)) {
      byId.set(room.id, {
        ...room,
        title: (room.title || '').trim() || 'غرفة صوتية',
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
}

function emitProfileEvent(type: string, data: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  const payload = { type, ...data };
  window.dispatchEvent(new CustomEvent('fff', { detail: payload }));
  const bridgeWin = window as FFFProfileBridgeWindow;
  try {
    bridgeWin.ReactNativeWebView?.postMessage(JSON.stringify(payload));
  } catch {
    // Non-blocking native bridge post
  }
  try {
    bridgeWin.flutter_inappwebview?.callHandler('fff', payload);
  } catch {
    // Non-blocking Flutter bridge post
  }
}

function hueForSeed(seed: string | number): number {
  const s = String(seed || 'fff');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) % 360;
  }
  return Math.abs(hash) % 360;
}

function useCountUp(target: number, enabled: boolean, durationMs = 520): number {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setVal(0);
      return;
    }
    const cleanTarget = Math.max(0, Math.round(target || 0));
    if (cleanTarget === 0) {
      setVal(0);
      return;
    }
    let rafId = 0;
    const startMs = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startMs;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(cleanTarget * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, enabled, durationMs]);

  return val;
}

/* Inline SVG Icons */
const SvgClose: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={className}>
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

const SvgEdit: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
  </svg>
);

const SvgPlus: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const SvgCheck: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M20 6L9 17l-5-5" />
  </svg>
);

const SvgMessage: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </svg>
);

const SvgGift: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="20 12 20 22 4 22 4 12" />
    <rect x="2" y="7" width="20" height="5" rx="1" />
    <line x1="12" y1="22" x2="12" y2="7" />
    <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
    <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
  </svg>
);

const SvgChevronLeft: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M15 18l-6-6 6-6" />
  </svg>
);

const SvgHeart: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);

const SvgUserPlus: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="8.5" cy="7" r="4" />
    <line x1="20" y1="8" x2="20" y2="14" />
    <line x1="23" y1="11" x2="17" y2="11" />
  </svg>
);

const SvgFlag: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <line x1="4" y1="22" x2="4" y2="15" />
  </svg>
);

const SvgBan: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
  </svg>
);

const SvgTrash: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

const SvgImage: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <path d="M21 15l-5-5L5 21" />
  </svg>
);

const ProfileAvatarCircle: React.FC<{
  url?: string;
  name: string;
  hue: number;
  sizePx?: number;
  shape?: 'circle' | 'square';
  className?: string;
}> = ({ url, name, hue, sizePx = 64, shape = 'circle', className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [url]);

  const initial = (name.trim().charAt(0) || 'F').toUpperCase();
  const hasUrl = Boolean(url && !imgFailed);
  const radiusClass = shape === 'square' ? 'rounded-[18px]' : 'rounded-full';
  const fontSize = Math.round(sizePx * 0.34);

  return (
    <div
      className={`relative grid place-items-center shrink-0 font-bold overflow-hidden select-none text-white ${radiusClass} ${className}`}
      style={{
        width: `${sizePx}px`,
        height: `${sizePx}px`,
        fontSize: `${fontSize}px`,
        background: `linear-gradient(150deg, hsl(${hue} 28% 46%), hsl(${hue} 34% 17%))`,
      }}
    >
      {hasUrl ? (
        <img
          src={url}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};

const ProfileSkeleton: React.FC = () => (
  <div className="px-4 pb-8 space-y-4">
    <div className="relative -mt-[48px] flex justify-start">
      <div className="w-[96px] h-[96px] rounded-full border-[4px] border-[#0e0d12] fff-skeleton" />
    </div>
    <div className="space-y-3">
      <div className="h-7 w-44 rounded-xl fff-skeleton" />
      <div className="h-7 w-32 rounded-full fff-skeleton" />
      <div className="flex gap-2 overflow-hidden">
        <div className="h-7 w-16 rounded-full fff-skeleton shrink-0" />
        <div className="h-7 w-14 rounded-full fff-skeleton shrink-0" />
        <div className="h-7 w-20 rounded-full fff-skeleton shrink-0" />
        <div className="h-7 w-16 rounded-full fff-skeleton shrink-0" />
      </div>
      <div className="h-4 w-3/4 rounded-lg fff-skeleton" />
    </div>
    <div className="h-[74px] rounded-[20px] fff-skeleton" />
    <div className="flex gap-3">
      <div className="flex-1 h-[48px] rounded-[24px] fff-skeleton" />
      <div className="flex-1 h-[48px] rounded-[24px] fff-skeleton" />
    </div>
    <div className="h-9 w-40 rounded-lg fff-skeleton" />
    <div className="h-32 rounded-[20px] fff-skeleton" />
    <div className="h-32 rounded-[20px] fff-skeleton" />
  </div>
);

export const UserProfileModal: React.FC<{
  targetUserId: string | null;
  me: UserProfile;
  wallet: WalletData | null;
  onClose: () => void;
  onOpenConversation: (conversationId: string, partnerName: string) => void;
  onEnterRoom?: (room: VoiceRoom) => void;
  onOpenOtherProfile?: (userId: string) => void;
}> = ({
  targetUserId,
  me,
  wallet,
  onClose,
  onOpenConversation,
  onEnterRoom,
  onOpenOtherProfile,
}) => {
  const [target, setTarget] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'about' | 'moments'>('about');
  const [viewAllSection, setViewAllSection] = useState<'relations' | 'supporters' | 'rooms' | null>(null);

  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [visitorsCount, setVisitorsCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const [friendStatus, setFriendStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [friendBusy, setFriendBusy] = useState(false);
  const [acceptRelBusy, setAcceptRelBusy] = useState(false);
  const [msgBusy, setMsgBusy] = useState(false);
  const [enteringRoomId, setEnteringRoomId] = useState<string | null>(null);
  const [sharedRel, setSharedRel] = useState<Relationship | null>(null);
  const [publicRels, setPublicRels] = useState<Relationship[]>([]);
  const [relsLoading, setRelsLoading] = useState(false);
  const [relsError, setRelsError] = useState(false);
  const [userMoments, setUserMoments] = useState<MomentPost[]>([]);
  const [hasMoreMoments, setHasMoreMoments] = useState(false);
  const [loadingMoreMoments, setLoadingMoreMoments] = useState(false);
  const momentsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [supporters, setSupporters] = useState<AggregatedSupporter[]>([]);
  const [supportersLoading, setSupportersLoading] = useState(false);
  const [supportersError, setSupportersError] = useState(false);
  const [userRooms, setUserRooms] = useState<VoiceRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState(false);

  const [createRelOpen, setCreateRelOpen] = useState(false);
  const [detailRel, setDetailRel] = useState<Relationship | null>(null);
  const [giftPicker, setGiftPicker] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmReport, setConfirmReport] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [editDlgOpen, setEditDlgOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editCover, setEditCover] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [momentDlgOpen, setMomentDlgOpen] = useState(false);
  const [momentText, setMomentText] = useState('');
  const [savingMoment, setSavingMoment] = useState(false);

  const [bridgeOverride, setBridgeOverride] = useState<ProfileBridgeOverride | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const visitRecordedForRef = useRef<string | null>(null);
  const activeTargetIdRef = useRef<string | null>(null);
  const profileNavBusyRef = useRef(false);

  const tabsContainerRef = useRef<HTMLDivElement | null>(null);
  const momentsTabBtnRef = useRef<HTMLButtonElement | null>(null);
  const aboutTabBtnRef = useRef<HTMLButtonElement | null>(null);
  const [tabIndicatorStyle, setTabIndicatorStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const { showToast } = useToast();

  const reloadRelationState = async (uid: string) => {
    setRelsLoading(true);
    setRelsError(false);
    try {
      const [directSnap, pubSnap] = await Promise.all([
        uid !== me.id ? getDoc(doc(db, 'relationships', pairId(me.id, uid))) : Promise.resolve(null),
        getDocs(
          query(
            collection(db, 'relationships'),
            where('users', 'array-contains', uid),
            where('isPublic', '==', true),
            orderBy('interactionPoints', 'desc'),
            limit(20)
          )
        ),
      ]);
      if (activeTargetIdRef.current !== uid) return;
      if (directSnap && directSnap.exists()) {
        setSharedRel({
          ...(directSnap.data() as Omit<Relationship, 'id'>),
          id: directSnap.id,
        });
      } else {
        setSharedRel(null);
      }
      const rawRels = pubSnap.docs.map((d) => ({
        ...(d.data() as Omit<Relationship, 'id'>),
        id: d.id,
      }));
      setPublicRels(dedupeActiveRelations(rawRels, uid));
    } catch {
      if (activeTargetIdRef.current !== uid) return;
      setPublicRels([]);
      setRelsError(true);
    } finally {
      if (activeTargetIdRef.current === uid) {
        setRelsLoading(false);
      }
    }
  };

  const loadSupporters = async (uid: string) => {
    setSupportersLoading(true);
    setSupportersError(false);
    try {
      const supportersSnap = await getDocs(
        query(
          collection(db, 'profiles', uid, 'supporters'),
          orderBy('totalCoins', 'desc'),
          limit(20)
        )
      );
      if (activeTargetIdRef.current !== uid) return;

      if (!supportersSnap.empty) {
        const mapped: AggregatedSupporter[] = supportersSnap.docs.map((d) => {
          const s = d.data() as Partial<AggregatedSupporter>;
          return {
            senderId: s.senderId || d.id,
            senderName: (s.senderName || '').trim() || 'عضو',
            totalCoins: Number(s.totalCoins) || 0,
            updatedAt: s.updatedAt,
          };
        });
        setSupporters(dedupeAndSortSupporters(mapped).slice(0, 20));
      } else if (uid === me.id) {
        // Fallback only for own gifts when pre-aggregated supporters subcollection has no historical records yet
        const ownGiftsSnap = await getDocs(
          query(
            collection(db, 'gifts'),
            where('recipientId', '==', me.id),
            orderBy('createdAt', 'desc'),
            limit(100)
          )
        );
        if (activeTargetIdRef.current !== uid) return;
        const totals = new Map<string, AggregatedSupporter>();
        for (const d of ownGiftsSnap.docs) {
          const g = d.data() as GiftRecord;
          if (!g.senderId || (g.coinCost || 0) <= 0) continue;
          const prev = totals.get(g.senderId);
          const prevMs = tsMillis(prev?.updatedAt);
          const nextMs = tsMillis(g.createdAt);
          totals.set(g.senderId, {
            senderId: g.senderId,
            senderName: prev?.senderName || (g.senderName || '').trim() || 'عضو',
            totalCoins: (prev?.totalCoins || 0) + (g.coinCost || 0),
            updatedAt: nextMs >= prevMs ? g.createdAt : prev?.updatedAt,
          });
        }
        setSupporters(dedupeAndSortSupporters(Array.from(totals.values())).slice(0, 20));
      } else {
        setSupporters([]);
      }
    } catch {
      if (activeTargetIdRef.current !== uid) return;
      setSupporters([]);
      setSupportersError(true);
    } finally {
      if (activeTargetIdRef.current === uid) {
        setSupportersLoading(false);
      }
    }
  };

  const loadUserRooms = async (uid: string) => {
    setRoomsLoading(true);
    setRoomsError(false);
    try {
      const roomsSnap = await getDocs(
        query(
          collection(db, 'voiceRooms'),
          where('ownerId', '==', uid),
          where('isActive', '==', true),
          orderBy('memberCount', 'desc'),
          limit(20)
        )
      );
      if (activeTargetIdRef.current !== uid) return;
      const list = roomsSnap.docs.map((d) => ({
        ...(d.data() as Omit<VoiceRoom, 'id'>),
        id: d.id,
      }));
      setUserRooms(dedupeAndSortRooms(list));
    } catch {
      if (activeTargetIdRef.current !== uid) return;
      setUserRooms([]);
      setRoomsError(true);
    } finally {
      if (activeTargetIdRef.current === uid) {
        setRoomsLoading(false);
      }
    }
  };

  const loadFollowCounts = async (uid: string) => {
    try {
      const [followersCountSnap, followingCountSnap, followStateSnap] = await Promise.all([
        getCountFromServer(query(collection(db, 'userFollows'), where('targetId', '==', uid))),
        getCountFromServer(query(collection(db, 'userFollows'), where('followerId', '==', uid))),
        uid !== me.id
          ? getDoc(doc(db, 'userFollows', followDocId(me.id, uid)))
          : Promise.resolve(null),
      ]);
      if (activeTargetIdRef.current !== uid) return;
      setFollowersCount(followersCountSnap.data().count);
      setFollowingCount(followingCountSnap.data().count);
      setIsFollowing(Boolean(followStateSnap && followStateSnap.exists()));
    } catch {
      // Non-blocking follow lookup
    }
  };

  const loadUserMoments = async (uid: string) => {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'moments'),
          where('authorId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(15)
        )
      );
      if (activeTargetIdRef.current !== uid) return;
      const list = snap.docs.map((d) => ({ ...(d.data() as Omit<MomentPost, 'id'>), id: d.id }));
      setUserMoments(list);
      momentsCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreMoments(snap.docs.length === 15);
    } catch {
      // Non-blocking moments fetch
    }
  };

  const loadMoreUserMoments = async () => {
    if (!targetUserId || !momentsCursorRef.current || loadingMoreMoments) return;
    setLoadingMoreMoments(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'moments'),
          where('authorId', '==', targetUserId),
          orderBy('createdAt', 'desc'),
          startAfter(momentsCursorRef.current),
          limit(15)
        )
      );
      const more = snap.docs.map((d) => ({ ...(d.data() as Omit<MomentPost, 'id'>), id: d.id }));
      setUserMoments((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...more.filter((m) => !seen.has(m.id))];
      });
      momentsCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreMoments(snap.docs.length === 15);
    } catch {
      // Non-blocking pagination
    } finally {
      setLoadingMoreMoments(false);
    }
  };

  // Expose window.FFFProfile bridge cleanly (exact API preserved)
  useEffect(() => {
    if (!targetUserId) return;
    const bridgeWin = window as FFFProfileBridgeWindow;
    bridgeWin.FFFProfile = {
      set(next) {
        if (!next || typeof next !== 'object') return;
        setBridgeOverride((prev) => ({ ...(prev || {}), ...(next as ProfileBridgeOverride) }));
      },
    };
    return () => {
      if (bridgeWin.FFFProfile) {
        delete bridgeWin.FFFProfile;
      }
    };
  }, [targetUserId]);

  useEffect(() => {
    activeTargetIdRef.current = targetUserId;
    if (!targetUserId) {
      setTarget(null);
      setTab('about');
      setViewAllSection(null);
      setFriendStatus('none');
      setFriendBusy(false);
      setAcceptRelBusy(false);
      setMsgBusy(false);
      setEnteringRoomId(null);
      setSharedRel(null);
      setPublicRels([]);
      setRelsLoading(false);
      setRelsError(false);
      setUserMoments([]);
      setSupporters([]);
      setSupportersLoading(false);
      setSupportersError(false);
      setUserRooms([]);
      setRoomsLoading(false);
      setRoomsError(false);
      setFollowersCount(0);
      setFollowingCount(0);
      setVisitorsCount(0);
      setIsFollowing(false);
      setCreateRelOpen(false);
      setDetailRel(null);
      setGiftPicker(false);
      setEditDlgOpen(false);
      setMomentDlgOpen(false);
      setBridgeOverride(null);
      visitRecordedForRef.current = null;
      return;
    }

    setLoading(true);
    setTab('about');
    setViewAllSection(null);
    setGiftPicker(false);
    setBridgeOverride(null);
    setCoverFailed(false);
    setEnteringRoomId(null);
    setMsgBusy(false);
    setFriendBusy(false);
    setAcceptRelBusy(false);
    setSharedRel(null);
    setPublicRels([]);
    setRelsError(false);
    setSupporters([]);
    setSupportersError(false);
    setUserRooms([]);
    setRoomsError(false);
    setFriendStatus('none');

    const unsubProfile = onSnapshot(
      doc(db, 'profiles', targetUserId),
      (snap) => {
        if (activeTargetIdRef.current !== targetUserId) return;
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setTarget(data);
          if (data.id !== me.id && visitRecordedForRef.current !== data.id) {
            visitRecordedForRef.current = data.id;
            void recordProfileVisit(me, data.id);
          }
        } else {
          setTarget(null);
        }
        setLoading(false);
      },
      () => {
        if (activeTargetIdRef.current !== targetUserId) return;
        setLoading(false);
      }
    );

    setUserMoments([]);
    setHasMoreMoments(false);
    momentsCursorRef.current = null;

    const loadFriendshipAndVisits = async () => {
      const [fSnap, visitsSnap] = await Promise.all([
        targetUserId !== me.id
          ? getDoc(doc(db, 'friendships', pairId(me.id, targetUserId))).catch(() => null)
          : Promise.resolve(null),
        targetUserId === me.id
          ? getDocs(
              query(
                collection(db, 'profileVisits'),
                where('profileId', '==', me.id),
                orderBy('lastVisitedAt', 'desc'),
                limit(50)
              )
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (activeTargetIdRef.current !== targetUserId) return;

      if (fSnap) {
        if (fSnap.exists()) {
          setFriendStatus((fSnap.data() as Friendship).status);
        } else {
          setFriendStatus('none');
        }
      }

      if (visitsSnap) {
        const totalVisits = visitsSnap.docs.reduce(
          (sum, d) => sum + ((d.data() as ProfileVisit).visitCount || 1),
          0
        );
        setVisitorsCount(totalVisits);
      } else if (targetUserId !== me.id) {
        setVisitorsCount(0);
      }
    };

    void Promise.all([
      loadFriendshipAndVisits(),
      reloadRelationState(targetUserId),
      loadSupporters(targetUserId),
      loadUserRooms(targetUserId),
      loadFollowCounts(targetUserId),
      loadUserMoments(targetUserId),
    ]);

    return () => {
      unsubProfile();
    };
  }, [targetUserId, me.id]);

  // Sliding tab indicator measurement
  useLayoutEffect(() => {
    const syncIndicator = () => {
      const btn = tab === 'moments' ? momentsTabBtnRef.current : aboutTabBtnRef.current;
      if (!btn || !tabsContainerRef.current) return;
      const nextLeft = btn.offsetLeft;
      const nextWidth = btn.offsetWidth;
      setTabIndicatorStyle((prev) =>
        prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth }
      );
    };
    syncIndicator();
    window.addEventListener('resize', syncIndicator);
    return () => window.removeEventListener('resize', syncIndicator);
  }, [tab, loading, target]);

  const isSelf = Boolean(target && target.id === me.id);
  const canModerateMoments = Boolean(target && (target.id === me.id || isAppAdmin(me)));

  const displayName = bridgeOverride?.name || target?.displayName || 'عضو FFF';
  const displayPublicId = bridgeOverride?.id || formatPublicId(target?.publicId);
  const displayAvatar = bridgeOverride?.img ?? target?.avatarUrl ?? '';
  const displayCover = bridgeOverride?.cover ?? target?.coverUrl ?? '';
  const displayBio = bridgeOverride?.bio ?? (target?.bio || 'لا توجد نبذة شخصية بعد.');
  const lvl = target ? vipLevelFor(target.vipPoints) : 0;
  const seedHue = bridgeOverride?.h ?? hueForSeed(target?.publicId || target?.id || displayName);

  const accountDays = useMemo(() => {
    const createdMs = tsMillis(target?.createdAt);
    if (!createdMs) return 1;
    return Math.max(1, Math.floor((Date.now() - createdMs) / 86400000));
  }, [target?.createdAt]);

  const effectiveChips = useMemo(() => {
    if (bridgeOverride?.chips) return bridgeOverride.chips;
    const roleLabel =
      target?.role === 'admin' ? 'إدارة' : target?.role === 'moderator' ? 'مشرف' : 'عضو';
    const items = [`👤 ${roleLabel}`, '🇸🇦', `${accountDays} يوم`];
    if (lvl > 0) items.push(`VIP ${lvl}`);
    items.push(`✦ ${publicRels.length}`);
    return items;
  }, [bridgeOverride?.chips, target?.role, accountDays, lvl, publicRels.length]);

  const shownFollowers = bridgeOverride?.followers ?? followersCount;
  const shownFollowing = bridgeOverride?.following ?? followingCount;
  const shownVisitors = bridgeOverride?.visitors ?? visitorsCount;
  const shownFollowed = bridgeOverride?.followed ?? isFollowing;

  const statsReady = Boolean(target && !loading);
  const animFollowers = useCountUp(shownFollowers, statsReady);
  const animFollowing = useCountUp(shownFollowing, statsReady);
  const animVisitors = useCountUp(shownVisitors, statsReady);


  const shownRelations = useMemo(() => {
    if (bridgeOverride?.relations) {
      return bridgeOverride.relations.map(([name, level], i) => ({
        id: `br_rel_${i}`,
        partnerId: '',
        partnerName: name || 'عضو',
        avatarUrl: '',
        level,
        badgeIcon: '💝',
        rel: null as Relationship | null,
      }));
    }
    return publicRels.map((rel) => {
      const isReq = rel.requesterId === target?.id;
      const ks = getKeepsakeById(rel.keepsakeId);
      const badgeIcon =
        ks.category === 'bag'
          ? '👜'
          : ks.category === 'flower'
            ? '🌹'
            : ks.category === 'ring'
              ? '💍'
              : ks.category === 'watch'
                ? '⌚'
                : '💝';
      return {
        id: rel.id,
        partnerId: isReq ? rel.addresseeId : rel.requesterId,
        partnerName: (isReq ? rel.addresseeName : rel.requesterName) || 'عضو',
        avatarUrl: (isReq ? rel.addresseeAvatar : rel.requesterAvatar) || '',
        level: relationLevelProgress(rel.interactionPoints).level,
        badgeIcon,
        rel,
      };
    });
  }, [bridgeOverride?.relations, publicRels, target?.id]);

  const shownSupporters = useMemo(() => {
    if (bridgeOverride?.supporters) {
      return bridgeOverride.supporters.map(([name, amount], i) => ({
        id: `br_sup_${i}`,
        senderId: '',
        name: name || 'عضو',
        amount: typeof amount === 'number' ? formatNum(amount) : String(amount),
        updatedAtLabel: '',
      }));
    }
    return supporters.map((s) => ({
      id: s.senderId,
      senderId: s.senderId,
      name: s.senderName || 'عضو',
      amount: formatNum(s.totalCoins),
      updatedAtLabel: tsMillis(s.updatedAt) > 0 ? formatTimeAgo(s.updatedAt) : '',
    }));
  }, [bridgeOverride?.supporters, supporters]);

  const shownRooms = useMemo(() => {
    if (bridgeOverride?.rooms) {
      return bridgeOverride.rooms.map((title, i) => ({
        id: `br_rm_${i}`,
        title: title || 'غرفة صوتية',
        coverUrl: '',
        memberCount: 0,
        room: null as VoiceRoom | null,
      }));
    }
    return userRooms.map((r) => ({
      id: r.id,
      title: r.title || 'غرفة صوتية',
      coverUrl: r.logoUrl || r.coverUrl || '',
      memberCount: r.memberCount || 0,
      room: r,
    }));
  }, [bridgeOverride?.rooms, userRooms]);

  const handleClose = () => {
    emitProfileEvent('close', { id: displayPublicId });
    onClose();
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(displayPublicId);
    } catch {
      // Clipboard fallback handled silently
    }
    emitProfileEvent('copy', { id: displayPublicId });
    showToast('تم نسخ الـ ID', 'success');
  };

  const handleToggleFollow = async () => {
    if (!target || target.id === me.id || followBusy) return;
    setFollowBusy(true);
    const nextFollowed = !isFollowing;
    try {
      if (nextFollowed) {
        await followUser(me, target);
        setIsFollowing(true);
        setFollowersCount((c) => c + 1);
      } else {
        await unfollowUser(me.id, target.id);
        setIsFollowing(false);
        setFollowersCount((c) => Math.max(0, c - 1));
      }
      emitProfileEvent('follow', { followed: nextFollowed, id: displayPublicId });
      showToast(nextFollowed ? 'تمت المتابعة' : 'تم إلغاء المتابعة', nextFollowed ? 'success' : 'gold');
    } catch {
      showToast('تعذر تحديث حالة المتابعة.', 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleOpenProfile = (uid: string, closeDrawer = false) => {
    if (!uid || profileNavBusyRef.current) return;
    if (uid === target?.id) {
      if (closeDrawer) setViewAllSection(null);
      return;
    }
    if (!onOpenOtherProfile) return;
    profileNavBusyRef.current = true;
    if (closeDrawer) setViewAllSection(null);
    onOpenOtherProfile(uid);
    window.setTimeout(() => {
      profileNavBusyRef.current = false;
    }, 400);
  };

  const handleEnterRoomSafe = async (
    rm: { id: string; title: string; room: VoiceRoom | null },
    closeDrawer = false
  ) => {
    if (enteringRoomId) return;
    if (!rm.room || !onEnterRoom) {
      showToast('هذه الغرفة غير متاحة حالياً.', 'error');
      return;
    }
    setEnteringRoomId(rm.id);
    emitProfileEvent('openRoom', { roomId: rm.id, title: rm.title });
    try {
      const snap = await getDoc(doc(db, 'voiceRooms', rm.id));
      if (!snap.exists()) {
        setUserRooms((prev) => prev.filter((item) => item.id !== rm.id));
        showToast('هذه الغرفة مغلقة أو لم تعد متاحة.', 'error');
        return;
      }
      const freshRoom: VoiceRoom = {
        ...(snap.data() as Omit<VoiceRoom, 'id'>),
        id: snap.id,
      };
      if (!freshRoom.isActive) {
        setUserRooms((prev) => prev.filter((item) => item.id !== rm.id));
        showToast('هذه الغرفة مغلقة حالياً.', 'error');
        return;
      }
      if (closeDrawer) setViewAllSection(null);
      onClose();
      onEnterRoom(freshRoom);
    } catch {
      showToast('تعذر التحقق من حالة الغرفة، حاول مجدداً.', 'error');
    } finally {
      setEnteringRoomId(null);
    }
  };

  const handleOpenDirectMessage = async () => {
    if (!target || target.id === me.id || msgBusy) return;
    setMsgBusy(true);
    try {
      emitProfileEvent('msg', { id: displayPublicId });
      const cid = await getOrCreateConversation(me, target);
      onClose();
      onOpenConversation(cid, target.displayName);
    } catch {
      showToast('تعذر فتح المحادثة، حاول مجدداً.', 'error');
    } finally {
      setMsgBusy(false);
    }
  };

  const openEditDialog = () => {
    if (!target || target.id !== me.id) return;
    setEditName(target.displayName);
    setEditBio(target.bio || '');
    setEditAvatar(target.avatarUrl || '');
    setEditCover(target.coverUrl || '');
    setEditDlgOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || target.id !== me.id) return;
    const cleanName = editName.trim();
    if (!cleanName) {
      showToast('يرجى كتابة الاسم أولاً.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await updateProfile({
        uid: me.id,
        displayName: cleanName.slice(0, 40),
        bio: editBio.trim().slice(0, 240),
        avatarUrl: editAvatar,
        coverUrl: editCover,
      });
      emitProfileEvent('edit', { name: cleanName, bio: editBio.trim() });
      setEditDlgOpen(false);
      showToast('تم حفظ التعديلات', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePublishMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    const txt = momentText.trim();
    if (!txt) {
      showToast('اكتب نص اللحظة أولاً.', 'error');
      return;
    }
    setSavingMoment(true);
    try {
      await createMoment(me, txt, 'لحظتي');
      emitProfileEvent('moment', { text: txt });
      setMomentText('');
      setMomentDlgOpen(false);
      await loadUserMoments(me.id);
      showToast('تم نشر اللحظة', 'success');
    } catch {
      showToast('تعذر نشر اللحظة.', 'error');
    } finally {
      setSavingMoment(false);
    }
  };

  if (!targetUserId) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="الصفحة الشخصية"
        className="font-room fixed inset-0 z-50 bg-[#0e0d12] text-white overflow-y-auto"
      >
        <div
          id="page"
          className="max-w-[480px] mx-auto min-h-full pb-[calc(32px+env(safe-area-inset-bottom))]"
        >
          {/* 1. Cover (220px) + smooth dark gradient merge into #0e0d12 */}
          <div
            id="cover"
            className="relative h-[220px] bg-cover bg-center overflow-hidden"
            style={{
              backgroundImage:
                !displayCover || coverFailed
                  ? 'radial-gradient(circle at 50% 34%, rgba(98,208,195,0.22) 0, rgba(98,208,195,0.06) 44%, transparent 78%), linear-gradient(160deg,#1f232c,#181920 50%,#0e0d12)'
                  : undefined,
            }}
          >
            {displayCover && !coverFailed && (
              <img
                src={displayCover}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="w-full h-full object-cover"
              />
            )}

            {/* Bottom seamless gradient overlay merging cover into page bg #0e0d12 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(14,13,18,0.34)_0%,rgba(14,13,18,0.14)_36%,rgba(14,13,18,0.78)_76%,#0e0d12_100%)]"
            />

            {/* Top-right Close Button (min 44px touch target) */}
            <button
              type="button"
              id="close"
              onClick={handleClose}
              aria-label="إغلاق"
              className="absolute top-[calc(12px+env(safe-area-inset-top))] right-4 w-[44px] h-[44px] rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:bg-black/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_8px_20px_rgba(0,0,0,0.4)] grid place-items-center text-white active:scale-[0.94] transition-all cursor-pointer"
            >
              <SvgClose className="w-5 h-5" />
            </button>

            {/* Discreet Safety Buttons (top-left for other accounts, min 44px touch targets) */}
            {!loading && target && !isSelf && (
              <div className="absolute top-[calc(12px+env(safe-area-inset-top))] left-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReport(true)}
                  aria-label="إبلاغ عن الحساب"
                  className="w-[44px] h-[44px] rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:bg-black/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_8px_20px_rgba(0,0,0,0.4)] grid place-items-center text-[#ccc] hover:text-[#FF8C90] active:scale-[0.94] transition-all cursor-pointer"
                >
                  <SvgFlag className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBlock(true)}
                  aria-label="حظر المستخدم"
                  className="w-[44px] h-[44px] rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:bg-black/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_8px_20px_rgba(0,0,0,0.4)] grid place-items-center text-[#ccc] hover:text-[#F0516B] active:scale-[0.94] transition-all cursor-pointer"
                >
                  <SvgBan className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {loading || !target ? (
            <ProfileSkeleton />
          ) : (
            <div className="px-4 space-y-4">
              {/* 1b. 96px Avatar on Right (RTL) with Shadow + Green Online Dot */}
              <div
                id="me"
                className="relative z-10 -mt-[48px] inline-block fff-stagger"
                style={{ animationDelay: '30ms' }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1.5 rounded-full bg-gradient-to-br from-[#62d0c3]/28 via-transparent to-[#F5B82E]/22 blur-md"
                />
                <div className="relative rounded-full shadow-[0_14px_34px_rgba(0,0,0,0.65)] ring-[3px] ring-[#0e0d12]">
                  <ProfileAvatarCircle
                    url={displayAvatar}
                    name={displayName}
                    hue={seedHue}
                    sizePx={96}
                  />
                </div>
                {/* Green Online Dot */}
                <span
                  title="متصل الآن"
                  className="absolute z-10 bottom-1 left-1 w-[18px] h-[18px] rounded-full bg-[#22c55e] border-[3px] border-[#0e0d12] shadow-[0_0_10px_rgba(34,197,94,0.7)]"
                />
              </div>

              {/* 2. Name (26px) + Verified Badge + Styled PublicIdBadge */}
              <div className="space-y-2 fff-stagger" style={{ animationDelay: '75ms' }}>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-[26px] font-extrabold leading-tight flex items-center gap-2 flex-wrap">
                    <span id="name" className="inline-flex items-center max-w-full">
                      <VipUsername
                        name={displayName}
                        vipLevel={lvl}
                        truncate={false}
                      />
                    </span>
                  </h1>
                  <PublicIdBadge
                    id="id"
                    publicId={bridgeOverride?.id || target?.publicId}
                    styleId={target?.publicIdStyle}
                    size="md"
                    showCopy
                    onClick={() => void handleCopyId()}
                  />
                </div>

                {/* Official Admin-Granted Staff Banner */}
                {target?.staffBadgeId && target.staffBadgeId !== 'none' && (
                  <StaffProfileBanner
                    badgeId={target.staffBadgeId}
                    customTitle={target.staffBadgeTitle}
                    variant="banner"
                  />
                )}
              </div>

              {/* 3. Frosted-Glass Horizontal Scrollable Chips */}
              <div
                id="chips"
                className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar py-0.5 fff-stagger"
                style={{ animationDelay: '120ms' }}
              >
                {effectiveChips.map((chip, idx) => (
                  <span
                    key={`${chip}_${idx}`}
                    className="h-[28px] px-3 rounded-full bg-white/[0.06] backdrop-blur-md border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] text-[11px] font-semibold text-[#ececf2] inline-flex items-center whitespace-nowrap shrink-0"
                  >
                    {chip}
                  </span>
                ))}
              </div>

              {/* Bio */}
              <p
                id="bio"
                className="text-[14px] text-white/90 leading-relaxed break-words fff-stagger"
                style={{ animationDelay: '150ms' }}
              >
                {displayBio}
              </p>

              {/* 4. Single 20px Stats Card with 3 Divided Columns & Count-Up */}
              <div
                id="stats"
                className="relative overflow-hidden lux-surface-elevated rounded-[20px] grid grid-cols-3 divide-x divide-x-reverse divide-white/[0.08] py-3.5 px-2 fff-stagger"
                style={{ animationDelay: '185ms' }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-[#62d0c3]/40 to-transparent"
                />
                <div className="text-center px-2">
                  <b className="block text-[20px] font-extrabold text-white tabular-nums leading-snug">
                    {formatNum(animFollowers)}
                  </b>
                  <span className="text-[11px] text-[#8e8c96]">المتابعون</span>
                </div>
                <div className="text-center px-2">
                  <b className="block text-[20px] font-extrabold text-white tabular-nums leading-snug">
                    {formatNum(animFollowing)}
                  </b>
                  <span className="text-[11px] text-[#8e8c96]">المتابعة</span>
                </div>
                <div className="text-center px-2">
                  <b className="block text-[20px] font-extrabold text-white tabular-nums leading-snug">
                    {formatNum(animVisitors)}
                  </b>
                  <span className="text-[11px] text-[#8e8c96]">الزوار</span>
                </div>
              </div>

              {/* 5. 48px Action Buttons with Inline SVGs & scale(0.97) Press */}
              <div
                className="flex gap-3 fff-stagger"
                style={{ animationDelay: '220ms' }}
              >
                {isSelf ? (
                  <>
                    <button
                      type="button"
                      id="edit"
                      onClick={openEditDialog}
                      className="flex-1 h-[48px] rounded-[24px] bg-[linear-gradient(135deg,#86eae0,#4ebfb2)] text-[#06211e] font-bold text-[14px] inline-flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_24px_rgba(98,208,195,0.3)] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <SvgEdit className="w-4 h-4" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('moments');
                        setMomentDlgOpen(true);
                      }}
                      className="flex-1 h-[48px] rounded-[24px] border border-[#62d0c3]/65 bg-[#62d0c3]/[0.09] hover:bg-[#62d0c3]/[0.15] text-[#62d0c3] font-bold text-[14px] inline-flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <SvgPlus className="w-4 h-4" />
                      <span>نشر لحظة</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      id="follow"
                      disabled={followBusy}
                      onClick={() => void handleToggleFollow()}
                      className={`flex-1 h-[48px] rounded-[24px] font-bold text-[14px] inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer ${
                        shownFollowed
                          ? 'lux-surface border-[#62d0c3]/45 text-[#62d0c3]'
                          : 'bg-[linear-gradient(135deg,#86eae0,#4ebfb2)] text-[#06211e] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_24px_rgba(98,208,195,0.3)]'
                      }`}
                    >
                      {shownFollowed ? <SvgCheck className="w-4 h-4" /> : <SvgPlus className="w-4 h-4" />}
                      <span>{shownFollowed ? 'متابَع' : 'متابعة'}</span>
                    </button>
                    <button
                      type="button"
                      id="msg"
                      disabled={msgBusy}
                      onClick={() => void handleOpenDirectMessage()}
                      className="flex-1 h-[48px] rounded-[24px] border border-[#62d0c3]/60 bg-[#62d0c3]/[0.08] hover:bg-[#62d0c3]/[0.14] text-[#62d0c3] font-bold text-[14px] inline-flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-60"
                    >
                      <SvgMessage className="w-4 h-4" />
                      <span>رسالة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGiftPicker((v) => !v)}
                      className="h-[48px] px-4 rounded-[24px] border border-[#F5B82E]/50 bg-[#F5B82E]/[0.09] hover:bg-[#F5B82E]/[0.15] text-[#F6E3A1] font-bold text-[14px] inline-flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <SvgGift className="w-4 h-4" />
                      <span>إهداء</span>
                    </button>
                  </>
                )}
              </div>

              {/* Friend + Mutual Relationship Quick Controls for other users */}
              {!isSelf && (
                <div className="space-y-3 fff-stagger" style={{ animationDelay: '250ms' }}>
                  <div className="flex gap-2">
                    {friendStatus === 'none' ? (
                      <button
                        type="button"
                        disabled={friendBusy}
                        onClick={async () => {
                          if (friendBusy) return;
                          setFriendBusy(true);
                          try {
                            await sendFriendRequest(me, target);
                            setFriendStatus('pending');
                            showToast('تم إرسال طلب الصداقة', 'success');
                          } catch {
                            showToast('تعذر إرسال طلب الصداقة.', 'error');
                          } finally {
                            setFriendBusy(false);
                          }
                        }}
                        className="flex-1 min-h-[44px] px-3 rounded-[16px] lux-surface hover:border-white/[0.15] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.97] transition-all disabled:opacity-60"
                      >
                        <SvgUserPlus className="w-3.5 h-3.5 text-[#62d0c3]" />
                        <span>إضافة صديق</span>
                      </button>
                    ) : (
                      <div className="flex-1 min-h-[44px] px-3 rounded-[16px] lux-surface text-xs font-semibold text-[#62d0c3] inline-flex items-center justify-center gap-1.5">
                        <SvgCheck className="w-3.5 h-3.5" />
                        <span>{friendStatus === 'accepted' ? 'صديق' : 'طلب صداقة معلق'}</span>
                      </div>
                    )}

                    {sharedRel?.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => setDetailRel(sharedRel)}
                        className="flex-1 min-h-[44px] px-3 rounded-[16px] lux-surface border-[#EC4899]/40 hover:border-[#EC4899]/65 text-xs font-semibold text-[#F9A8D4] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.97] transition-all"
                      >
                        <SvgHeart className="w-3.5 h-3.5" />
                        <span>
                          {relationTypeSpec(sharedRel.relationType).label} · L
                          {relationLevelProgress(sharedRel.interactionPoints).level}
                        </span>
                        <SvgChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    ) : sharedRel?.status === 'pending' && sharedRel.addresseeId === me.id ? (
                      <button
                        type="button"
                        disabled={acceptRelBusy}
                        onClick={async () => {
                          if (acceptRelBusy) return;
                          setAcceptRelBusy(true);
                          try {
                            await acceptRelationRequest(sharedRel, me);
                            await reloadRelationState(target.id);
                            showToast('تمت الموافقة على العلاقة!', 'success');
                          } catch {
                            showToast('تعذر قبول طلب العلاقة.', 'error');
                          } finally {
                            setAcceptRelBusy(false);
                          }
                        }}
                        className="flex-1 min-h-[44px] px-3 rounded-[16px] bg-[linear-gradient(135deg,#86eae0,#4ebfb2)] text-[#06211e] text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] cursor-pointer active:scale-[0.97] transition-all disabled:opacity-60"
                      >
                        <SvgHeart className="w-3.5 h-3.5" />
                        <span>قبول طلب العلاقة</span>
                      </button>
                    ) : sharedRel?.status === 'pending' ? (
                      <div className="flex-1 min-h-[44px] px-3 rounded-[16px] lux-surface text-xs font-semibold text-[#F6E3A1] inline-flex items-center justify-center gap-1.5">
                        <SvgHeart className="w-3.5 h-3.5" />
                        <span>طلب علاقة قيد الانتظار</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCreateRelOpen(true)}
                        className="flex-1 min-h-[44px] px-3 rounded-[16px] lux-surface hover:border-white/[0.15] text-xs font-semibold text-[#F9A8D4] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.97] transition-all"
                      >
                        <SvgHeart className="w-3.5 h-3.5" />
                        <span>طلب علاقة وتذكار</span>
                      </button>
                    )}
                  </div>

                  {giftPicker && (
                    <div className="lux-surface-elevated rounded-[20px] p-4 space-y-3 fff-tab-enter">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#F6E3A1]">اختر هدية للإرسال</span>
                        <span className="text-[#8e8c96] tabular-nums">
                          رصيدك: {formatNum(wallet?.balance ?? 0)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {GIFT_CATALOG.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            disabled={sendingGift}
                            onClick={async () => {
                              setSendingGift(true);
                              try {
                                await sendGift({
                                  sender: me,
                                  recipientId: target.id,
                                  recipientName: target.displayName,
                                  gift: g,
                                });
                                setGiftPicker(false);
                                emitProfileEvent('gift', {
                                  gift: g.name,
                                  cost: g.coins,
                                  recipientId: target.id,
                                });
                                showToast(`تم إرسال ${g.name} إلى ${target.displayName}`, 'success');
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'تعذر الإرسال',
                                  'error'
                                );
                              } finally {
                                setSendingGift(false);
                              }
                            }}
                            className="min-h-[44px] bg-[#0e0d12] border border-white/10 hover:border-[#62d0c3] rounded-[14px] p-2.5 text-center cursor-pointer transition-colors disabled:opacity-60 active:scale-[0.97]"
                          >
                            <div className="text-2xl">{g.emoji}</div>
                            <div className="text-[11px] font-semibold text-white truncate mt-0.5">
                              {g.name}
                            </div>
                            <div className="text-[10px] font-semibold text-[#62d0c3] tabular-nums">
                              {formatNum(g.coins)}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 6. Tabs with Sliding Bottom Indicator */}
              <div
                ref={tabsContainerRef}
                className="relative flex gap-6 border-b border-white/[0.08] fff-stagger"
                style={{ animationDelay: '260ms' }}
                role="tablist"
              >
                <button
                  ref={momentsTabBtnRef}
                  type="button"
                  role="tab"
                  aria-selected={tab === 'moments'}
                  onClick={() => setTab('moments')}
                  className={`min-h-[44px] px-1 text-[14px] font-bold transition-colors cursor-pointer ${
                    tab === 'moments' ? 'text-white' : 'text-[#8e8c96] hover:text-white/80'
                  }`}
                >
                  اللحظات
                </button>
                <button
                  ref={aboutTabBtnRef}
                  type="button"
                  role="tab"
                  aria-selected={tab === 'about'}
                  onClick={() => setTab('about')}
                  className={`min-h-[44px] px-1 text-[14px] font-bold transition-colors cursor-pointer ${
                    tab === 'about' ? 'text-white' : 'text-[#8e8c96] hover:text-white/80'
                  }`}
                >
                  نبذة
                </button>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 h-[3px] rounded-full bg-[#62d0c3] transition-all duration-300 ease-out"
                  style={{
                    left: `${tabIndicatorStyle.left}px`,
                    width: `${tabIndicatorStyle.width}px`,
                  }}
                />
              </div>

              {/* 6b + 7. Animated Tab Content (#content) */}
              <div id="content" key={tab} className="fff-tab-enter space-y-4">
                {tab === 'moments' ? (
                  <div className="space-y-3">
                    {isSelf && (
                      <button
                        type="button"
                        onClick={() => setMomentDlgOpen(true)}
                        className="w-full min-h-[48px] rounded-[16px] border border-dashed border-[#62d0c3]/75 bg-[#62d0c3]/[0.05] hover:bg-[#62d0c3]/[0.1] text-[#62d0c3] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.97] transition-all"
                      >
                        <SvgPlus className="w-4 h-4" />
                        <span>نشر لحظة جديدة</span>
                      </button>
                    )}

                    {userMoments.length === 0 ? (
                      <div className="lux-surface rounded-[20px] text-center text-[#8e8c96] py-12 text-sm">
                        لا توجد لحظات بعد
                      </div>
                    ) : (
                      userMoments.map((m) => (
                        <div
                          key={m.id}
                          className="relative lux-surface hover:border-white/[0.12] transition-colors rounded-[20px] p-4 text-[14px] break-words"
                        >
                          {canModerateMoments && (
                            <button
                              type="button"
                              aria-label="حذف اللحظة"
                              onClick={async () => {
                                await deleteMoment(m.id);
                                setUserMoments((prev) => prev.filter((item) => item.id !== m.id));
                                showToast('تم حذف اللحظة', 'gold');
                              }}
                              className="absolute top-2 left-2 min-w-[44px] min-h-[44px] grid place-items-center text-[#8e8c96] hover:text-[#F0516B] cursor-pointer"
                            >
                              <SvgTrash className="w-4 h-4" />
                            </button>
                          )}
                          <p className="text-white/95 leading-relaxed pl-10">{m.content}</p>
                          <small className="block text-[#8e8c96] text-[11px] mt-2 tabular-nums">
                            {formatTimeAgo(m.createdAt)} · ❤️ {formatNum(m.likesCount)}
                          </small>
                        </div>
                      ))
                    )}
                    {hasMoreMoments && (
                      <button
                        type="button"
                        disabled={loadingMoreMoments}
                        onClick={() => void loadMoreUserMoments()}
                        className="w-full min-h-[44px] rounded-[16px] bg-[#1c1b21] border border-white/[0.08] hover:border-[#62d0c3]/50 text-xs font-bold text-[#62d0c3] disabled:opacity-60 cursor-pointer"
                      >
                        {loadingMoreMoments ? 'جاري التحميل...' : 'عرض لحظات أقدم'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Card 1: العلاقات */}
                    <section className="lux-surface rounded-[20px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[16px] font-bold text-white flex items-center gap-2">
                          <span>العلاقات</span>
                          <span className="text-xs font-semibold text-[#8e8c96] tabular-nums">
                            ({shownRelations.length})
                          </span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => setViewAllSection('relations')}
                          className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                        >
                          <span>عرض الكل</span>
                          <SvgChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {relsLoading && !bridgeOverride?.relations ? (
                        <p className="text-xs text-[#8e8c96] py-3">جاري تحميل العلاقات...</p>
                      ) : relsError && !bridgeOverride?.relations ? (
                        <div className="flex items-center justify-between gap-2 py-3">
                          <p className="text-xs text-[#FF8C90]">تعذر تحميل العلاقات.</p>
                          <button
                            type="button"
                            onClick={() => void reloadRelationState(target.id)}
                            className="text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                          >
                            إعادة المحاولة
                          </button>
                        </div>
                      ) : shownRelations.length === 0 ? (
                        <p className="text-xs text-[#8e8c96] py-3">
                          لا توجد علاقات عامة معروضة حالياً.
                        </p>
                      ) : (
                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                          {shownRelations.map((r) => (
                            <div
                              key={r.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => handleOpenProfile(r.partnerId)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleOpenProfile(r.partnerId);
                                }
                              }}
                              className="flex-none w-[78px] min-h-[44px] flex flex-col items-center gap-1.5 text-[12px] text-center cursor-pointer active:scale-[0.97] transition-transform"
                            >
                              {/* 64px avatar with thin border + 22px bottom-corner keepsake badge */}
                              <div className="relative">
                                <ProfileAvatarCircle
                                  url={r.avatarUrl}
                                  name={r.partnerName}
                                  hue={hueForSeed(r.partnerName)}
                                  sizePx={64}
                                  className="border border-white/20"
                                />
                                <button
                                  type="button"
                                  aria-label={`تفاصيل العلاقة مع ${r.partnerName}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (r.rel) {
                                      setDetailRel(r.rel);
                                    } else {
                                      showToast('تفاصيل هذه العلاقة غير متاحة.', 'error');
                                    }
                                  }}
                                  className="absolute -bottom-0.5 -left-0.5 w-[22px] h-[22px] rounded-full bg-[#0e0d12] border border-white/15 grid place-items-center text-[11px] shadow-md cursor-pointer"
                                >
                                  {r.badgeIcon}
                                </button>
                              </div>
                              <span className="truncate w-full font-semibold text-white">
                                {r.partnerName}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[#62d0c3]/15 border border-[#62d0c3]/35 text-[#62d0c3] text-[10px] font-bold tabular-nums leading-none">
                                L{r.level}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Card 2: أبرز الداعمين */}
                    <section className="lux-surface rounded-[20px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[16px] font-bold text-white flex items-center gap-2">
                          <span>أبرز الداعمين</span>
                          <span className="text-xs font-semibold text-[#8e8c96] tabular-nums">
                            ({shownSupporters.length})
                          </span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => setViewAllSection('supporters')}
                          className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                        >
                          <span>عرض الكل</span>
                          <SvgChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {supportersLoading && !bridgeOverride?.supporters ? (
                        <p className="text-xs text-[#8e8c96] py-3">جاري تحميل الداعمين...</p>
                      ) : supportersError && !bridgeOverride?.supporters ? (
                        <div className="flex items-center justify-between gap-2 py-3">
                          <p className="text-xs text-[#FF8C90]">تعذر تحميل قائمة الداعمين.</p>
                          <button
                            type="button"
                            onClick={() => void loadSupporters(target.id)}
                            className="text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                          >
                            إعادة المحاولة
                          </button>
                        </div>
                      ) : shownSupporters.length === 0 ? (
                        <p className="text-xs text-[#8e8c96] py-3">
                          لا يوجد سجل هدايا بعد.
                        </p>
                      ) : (
                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                          {shownSupporters.map((s, idx) => {
                            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => handleOpenProfile(s.senderId)}
                                className="flex-none w-[82px] min-h-[44px] flex flex-col items-center gap-1.5 text-[12px] text-center cursor-pointer active:scale-[0.97] transition-transform"
                              >
                                <div className="relative">
                                  <ProfileAvatarCircle
                                    name={s.name}
                                    hue={hueForSeed(s.name)}
                                    sizePx={60}
                                    className={
                                      idx === 0
                                        ? 'border-2 border-[#F5B82E]'
                                        : idx === 1
                                          ? 'border-2 border-[#CBD5E1]'
                                          : idx === 2
                                            ? 'border-2 border-[#D97706]'
                                            : 'border border-white/15'
                                    }
                                  />
                                  <span className="absolute -bottom-0.5 -left-0.5 w-[22px] h-[22px] rounded-full bg-[#0e0d12] border border-white/15 grid place-items-center text-[11px]">
                                    {medal}
                                  </span>
                                </div>
                                <span className="truncate w-full font-semibold text-white">
                                  {s.name}
                                </span>
                                <span className="text-[11px] font-semibold text-[#8e8c96] tabular-nums">
                                  🎁 {s.amount}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Card 3: الغرف الصوتية */}
                    <section className="lux-surface rounded-[20px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[16px] font-bold text-white flex items-center gap-2">
                          <span>الغرف الصوتية</span>
                          <span className="text-xs font-semibold text-[#8e8c96] tabular-nums">
                            ({shownRooms.length})
                          </span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => setViewAllSection('rooms')}
                          className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                        >
                          <span>عرض الكل</span>
                          <SvgChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {roomsLoading && !bridgeOverride?.rooms ? (
                        <p className="text-xs text-[#8e8c96] py-3">جاري تحميل الغرف...</p>
                      ) : roomsError && !bridgeOverride?.rooms ? (
                        <div className="flex items-center justify-between gap-2 py-3">
                          <p className="text-xs text-[#FF8C90]">تعذر تحميل الغرف الصوتية.</p>
                          <button
                            type="button"
                            onClick={() => void loadUserRooms(target.id)}
                            className="text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                          >
                            إعادة المحاولة
                          </button>
                        </div>
                      ) : shownRooms.length === 0 ? (
                        <p className="text-xs text-[#8e8c96] py-3">
                          لا توجد غرف نشطة حالياً.
                        </p>
                      ) : (
                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                          {shownRooms.map((rm) => (
                            <button
                              key={rm.id}
                              type="button"
                              disabled={enteringRoomId !== null}
                              onClick={() => void handleEnterRoomSafe(rm)}
                              className="flex-none w-[80px] min-h-[44px] flex flex-col items-center gap-1.5 text-[12px] text-center cursor-pointer active:scale-[0.97] transition-transform disabled:opacity-60"
                            >
                              <ProfileAvatarCircle
                                url={rm.coverUrl}
                                name={rm.title}
                                hue={hueForSeed(rm.title)}
                                sizePx={64}
                                shape="square"
                                className="border border-white/15"
                              />
                              <span className="truncate w-full font-semibold text-white">
                                {rm.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* View All Section Drawer */}
      {viewAllSection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="عرض الكل"
          className="font-room fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm grid place-items-end sm:place-items-center p-0 sm:p-4"
        >
          <div className="relative overflow-hidden bg-[linear-gradient(180deg,#1f1e26_0%,#15141a_100%)] border border-white/[0.12] text-white rounded-t-[24px] sm:rounded-[24px] w-full max-w-[480px] max-h-[80vh] flex flex-col shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="text-base font-bold">
                {viewAllSection === 'relations'
                  ? `جميع العلاقات (${shownRelations.length})`
                  : viewAllSection === 'supporters'
                    ? `أبرز الداعمين (${shownSupporters.length})`
                    : `الغرف الصوتية (${shownRooms.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setViewAllSection(null)}
                aria-label="إغلاق"
                className="w-[44px] h-[44px] grid place-items-center text-[#8e8c96] hover:text-white cursor-pointer"
              >
                <SvgClose className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 pb-[calc(20px+env(safe-area-inset-bottom))]">
              {viewAllSection === 'relations' &&
                (relsLoading && !bridgeOverride?.relations ? (
                  <p className="text-center text-xs text-[#8e8c96] py-8">جاري تحميل العلاقات...</p>
                ) : relsError && !bridgeOverride?.relations ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-xs text-[#FF8C90]">تعذر تحميل العلاقات.</p>
                    {target && (
                      <button
                        type="button"
                        onClick={() => void reloadRelationState(target.id)}
                        className="text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                      >
                        إعادة المحاولة
                      </button>
                    )}
                  </div>
                ) : shownRelations.length === 0 ? (
                  <p className="text-center text-xs text-[#8e8c96] py-8">لا توجد علاقات حالياً.</p>
                ) : (
                  shownRelations.map((r) => (
                    <div
                      key={r.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenProfile(r.partnerId, true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenProfile(r.partnerId, true);
                        }
                      }}
                      className="w-full min-h-[56px] rounded-[16px] bg-[#0e0d12] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <ProfileAvatarCircle
                            url={r.avatarUrl}
                            name={r.partnerName}
                            hue={hueForSeed(r.partnerName)}
                            sizePx={46}
                          />
                          <button
                            type="button"
                            aria-label={`تفاصيل العلاقة مع ${r.partnerName}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewAllSection(null);
                              if (r.rel) {
                                setDetailRel(r.rel);
                              } else {
                                showToast('تفاصيل هذه العلاقة غير متاحة.', 'error');
                              }
                            }}
                            className="absolute -bottom-0.5 -left-0.5 w-5 h-5 rounded-full bg-[#1c1b21] grid place-items-center text-[10px] cursor-pointer"
                          >
                            {r.badgeIcon}
                          </button>
                        </div>
                        <span className="font-semibold text-sm truncate">{r.partnerName}</span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#62d0c3]/15 text-[#62d0c3] text-xs font-bold tabular-nums">
                        L{r.level}
                      </span>
                    </div>
                  ))
                ))}

              {viewAllSection === 'supporters' &&
                (supportersLoading && !bridgeOverride?.supporters ? (
                  <p className="text-center text-xs text-[#8e8c96] py-8">جاري تحميل الداعمين...</p>
                ) : supportersError && !bridgeOverride?.supporters ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-xs text-[#FF8C90]">تعذر تحميل قائمة الداعمين.</p>
                    {target && (
                      <button
                        type="button"
                        onClick={() => void loadSupporters(target.id)}
                        className="text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                      >
                        إعادة المحاولة
                      </button>
                    )}
                  </div>
                ) : shownSupporters.length === 0 ? (
                  <p className="text-center text-xs text-[#8e8c96] py-8">لا يوجد داعمون حالياً.</p>
                ) : (
                  shownSupporters.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleOpenProfile(s.senderId, true)}
                      className="w-full min-h-[56px] rounded-[16px] bg-[#0e0d12] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-center text-base font-bold tabular-nums">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                        </span>
                        <ProfileAvatarCircle name={s.name} hue={hueForSeed(s.name)} sizePx={42} />
                        <div className="min-w-0 text-right">
                          <span className="block font-semibold text-sm truncate">{s.name}</span>
                          {s.updatedAtLabel && (
                            <span className="block text-[10px] text-[#8e8c96] truncate">
                              {s.updatedAtLabel}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#62d0c3] tabular-nums shrink-0">
                        🎁 {s.amount}
                      </span>
                    </button>
                  ))
                ))}

              {viewAllSection === 'rooms' &&
                (roomsLoading && !bridgeOverride?.rooms ? (
                  <p className="text-center text-xs text-[#8e8c96] py-8">جاري تحميل الغرف...</p>
                ) : roomsError && !bridgeOverride?.rooms ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-xs text-[#FF8C90]">تعذر تحميل الغرف الصوتية.</p>
                    {target && (
                      <button
                        type="button"
                        onClick={() => void loadUserRooms(target.id)}
                        className="text-xs font-semibold text-[#62d0c3] hover:opacity-80 cursor-pointer"
                      >
                        إعادة المحاولة
                      </button>
                    )}
                  </div>
                ) : shownRooms.length === 0 ? (
                  <p className="text-center text-xs text-[#8e8c96] py-8">لا توجد غرف حالياً.</p>
                ) : (
                  shownRooms.map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      disabled={enteringRoomId !== null}
                      onClick={() => void handleEnterRoomSafe(rm, true)}
                      className="w-full min-h-[56px] rounded-[16px] bg-[#0e0d12] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProfileAvatarCircle
                          url={rm.coverUrl}
                          name={rm.title}
                          hue={hueForSeed(rm.title)}
                          sizePx={46}
                          shape="square"
                        />
                        <span className="font-semibold text-sm truncate">{rm.title}</span>
                      </div>
                      <span className="text-xs text-[#62d0c3] font-semibold">
                        {enteringRoomId === rm.id ? '...' : 'دخول'}
                      </span>
                    </button>
                  ))
                ))}
            </div>
          </div>
        </div>
      )}

      {/* #editDlg Modal */}
      {editDlgOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تعديل الملف الشخصي"
          className="font-room fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm grid place-items-center p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-[#1c1b21] border border-white/10 text-white rounded-[20px] p-5 w-[min(92vw,420px)] max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[17px] font-bold">تعديل الملف الشخصي</h3>
              <button
                type="button"
                onClick={() => setEditDlgOpen(false)}
                aria-label="إغلاق"
                className="w-[44px] h-[44px] -ml-2 grid place-items-center text-[#8e8c96] hover:text-white cursor-pointer"
              >
                <SvgClose className="w-5 h-5" />
              </button>
            </div>

            <label htmlFor="fName" className="block text-[12px] text-[#8e8c96] mt-3 mb-1">
              الاسم
            </label>
            <input
              id="fName"
              maxLength={40}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full bg-[#0e0d12] text-white border border-[#333] focus:border-[#62d0c3] rounded-[12px] p-2.5 text-[14px] outline-none"
            />

            <label htmlFor="fBio" className="block text-[12px] text-[#8e8c96] mt-3 mb-1">
              النبذة
            </label>
            <textarea
              id="fBio"
              maxLength={240}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full bg-[#0e0d12] text-white border border-[#333] focus:border-[#62d0c3] rounded-[12px] p-2.5 text-[14px] min-h-[90px] resize-y outline-none"
            />

            <label htmlFor="fImg" className="block text-[12px] text-[#8e8c96] mt-3 mb-1">
              صورة الشخصية (يدعم GIF المتحركة)
            </label>
            <div className="flex items-center gap-2">
              <label
                htmlFor="fImg"
                className="flex-1 min-h-[44px] bg-[#0e0d12] border border-[#333] hover:border-[#62d0c3] rounded-[12px] px-3 py-2 text-xs text-[#ccc] inline-flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <SvgImage className="w-4 h-4 text-[#62d0c3]" />
                  <span>{editAvatar ? 'تغيير صورة الشخصية / GIF' : 'اختيار صورة أو GIF'}</span>
                </span>
                {isGifImageUrl(editAvatar) && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FF75C3]/20 text-[#FF75C3] border border-[#FF75C3]/40 text-[10px] font-black">
                    GIF
                  </span>
                )}
              </label>
              {editAvatar && (
                <button
                  type="button"
                  onClick={() => setEditAvatar('')}
                  className="min-h-[44px] px-3 rounded-[12px] bg-[#2a2930] text-xs text-[#FF8C90] cursor-pointer"
                >
                  إزالة
                </button>
              )}
              <input
                id="fImg"
                type="file"
                accept="image/*,image/gif,.gif"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const res = await processProfileAvatarFile(file, { cropSquare: true });
                    setEditAvatar(res.dataUrl);
                    showToast(
                      res.isGif ? 'تم تجهيز الصورة المتحركة (GIF) — اضغط حفظ لتثبيتها' : 'تم تجهيز الصورة',
                      'success'
                    );
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'تعذر تحميل الصورة.', 'error');
                  }
                }}
              />
            </div>

            <label htmlFor="fCover" className="block text-[12px] text-[#8e8c96] mt-3 mb-1">
              صورة الغلاف (يدعم GIF المتحركة)
            </label>
            <div className="flex items-center gap-2">
              <label
                htmlFor="fCover"
                className="flex-1 min-h-[44px] bg-[#0e0d12] border border-[#333] hover:border-[#62d0c3] rounded-[12px] px-3 py-2 text-xs text-[#ccc] inline-flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <SvgImage className="w-4 h-4 text-[#62d0c3]" />
                  <span>{editCover ? 'تغيير صورة الغلاف / GIF' : 'اختيار غلاف أو GIF'}</span>
                </span>
                {isGifImageUrl(editCover) && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FF75C3]/20 text-[#FF75C3] border border-[#FF75C3]/40 text-[10px] font-black">
                    GIF
                  </span>
                )}
              </label>
              {editCover && (
                <button
                  type="button"
                  onClick={() => setEditCover('')}
                  className="min-h-[44px] px-3 rounded-[12px] bg-[#2a2930] text-xs text-[#FF8C90] cursor-pointer"
                >
                  افتراضي
                </button>
              )}
              <input
                id="fCover"
                type="file"
                accept="image/*,image/gif,.gif"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const res = await processProfileAvatarFile(file, {
                      cropSquare: false,
                      maxDim: 720,
                    });
                    setEditCover(res.dataUrl);
                    showToast(
                      res.isGif ? 'تم تجهيز الغلاف المتحرك (GIF) — اضغط حفظ لتثبيته' : 'تم تجهيز الغلاف',
                      'success'
                    );
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'تعذر تحميل الغلاف.', 'error');
                  }
                }}
              />
            </div>

            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setEditDlgOpen(false)}
                className="flex-1 h-[48px] rounded-[24px] bg-[#2a2930] font-semibold text-sm cursor-pointer active:scale-[0.97] transition-transform"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="flex-1 h-[48px] rounded-[24px] bg-[linear-gradient(135deg,#7de2d6,#4ebfb2)] text-[#06211e] font-bold text-sm cursor-pointer disabled:opacity-60 active:scale-[0.97] transition-transform"
              >
                {savingEdit ? 'جاري الحفظ...' : 'حفظ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* #momentDlg Modal */}
      {momentDlgOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="لحظة جديدة"
          className="font-room fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm grid place-items-center p-4"
        >
          <form
            onSubmit={handlePublishMoment}
            className="bg-[#1c1b21] border border-white/10 text-white rounded-[20px] p-5 w-[min(92vw,420px)] shadow-2xl"
          >
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-[17px] font-bold">لحظة جديدة</h3>
              <button
                type="button"
                onClick={() => setMomentDlgOpen(false)}
                aria-label="إغلاق"
                className="w-[44px] h-[44px] -ml-2 grid place-items-center text-[#8e8c96] hover:text-white cursor-pointer"
              >
                <SvgClose className="w-5 h-5" />
              </button>
            </div>
            <label htmlFor="fMoment" className="block text-[12px] text-[#8e8c96] mt-2 mb-1">
              اكتب لحظتك
            </label>
            <textarea
              id="fMoment"
              maxLength={300}
              value={momentText}
              onChange={(e) => setMomentText(e.target.value)}
              placeholder="شارك لحظتك مع متابعيك..."
              className="w-full bg-[#0e0d12] text-white border border-[#333] focus:border-[#62d0c3] rounded-[12px] p-2.5 text-[14px] min-h-[100px] resize-y outline-none"
            />
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => setMomentDlgOpen(false)}
                className="flex-1 h-[48px] rounded-[24px] bg-[#2a2930] font-semibold text-sm cursor-pointer active:scale-[0.97] transition-transform"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingMoment}
                className="flex-1 h-[48px] rounded-[24px] bg-[linear-gradient(135deg,#7de2d6,#4ebfb2)] text-[#06211e] font-bold text-sm cursor-pointer disabled:opacity-60 active:scale-[0.97] transition-transform"
              >
                {savingMoment ? 'جاري النشر...' : 'نشر'}
              </button>
            </div>
          </form>
        </div>
      )}

      <CreateRelationSheet
        open={createRelOpen}
        onClose={() => setCreateRelOpen(false)}
        me={me}
        initialTarget={target}
        existingRelationships={sharedRel ? [sharedRel] : []}
        onSent={() => {
          if (target) void reloadRelationState(target.id);
        }}
      />

      <RelationDetailModal
        relationship={detailRel}
        onClose={() => {
          setDetailRel(null);
          if (target) void reloadRelationState(target.id);
        }}
        me={me}
        partnerProfile={
          target &&
          detailRel &&
          target.id !== me.id &&
          Array.isArray(detailRel.users) &&
          detailRel.users.includes(target.id)
            ? target
            : null
        }
        onOpenUserProfile={
          onOpenOtherProfile ? (uid) => handleOpenProfile(uid) : undefined
        }
        onOpenConversation={onOpenConversation}
      />

      <ConfirmDialogModal
        open={confirmBlock}
        onClose={() => setConfirmBlock(false)}
        title="تأكيد الحظر"
        message={`هل تريد حظر ${target?.displayName || 'هذا المستخدم'}؟ لن يظهر لك محتواه أو رسائله ويمكنك إلغاء الحظر من الإعدادات.`}
        confirmLabel="حظر"
        tone="danger"
        loading={busyAction}
        onConfirm={async () => {
          if (!target) return;
          setBusyAction(true);
          try {
            await blockUser(me.id, target);
            setConfirmBlock(false);
            onClose();
            showToast(`تم حظر ${target.displayName}`, 'success');
          } finally {
            setBusyAction(false);
          }
        }}
      />

      <ConfirmDialogModal
        open={confirmReport}
        onClose={() => setConfirmReport(false)}
        title="إبلاغ عن حساب"
        message={`سيتم إرسال بلاغ عن حساب ${target?.displayName || 'هذا المستخدم'} لفريق المراجعة.`}
        confirmLabel="إرسال البلاغ"
        tone="danger"
        loading={busyAction}
        onConfirm={async () => {
          if (!target) return;
          setBusyAction(true);
          try {
            await submitReport({
              reporterId: me.id,
              targetUserId: target.id,
              reason: 'harassment',
              details: 'بلاغ من صفحة الملف الشخصي',
            });
            setConfirmReport(false);
            showToast('تم إرسال البلاغ للمراجعة', 'success');
          } finally {
            setBusyAction(false);
          }
        }}
      />
    </>
  );
};
