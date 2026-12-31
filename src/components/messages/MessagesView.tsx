import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DocumentData,
  QueryDocumentSnapshot,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  claimAllGiftsToWallet,
  claimGiftToWallet,
  getOrCreateConversation,
} from '../../services/firestoreService';
import {
  AppNotification,
  Conversation,
  DirectMessage,
  Friendship,
  GiftRecord,
  UserProfile,
  WalletData,
  formatNum,
  formatTimeAgo,
  tsMillis,
  vipColors,
  vipLevelFor,
} from '../../types/app';
import { VipBadge, VipUsername, useToast } from '../ui/LuxUI';
import { DirectChatPanel } from './DirectChatPanel';
import {
  GiftsInboxPanel,
  NewChatModal,
  NotificationsPanel,
} from './MessagesSubPanels';

type ActivePanel =
  | { kind: 'notifications' }
  | { kind: 'gifts' }
  | {
      kind: 'chat';
      id: string;
      partnerId: string;
      partnerName: string;
      partnerAvatar: string;
    };

/* ---------------- Inline SVG Icons (No External Libraries) ---------------- */

const SvgNewChat: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    <path d="M12 8v6" />
    <path d="M9 11h6" />
  </svg>
);

const SvgSearch: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const SvgClose: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

const SvgBell: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

const SvgGift: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M12 8v13" />
    <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
    <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
  </svg>
);

const SvgChevronLeft: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="m15 18-6-6 6-6" />
  </svg>
);

const SvgDoubleCheck: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M18 6 7 17l-5-5" />
    <path d="m22 10-7.5 7.5L13 16" />
  </svg>
);

const SvgPin: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
  </svg>
);

const SvgMute: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M10.27 5.27A6 6 0 0 1 18 11c0 2.57.76 4.44 1.48 5.6" />
    <path d="M6.26 6.26A6 6 0 0 0 6 8c0 7-3 9-3 9h14" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    <path d="m2 2 20 20" />
  </svg>
);

const SvgTrash: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const SvgMessagesEmpty: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <path d="M8 10h8" />
    <path d="M8 14h5" />
  </svg>
);

const SvgSparkles: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z" />
  </svg>
);

function hueForName(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  return hash;
}

/* ---------------- Main Component ---------------- */

