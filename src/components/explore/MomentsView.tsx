import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  ArrowRight,
  Bookmark,
  Copy,
  Flame,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  Share2,
  SquarePen,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  addMomentComment,
  createMoment,
  createStory,
  deleteMoment,
  deleteStory,
  getOrCreateConversation,
  recordStoryView,
  sendFriendRequest,
  toggleMomentLike,
  updateMoment,
} from '../../services/firestoreService';
import {
  MomentComment,
  MomentPost,
  StoryBgStyle,
  StoryItem,
  UserProfile,
  formatPublicId,
  formatTimeAgo,
  matchesPublicIdQuery,
  vipLevelFor,
} from '../../types/app';
import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  GoldButton,
  PublicIdBadge,
  SecondaryButton,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';
import {
  StoryAuthorGroup,
  StoryComposeModal,
  StoryViewerModal,
} from './StoryViewerModal';

const MOMENT_TAGS = ['لحظتي', 'سوالف', 'تصميم', 'ألعاب', 'تحدي'] as const;
const QUICK_COMMENT_CHIPS = ['كفو', 'جميل', 'مبدع', 'صحيح', 'الله يسعدك'] as const;
const MAX_MOMENT_CHARS = 600;
const EXPAND_CHAR_THRESHOLD = 240;

type FeedMode = 'suggested' | 'following' | 'saved' | 'people';
type SortMode = 'latest' | 'popular';

function tagAccentClass(tag?: string): string {
  if (tag === 'تحدي') return 'text-[#B47709] dark:text-[#F5B82E]';
  if (tag === 'تصميم') return 'text-[#0F766E] dark:text-[#5EEAD4]';
  if (tag === 'ألعاب') return 'text-[#7C3AED] dark:text-[#A78BFA]';
  if (tag === 'سوالف') return 'text-[#BE185D] dark:text-[#F472B6]';
  return 'text-[#0D9488] dark:text-[#2DD4BF]';
}

function isLongPost(text: string): boolean {
  if (text.length > EXPAND_CHAR_THRESHOLD) return true;
  return text.split('\n').length > 5;
}

const CharProgressRing: React.FC<{ value: number; max: number }> = ({ value, max }) => {
  const ratio = Math.min(1, value / max);
  const r = 9;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - ratio);
  const remaining = max - value;
  const stroke =
    remaining <= 20 ? '#FB7185' : remaining <= 100 ? '#F5B82E' : '#2DD4BF';

  return (
    <div className="inline-flex items-center gap-2 select-none" aria-live="polite">
      <span
        className={`text-[11px] tabular-nums font-semibold ${
          remaining <= 20
            ? 'text-[#FB7185]'
            : remaining <= 100
              ? 'text-[#F5B82E]'
              : 'text-[#8C8C9A]'
        }`}
      >
        {value}/{max}
      </span>
      <svg width="22" height="22" viewBox="0 0 22 22" className="-rotate-90 shrink-0" aria-hidden="true">
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="2.2"
        />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 140ms ease, stroke 140ms ease' }}
        />
      </svg>
    </div>
  );
};