export const MessagesView: React.FC<{
  profile: UserProfile;
  wallet: WalletData | null;
  blockedIds: Set<string>;
  isActive?: boolean;
  externalConversation: { id: string; partnerName: string } | null;
  onClearExternalConversation: () => void;
  onOpenUserProfile: (uid: string) => void;
  onOpenRoomById?: (roomId: string) => void;
}> = ({
  profile,
  wallet,
  blockedIds,
  isActive = true,
  externalConversation,
  onClearExternalConversation,
  onOpenUserProfile,
  onOpenRoomById,
}) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [receivedGifts, setReceivedGifts] = useState<GiftRecord[]>([]);
  const [sentGifts, setSentGifts] = useState<GiftRecord[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [partnerProfiles, setPartnerProfiles] = useState<
    Record<string, { vipPoints: number; activeFrameId?: string }>
  >({});
  const fetchedPartnerIdsRef = useRef<Set<string>>(new Set());

  const [panel, setPanel] = useState<ActivePanel | null>(null);
  const [liveDmMessages, setLiveDmMessages] = useState<DirectMessage[]>([]);
  const [olderDmMessages, setOlderDmMessages] = useState<DirectMessage[]>([]);
  const [hasMoreDm, setHasMoreDm] = useState(false);
  const [loadingOlderDm, setLoadingOlderDm] = useState(false);
  const dmCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'friends'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);

  // Pure UI states for polish (no logic/Firestore changes)
  const [convsLoaded, setConvsLoaded] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const muteStorageKey = `fff_dm_muted_${profile.id}`;
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});
  const [mutedIds, setMutedIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(`fff_dm_muted_${profile.id}`);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [swipedConvId, setSwipedConvId] = useState<string | null>(null);
  const [contextConv, setContextConv] = useState<{
    id: string;
    partnerName: string;
  } | null>(null);

  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const tabContainerRef = useRef<HTMLDivElement | null>(null);
  const tabAllRef = useRef<HTMLButtonElement | null>(null);
  const tabUnreadRef = useRef<HTMLButtonElement | null>(null);
  const tabFriendsRef = useRef<HTMLButtonElement | null>(null);
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const readStorageKey = `fff_dm_read_${profile.id}`;
  const [lastReadMap, setLastReadMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(`fff_dm_read_${profile.id}`);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const { showToast } = useToast();

  const markConvRead = useCallback(
    (convId: string, updatedAtMs?: number) => {
      const stamp = Math.max(Date.now(), updatedAtMs || 0);
      setLastReadMap((prev) => {
        const next = { ...prev, [convId]: stamp };
        try {
          localStorage.setItem(readStorageKey, JSON.stringify(next));
        } catch {
          // Ignore storage restrictions
        }
        return next;
      });
    },
    [readStorageKey]
  );

  // Notify App.tsx badge counters whenever DM read timestamps update
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('fff:dm-read-updated'));
  }, [lastReadMap]);

  // Inform App.tsx which DM thread is actively visible so live banners don't interrupt it
  useEffect(() => {
    const activeId = isActive && panel?.kind === 'chat' ? panel.id : null;
    window.dispatchEvent(
      new CustomEvent('fff:dm-active-chat', { detail: { convId: activeId } })
    );
  }, [isActive, panel]);

  // Handle external deep-link into a conversation (from profile, moments, etc.)
  useEffect(() => {
    if (!externalConversation) return;
    const matched = conversations.find((c) => c.id === externalConversation.id);
    const partnerId = matched
      ? matched.userA === profile.id
        ? matched.userB
        : matched.userA
      : '';
    const partnerAvatar = matched
      ? matched.userA === profile.id
        ? matched.userBAvatar
        : matched.userAAvatar
      : '';
    setPanel({
      kind: 'chat',
      id: externalConversation.id,
      partnerId,
      partnerName: externalConversation.partnerName,
      partnerAvatar,
    });
    markConvRead(externalConversation.id, matched ? tsMillis(matched.updatedAt) : undefined);
    onClearExternalConversation();
  }, [externalConversation, conversations, profile.id, markConvRead, onClearExternalConversation]);

  // Keep active chat partnerId/avatar synced once conversations snapshot loads
  useEffect(() => {
    if (panel?.kind !== 'chat' || panel.partnerId) return;
    const matched = conversations.find((c) => c.id === panel.id);
    if (!matched) return;
    const isA = matched.userA === profile.id;
    const nextPartnerId = isA ? matched.userB : matched.userA;
    if (!nextPartnerId) return;
    setPanel({
      kind: 'chat',
      id: matched.id,
      partnerId: nextPartnerId,
      partnerName: isA ? matched.userBName : matched.userAName,
      partnerAvatar: isA ? matched.userBAvatar : matched.userAAvatar,
    });
  }, [panel, conversations, profile.id]);

  // Notifications listener (ordered latest first)
  useEffect(() => {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', profile.id),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setNotifications(
          snap.docs.map((d) => ({ ...(d.data() as Omit<AppNotification, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );
    return unsub;
  }, [profile.id]);

  // Received Gifts listener (ordered latest first)
  useEffect(() => {
    const q = query(
      collection(db, 'gifts'),
      where('recipientId', '==', profile.id),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReceivedGifts(
          snap.docs.map((d) => ({ ...(d.data() as Omit<GiftRecord, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'gifts')
    );
    return unsub;
  }, [profile.id]);

  // Sent Gifts listener (ordered latest first)
  useEffect(() => {
    const q = query(
      collection(db, 'gifts'),
      where('senderId', '==', profile.id),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setSentGifts(
          snap.docs.map((d) => ({ ...(d.data() as Omit<GiftRecord, 'id'>), id: d.id }))
        );
      },
      () => {
        // Non-blocking sent gifts tab
      }
    );
    return unsub;
  }, [profile.id]);

  // Accepted Friendships listener
  useEffect(() => {
    const q = query(
      collection(db, 'friendships'),
      where('users', 'array-contains', profile.id),
      orderBy('updatedAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nextSet = new Set<string>();
        snap.docs.forEach((d) => {
          const f = d.data() as Friendship;
          if (f.status === 'accepted') {
            const other = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
            if (other) nextSet.add(other);
          }
        });
        setFriendIds(nextSet);
      },
      () => {
        // Non-blocking friends filter
      }
    );
    return unsub;
  }, [profile.id]);

  // Conversations listener (ordered most recently updated)
  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', profile.id),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setConversations(
          snap.docs.map((d) => ({ ...(d.data() as Omit<Conversation, 'id'>), id: d.id }))
        );
        setConvsLoaded(true);
      },
      (err) => {
        setConvsLoaded(true);
        handleFirestoreError(err, OperationType.LIST, 'conversations');
      }
    );
    return unsub;
  }, [profile.id]);

  // Active Chat Messages listener (latest 40 ordered desc, reversed to chronological)
  const activeChatId = panel?.kind === 'chat' ? panel.id : null;
  useEffect(() => {
    if (!activeChatId) {
      setLiveDmMessages([]);
      setOlderDmMessages([]);
      setHasMoreDm(false);
      dmCursorRef.current = null;
      return;
    }
    setOlderDmMessages([]);
    setHasMoreDm(false);
    dmCursorRef.current = null;

    const q = query(
      collection(db, 'conversations', activeChatId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setLiveDmMessages(
          snap.docs
            .map((d) => ({ ...(d.data() as Omit<DirectMessage, 'id'>), id: d.id }))
            .reverse()
        );
        if (!dmCursorRef.current && snap.docs.length > 0) {
          dmCursorRef.current = snap.docs[snap.docs.length - 1];
          setHasMoreDm(snap.docs.length === 40);
        } else if (snap.docs.length < 40) {
          setHasMoreDm(false);
        }
        if (isActiveRef.current) {
          markConvRead(activeChatId);
        }
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `conversations/${activeChatId}/messages`)
    );
    return unsub;
  }, [activeChatId, markConvRead]);

  // Mark open chat read when user switches back onto the Messages tab
  useEffect(() => {
    if (isActive && activeChatId) {
      markConvRead(activeChatId);
    }
  }, [isActive, activeChatId, markConvRead]);

  const dmMessages = useMemo(() => {
    const liveIds = new Set(liveDmMessages.map((m) => m.id));
    return [...olderDmMessages.filter((m) => !liveIds.has(m.id)), ...liveDmMessages];
  }, [olderDmMessages, liveDmMessages]);

  const handleLoadOlderDm = useCallback(async () => {
    if (!activeChatId || !dmCursorRef.current || loadingOlderDm) return;
    setLoadingOlderDm(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'conversations', activeChatId, 'messages'),
          orderBy('createdAt', 'desc'),
          startAfter(dmCursorRef.current),
          limit(40)
        )
      );
      const olderChunk = snap.docs
        .map((d) => ({ ...(d.data() as Omit<DirectMessage, 'id'>), id: d.id }))
        .reverse();
      setOlderDmMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...olderChunk.filter((m) => !seen.has(m.id)), ...prev];
      });
      dmCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreDm(snap.docs.length === 40);
    } catch {
      showToast('تعذر تحميل الرسائل الأقدم.', 'error');
    } finally {
      setLoadingOlderDm(false);
    }
  }, [activeChatId, loadingOlderDm, showToast]);

  const unreadNotifs = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const unclaimedGifts = useMemo(
    () => receivedGifts.filter((g) => !g.claimed).length,
    [receivedGifts]
  );

  const enrichedConversations = useMemo(() => {
    return conversations
      .map((c) => {
        const isA = c.userA === profile.id;
        const partnerId = isA ? c.userB : c.userA;
        const partnerName = isA ? c.userBName : c.userAName;
        const partnerAvatar = isA ? c.userBAvatar : c.userAAvatar;
        const updatedMs = tsMillis(c.updatedAt);
        const readMs = lastReadMap[c.id] || 0;
        const isUnread =
          Boolean(c.lastMessage) &&
          Boolean(c.lastSenderId) &&
          c.lastSenderId !== profile.id &&
          updatedMs > readMs;
        return {
          conv: c,
          partnerId,
          partnerName,
          partnerAvatar,
          isUnread,
          isFriend: friendIds.has(partnerId),
        };
      })
      .filter((item) => !blockedIds.has(item.partnerId) && !hiddenIds[item.conv.id]);
  }, [conversations, profile.id, blockedIds, lastReadMap, friendIds, hiddenIds]);

  useEffect(() => {
    const missing = enrichedConversations
      .map((item) => item.partnerId)
      .filter((pid) => pid && !fetchedPartnerIdsRef.current.has(pid));
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((pid) => {
      fetchedPartnerIdsRef.current.add(pid);
      getDoc(doc(db, 'profiles', pid))
        .then((snap) => {
          if (cancelled || !snap.exists()) return;
          const data = snap.data() as Partial<UserProfile>;
          setPartnerProfiles((prev) => ({
            ...prev,
            [pid]: {
              vipPoints: data.vipPoints || 0,
              activeFrameId: data.activeFrameId,
            },
          }));
        })
        .catch(() => {
          fetchedPartnerIdsRef.current.delete(pid);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [enrichedConversations]);

  const unreadConvCount = useMemo(
    () => enrichedConversations.filter((item) => item.isUnread).length,
    [enrichedConversations]
  );

  const friendsConvCount = useMemo(
    () => enrichedConversations.filter((item) => item.isFriend).length,
    [enrichedConversations]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedConversations.filter((item) => {
      if (inboxFilter === 'unread' && !item.isUnread) return false;
      if (inboxFilter === 'friends' && !item.isFriend) return false;
      if (!q) return true;
      return (
        item.partnerName.toLowerCase().includes(q) ||
        item.conv.lastMessage.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const pinA = pinnedIds[a.conv.id] ? 1 : 0;
      const pinB = pinnedIds[b.conv.id] ? 1 : 0;
      if (pinA !== pinB) return pinB - pinA;
      return tsMillis(b.conv.updatedAt) - tsMillis(a.conv.updatedAt);
    });
  }, [enrichedConversations, inboxFilter, searchQuery, pinnedIds]);

  // Sliding tab indicator measurement
  useLayoutEffect(() => {
    const syncTab = () => {
      const activeBtn =
        inboxFilter === 'all'
          ? tabAllRef.current
          : inboxFilter === 'unread'
            ? tabUnreadRef.current
            : tabFriendsRef.current;
      if (!activeBtn || !tabContainerRef.current) return;
      const nextLeft = activeBtn.offsetLeft;
      const nextWidth = activeBtn.offsetWidth;
      setTabIndicator((prev) =>
        prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth }
      );
    };
    syncTab();
    window.addEventListener('resize', syncTab);
    return () => window.removeEventListener('resize', syncTab);
  }, [inboxFilter, enrichedConversations.length, unreadConvCount, friendsConvCount]);

  // Track window scroll on mobile so sticky header shows blur + subtle shadow when scrolled
  useEffect(() => {
    const onWinScroll = () => {
      setHeaderScrolled(window.scrollY > 8);
    };
    window.addEventListener('scroll', onWinScroll, { passive: true });
    return () => window.removeEventListener('scroll', onWinScroll);
  }, []);

  const handleClaimGift = async (giftId: string) => {
    setClaimingId(giftId);
    try {
      const reward = await claimGiftToWallet(giftId, profile.id);
      if (reward > 0) {
        showToast(`تمت إضافة ${formatNum(reward)} عملة إلى محفظتك!`, 'success');
      }
    } catch {
      showToast('تعذر استلام الهدية.', 'error');
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimAllGifts = async () => {
    const pending = receivedGifts.filter((g) => !g.claimed);
    if (pending.length === 0) return;
    let totalEarned = 0;
    try {
      const ids = pending.map((g) => g.id);
      for (let i = 0; i < ids.length; i += 25) {
        totalEarned += await claimAllGiftsToWallet(ids.slice(i, i + 25), profile.id);
      }
      if (totalEarned > 0) {
        showToast(`تم استلام الهدايا (+${formatNum(totalEarned)} عملة)`, 'success');
      }
    } catch {
      showToast('تعذر استلام الهدايا الآن.', 'error');
    }
  };

  const handleStartConversationWith = useCallback(
    async (target: UserProfile) => {
      try {
        const convId = await getOrCreateConversation(profile, target);
        setHiddenIds((prev) => {
          if (!prev[convId]) return prev;
          const copy = { ...prev };
          delete copy[convId];
          return copy;
        });
        setNewChatOpen(false);
        markConvRead(convId);
        setPanel({
          kind: 'chat',
          id: convId,
          partnerId: target.id,
          partnerName: target.displayName,
          partnerAvatar: target.avatarUrl,
        });
      } catch {
        showToast('تعذر فتح المحادثة الآن.', 'error');
      }
    },
    [profile, markConvRead, showToast]
  );

  const handleStartConversationById = useCallback(
    async (targetUid: string) => {
      if (!targetUid || targetUid === profile.id) return;
      try {
        const snap = await getDoc(doc(db, 'profiles', targetUid));
        if (!snap.exists()) {
          showToast('تعذر العثور على ملف المستخدم.', 'error');
          return;
        }
        await handleStartConversationWith(snap.data() as UserProfile);
      } catch {
        showToast('تعذر فتح المحادثة الآن.', 'error');
      }
    },
    [profile.id, handleStartConversationWith, showToast]
  );

  const totalUnreadItems = unreadConvCount + unreadNotifs + unclaimedGifts;
  const headerSubtitle =
    totalUnreadItems === 0
      ? 'لا توجد رسائل غير مقروءة'
      : totalUnreadItems === 1
        ? 'رسالة غير مقروءة واحدة'
        : `${totalUnreadItems} رسائل غير مقروءة`;

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const togglePinUi = (convId: string) => {
    setPinnedIds((prev) => {
      const next = !prev[convId];
      showToast(next ? 'تم تثبيت المحادثة بالأعلى' : 'تم إلغاء تثبيت المحادثة');
      return { ...prev, [convId]: next };
    });
    setSwipedConvId(null);
    setContextConv(null);
  };

  const toggleMuteUi = (convId: string) => {
    setMutedIds((prev) => {
      const next = !prev[convId];
      const updated = { ...prev, [convId]: next };
      try {
        localStorage.setItem(muteStorageKey, JSON.stringify(updated));
      } catch {
        // Ignore storage restrictions
      }
      showToast(next ? 'تم كتم إشعارات المحادثة' : 'تم تفعيل إشعارات المحادثة');
      return updated;
    });
    setSwipedConvId(null);
    setContextConv(null);
  };

  const hideConvUi = (convId: string) => {
    setHiddenIds((prev) => ({ ...prev, [convId]: true }));
    setSwipedConvId(null);
    setContextConv(null);
    showToast('تم إخفاء المحادثة من القائمة');
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden lg:grid lg:grid-cols-12 bg-[#F5F3EE] dark:bg-[#0e0d12] font-['Alexandria',system-ui,sans-serif]">
      {/* Right Pane (in RTL): Inbox Sidebar / Mobile Home */}
      <section className="lg:col-span-5 xl:col-span-4 lg:border-l lg:border-black/[0.07] dark:lg:border-white/[0.08] flex flex-col lg:h-full min-h-0 pb-24 lg:pb-0">
        {/* 1. Sticky Glass Header */}
        <header
          className={`sticky top-0 z-20 shrink-0 pt-[calc(12px+env(safe-area-inset-top))] pb-3 px-4 flex items-center justify-between gap-3 bg-[#F5F3EE]/88 dark:bg-[#0e0d12]/80 backdrop-blur-xl transition-shadow duration-200 ${
            headerScrolled
              ? 'border-b border-black/[0.07] dark:border-white/[0.08] shadow-sm dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]'
              : 'border-b border-black/[0.04] dark:border-white/[0.04]'
          }`}
        >
          <div className="min-w-0">
            <h1 className="text-[28px] font-extrabold text-[#15161D] dark:text-white leading-tight tracking-tight">
              الرسائل
            </h1>
            <p className="text-[12px] text-[#5C6070] dark:text-[#8e8c96] mt-0.5 tabular-nums">
              {headerSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            aria-label="بدء محادثة جديدة"
            className="w-[44px] h-[44px] rounded-[16px] bg-white dark:bg-white/[0.06] backdrop-blur-md border border-black/[0.08] dark:border-white/[0.1] hover:border-[#0D9488]/50 dark:hover:border-[#62d0c3]/50 text-[#0D9488] dark:text-[#62d0c3] flex items-center justify-center active:scale-[0.98] transition-all cursor-pointer shrink-0"
          >
            <SvgNewChat className="w-5 h-5" />
          </button>
        </header>

        {/* 2. Search + 3. Sliding Filter Tabs */}
        <div className="shrink-0 px-4 pt-3 pb-3 space-y-3 bg-[#F5F3EE] dark:bg-[#0e0d12]">
          <div className="relative">
            <span className="text-[#6E7282] dark:text-[#8e8c96] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
              <SvgSearch className="w-[18px] h-[18px]" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم أو الرسالة..."
              className="w-full h-[48px] bg-white dark:bg-[#1c1b21] border border-black/[0.07] dark:border-transparent focus:border-[#0D9488]/60 dark:focus:border-[#62d0c3]/75 rounded-[16px] pr-11 pl-11 text-[14px] text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-[#8e8c96] outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute left-1 top-1/2 -translate-y-1/2 w-[44px] h-[44px] rounded-full text-[#5C6070] hover:text-[#15161D] dark:text-[#8e8c96] dark:hover:text-white flex items-center justify-center active:scale-[0.98] cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-black/[0.06] dark:bg-white/[0.08] flex items-center justify-center">
                  <SvgClose className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>

          <div
            ref={tabContainerRef}
            role="tablist"
            className="relative grid grid-cols-3 p-1 bg-black/[0.05] dark:bg-[#1c1b21] rounded-[16px]"
          >
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-0 rounded-[12px] bg-white shadow-sm border border-black/[0.06] dark:bg-[#62d0c3]/[0.15] dark:border-[#62d0c3]/40 dark:shadow-[0_0_14px_rgba(98,208,195,0.16)] transition-all duration-300 ease-out pointer-events-none"
              style={{
                width: `${tabIndicator.width}px`,
                transform: `translateX(${tabIndicator.left}px)`,
              }}
            />
            <button
              ref={tabAllRef}
              type="button"
              role="tab"
              aria-selected={inboxFilter === 'all'}
              onClick={() => setInboxFilter('all')}
              className={`relative z-10 min-h-[44px] px-2 rounded-[12px] text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer ${
                inboxFilter === 'all' ? 'text-[#15161D] dark:text-white' : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8e8c96] dark:hover:text-white/85'
              }`}
            >
              <span>الكل</span>
              <span
                className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-bold tabular-nums inline-flex items-center justify-center ${
                  inboxFilter === 'all'
                    ? 'bg-[#0D9488]/12 text-[#0F766E] dark:bg-[#62d0c3]/20 dark:text-[#62d0c3]'
                    : 'bg-black/[0.06] text-[#5C6070] dark:bg-white/[0.06] dark:text-[#8e8c96]'
                }`}
              >
                {enrichedConversations.length}
              </span>
            </button>

            <button
              ref={tabUnreadRef}
              type="button"
              role="tab"
              aria-selected={inboxFilter === 'unread'}
              onClick={() => setInboxFilter('unread')}
              className={`relative z-10 min-h-[44px] px-2 rounded-[12px] text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer ${
                inboxFilter === 'unread' ? 'text-[#15161D] dark:text-white' : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8e8c96] dark:hover:text-white/85'
              }`}
            >
              <span>غير مقروءة</span>
              <span
                className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-bold tabular-nums inline-flex items-center justify-center ${
                  inboxFilter === 'unread'
                    ? 'bg-[#0D9488]/12 text-[#0F766E] dark:bg-[#62d0c3]/20 dark:text-[#62d0c3]'
                    : 'bg-black/[0.06] text-[#5C6070] dark:bg-white/[0.06] dark:text-[#8e8c96]'
                }`}
              >
                {unreadConvCount}
              </span>
            </button>

            <button
              ref={tabFriendsRef}
              type="button"
              role="tab"
              aria-selected={inboxFilter === 'friends'}
              onClick={() => setInboxFilter('friends')}
              className={`relative z-10 min-h-[44px] px-2 rounded-[12px] text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer ${
                inboxFilter === 'friends' ? 'text-[#15161D] dark:text-white' : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8e8c96] dark:hover:text-white/85'
              }`}
            >
              <span>الأصدقاء</span>
              <span
                className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-bold tabular-nums inline-flex items-center justify-center ${
                  inboxFilter === 'friends'
                    ? 'bg-[#0D9488]/12 text-[#0F766E] dark:bg-[#62d0c3]/20 dark:text-[#62d0c3]'
                    : 'bg-black/[0.06] text-[#5C6070] dark:bg-white/[0.06] dark:text-[#8e8c96]'
                }`}
              >
                {friendsConvCount}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Channels + Conversations List */}
        <div
          onScroll={(e) => {
            if (window.innerWidth >= 1024) {
              setHeaderScrolled(e.currentTarget.scrollTop > 8);
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto px-4 pb-6 space-y-6"
        >
          {/* 4. Notifications & Gifts Card (No heavy borders, 48px soft icons + counter badge on icon) */}
          <div className="bg-white dark:bg-[#1c1b21] border border-black/[0.06] dark:border-transparent rounded-[20px] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06] shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none">
            <button
              type="button"
              onClick={() => setPanel({ kind: 'notifications' })}
              className={`w-full min-h-[72px] p-4 flex items-center justify-between gap-3 text-right transition-all active:scale-[0.98] cursor-pointer ${
                panel?.kind === 'notifications'
                  ? 'bg-[#0D9488]/[0.08] dark:bg-[#62d0c3]/[0.08]'
                  : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-[48px] h-[48px] rounded-[16px] bg-[#F5B82E]/16 text-[#B47709] dark:bg-[#F5B82E]/14 dark:text-[#F5B82E] flex items-center justify-center shrink-0">
                  <SvgBell className="w-[22px] h-[22px]" />
                  {unreadNotifs > 0 && (
                    <span className="absolute -top-1 -left-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#FB7185] text-white text-[10px] font-extrabold border-2 border-white dark:border-[#1c1b21] flex items-center justify-center tabular-nums">
                      {unreadNotifs > 99 ? '99+' : unreadNotifs}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-extrabold text-[#15161D] dark:text-white truncate">إشعارات النظام</p>
                  <p className="text-[12px] text-[#5C6070] dark:text-[#8e8c96] truncate mt-0.5">
                    {notifications[0]?.title || 'التنبيهات وطلبات الصداقة'}
                  </p>
                </div>
              </div>
              <span className="text-[#7C8090] dark:text-[#8e8c96] shrink-0">
                <SvgChevronLeft className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPanel({ kind: 'gifts' })}
              className={`w-full min-h-[72px] p-4 flex items-center justify-between gap-3 text-right transition-all active:scale-[0.98] cursor-pointer ${
                panel?.kind === 'gifts'
                  ? 'bg-[#0D9488]/[0.08] dark:bg-[#62d0c3]/[0.08]'
                  : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-[48px] h-[48px] rounded-[16px] bg-[#0D9488]/12 text-[#0D9488] dark:bg-[#62d0c3]/14 dark:text-[#62d0c3] flex items-center justify-center shrink-0">
                  <SvgGift className="w-[22px] h-[22px]" />
                  {unclaimedGifts > 0 && (
                    <span className="absolute -top-1 -left-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#F5B82E] text-black text-[10px] font-extrabold border-2 border-white dark:border-[#1c1b21] flex items-center justify-center tabular-nums">
                      {unclaimedGifts > 99 ? '99+' : unclaimedGifts}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-extrabold text-[#15161D] dark:text-white truncate">صندوق الهدايا</p>
                  <p className="text-[12px] text-[#5C6070] dark:text-[#8e8c96] truncate mt-0.5 tabular-nums">
                    {unclaimedGifts > 0
                      ? `${unclaimedGifts} هدية قيد الإضافة للمحفظة`
                      : receivedGifts.length > 0
                        ? `${receivedGifts.length} هدية · أُضيفت لمحفظتك تلقائياً`
                        : 'الهدايا الواردة والمرسلة'}
                  </p>
                </div>
              </div>
              <span className="text-[#7C8090] dark:text-[#8e8c96] shrink-0">
                <SvgChevronLeft className="w-4 h-4" />
              </span>
            </button>
          </div>

          {/* 5. Direct Conversations */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[13px] font-extrabold text-[#5C6070] dark:text-[#8e8c96]">المحادثات الخاصة</h2>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="min-h-[44px] px-2 -mx-2 text-[13px] font-bold text-[#0F766E] dark:text-[#62d0c3] hover:opacity-85 active:scale-[0.98] inline-flex items-center gap-1 cursor-pointer transition-all"
              >
                <span>+ رسالة جديدة</span>
              </button>
            </div>

            {!convsLoaded ? (
              /* 6. Skeleton Loading */
              <div className="bg-white dark:bg-[#1c1b21] border border-black/[0.06] dark:border-transparent rounded-[20px] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="p-4 flex items-center gap-3">
                    <div className="w-[56px] h-[56px] rounded-full fff-skeleton shrink-0" />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="h-4 w-1/2 rounded-lg fff-skeleton" />
                      <div className="h-3 w-3/4 rounded-lg fff-skeleton" />
                    </div>
                    <div className="w-10 h-3 rounded-lg fff-skeleton shrink-0" />
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              /* 6. Empty State */
              <div className="bg-white dark:bg-[#1c1b21] border border-black/[0.06] dark:border-transparent rounded-[20px] py-12 px-6 text-center fff-tab-enter">
                <div className="w-16 h-16 rounded-[20px] bg-[#0D9488]/10 text-[#0D9488] dark:bg-white/[0.05] dark:text-[#62d0c3] mx-auto mb-4 flex items-center justify-center">
                  <SvgMessagesEmpty className="w-8 h-8" />
                </div>
                <p className="text-[16px] font-extrabold text-[#15161D] dark:text-white">
                  {searchQuery || inboxFilter !== 'all'
                    ? 'لا توجد محادثات مطابقة'
                    : 'لا توجد محادثات بعد'}
                </p>
                <p className="text-[13px] text-[#5C6070] dark:text-[#8e8c96] mt-1.5 leading-relaxed max-w-xs mx-auto">
                  {searchQuery
                    ? 'جرّب البحث باسم آخر أو امسح نص البحث لعرض كل المحادثات.'
                    : 'اضغط على «ابدأ محادثة» للتواصل مباشرة مع الأصدقاء والأعضاء.'}
                </p>
                <button
                  type="button"
                  onClick={() => setNewChatOpen(true)}
                  className="mt-5 min-h-[48px] px-6 rounded-[16px] bg-gradient-to-l from-[#62d0c3] to-[#2da89b] text-[#06211e] text-[14px] font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(98,208,195,0.2)] active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <SvgNewChat className="w-4 h-4" />
                  <span>ابدأ محادثة</span>
                </button>
              </div>
            ) : (
              <div className="bg-white dark:bg-[#1c1b21] border border-black/[0.06] dark:border-transparent rounded-[20px] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06] shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none">
                {filteredConversations.map(
                  ({ conv, partnerId, partnerName, partnerAvatar, isUnread, isFriend }, idx) => {
                    const isSelected = panel?.kind === 'chat' && panel.id === conv.id;
                    const sentByMe = conv.lastSenderId === profile.id;
                    const isPinned = Boolean(pinnedIds[conv.id]);
                    const isMuted = Boolean(mutedIds[conv.id]);
                    const isSwiped = swipedConvId === conv.id;
                    const partnerMeta = partnerProfiles[partnerId];
                    const partnerVip = vipLevelFor(partnerMeta?.vipPoints || 0);
                    const [vipC1, vipC2] = vipColors(partnerVip);
                    const isOnline = isFriend || Date.now() - tsMillis(conv.updatedAt) < 900000;
                    const avatarHue = hueForName(partnerName || partnerId || 'U');

                    return (
                      <div
                        key={conv.id}
                        className="relative overflow-hidden fff-stagger"
                        style={{ animationDelay: `${Math.min(idx * 40, 320)}ms` }}
                      >
                        {/* Swipe Left Revealed Actions (UI-only) */}
                        <div className="absolute inset-y-0 left-0 flex items-stretch z-0">
                          <button
                            type="button"
                            onClick={() => toggleMuteUi(conv.id)}
                            aria-label="كتم المحادثة"
                            className="w-[68px] min-h-[44px] bg-[#2a2833] text-white flex flex-col items-center justify-center gap-1 text-[11px] font-bold active:scale-[0.98] cursor-pointer"
                          >
                            <SvgMute className="w-4 h-4 text-[#F5B82E]" />
                            <span>{isMuted ? 'إلغاء' : 'كتم'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => hideConvUi(conv.id)}
                            aria-label="حذف المحادثة"
                            className="w-[68px] min-h-[44px] bg-[#E5484D] text-white flex flex-col items-center justify-center gap-1 text-[11px] font-bold active:scale-[0.98] cursor-pointer"
                          >
                            <SvgTrash className="w-4 h-4" />
                            <span>حذف</span>
                          </button>
                        </div>

                        {/* Conversation Row */}
                        <button
                          type="button"
                          onTouchStart={(e) => {
                            const t = e.touches[0];
                            touchStartXRef.current = t.clientX;
                            touchStartYRef.current = t.clientY;
                            longPressTriggeredRef.current = false;
                            clearLongPress();
                            longPressTimerRef.current = window.setTimeout(() => {
                              longPressTriggeredRef.current = true;
                              setContextConv({ id: conv.id, partnerName });
                            }, 480);
                          }}
                          onTouchMove={(e) => {
                            if (touchStartXRef.current === null || touchStartYRef.current === null) {
                              return;
                            }
                            const dx = e.touches[0].clientX - touchStartXRef.current;
                            const dy = Math.abs(e.touches[0].clientY - touchStartYRef.current);
                            if (Math.abs(dx) > 10 || dy > 10) {
                              clearLongPress();
                            }
                            if (dy < 24 && dx < -36) {
                              setSwipedConvId(conv.id);
                            } else if (dy < 24 && dx > 28 && isSwiped) {
                              setSwipedConvId(null);
                            }
                          }}
                          onTouchEnd={() => {
                            clearLongPress();
                            touchStartXRef.current = null;
                            touchStartYRef.current = null;
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setContextConv({ id: conv.id, partnerName });
                          }}
                          onClick={() => {
                            if (longPressTriggeredRef.current) {
                              longPressTriggeredRef.current = false;
                              return;
                            }
                            if (isSwiped) {
                              setSwipedConvId(null);
                              return;
                            }
                            markConvRead(conv.id, tsMillis(conv.updatedAt));
                            setPanel({
                              kind: 'chat',
                              id: conv.id,
                              partnerId,
                              partnerName,
                              partnerAvatar,
                            });
                          }}
                          style={{
                            transform: isSwiped ? 'translateX(136px)' : 'translateX(0px)',
                          }}
                          className={`relative z-10 w-full min-h-[80px] p-4 flex items-center justify-between gap-3 text-right transition-transform duration-200 ease-out active:scale-[0.98] cursor-pointer ${
                            isSelected
                              ? 'bg-[#0D9488]/[0.09] dark:bg-[#62d0c3]/[0.11]'
                              : isUnread
                                ? 'bg-[#F0F9F7] dark:bg-[#22262e]'
                                : 'bg-white hover:bg-[#FAF8F4] dark:bg-[#1c1b21] dark:hover:bg-[#232229]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {/* 56px Avatar — Tier-accurate VIP ring + small green online dot */}
                            <div className="relative shrink-0 w-[56px] h-[56px]">
                              <div
                                className={`w-full h-full rounded-full ${
                                  partnerVip > 0
                                    ? 'p-[2.5px]'
                                    : 'border border-white/10'
                                }`}
                                style={
                                  partnerVip > 0
                                    ? {
                                        background: `linear-gradient(135deg, ${vipC1}, ${vipC2})`,
                                        boxShadow: `0 0 12px ${vipC1}55`,
                                      }
                                    : undefined
                                }
                              >
                                <div
                                  className="w-full h-full rounded-full overflow-hidden grid place-items-center font-extrabold text-[18px] text-white"
                                  style={{
                                    background: partnerAvatar
                                      ? '#15141a'
                                      : `linear-gradient(150deg, hsl(${avatarHue} 32% 40%), hsl(${avatarHue} 34% 18%))`,
                                  }}
                                >
                                  {partnerAvatar ? (
                                    <img
                                      src={partnerAvatar}
                                      alt={partnerName}
                                      loading="lazy"
                                      decoding="async"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span>{(partnerName || '?').trim().slice(0, 1) || '?'}</span>
                                  )}
                                </div>
                              </div>
                              {isOnline && (
                                <span
                                  aria-label="متصل"
                                  className="absolute bottom-0 left-0 w-3.5 h-3.5 rounded-full bg-[#22c55e] border-2 border-white dark:border-[#1c1b21]"
                                />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <VipUsername
                                  name={partnerName}
                                  vipLevel={partnerVip}
                                  className={`text-[15px] truncate ${
                                    isUnread ? 'font-extrabold text-[#15161D] dark:text-white' : 'font-bold text-[#22242E] dark:text-[#e7e6ec]'
                                  }`}
                                />
                                {partnerVip > 0 && <VipBadge level={partnerVip} size="xs" />}
                                {isFriend && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-[#0D9488]/10 text-[10px] font-bold text-[#0F766E] dark:bg-[#62d0c3]/12 dark:text-[#62d0c3] shrink-0">
                                    صديق
                                  </span>
                                )}
                                {isMuted && (
                                  <span className="text-[#6B7080] dark:text-[#8e8c96] shrink-0" title="مكتوم">
                                    <SvgMute className="w-3.5 h-3.5" />
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[13px] truncate mt-1 ${
                                  isUnread ? 'text-[#15161D] dark:text-[#f3f3f6] font-semibold' : 'text-[#5C6070] dark:text-[#8e8c96]'
                                }`}
                              >
                                {conv.lastMessage
                                  ? `${sentByMe ? 'أنت: ' : ''}${conv.lastMessage}`
                                  : 'ابدأ المحادثة الآن...'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end justify-center gap-2 shrink-0">
                            <div className="flex items-center gap-1">
                              {isPinned && (
                                <span className="text-[#62d0c3]" title="مثبتة">
                                  <SvgPin className="w-3.5 h-3.5" />
                                </span>
                              )}
                              <span
                                className={`text-[11px] tabular-nums ${
                                  isUnread ? 'text-[#62d0c3] font-bold' : 'text-[#8e8c96]'
                                }`}
                              >
                                {formatTimeAgo(conv.updatedAt)}
                              </span>
                            </div>

                            {isUnread ? (
                              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#62d0c3] text-[#06211e] text-[11px] font-extrabold flex items-center justify-center tabular-nums">
                                1
                              </span>
                            ) : (
                              <span
                                className="text-[#62d0c3]/85 inline-flex items-center"
                                aria-label="تمت القراءة"
                              >
                                <SvgDoubleCheck className="w-4 h-4" />
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Left Pane (in RTL): Active Chat / Notifications / Gifts (Full-Screen Overlay on Mobile, Split Pane on Desktop) */}
      <section
        className={
          panel
            ? 'fixed inset-0 z-50 h-dvh bg-[#F5F3EE] dark:bg-[#121217] flex flex-col animate-[sheetSlideUp_0.2s_cubic-bezier(0.16,1,0.3,1)] lg:static lg:z-auto lg:col-span-7 xl:col-span-8 lg:h-full lg:animate-none'
            : 'hidden lg:flex lg:col-span-7 xl:col-span-8 lg:h-full lg:flex-col bg-[#F5F3EE] dark:bg-[#121217]'
        }
      >
        {panel?.kind === 'chat' ? (
          <DirectChatPanel
            conversationId={panel.id}
            partnerId={panel.partnerId}
            partnerName={panel.partnerName}
            partnerAvatar={panel.partnerAvatar}
            isFriend={friendIds.has(panel.partnerId)}
            profile={profile}
            wallet={wallet}
            messages={dmMessages}
            hasMoreOlder={hasMoreDm}
            loadingOlder={loadingOlderDm}
            onLoadOlder={handleLoadOlderDm}
            onBack={() => setPanel(null)}
            onOpenUserProfile={onOpenUserProfile}
          />
        ) : panel?.kind === 'notifications' ? (
          <NotificationsPanel
            notifications={notifications}
            onBack={() => setPanel(null)}
            onOpenRoomById={onOpenRoomById}
            onOpenUserProfile={onOpenUserProfile}
            onStartChatWithUser={(uid) => void handleStartConversationById(uid)}
          />
        ) : panel?.kind === 'gifts' ? (
          <GiftsInboxPanel
            receivedGifts={receivedGifts}
            sentGifts={sentGifts}
            claimingId={claimingId}
            onClaimGift={handleClaimGift}
            onClaimAllGifts={handleClaimAllGifts}
            onBack={() => setPanel(null)}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#1c1b21] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center mb-4 text-[#0D9488] dark:text-[#62d0c3] shadow-sm dark:shadow-none">
              <SvgSparkles className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-extrabold text-[#15161D] dark:text-white">مركز الرسائل الخاصة</h2>
            <p className="text-sm text-[#5C6070] dark:text-[#8e8c96] max-w-sm mt-1.5 leading-relaxed">
              اختر محادثة من القائمة لعرضها فوراً، أو ابدأ محادثة جديدة مع أحد الأصدقاء.
            </p>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="mt-5 min-h-[48px] px-6 rounded-[16px] bg-gradient-to-l from-[#62d0c3] to-[#2da89b] text-[#06211e] font-extrabold text-sm inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(98,208,195,0.22)] active:scale-[0.98] transition-transform cursor-pointer"
            >
              <SvgNewChat className="w-4 h-4" />
              <span>محادثة جديدة</span>
            </button>
          </div>
        )}
      </section>

      {/* Long-Press Context Menu (UI-Only) */}
      {contextConv && (
        <div
          className="fixed inset-0 z-50 bg-black/50 dark:bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setContextConv(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#1c1b21] border border-black/[0.08] dark:border-white/[0.08] rounded-[20px] p-4 space-y-2 shadow-2xl fff-tab-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-2 pb-2 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
              <p className="text-[14px] font-extrabold text-[#15161D] dark:text-white truncate">
                {contextConv.partnerName}
              </p>
              <button
                type="button"
                onClick={() => setContextConv(null)}
                aria-label="إغلاق"
                className="w-[44px] h-[44px] -my-2 -ml-2 rounded-full text-[#5C6070] hover:text-[#15161D] dark:text-[#8e8c96] dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <SvgClose className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => togglePinUi(contextConv.id)}
              className="w-full min-h-[48px] px-3 rounded-[16px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[#15161D] dark:text-white text-[14px] font-bold flex items-center gap-3 active:scale-[0.98] cursor-pointer"
            >
              <SvgPin className="w-4 h-4 text-[#0D9488] dark:text-[#62d0c3]" />
              <span>
                {pinnedIds[contextConv.id] ? 'إلغاء تثبيت المحادثة' : 'تثبيت المحادثة بالأعلى'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleMuteUi(contextConv.id)}
              className="w-full min-h-[48px] px-3 rounded-[16px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[#15161D] dark:text-white text-[14px] font-bold flex items-center gap-3 active:scale-[0.98] cursor-pointer"
            >
              <SvgMute className="w-4 h-4 text-[#B47709] dark:text-[#F5B82E]" />
              <span>{mutedIds[contextConv.id] ? 'إلغاء كتم المحادثة' : 'كتم الإشعارات'}</span>
            </button>

            <button
              type="button"
              onClick={() => hideConvUi(contextConv.id)}
              className="w-full min-h-[48px] px-3 rounded-[16px] hover:bg-[#E5484D]/10 dark:hover:bg-[#E5484D]/12 text-[#C82832] dark:text-[#FB7185] text-[14px] font-bold flex items-center gap-3 active:scale-[0.98] cursor-pointer"
            >
              <SvgTrash className="w-4 h-4" />
              <span>حذف المحادثة من القائمة</span>
            </button>
          </div>
        </div>
      )}

      {/* New Chat Directory Modal */}
      <NewChatModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        profile={profile}
        friendIds={friendIds}
        blockedIds={blockedIds}
        onSelectUser={handleStartConversationWith}
      />
    </div>
  );
};