export const MomentsView: React.FC<{
  profile: UserProfile;
  blockedIds: Set<string>;
  onOpenUserProfile: (userId: string) => void;
  onOpenConversation: (conversationId: string, partnerName: string) => void;
  onBack?: () => void;
}> = ({ profile, blockedIds, onOpenUserProfile, onOpenConversation, onBack }) => {
  const [feedMode, setFeedMode] = useState<FeedMode>('suggested');
  const [selectedTag, setSelectedTag] = useState<string>('الكل');
  const [onlyMine, setOnlyMine] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('latest');

  const [liveMoments, setLiveMoments] = useState<MomentPost[]>([]);
  const [olderMoments, setOlderMoments] = useState<MomentPost[]>([]);
  const [hasMoreMoments, setHasMoreMoments] = useState(false);
  const [loadingMoreMoments, setLoadingMoreMoments] = useState(false);
  const momentsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const checkedLikesRef = useRef<Set<string>>(new Set());
  const likingIdsRef = useRef<Set<string>>(new Set());

  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [likeDeltas, setLikeDeltas] = useState<Record<string, number>>({});
  const [burstHeartId, setBurstHeartId] = useState<{ id: string; nonce: number } | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [loadingMoments, setLoadingMoments] = useState(true);

  const [savedIds, setSavedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`fff_saved_moments_${profile.id}`);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const [composeOpen, setComposeOpen] = useState(false);
  const [editingMoment, setEditingMoment] = useState<MomentPost | null>(null);
  const [newContent, setNewContent] = useState('');
  const [newTag, setNewTag] = useState<string>(MOMENT_TAGS[0]);
  const [posting, setPosting] = useState(false);

  const [activeMoment, setActiveMoment] = useState<MomentPost | null>(null);
  const [comments, setComments] = useState<MomentComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MomentPost | null>(null);

  const [people, setPeople] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [peopleFilter, setPeopleFilter] = useState<'all' | 'vip'>('all');
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [pendingFriendIds, setPendingFriendIds] = useState<Set<string>>(new Set());
  const [busyPersonId, setBusyPersonId] = useState<string | null>(null);

  const [activeStories, setActiveStories] = useState<StoryItem[]>([]);
  const [storyComposeOpen, setStoryComposeOpen] = useState(false);
  const [storyViewerAuthorId, setStoryViewerAuthorId] = useState<string | null>(null);
  const [seenStoryIds, setSeenStoryIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`fff_seen_stories_${profile.id}`);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const { showToast } = useToast();

  // Close anchored post menu on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-moment-menu]')) return;
      setOpenMenuId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  // Clear burst heart state after animation completes
  useEffect(() => {
    if (!burstHeartId) return;
    const timer = window.setTimeout(() => setBurstHeartId(null), 760);
    return () => window.clearTimeout(timer);
  }, [burstHeartId]);

  // Live Moments Feed (head page of 15 + cursor pagination for older posts)
  useEffect(() => {
    const q = query(collection(db, 'moments'), orderBy('createdAt', 'desc'), limit(15));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setLiveMoments(snap.docs.map((d) => ({ ...(d.data() as Omit<MomentPost, 'id'>), id: d.id })));
        setLikeDeltas({});
        if (!momentsCursorRef.current && snap.docs.length > 0) {
          momentsCursorRef.current = snap.docs[snap.docs.length - 1];
          setHasMoreMoments(snap.docs.length === 15);
        } else if (snap.docs.length < 15 && olderMoments.length === 0) {
          setHasMoreMoments(false);
        }
        setLoadingMoments(false);
      },
      (err) => {
        setLoadingMoments(false);
        handleFirestoreError(err, OperationType.LIST, 'moments');
      }
    );
    return unsub;
  }, []);

  const moments = useMemo(() => {
    const seen = new Set(liveMoments.map((m) => m.id));
    return [...liveMoments, ...olderMoments.filter((m) => !seen.has(m.id))];
  }, [liveMoments, olderMoments]);

  // Keep activeMoment comments sheet synced with live count updates
  useEffect(() => {
    if (!activeMoment) return;
    const updated = moments.find((m) => m.id === activeMoment.id);
    if (updated && (updated.commentsCount !== activeMoment.commentsCount || updated.content !== activeMoment.content)) {
      setActiveMoment(updated);
    }
  }, [moments, activeMoment]);

  const handleLoadMoreMoments = async () => {
    if (!momentsCursorRef.current || loadingMoreMoments) return;
    setLoadingMoreMoments(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'moments'),
          orderBy('createdAt', 'desc'),
          startAfter(momentsCursorRef.current),
          limit(15)
        )
      );
      const nextPage = snap.docs.map((d) => ({ ...(d.data() as Omit<MomentPost, 'id'>), id: d.id }));
      setOlderMoments((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...nextPage.filter((m) => !seen.has(m.id))];
      });
      momentsCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreMoments(snap.docs.length === 15);
    } catch {
      showToast('تعذر تحميل المزيد من اللحظات.', 'error');
    } finally {
      setLoadingMoreMoments(false);
    }
  };

  // Load community profiles for Stories Strip, Desktop Sidebar & People tab
  useEffect(() => {
    getDocs(
      query(
        collection(db, 'profiles'),
        where('isBanned', '==', false),
        orderBy('vipPoints', 'desc'),
        limit(30)
      )
    )
      .then((snap) => {
        setPeople(snap.docs.map((d) => d.data() as UserProfile));
      })
      .catch(() => {
        // Silent story strip load
      });
  }, []);

  // Load live unexpired 24-hour stories (bounded to latest 40)
  useEffect(() => {
    const q = query(
      collection(db, 'stories'),
      where('expiresAtMs', '>', Date.now()),
      orderBy('expiresAtMs', 'asc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        setActiveStories(
          snap.docs
            .map((d) => ({ ...(d.data() as Omit<StoryItem, 'id'>), id: d.id }))
            .filter((s) => s.expiresAtMs > now)
        );
      },
      () => {
        // non-blocking stories load
      }
    );
    return unsub;
  }, []);

  // Load accepted/pending friendships for "أتابع" filter and People tab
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
        const next = new Set<string>();
        const nextPending = new Set<string>();
        snap.docs.forEach((d) => {
          const data = d.data() as { users: string[]; status: string };
          if (data.status === 'accepted') {
            data.users.forEach((u) => {
              if (u !== profile.id) next.add(u);
            });
          } else if (data.status === 'pending') {
            data.users.forEach((u) => {
              if (u !== profile.id) nextPending.add(u);
            });
          }
        });
        setFollowingIds(next);
        setPendingFriendIds(nextPending);
      },
      () => {
        // ignore
      }
    );
    return unsub;
  }, [profile.id]);

  // Check user's likes only for unchecked moments (cached in checkedLikesRef)
  useEffect(() => {
    if (moments.length === 0) return;
    const unchecked = moments.filter((m) => !checkedLikesRef.current.has(m.id)).slice(0, 25);
    if (unchecked.length === 0) return;

    let active = true;
    const checkLikes = async () => {
      const foundLiked: string[] = [];
      await Promise.all(
        unchecked.map(async (m) => {
          checkedLikesRef.current.add(m.id);
          try {
            const snap = await getDoc(doc(db, 'moments', m.id, 'likes', profile.id));
            if (snap.exists()) foundLiked.push(m.id);
          } catch {
            // ignore
          }
        })
      );
      if (active && foundLiked.length > 0) {
        setLikedIds((prev) => {
          const next = new Set(prev);
          foundLiked.forEach((id) => next.add(id));
          return next;
        });
      }
    };
    void checkLikes();
    return () => {
      active = false;
    };
  }, [moments, profile.id]);

  // Comments listener
  useEffect(() => {
    if (!activeMoment) {
      setComments([]);
      return;
    }
    const q = query(
      collection(db, 'moments', activeMoment.id, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs
            .map((d) => ({ ...(d.data() as Omit<MomentComment, 'id'>), id: d.id }))
            .reverse()
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `moments/${activeMoment.id}/comments`)
    );
    return unsub;
  }, [activeMoment?.id]);

  // Real topic counts from loaded moments
  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    moments.forEach((m) => {
      if (blockedIds.has(m.authorId)) return;
      const t = m.tag || 'لحظتي';
      counts[t] = (counts[t] || 0) + 1;
    });
    return counts;
  }, [moments, blockedIds]);

  const myMomentsCount = useMemo(
    () => moments.filter((m) => m.authorId === profile.id).length,
    [moments, profile.id]
  );

  const visibleMoments = useMemo(() => {
    let list = moments.filter((m) => !blockedIds.has(m.authorId));
    if (feedMode === 'following') {
      list = list.filter((m) => m.authorId === profile.id || followingIds.has(m.authorId));
    } else if (feedMode === 'saved') {
      list = list.filter((m) => savedIds.has(m.id));
    }
    if (onlyMine) {
      list = list.filter((m) => m.authorId === profile.id);
    }
    if (selectedTag !== 'الكل') {
      list = list.filter((m) => (m.tag || 'لحظتي') === selectedTag);
    }
    if (sortMode === 'popular') {
      list = [...list].sort((a, b) => {
        const aScore = (a.likesCount || 0) + (likeDeltas[a.id] || 0) + (a.commentsCount || 0) * 2;
        const bScore = (b.likesCount || 0) + (likeDeltas[b.id] || 0) + (b.commentsCount || 0) * 2;
        return bScore - aScore;
      });
    }
    return list;
  }, [moments, blockedIds, feedMode, profile.id, followingIds, savedIds, onlyMine, selectedTag, sortMode, likeDeltas]);

  const storyGroups = useMemo<StoryAuthorGroup[]>(() => {
    const map = new Map<string, StoryAuthorGroup>();
    const sorted = [...activeStories]
      .filter((s) => !blockedIds.has(s.authorId))
      .sort((a, b) => a.expiresAtMs - b.expiresAtMs);
    for (const st of sorted) {
      const existing = map.get(st.authorId);
      if (existing) {
        existing.stories.push(st);
      } else {
        map.set(st.authorId, {
          authorId: st.authorId,
          authorName: st.authorName,
          authorAvatar: st.authorAvatar,
          authorVipLevel: st.authorVipLevel,
          authorFrameId: st.authorFrameId,
          stories: [st],
        });
      }
    }
    const list = Array.from(map.values());
    return list.sort((a, b) => {
      if (a.authorId === profile.id) return -1;
      if (b.authorId === profile.id) return 1;
      const aUnseen = a.stories.some((s) => !seenStoryIds.has(s.id)) ? 1 : 0;
      const bUnseen = b.stories.some((s) => !seenStoryIds.has(s.id)) ? 1 : 0;
      return bUnseen - aUnseen;
    });
  }, [activeStories, blockedIds, profile.id, seenStoryIds]);

  const myStoryGroup = useMemo(
    () => storyGroups.find((g) => g.authorId === profile.id) || null,
    [storyGroups, profile.id]
  );

  const otherStoryGroups = useMemo(
    () => storyGroups.filter((g) => g.authorId !== profile.id),
    [storyGroups, profile.id]
  );

  const unseenStoryCount = useMemo(
    () => otherStoryGroups.filter((g) => g.stories.some((s) => !seenStoryIds.has(s.id))).length,
    [otherStoryGroups, seenStoryIds]
  );

  const storyProfiles = useMemo(() => {
    const hasStoryIds = new Set(storyGroups.map((g) => g.authorId));
    return people
      .filter((p) => p.id !== profile.id && !blockedIds.has(p.id) && !hasStoryIds.has(p.id))
      .slice(0, 10);
  }, [people, profile.id, blockedIds, storyGroups]);

  const sidebarSuggestions = useMemo(
    () =>
      people
        .filter((p) => p.id !== profile.id && !blockedIds.has(p.id) && !followingIds.has(p.id))
        .slice(0, 4),
    [people, profile.id, blockedIds, followingIds]
  );

  const filteredPeople = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return people.filter((p) => {
      if (p.id === profile.id || blockedIds.has(p.id)) return false;
      if (peopleFilter === 'vip' && vipLevelFor(p.vipPoints) <= 0) return false;
      if (!q) return true;
      return p.displayName.toLowerCase().includes(q) || matchesPublicIdQuery(p.publicId, q);
    });
  }, [people, searchTerm, peopleFilter, profile.id, blockedIds]);

  const handleMarkStorySeen = (storyId: string) => {
    setSeenStoryIds((prev) => {
      if (prev.has(storyId)) return prev;
      const next = new Set(prev);
      next.add(storyId);
      try {
        localStorage.setItem(
          `fff_seen_stories_${profile.id}`,
          JSON.stringify(Array.from(next).slice(-120))
        );
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    void recordStoryView(storyId, profile.id);
  };

  const handlePublishStory = async (payload: {
    text: string;
    imageUrl: string;
    bgStyle: StoryBgStyle;
  }) => {
    await createStory({
      profile,
      text: payload.text,
      imageUrl: payload.imageUrl,
      bgStyle: payload.bgStyle,
    });
    showToast('تم نشر قصتك لمدة 24 ساعة!', 'success');
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await deleteStory(storyId);
      showToast('تم حذف القصة.', 'success');
    } catch {
      showToast('تعذر حذف القصة.', 'error');
    }
  };

  const handleReplyToStoryAuthor = async (authorId: string, authorName: string) => {
    try {
      const targetSnap = await getDoc(doc(db, 'profiles', authorId));
      const targetProfile: UserProfile = targetSnap.exists()
        ? (targetSnap.data() as UserProfile)
        : ({ ...profile, id: authorId, displayName: authorName, avatarUrl: '' } as UserProfile);
      const cid = await getOrCreateConversation(profile, targetProfile);
      onOpenConversation(cid, targetProfile.displayName || authorName);
    } catch {
      showToast('تعذر فتح المحادثة الآن.', 'error');
    }
  };

  const openComposeModal = (presetTag?: string) => {
    setEditingMoment(null);
    setNewContent('');
    setNewTag(presetTag || MOMENT_TAGS[0]);
    setComposeOpen(true);
  };

  const openEditModal = (m: MomentPost) => {
    setOpenMenuId(null);
    setEditingMoment(m);
    setNewContent(m.content);
    setNewTag(m.tag || MOMENT_TAGS[0]);
    setComposeOpen(true);
  };

  const closeComposeModal = () => {
    setComposeOpen(false);
    setEditingMoment(null);
    setNewContent('');
  };

  const handleSubmitMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newContent.trim();
    if (!trimmed) return;
    setPosting(true);
    try {
      if (editingMoment) {
        await updateMoment(editingMoment.id, trimmed, newTag);
        setOlderMoments((prev) =>
          prev.map((m) =>
            m.id === editingMoment.id ? { ...m, content: trimmed, tag: newTag } : m
          )
        );
        showToast('تم تحديث لحظتك بنجاح.', 'success');
      } else {
        await createMoment(profile, trimmed, newTag);
        showToast('تم نشر لحظتك بنجاح!', 'success');
      }
      closeComposeModal();
    } catch {
      showToast(editingMoment ? 'تعذر تعديل اللحظة.' : 'تعذر نشر اللحظة.', 'error');
    } finally {
      setPosting(false);
    }
  };

  const handleToggleLike = async (momentId: string, onlyLike = false) => {
    if (likingIdsRef.current.has(momentId)) return;
    const wasLiked = likedIds.has(momentId);
    if (onlyLike && wasLiked) return;

    likingIdsRef.current.add(momentId);
    checkedLikesRef.current.add(momentId);

    setLikedIds((prev) => {
      const n = new Set(prev);
      if (wasLiked) n.delete(momentId);
      else n.add(momentId);
      return n;
    });
    setLikeDeltas((prev) => ({
      ...prev,
      [momentId]: (prev[momentId] || 0) + (wasLiked ? -1 : 1),
    }));

    try {
      await toggleMomentLike(momentId, profile.id);
    } catch {
      // Roll back optimistic state on error
      setLikedIds((prev) => {
        const n = new Set(prev);
        if (wasLiked) n.add(momentId);
        else n.delete(momentId);
        return n;
      });
      setLikeDeltas((prev) => ({
        ...prev,
        [momentId]: (prev[momentId] || 0) + (wasLiked ? 1 : -1),
      }));
      showToast('تعذر تحديث الإعجاب.', 'error');
    } finally {
      likingIdsRef.current.delete(momentId);
    }
  };

  const handleDoubleTapLike = (momentId: string) => {
    setBurstHeartId({ id: momentId, nonce: Date.now() });
    void handleToggleLike(momentId, true);
  };

  const handleToggleSave = (momentId: string) => {
    setOpenMenuId(null);
    setSavedIds((prev) => {
      const next = new Set(prev);
      const added = !next.has(momentId);
      if (added) next.add(momentId);
      else next.delete(momentId);
      try {
        localStorage.setItem(`fff_saved_moments_${profile.id}`, JSON.stringify(Array.from(next)));
      } catch {
        // ignore quota errors
      }
      showToast(added ? 'تم حفظ اللحظة في محفوظاتك.' : 'تمت إزالتها من المحفوظات.', 'success');
      return next;
    });
  };

  const handleCopyText = async (text: string) => {
    setOpenMenuId(null);
    try {
      await navigator.clipboard.writeText(text);
      showToast('تم نسخ نص اللحظة.', 'success');
    } catch {
      showToast('تعذر نسخ النص.', 'error');
    }
  };

  const handleShareMoment = async (m: MomentPost) => {
    const shareText = `${m.authorName}:\n${m.content}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `لحظة من ${m.authorName}`, text: shareText });
        return;
      } catch {
        // Fallback to clipboard if user cancels or share unavailable
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('تم نسخ المنشور للمشاركة.', 'success');
    } catch {
      showToast('تعذر مشاركة المنشور الآن.', 'error');
    }
  };

  const handleCopyAuthorId = async (publicId: number | string | null | undefined) => {
    const shortId = formatPublicId(publicId);
    try {
      await navigator.clipboard.writeText(shortId);
      showToast(`تم نسخ المعرّف: ${shortId}`, 'success');
    } catch {
      showToast(`رقم الـ ID: ${shortId}`, 'gold');
    }
  };

  const handleMessageAuthor = async (authorId: string, authorName: string) => {
    setOpenMenuId(null);
    try {
      const targetSnap = await getDoc(doc(db, 'profiles', authorId));
      const targetProfile: UserProfile = targetSnap.exists()
        ? (targetSnap.data() as UserProfile)
        : ({ ...profile, id: authorId, displayName: authorName, avatarUrl: '' } as UserProfile);
      const cid = await getOrCreateConversation(profile, targetProfile);
      onOpenConversation(cid, targetProfile.displayName || authorName);
    } catch {
      showToast('تعذر فتح المحادثة الآن.', 'error');
    }
  };

  const handleAddFriend = async (u: UserProfile) => {
    setBusyPersonId(u.id);
    try {
      await sendFriendRequest(profile, u);
      showToast(`تم إرسال طلب صداقة إلى ${u.displayName}`, 'success');
    } catch {
      showToast('تعذر إرسال طلب الصداقة.', 'error');
    } finally {
      setBusyPersonId(null);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMoment || !commentInput.trim() || sendingComment) return;
    const text = commentInput.trim();
    setCommentInput('');
    setSendingComment(true);
    try {
      await addMomentComment(activeMoment.id, profile, text);
    } catch {
      setCommentInput(text);
      showToast('تعذر إضافة التعليق.', 'error');
    } finally {
      setSendingComment(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isEditUnchanged = Boolean(
    editingMoment &&
      newContent.trim() === editingMoment.content.trim() &&
      newTag === (editingMoment.tag || MOMENT_TAGS[0])
  );

  const tabs: Array<{ id: FeedMode; label: string }> = [
    { id: 'suggested', label: 'الكل' },
    { id: 'following', label: 'أتابع' },
    { id: 'saved', label: 'المحفوظات' },
    { id: 'people', label: 'المجتمع' },
  ];

  const resetFilters = () => {
    setSelectedTag('الكل');
    setOnlyMine(false);
    setFeedMode('suggested');
  };

  return (
    <div className="min-h-screen bg-[#F5F3EE] dark:bg-[#07070A] pb-28 lg:pb-12">
      {/* Compact Sticky Glass Top Bar */}
      <header className="sticky top-0 z-30 lux-glass border-b border-black/[0.06] dark:border-white/[0.07] pt-[env(safe-area-inset-top)]">
        <div className="max-w-5xl mx-auto px-3.5 lg:px-6 h-[56px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="رجوع"
                className="w-10 h-10 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.07] flex items-center justify-center text-[#5C6070] hover:text-[#15161D] dark:text-[#A0A0AE] dark:hover:text-white cursor-pointer transition-colors shrink-0"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
            <nav
              aria-label="أقسام اللحظات"
              className="flex items-center gap-0.5 bg-black/[0.045] dark:bg-white/[0.04] p-1 rounded-full border border-black/[0.06] dark:border-white/[0.06] shrink-0"
            >
              {tabs.map((t) => {
                const active = feedMode === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFeedMode(t.id)}
                    className={`min-h-[34px] px-3 sm:px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#15161D] shadow-sm dark:bg-white/[0.12] dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8C8C9A] dark:hover:text-white/90'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => openComposeModal()}
            aria-label="نشر لحظة جديدة"
            className="min-h-[38px] px-3.5 rounded-full bg-[#0D9488]/12 hover:bg-[#0D9488]/20 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:hover:bg-[#2DD4BF]/25 dark:text-[#5EEAD4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <SquarePen className="w-4 h-4" />
            <span className="hidden sm:inline">نشر لحظة</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3.5 lg:px-6 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_288px] lg:gap-6 lg:items-start">
        {/* Primary Feed Column */}
        <div className="min-w-0 space-y-3.5">
          {feedMode === 'people' ? (
            <div className="space-y-3">
              {/* Search + VIP Filter */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#7C8090] dark:text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="ابحث بالاسم أو رقم الـ ID..."
                    className="w-full min-h-[44px] bg-white dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.07] focus:border-[#0D9488]/55 dark:focus:border-[#2DD4BF]/55 rounded-2xl pr-10 pl-10 text-sm text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-[#7A7A88] outline-none transition-colors"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      aria-label="مسح البحث"
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#5C6070] hover:text-[#15161D] dark:text-[#9A9AA6] dark:hover:text-white grid place-items-center cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-0.5 bg-black/[0.045] dark:bg-white/[0.04] p-1 rounded-2xl border border-black/[0.06] dark:border-white/[0.06] shrink-0">
                  <button
                    type="button"
                    onClick={() => setPeopleFilter('all')}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      peopleFilter === 'all'
                        ? 'bg-white text-[#15161D] shadow-sm dark:bg-white/[0.12] dark:text-white'
                        : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8C8C9A] dark:hover:text-white'
                    }`}
                  >
                    الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeopleFilter('vip')}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      peopleFilter === 'vip'
                        ? 'bg-[#F5B82E]/25 text-[#92580A] dark:bg-[#F5B82E]/20 dark:text-[#FDE68A]'
                        : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#8C8C9A] dark:hover:text-white'
                    }`}
                  >
                    VIP
                  </button>
                </div>
              </div>

              {filteredPeople.length === 0 ? (
                <div className="lux-surface rounded-3xl py-14 px-5 text-center space-y-2">
                  <Users className="w-8 h-8 text-[#7C8090] dark:text-[#7C7C88] mx-auto" />
                  <p className="text-sm font-bold text-[#15161D] dark:text-white">لا توجد نتائج مطابقة</p>
                  <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B]">جرّب البحث باسم آخر أو إزالة فلتر VIP.</p>
                </div>
              ) : (
                <div className="lux-surface rounded-3xl divide-y divide-black/[0.06] dark:divide-white/[0.05] overflow-hidden">
                  {filteredPeople.map((u) => {
                    const lvl = vipLevelFor(u.vipPoints);
                    const isFriend = followingIds.has(u.id);
                    const isPending = pendingFriendIds.has(u.id);
                    return (
                      <div
                        key={u.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            aria-label={`عرض حساب ${u.displayName}`}
                            onClick={() => onOpenUserProfile(u.id)}
                            className="shrink-0 cursor-pointer rounded-full"
                          >
                            <GoldAvatar url={u.avatarUrl} name={u.displayName} size="md" frameId={u.activeFrameId} />
                          </button>
                          <div className="min-w-0 flex-1 space-y-1">
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile(u.id)}
                              className="flex items-center gap-1.5 flex-wrap text-right cursor-pointer max-w-full"
                            >
                              <VipUsername
                                name={u.displayName}
                                vipLevel={lvl}
                                className="font-bold text-[14px]"
                              />
                              {lvl > 0 && <VipBadge level={lvl} size="sm" />}
                            </button>
                            <PublicIdBadge
                              publicId={u.publicId}
                              styleId={u.publicIdStyle}
                              size="xs"
                              onClick={() => void handleCopyAuthorId(u.publicId)}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isFriend ? (
                            <span className="text-[11px] font-bold text-[#0F766E] dark:text-[#2DD4BF] px-2">صديق</span>
                          ) : isPending ? (
                            <span className="text-[11px] font-semibold text-[#5C6070] dark:text-[#8E8E9B] px-2">معلق</span>
                          ) : (
                            <button
                              type="button"
                              aria-label="إضافة صديق"
                              disabled={busyPersonId === u.id}
                              onClick={() => void handleAddFriend(u)}
                              className="w-11 h-11 rounded-full text-[#0D9488] dark:text-[#2DD4BF] hover:bg-[#0D9488]/10 dark:hover:bg-[#2DD4BF]/12 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-60"
                            >
                              {busyPersonId === u.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <UserPlus className="w-[18px] h-[18px]" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="مراسلة"
                            onClick={async () => {
                              const cid = await getOrCreateConversation(profile, u);
                              onOpenConversation(cid, u.displayName);
                            }}
                            className="w-11 h-11 rounded-full text-[#4B4F5E] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#D4D4DC] dark:hover:text-white dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <MessageCircle className="w-[18px] h-[18px]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* 24h Stories Rail */}
              <section className="lux-surface rounded-3xl px-4 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#15161D] dark:text-white/90">القصص</span>
                  <span className="text-[#5C6070] dark:text-[#8C8C9A] tabular-nums">
                    {otherStoryGroups.length === 0
                      ? 'شارك قصتك ليوم كامل'
                      : unseenStoryCount > 0
                        ? `${unseenStoryCount} غير مشاهدة · ${otherStoryGroups.length + (myStoryGroup ? 1 : 0)} نشطة`
                        : `${otherStoryGroups.length + (myStoryGroup ? 1 : 0)} قصة نشطة`}
                  </span>
                </div>
                <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
                  <div className="flex items-center gap-3.5 min-w-max">
                    {/* My Story */}
                    <div className="relative flex flex-col items-center gap-1.5 w-[62px]">
                      <button
                        type="button"
                        onClick={() => {
                          if (myStoryGroup) setStoryViewerAuthorId(profile.id);
                          else setStoryComposeOpen(true);
                        }}
                        className="relative cursor-pointer"
                      >
                        <div
                          className={`p-[2px] rounded-full ${
                            myStoryGroup
                              ? 'bg-gradient-to-tr from-[#F5B82E] via-[#2DD4BF] to-[#FDE68A]'
                              : 'bg-black/[0.12] dark:bg-white/[0.12]'
                          }`}
                        >
                          <div className="p-[2px] rounded-full bg-white dark:bg-[#0C0C11]">
                            <GoldAvatar
                              url={profile.avatarUrl}
                              name={profile.displayName}
                              size="md"
                              frameId={profile.activeFrameId}
                            />
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="إضافة قصة جديدة"
                        onClick={() => setStoryComposeOpen(true)}
                        className="absolute bottom-5 -left-0.5 w-5 h-5 rounded-full bg-[#0D9488] dark:bg-[#2DD4BF] border-2 border-white dark:border-[#0C0C11] flex items-center justify-center text-white dark:text-black cursor-pointer hover:scale-110 transition-transform"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      </button>
                      <span className="text-[11px] font-semibold text-[#3C3F4D] dark:text-[#D4D4DC] truncate max-w-full">
                        {myStoryGroup ? 'قصتي' : 'قصتك'}
                      </span>
                    </div>

                    {/* Active Unexpired Stories */}
                    {otherStoryGroups.map((g) => {
                      const hasUnseen = g.stories.some((s) => !seenStoryIds.has(s.id));
                      return (
                        <button
                          key={g.authorId}
                          type="button"
                          onClick={() => setStoryViewerAuthorId(g.authorId)}
                          className="flex flex-col items-center gap-1.5 w-[62px] cursor-pointer group"
                        >
                          <div
                            className={`p-[2px] rounded-full ${
                              hasUnseen
                                ? 'bg-gradient-to-tr from-[#F5B82E] via-[#EC4899] to-[#2DD4BF]'
                                : 'bg-black/[0.14] dark:bg-white/[0.15]'
                            }`}
                          >
                            <div className="p-[2px] rounded-full bg-white dark:bg-[#0C0C11]">
                              <GoldAvatar
                                url={g.authorAvatar}
                                name={g.authorName}
                                size="md"
                                frameId={g.authorFrameId}
                              />
                            </div>
                          </div>
                          <span
                            className={`text-[11px] truncate max-w-full transition-colors ${
                              hasUnseen
                                ? 'font-bold text-[#15161D] group-hover:text-[#0F766E] dark:text-white dark:group-hover:text-[#5EEAD4]'
                                : 'font-medium text-[#5C6070] group-hover:text-[#15161D] dark:text-[#9A9AA8] dark:group-hover:text-white'
                            }`}
                          >
                            {g.authorName}
                          </span>
                        </button>
                      );
                    })}

                    {/* Suggested Community Profiles */}
                    {storyProfiles.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => onOpenUserProfile(u.id)}
                        className="flex flex-col items-center gap-1.5 w-[62px] cursor-pointer group opacity-80 hover:opacity-100 transition-opacity"
                      >
                        <div className="p-[2px] rounded-full bg-black/[0.08] dark:bg-white/[0.06]">
                          <div className="p-[2px] rounded-full bg-white dark:bg-[#0C0C11]">
                            <GoldAvatar url={u.avatarUrl} name={u.displayName} size="md" frameId={u.activeFrameId} />
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-[#5C6070] group-hover:text-[#15161D] dark:text-[#9A9AA8] dark:group-hover:text-white truncate max-w-full transition-colors">
                          {u.displayName}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Inline Editorial Quick Compose */}
              <section className="lux-surface rounded-3xl p-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() => openComposeModal()}
                  className="w-full flex items-center justify-between gap-3 text-right cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GoldAvatar
                      url={profile.avatarUrl}
                      name={profile.displayName}
                      size="sm"
                      frameId={profile.activeFrameId}
                    />
                    <span className="text-sm text-[#5C6070] group-hover:text-[#15161D] dark:text-[#8C8C9A] dark:group-hover:text-[#C5C5D2] transition-colors truncate">
                      شارك لحظتك أو فكرة اليوم مع الجميع...
                    </span>
                  </div>
                  <span className="min-h-[34px] px-3 rounded-full bg-black/[0.05] group-hover:bg-[#0D9488]/12 text-[#2D303A] group-hover:text-[#0F766E] dark:bg-white/[0.06] dark:group-hover:bg-[#2DD4BF]/18 dark:text-[#D4D4DC] dark:group-hover:text-[#5EEAD4] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors">
                    <SquarePen className="w-3.5 h-3.5" />
                    <span>كتابة</span>
                  </span>
                </button>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-black/[0.06] dark:border-white/[0.05] pt-2.5">
                  <span className="text-[11px] text-[#6B7080] dark:text-[#7D7D8C] shrink-0 ms-1">وسم سريع:</span>
                  {MOMENT_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => openComposeModal(tag)}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] cursor-pointer transition-colors ${tagAccentClass(tag)}`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </section>

              {/* Topic Filters + Sort Toolbar */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTag('الكل');
                      setOnlyMine(false);
                    }}
                    className={`min-h-[32px] px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      selectedTag === 'الكل' && !onlyMine
                        ? 'bg-[#15161D] text-white dark:bg-white/[0.12] dark:text-white'
                        : 'text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#8C8C9A] dark:hover:text-white dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyMine((v) => !v)}
                    className={`min-h-[32px] px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      onlyMine
                        ? 'bg-[#0D9488]/12 text-[#0F766E] dark:bg-[#2DD4BF]/18 dark:text-[#5EEAD4]'
                        : 'text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#8C8C9A] dark:hover:text-white dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    منشوراتي
                  </button>
                  {MOMENT_TAGS.map((tag) => {
                    const active = selectedTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag(active ? 'الكل' : tag)}
                        className={`min-h-[32px] px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#15161D] text-white dark:bg-white/[0.12] dark:text-white'
                            : 'text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#8C8C9A] dark:hover:text-white dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSortMode((s) => (s === 'latest' ? 'popular' : 'latest'))}
                  aria-label="تغيير ترتيب المنشورات"
                  className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    sortMode === 'popular'
                      ? 'bg-[#F5B82E]/20 text-[#92580A] dark:bg-[#F5B82E]/15 dark:text-[#FDE68A]'
                      : 'text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#8C8C9A] dark:hover:text-white dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{sortMode === 'popular' ? 'الأكثر تفاعلاً' : 'الأحدث'}</span>
                </button>
              </div>

              {/* Unified Editorial Timeline */}
              {loadingMoments ? (
                <div className="lux-surface rounded-3xl divide-y divide-black/[0.06] dark:divide-white/[0.05] overflow-hidden" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full fff-skeleton shrink-0" />
                        <div className="space-y-2 flex-1">
                          <div className="h-3.5 w-1/3 rounded-lg fff-skeleton" />
                          <div className="h-2.5 w-1/4 rounded-lg fff-skeleton" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-3.5 w-5/6 rounded-lg fff-skeleton" />
                        <div className="h-3.5 w-3/5 rounded-lg fff-skeleton" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : visibleMoments.length === 0 ? (
                <div className="lux-surface rounded-3xl py-16 px-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#0D9488]/10 text-[#0D9488] dark:bg-white/[0.05] dark:text-[#2DD4BF] grid place-items-center mx-auto">
                    {feedMode === 'saved' ? (
                      <Bookmark className="w-6 h-6" />
                    ) : (
                      <SquarePen className="w-6 h-6" />
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#15161D] dark:text-white">
                    {feedMode === 'saved'
                      ? 'لا توجد لحظات محفوظة بعد'
                      : feedMode === 'following'
                        ? 'لا توجد لحظات من الأصدقاء حالياً'
                        : onlyMine
                          ? 'لم تنشر أي لحظة بعد'
                          : selectedTag !== 'الكل'
                            ? `لا توجد لحظات ضمن «${selectedTag}»`
                            : 'لا توجد لحظات بعد'}
                  </p>
                  <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] max-w-xs mx-auto leading-relaxed">
                    {feedMode === 'saved'
                      ? 'اضغط على أيقونة الحفظ أسفل أي لحظة لتجدها هنا بسهولة لاحقاً.'
                      : feedMode === 'following'
                        ? 'أضف أصدقاء جدداً من تبويب المجتمع أو تصفح الكل.'
                        : 'ابدأ بمشاركة لحظة قصيرة أو فكرة مع مجتمعك.'}
                  </p>
                  <div className="pt-1 flex items-center justify-center gap-3">
                    {selectedTag !== 'الكل' || onlyMine || feedMode !== 'suggested' ? (
                      <SecondaryButton variant="neutral" size="sm" onClick={resetFilters}>
                        عرض الكل
                      </SecondaryButton>
                    ) : (
                      <GoldButton size="sm" onClick={() => openComposeModal()}>
                        نشر لحظة
                      </GoldButton>
                    )}
                  </div>
                </div>
              ) : (
                <section className="lux-surface rounded-3xl divide-y divide-black/[0.06] dark:divide-white/[0.055]">
                  {visibleMoments.map((m) => {
                    const isLiked = likedIds.has(m.id);
                    const isSaved = savedIds.has(m.id);
                    const isOwner = m.authorId === profile.id;
                    const displayLikes = Math.max(0, (m.likesCount || 0) + (likeDeltas[m.id] || 0));
                    const long = isLongPost(m.content);
                    const expanded = expandedIds.has(m.id);
                    const menuOpen = openMenuId === m.id;
                    const showBurst = burstHeartId?.id === m.id;

                    return (
                      <article
                        key={m.id}
                        className="relative px-4 py-4 sm:px-5 sm:py-5 space-y-3 hover:bg-black/[0.014] dark:hover:bg-white/[0.014] transition-colors first:rounded-t-3xl last:rounded-b-3xl"
                      >
                        {/* Author Row + Unboxed Metadata */}
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(m.authorId)}
                            className="flex items-center gap-3 text-right cursor-pointer min-w-0 group"
                          >
                            <GoldAvatar
                              url={m.authorAvatar}
                              name={m.authorName}
                              size="sm"
                              frameId={m.authorFrameId}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <VipUsername
                                  name={m.authorName}
                                  vipLevel={m.authorVipLevel}
                                  className="font-bold text-[14px] group-hover:opacity-90"
                                />
                                {m.authorVipLevel > 0 && <VipBadge level={m.authorVipLevel} size="sm" />}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-[#6B7080] dark:text-[#888898] mt-0.5 tabular-nums">
                                <span>{formatTimeAgo(m.createdAt)}</span>
                                {m.tag && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className={`font-semibold ${tagAccentClass(m.tag)}`}>
                                      {m.tag}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </button>

                          {/* Anchored More Actions Menu */}
                          <div className="relative shrink-0" data-moment-menu>
                            <button
                              type="button"
                              aria-label="خيارات المنشور"
                              aria-expanded={menuOpen}
                              onClick={() => setOpenMenuId(menuOpen ? null : m.id)}
                              className={`w-10 h-10 -m-1 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                                menuOpen
                                  ? 'bg-black/[0.08] text-[#15161D] dark:bg-white/[0.1] dark:text-white'
                                  : 'text-[#6B7080] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#7D7D8C] dark:hover:text-white dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <MoreHorizontal className="w-[18px] h-[18px]" />
                            </button>

                            {menuOpen && (
                              <div
                                role="menu"
                                className="moment-menu-pop absolute left-0 top-10 z-20 w-48 rounded-2xl bg-white/96 dark:bg-[#15151E]/96 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.1] shadow-[0_18px_40px_rgba(15,23,42,0.16)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.62)] p-1.5 text-right"
                              >
                                {isOwner && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => openEditModal(m)}
                                    className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#15161D] hover:bg-black/[0.05] dark:text-[#F1F1F5] dark:hover:bg-white/[0.07] flex items-center gap-2.5 cursor-pointer transition-colors"
                                  >
                                    <Pencil className="w-4 h-4 text-[#0D9488] dark:text-[#5EEAD4]" />
                                    <span>تعديل اللحظة</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => handleToggleSave(m.id)}
                                  className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#15161D] hover:bg-black/[0.05] dark:text-[#F1F1F5] dark:hover:bg-white/[0.07] flex items-center gap-2.5 cursor-pointer transition-colors"
                                >
                                  <Bookmark className={`w-4 h-4 ${isSaved ? 'text-[#B47709] dark:text-[#F5B82E] fill-current' : 'text-[#6B7080] dark:text-[#A0A0B0]'}`} />
                                  <span>{isSaved ? 'إزالة من المحفوظات' : 'حفظ اللحظة'}</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void handleCopyText(m.content)}
                                  className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#15161D] hover:bg-black/[0.05] dark:text-[#F1F1F5] dark:hover:bg-white/[0.07] flex items-center gap-2.5 cursor-pointer transition-colors"
                                >
                                  <Copy className="w-4 h-4 text-[#6B7080] dark:text-[#A0A0B0]" />
                                  <span>نسخ النص</span>
                                </button>
                                {!isOwner && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => void handleMessageAuthor(m.authorId, m.authorName)}
                                    className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#15161D] hover:bg-black/[0.05] dark:text-[#F1F1F5] dark:hover:bg-white/[0.07] flex items-center gap-2.5 cursor-pointer transition-colors"
                                  >
                                    <MessageCircle className="w-4 h-4 text-[#0D9488] dark:text-[#5EEAD4]" />
                                    <span>مراسلة الكاتب</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onOpenUserProfile(m.authorId);
                                  }}
                                  className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#15161D] hover:bg-black/[0.05] dark:text-[#F1F1F5] dark:hover:bg-white/[0.07] flex items-center gap-2.5 cursor-pointer transition-colors"
                                >
                                  <User className="w-4 h-4 text-[#6B7080] dark:text-[#A0A0B0]" />
                                  <span>عرض الملف الشخصي</span>
                                </button>
                                {isOwner && (
                                  <>
                                    <div className="my-1 border-t border-black/[0.06] dark:border-white/[0.07]" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setDeleteTarget(m);
                                      }}
                                      className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#C82832] hover:bg-[#E5484D]/10 dark:text-[#FF8C90] dark:hover:bg-[#E5484D]/14 flex items-center gap-2.5 cursor-pointer transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                      <span>حذف المنشور</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Content Body with Double-Tap to Like */}
                        <div
                          onDoubleClick={() => handleDoubleTapLike(m.id)}
                          className="relative select-text space-y-1.5"
                        >
                          <p
                            className={`text-[15px] text-[#22242E] dark:text-[#F2F2F6] leading-[1.72] whitespace-pre-wrap break-words max-w-[68ch] ${
                              long && !expanded ? 'line-clamp-5' : ''
                            }`}
                          >
                            {m.content}
                          </p>

                          {long && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(m.id)}
                              className="text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:opacity-80 cursor-pointer transition-opacity"
                            >
                              {expanded ? 'عرض أقل' : 'عرض المزيد'}
                            </button>
                          )}

                          {showBurst && (
                            <span
                              key={burstHeartId.nonce}
                              aria-hidden="true"
                              className="moment-heart-burst pointer-events-none absolute top-1/2 left-1/2 z-10 text-[#FB7185] drop-shadow-[0_6px_24px_rgba(251,113,133,0.65)]"
                            >
                              <Heart className="w-16 h-16 fill-current" />
                            </span>
                          )}
                        </div>

                        {/* Balanced Action Bar */}
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleLike(m.id)}
                              aria-label={isLiked ? 'إلغاء الإعجاب' : 'إعجاب'}
                              className={`min-h-[38px] px-3 rounded-full inline-flex items-center gap-1.5 text-xs cursor-pointer transition-colors ${
                                isLiked
                                  ? 'bg-[#E11D48]/10 text-[#E11D48] dark:bg-[#FB7185]/14 dark:text-[#FB7185]'
                                  : 'text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#9A9AA8] dark:hover:text-white dark:hover:bg-white/[0.05]'
                              }`}
                            >
                              <Heart className={`w-[17px] h-[17px] ${isLiked ? 'fill-current' : ''}`} />
                              <span className="tabular-nums font-semibold">{displayLikes}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setActiveMoment(m)}
                              aria-label="التعليقات"
                              className="min-h-[38px] px-3 rounded-full text-[#5C6070] hover:text-[#0F766E] hover:bg-[#0D9488]/10 dark:text-[#9A9AA8] dark:hover:text-[#2DD4BF] dark:hover:bg-[#2DD4BF]/10 inline-flex items-center gap-1.5 text-xs cursor-pointer transition-colors"
                            >
                              <MessageCircle className="w-[17px] h-[17px]" />
                              <span className="tabular-nums font-semibold">{m.commentsCount || 0}</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleSave(m.id)}
                              aria-label={isSaved ? 'إزالة من المحفوظات' : 'حفظ اللحظة'}
                              className={`w-10 h-10 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                                isSaved
                                  ? 'text-[#B47709] bg-[#F5B82E]/16 dark:text-[#F5B82E] dark:bg-[#F5B82E]/12'
                                  : 'text-[#6B7080] hover:text-[#B47709] hover:bg-black/[0.05] dark:text-[#8C8C9A] dark:hover:text-[#F5B82E] dark:hover:bg-white/[0.05]'
                              }`}
                            >
                              <Bookmark className={`w-[17px] h-[17px] ${isSaved ? 'fill-current' : ''}`} />
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleShareMoment(m)}
                              aria-label="مشاركة اللحظة"
                              className="w-10 h-10 rounded-full text-[#6B7080] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#8C8C9A] dark:hover:text-white dark:hover:bg-white/[0.05] inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Share2 className="w-[17px] h-[17px]" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}

              {hasMoreMoments && (
                <div className="pt-1 pb-2 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreMoments}
                    onClick={() => void handleLoadMoreMoments()}
                    className="min-h-[42px] px-6 rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-[#2D303A] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] text-xs font-bold dark:text-[#D4D4DC] cursor-pointer transition-colors disabled:opacity-60 inline-flex items-center gap-2"
                  >
                    {loadingMoreMoments && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{loadingMoreMoments ? 'جاري التحميل...' : 'تحميل المزيد'}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Editorial Desktop Sidebar Rail */}
        <aside className="hidden lg:block sticky top-[72px] space-y-4">
          {/* Author Summary Card */}
          <section className="lux-surface rounded-3xl p-4 space-y-4">
            <button
              type="button"
              onClick={() => onOpenUserProfile(profile.id)}
              className="w-full flex items-center gap-3 text-right cursor-pointer group"
            >
              <GoldAvatar
                url={profile.avatarUrl}
                name={profile.displayName}
                size="md"
                frameId={profile.activeFrameId}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <VipUsername
                    name={profile.displayName}
                    vipLevel={vipLevelFor(profile.vipPoints)}
                    className="font-bold text-sm"
                  />
                  {vipLevelFor(profile.vipPoints) > 0 && (
                    <VipBadge level={vipLevelFor(profile.vipPoints)} size="sm" />
                  )}
                </div>
                <p className="text-[11px] text-[#5C6070] dark:text-[#8C8C9A] mt-0.5 tabular-nums">
                  {formatPublicId(profile.publicId)}
                </p>
              </div>
            </button>

            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-black/[0.06] dark:divide-white/[0.06] border-t border-b border-black/[0.06] dark:border-white/[0.06] py-2.5 text-center">
              <button
                type="button"
                onClick={() => {
                  setFeedMode('suggested');
                  setOnlyMine(true);
                }}
                className="cursor-pointer hover:opacity-80 transition-opacity"
              >
                <p className="text-sm font-extrabold text-[#15161D] dark:text-white tabular-nums">{myMomentsCount}</p>
                <p className="text-[11px] text-[#5C6070] dark:text-[#8C8C9A]">منشوراتي</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFeedMode('saved');
                  setOnlyMine(false);
                }}
                className="cursor-pointer hover:opacity-80 transition-opacity"
              >
                <p className="text-sm font-extrabold text-[#15161D] dark:text-white tabular-nums">{savedIds.size}</p>
                <p className="text-[11px] text-[#5C6070] dark:text-[#8C8C9A]">محفوظة</p>
              </button>
              <button
                type="button"
                onClick={() => setFeedMode('following')}
                className="cursor-pointer hover:opacity-80 transition-opacity"
              >
                <p className="text-sm font-extrabold text-[#15161D] dark:text-white tabular-nums">{followingIds.size}</p>
                <p className="text-[11px] text-[#5C6070] dark:text-[#8C8C9A]">الأصدقاء</p>
              </button>
            </div>

            <GoldButton size="sm" className="w-full" onClick={() => openComposeModal()}>
              <SquarePen className="w-4 h-4" />
              <span>نشر لحظة جديدة</span>
            </GoldButton>
          </section>

          {/* Active Topics with Real Loaded Counts */}
          <section className="lux-surface rounded-3xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-[#15161D] dark:text-white">المواضيع النشطة</h2>
              {selectedTag !== 'الكل' && (
                <button
                  type="button"
                  onClick={() => setSelectedTag('الكل')}
                  className="text-[11px] font-bold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer hover:opacity-80"
                >
                  إظهار الكل
                </button>
              )}
            </div>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.05]">
              {MOMENT_TAGS.map((tag) => {
                const count = topicCounts[tag] || 0;
                const active = feedMode !== 'people' && selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setFeedMode('suggested');
                      setSelectedTag(active ? 'الكل' : tag);
                    }}
                    className={`w-full py-2.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                      active ? 'text-[#0F766E] dark:text-[#5EEAD4] font-extrabold' : 'text-[#3C3F4D] hover:text-[#15161D] dark:text-[#C8C8D4] dark:hover:text-white'
                    }`}
                  >
                    <span className={active ? '' : tagAccentClass(tag)}>{tag}</span>
                    <span className="text-[11px] text-[#6B7080] dark:text-[#888898] tabular-nums">{count} لحظة</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Community Suggestions */}
          {sidebarSuggestions.length > 0 && (
            <section className="lux-surface rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold text-[#15161D] dark:text-white">أعضاء مقترحون</h2>
                <button
                  type="button"
                  onClick={() => setFeedMode('people')}
                  className="text-[11px] font-bold text-[#5C6070] hover:text-[#15161D] dark:text-[#8C8C9A] dark:hover:text-white cursor-pointer"
                >
                  عرض الكل
                </button>
              </div>
              <div className="space-y-2.5">
                {sidebarSuggestions.map((u) => {
                  const lvl = vipLevelFor(u.vipPoints);
                  const isPending = pendingFriendIds.has(u.id);
                  return (
                    <div key={u.id} className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(u.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
                      >
                        <GoldAvatar url={u.avatarUrl} name={u.displayName} size="xs" frameId={u.activeFrameId} />
                        <div className="min-w-0">
                          <VipUsername
                            name={u.displayName}
                            vipLevel={lvl}
                            className="font-bold text-xs block truncate"
                          />
                          <p className="text-[10px] text-[#6B7080] dark:text-[#888898] tabular-nums">
                            {formatPublicId(u.publicId)}
                          </p>
                        </div>
                      </button>
                      {isPending ? (
                        <span className="text-[10px] font-semibold text-[#5C6070] dark:text-[#8E8E9B] px-2">معلق</span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`إضافة ${u.displayName}`}
                          disabled={busyPersonId === u.id}
                          onClick={() => void handleAddFriend(u)}
                          className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-[#0D9488]/12 text-[#0D9488] dark:bg-white/[0.06] dark:hover:bg-[#2DD4BF]/18 dark:text-[#5EEAD4] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                        >
                          {busyPersonId === u.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </main>

      {/* Confirm Delete Moment */}
      <ConfirmDialogModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف اللحظة"
        message="هل أنت متأكد من حذف هذا المنشور؟ لا يمكن التراجع بعد الحذف."
        confirmLabel="حذف"
        tone="danger"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          await deleteMoment(id);
          setOlderMoments((prev) => prev.filter((item) => item.id !== id));
          showToast('تم حذف اللحظة.', 'gold');
        }}
      />

      {/* Compose / Edit Moment Modal */}
      <BottomSheetModal
        open={composeOpen}
        onClose={closeComposeModal}
        title={editingMoment ? 'تعديل اللحظة' : 'نشر لحظة جديدة'}
      >
        <form onSubmit={handleSubmitMoment} className="space-y-4">
          <div className="flex items-center gap-2.5">
            <GoldAvatar
              url={profile.avatarUrl}
              name={profile.displayName}
              size="sm"
              frameId={profile.activeFrameId}
            />
            <div className="min-w-0">
              <VipUsername
                name={profile.displayName}
                vipLevel={vipLevelFor(profile.vipPoints)}
                className="font-bold text-sm"
              />
              <p className="text-[11px] text-[#5C6070] dark:text-[#888898]">
                {editingMoment ? 'سيظهر التحديث فوراً للجميع' : 'مرئية لجميع أعضاء المجتمع'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <textarea
              rows={5}
              maxLength={MAX_MOMENT_CHARS}
              required
              autoFocus
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="اكتب لحظتك، فكرة اليوم، أو دعوة لغرفتك..."
              className="w-full bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.1] dark:border-white/[0.08] focus:border-[#0D9488]/60 dark:focus:border-[#2DD4BF]/60 rounded-2xl p-3.5 text-[15px] leading-relaxed text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-[#7A7A88] outline-none resize-none transition-colors"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                {MOMENT_TAGS.map((t) => {
                  const active = newTag === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setNewTag(t)}
                      className={`min-h-[32px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0D9488] text-white dark:bg-[#2DD4BF] dark:text-black'
                          : 'bg-black/[0.05] text-[#5C6070] hover:text-[#15161D] dark:bg-white/[0.05] dark:text-[#9A9AA6] dark:hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
              <CharProgressRing value={newContent.length} max={MAX_MOMENT_CHARS} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <SecondaryButton variant="neutral" size="lg" onClick={closeComposeModal}>
              إلغاء
            </SecondaryButton>
            <SecondaryButton
              type="submit"
              variant="teal"
              size="lg"
              disabled={posting || !newContent.trim() || isEditUnchanged}
            >
              {posting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {posting
                  ? editingMoment
                    ? 'جاري الحفظ...'
                    : 'جاري النشر...'
                  : editingMoment
                    ? 'حفظ التعديل'
                    : 'نشر'}
              </span>
            </SecondaryButton>
          </div>
        </form>
      </BottomSheetModal>

      {/* Comments Sheet */}
      <BottomSheetModal
        open={Boolean(activeMoment)}
        onClose={() => setActiveMoment(null)}
        title={`التعليقات${activeMoment?.commentsCount ? ` (${activeMoment.commentsCount})` : ''}`}
      >
        <div className="space-y-4">
          {activeMoment && (
            <div className="bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.06] rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-2.5">
                <GoldAvatar
                  url={activeMoment.authorAvatar}
                  name={activeMoment.authorName}
                  size="xs"
                  frameId={activeMoment.authorFrameId}
                />
                <div className="min-w-0 flex items-center gap-1.5 flex-wrap text-xs">
                  <VipUsername
                    name={activeMoment.authorName}
                    vipLevel={activeMoment.authorVipLevel}
                    className="font-bold"
                  />
                  <span className="text-[#6B7080] dark:text-[#888898] tabular-nums">· {formatTimeAgo(activeMoment.createdAt)}</span>
                </div>
              </div>
              <p className="text-xs text-[#3C3F4D] dark:text-[#D8D8E2] line-clamp-3 leading-relaxed">
                {activeMoment.content}
              </p>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.05] pr-0.5">
            {comments.length === 0 ? (
              <p className="text-center text-xs text-[#5C6070] dark:text-[#8E8E9B] py-8">
                لا توجد تعليقات بعد. كن أول من يشارك رأيه.
              </p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="py-3 first:pt-1 flex items-start gap-2.5">
                  <button
                    type="button"
                    aria-label={`عرض حساب ${c.authorName}`}
                    onClick={() => {
                      setActiveMoment(null);
                      onOpenUserProfile(c.authorId);
                    }}
                    className="shrink-0 cursor-pointer rounded-full mt-0.5"
                  >
                    <GoldAvatar url="" name={c.authorName} size="xs" />
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMoment(null);
                          onOpenUserProfile(c.authorId);
                        }}
                        className="flex items-center gap-1.5 cursor-pointer"
                      >
                        <VipUsername
                          name={c.authorName}
                          vipLevel={c.authorVipLevel}
                          className="font-bold text-xs"
                        />
                        {c.authorVipLevel > 0 && <VipBadge level={c.authorVipLevel} size="sm" />}
                      </button>
                      <span className="text-[10px] text-[#6B7080] dark:text-[#7D7D8C] tabular-nums">
                        {formatTimeAgo(c.createdAt)}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#22242E] dark:text-[#ECECF2] leading-relaxed break-words">{c.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* One-tap quick comment chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
            {QUICK_COMMENT_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() =>
                  setCommentInput((prev) => (prev.trim() ? `${prev.trim()} ${chip}` : chip).slice(0, 300))
                }
                className="min-h-[30px] px-3 rounded-full bg-black/[0.045] hover:bg-black/[0.08] text-[#3C3F4D] hover:text-[#15161D] dark:bg-white/[0.045] dark:hover:bg-white/[0.09] text-[11px] font-bold dark:text-[#C8C8D4] dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={300}
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="اكتب تعليقاً..."
              className="flex-1 min-h-[44px] bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.1] dark:border-white/[0.08] focus:border-[#0D9488]/60 dark:focus:border-[#2DD4BF]/60 rounded-full px-4 text-sm text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-[#7A7A88] outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={!commentInput.trim() || sendingComment}
              aria-label="إرسال التعليق"
              className="w-11 h-11 rounded-full lux-teal-gradient text-black flex items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
            >
              {sendingComment ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
          {commentInput.length >= 220 && (
            <p className="text-[11px] text-[#5C6070] dark:text-[#8C8C9A] text-left tabular-nums">
              {commentInput.length}/300
            </p>
          )}
        </div>
      </BottomSheetModal>

      <StoryComposeModal
        open={storyComposeOpen}
        onClose={() => setStoryComposeOpen(false)}
        onPublish={handlePublishStory}
      />

      <StoryViewerModal
        open={Boolean(storyViewerAuthorId)}
        groups={storyGroups}
        initialAuthorId={storyViewerAuthorId}
        currentProfile={profile}
        onClose={() => setStoryViewerAuthorId(null)}
        onSeen={handleMarkStorySeen}
        onDelete={handleDeleteStory}
        onReplyToAuthor={(uid, name) => void handleReplyToStoryAuthor(uid, name)}
        onOpenProfile={onOpenUserProfile}
      />
    </div>
  );
};
