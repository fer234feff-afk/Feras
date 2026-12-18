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
  BellDot,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Repeat2,
  Search,
  Send,
  SquarePen,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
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
  GoldAvatar,
  GoldButton,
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

const MOMENT_TAGS = ['لحظتي', 'سوالف', 'تصميم', 'ألعاب', 'تحدي'];

export const MomentsView: React.FC<{
  profile: UserProfile;
  blockedIds: Set<string>;
  onOpenUserProfile: (userId: string) => void;
  onOpenConversation: (conversationId: string, partnerName: string) => void;
  onBack?: () => void;
}> = ({ profile, blockedIds, onOpenUserProfile, onOpenConversation, onBack }) => {
  const [feedMode, setFeedMode] = useState<'suggested' | 'following' | 'people'>('suggested');
  const [liveMoments, setLiveMoments] = useState<MomentPost[]>([]);
  const [olderMoments, setOlderMoments] = useState<MomentPost[]>([]);
  const [hasMoreMoments, setHasMoreMoments] = useState(false);
  const [loadingMoreMoments, setLoadingMoreMoments] = useState(false);
  const momentsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const checkedLikesRef = useRef<Set<string>>(new Set());
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [sharedCounts, setSharedCounts] = useState<Record<string, number>>({});
  const [loadingMoments, setLoadingMoments] = useState(true);

  const [composeOpen, setComposeOpen] = useState(false);
  const [newContent, setNewContent] = useState('');
  const [newTag, setNewTag] = useState(MOMENT_TAGS[0]);
  const [posting, setPosting] = useState(false);

  const [activeMoment, setActiveMoment] = useState<MomentPost | null>(null);
  const [comments, setComments] = useState<MomentComment[]>([]);
  const [commentInput, setCommentInput] = useState('');

  const [people, setPeople] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());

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

  // Live Moments Feed (head page of 15 + cursor pagination for older posts)
  useEffect(() => {
    const q = query(collection(db, 'moments'), orderBy('createdAt', 'desc'), limit(15));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setLiveMoments(snap.docs.map((d) => ({ ...(d.data() as Omit<MomentPost, 'id'>), id: d.id })));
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

  // Load community profiles for Stories Strip & People tab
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

  // Load accepted friendships for "أتابع" filter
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
        snap.docs.forEach((d) => {
          const data = d.data() as { users: string[]; status: string };
          if (data.status === 'accepted') {
            data.users.forEach((u) => {
              if (u !== profile.id) next.add(u);
            });
          }
        });
        setFollowingIds(next);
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

  // Comments listener (latest 30 comments ordered descending then reversed chronologically)
  useEffect(() => {
    if (!activeMoment) {
      setComments([]);
      return;
    }
    const q = query(
      collection(db, 'moments', activeMoment.id, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(30)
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
  }, [activeMoment]);

  const visibleMoments = useMemo(() => {
    const base = moments.filter((m) => !blockedIds.has(m.authorId));
    if (feedMode === 'following') {
      return base.filter((m) => m.authorId === profile.id || followingIds.has(m.authorId));
    }
    return base;
  }, [moments, blockedIds, feedMode, profile.id, followingIds]);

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
    // Put current user first if they have active stories, then unseen authors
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

  const storyProfiles = useMemo(() => {
    const hasStoryIds = new Set(storyGroups.map((g) => g.authorId));
    return people
      .filter((p) => p.id !== profile.id && !blockedIds.has(p.id) && !hasStoryIds.has(p.id))
      .slice(0, 10);
  }, [people, profile.id, blockedIds, storyGroups]);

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

  const filteredPeople = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return people.filter((p) => {
      if (p.id === profile.id || blockedIds.has(p.id)) return false;
      if (!q) return true;
      return p.displayName.toLowerCase().includes(q) || matchesPublicIdQuery(p.publicId, q);
    });
  }, [people, searchTerm, profile.id, blockedIds]);

  const handlePublishMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    setPosting(true);
    try {
      await createMoment(profile, newContent, newTag);
      setNewContent('');
      setComposeOpen(false);
      showToast('تم نشر لحظتك بنجاح!', 'success');
    } catch {
      showToast('تعذر نشر اللحظة.', 'error');
    } finally {
      setPosting(false);
    }
  };

  const handleToggleLike = async (momentId: string) => {
    checkedLikesRef.current.add(momentId);
    const wasLiked = likedIds.has(momentId);
    setLikedIds((prev) => {
      const n = new Set(prev);
      if (wasLiked) n.delete(momentId);
      else n.add(momentId);
      return n;
    });
    try {
      await toggleMomentLike(momentId, profile.id);
    } catch {
      showToast('تعذر تحديث الإعجاب.', 'error');
    }
  };

  const handleShareMoment = async (m: MomentPost) => {
    setSharedCounts((prev) => ({ ...prev, [m.id]: (prev[m.id] || 0) + 1 }));
    try {
      await navigator.clipboard.writeText(`${m.authorName}: ${m.content}`);
    } catch {
      // fallback toast
    }
    showToast('تمت مشاركة المنشور ونسخه!', 'success');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMoment || !commentInput.trim()) return;
    const text = commentInput.trim();
    setCommentInput('');
    try {
      await addMomentComment(activeMoment.id, profile, text);
    } catch {
      showToast('تعذر إضافة التعليق.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0E] pb-28 lg:pb-10">
      {/* Top Moments Header (Video 00:08) */}
      <header className="sticky top-0 z-30 lux-glass border-b border-white/[0.07]">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="رجوع"
                className="min-w-[38px] min-h-[38px] rounded-xl bg-white/5 flex items-center justify-center text-[#9A9AA6] hover:text-white cursor-pointer"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedMode('suggested')}
              className={`text-lg font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
                feedMode === 'suggested' ? 'text-white' : 'text-[#737380]'
              }`}
            >
              لحظاتي
            </button>
            <button
              type="button"
              onClick={() => setFeedMode('following')}
              className={`text-lg font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
                feedMode === 'following' ? 'text-[#2DD4BF]' : 'text-[#737380]'
              }`}
            >
              أتابع
            </button>
            <button
              type="button"
              onClick={() => setFeedMode('people')}
              className={`text-sm font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1 transition-colors ${
                feedMode === 'people' ? 'text-[#2DD4BF]' : 'text-[#737380]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>المجتمع</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            aria-label="نشر لحظة جديدة"
            className="min-w-[40px] min-h-[40px] rounded-full bg-white/[0.06] hover:bg-[#2DD4BF]/20 flex items-center justify-center text-white cursor-pointer"
          >
            <SquarePen className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto">
        {feedMode === 'people' ? (
          <div className="p-4 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9A9AA6] absolute right-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث بالاسم أو برقم الـ ID..."
                className="w-full min-h-[46px] bg-[#16161B] border border-white/10 focus:border-[#2DD4BF] rounded-2xl pr-11 pl-4 text-sm text-white outline-none"
              />
            </div>

            {filteredPeople.length === 0 ? (
              <div className="bg-[#16161B] rounded-2xl p-10 text-center text-sm text-[#9A9AA6]">
                لا يوجد أعضاء مطابقون لبحثك حالياً.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredPeople.map((u) => {
                  const lvl = vipLevelFor(u.vipPoints);
                  return (
                    <div
                      key={u.id}
                      className="bg-[#16161B] border border-white/[0.06] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(u.id)}
                        className="flex items-center gap-3 text-right min-w-0 flex-1 cursor-pointer"
                      >
                        <GoldAvatar url={u.avatarUrl} name={u.displayName} size="md" frameId={u.activeFrameId} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <VipUsername
                              name={u.displayName}
                              vipLevel={lvl}
                              className="font-bold text-sm"
                            />
                            <VipBadge level={lvl} size="sm" />
                          </div>
                          <p className="text-xs text-[#9A9AA6] tabular-nums">ID: {formatPublicId(u.publicId)}</p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await sendFriendRequest(profile, u);
                            showToast(`تم إرسال طلب صداقة إلى ${u.displayName}`, 'success');
                          }}
                          className="min-w-[40px] min-h-[40px] rounded-xl bg-[#23232A] text-[#2DD4BF] flex items-center justify-center cursor-pointer"
                        >
                          <UserPlus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const cid = await getOrCreateConversation(profile, u);
                            onOpenConversation(cid, u.displayName);
                          }}
                          className="min-w-[40px] min-h-[40px] rounded-xl bg-[#2DD4BF] text-black flex items-center justify-center cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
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
            {/* Top 24h Stories Strip */}
            <section className="px-4 py-3.5 border-b border-white/[0.07] overflow-x-auto">
              <div className="flex items-center gap-3.5 min-w-max">
                {/* My Story Tile */}
                <div className="relative flex flex-col items-center gap-1.5 w-16 group">
                  <button
                    type="button"
                    onClick={() => {
                      if (myStoryGroup) setStoryViewerAuthorId(profile.id);
                      else setStoryComposeOpen(true);
                    }}
                    className="relative cursor-pointer"
                  >
                    <div
                      className={`p-[2.5px] rounded-full ${
                        myStoryGroup
                          ? 'bg-gradient-to-tr from-[#F5B82E] via-[#2DD4BF] to-[#F5DE9A]'
                          : 'bg-transparent'
                      }`}
                    >
                      <div className={myStoryGroup ? 'p-[2px] rounded-full bg-[#0B0B0E]' : ''}>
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
                    className="absolute bottom-5 -left-0.5 w-5 h-5 rounded-full bg-[#2DD4BF] border-2 border-[#0B0B0E] flex items-center justify-center text-black cursor-pointer hover:scale-110 transition-transform"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  </button>
                  <span className="text-[11px] font-semibold text-[#D4D4DC] group-hover:text-white truncate max-w-full">
                    {myStoryGroup ? 'قصتي' : 'إضافة قصة'}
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
                      className="flex flex-col items-center gap-1.5 w-16 cursor-pointer group"
                    >
                      <div
                        className={`p-[2.5px] rounded-full ${
                          hasUnseen
                            ? 'bg-gradient-to-tr from-[#F5B82E] via-[#EC4899] to-[#2DD4BF]'
                            : 'bg-white/20'
                        }`}
                      >
                        <div className="p-[2px] rounded-full bg-[#0B0B0E]">
                          <GoldAvatar
                            url={g.authorAvatar}
                            name={g.authorName}
                            size="md"
                            frameId={g.authorFrameId}
                          />
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-white group-hover:text-[#2DD4BF] truncate max-w-full">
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
                    className="flex flex-col items-center gap-1.5 w-16 cursor-pointer group opacity-85 hover:opacity-100 transition-opacity"
                  >
                    <GoldAvatar url={u.avatarUrl} name={u.displayName} size="md" frameId={u.activeFrameId} />
                    <span className="text-[11px] font-semibold text-[#9A9AA6] group-hover:text-[#2DD4BF] truncate max-w-full">
                      {u.displayName}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Moments Timeline Feed (Video 00:08-00:11) */}
            <section className="divide-y divide-white/[0.07]">
              {loadingMoments ? (
                <div className="p-4 space-y-4">
                  <div className="h-32 rounded-2xl bg-[#16161B] animate-pulse" />
                  <div className="h-32 rounded-2xl bg-[#16161B] animate-pulse" />
                </div>
              ) : visibleMoments.length === 0 ? (
                <div className="py-16 px-6 text-center">
                  <BellDot className="w-12 h-12 text-[#2DD4BF]/70 mx-auto mb-3" />
                  <p className="font-bold text-white">لا توجد منشورات بعد</p>
                  <p className="text-xs text-[#9A9AA6] mt-1 mb-4">
                    شارك أول منشور لك مع أصدقاء FFF KSA الآن!
                  </p>
                  <GoldButton size="sm" onClick={() => setComposeOpen(true)}>
                    نشر لحظة جديدة
                  </GoldButton>
                </div>
              ) : (
                visibleMoments.map((m) => {
                  const isLiked = likedIds.has(m.id);
                  const isPromoTag = m.tag === 'تصميم' || m.tag === 'تحدي';
                  return (
                    <article key={m.id} className="px-4 py-4 space-y-3 hover:bg-white/[0.015] transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(m.authorId)}
                          className="flex items-center gap-3 text-right cursor-pointer"
                        >
                          <GoldAvatar
                            url={m.authorAvatar}
                            name={m.authorName}
                            size="sm"
                            frameId={m.authorFrameId}
                          />
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <VipUsername
                                name={m.authorName}
                                vipLevel={m.authorVipLevel}
                                className="font-extrabold text-sm"
                              />
                              <VipBadge level={m.authorVipLevel} size="sm" />
                              <span className="text-xs text-[#737380]">
                                · {formatTimeAgo(m.createdAt)}
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1">
                          {m.authorId === profile.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteMoment(m.id);
                                setOlderMoments((prev) => prev.filter((item) => item.id !== m.id));
                              }}
                              aria-label="حذف المنشور"
                              className="p-2 text-[#737380] hover:text-[#EF4444] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile(m.authorId)}
                              aria-label="عرض الحساب"
                              className="p-2 text-[#737380] hover:text-white cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="pr-14 space-y-2.5">
                        <p className="text-sm text-[#F4F4F6] leading-relaxed whitespace-pre-wrap">
                          {m.content}
                        </p>

                        {isPromoTag && (
                          <div className="relative rounded-2xl overflow-hidden border border-[#F5B82E]/35 h-36">
                            <img
                              src={partyImg}
                              alt={m.tag}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex items-end p-3">
                              <span className="text-xs font-extrabold text-[#FDE68A]">
                                فعالية {m.tag} · FFF KSA
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-6 pt-1 text-xs text-[#9A9AA6]">
                          <button
                            type="button"
                            onClick={() => void handleToggleLike(m.id)}
                            className={`min-h-[36px] inline-flex items-center gap-1.5 cursor-pointer ${
                              isLiked ? 'text-[#EF4444]' : 'hover:text-white'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                            <span className="tabular-nums">{m.likesCount || 0}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveMoment(m)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 hover:text-[#2DD4BF] cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span className="tabular-nums">{m.commentsCount || 0}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleShareMoment(m)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 hover:text-[#F5B82E] cursor-pointer"
                          >
                            <Repeat2 className="w-4 h-4" />
                            <span className="tabular-nums">{sharedCounts[m.id] || 0}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
              {hasMoreMoments && (
                <div className="p-4 flex justify-center">
                  <SecondaryButton
                    variant="neutral"
                    size="sm"
                    disabled={loadingMoreMoments}
                    onClick={() => void handleLoadMoreMoments()}
                  >
                    {loadingMoreMoments ? 'جاري التحميل...' : 'تحميل لحظات أقدم'}
                  </SecondaryButton>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Compose Moment Modal */}
      <BottomSheetModal open={composeOpen} onClose={() => setComposeOpen(false)} title="نشر لحظة جديدة">
        <form onSubmit={handlePublishMoment} className="space-y-4">
          <textarea
            rows={4}
            maxLength={600}
            required
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="شارك مجتمع FFF KSA يومياتك أو دعوة للغرفة..."
            className="w-full bg-[#1F1F26] border border-white/10 focus:border-[#2DD4BF] rounded-2xl p-3.5 text-sm text-white outline-none resize-none"
          />
          <div className="flex items-center gap-2 flex-wrap">
            {MOMENT_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setNewTag(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  newTag === t ? 'bg-[#2DD4BF] text-black' : 'bg-[#1F1F26] text-[#9A9AA6]'
                }`}
              >
                #{t}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton variant="neutral" size="lg" onClick={() => setComposeOpen(false)}>
              إلغاء
            </SecondaryButton>
            <SecondaryButton
              type="submit"
              variant="teal"
              size="lg"
              disabled={posting || !newContent.trim()}
            >
              <Send className="w-4 h-4" />
              <span>{posting ? 'جاري النشر...' : 'نشر الآن'}</span>
            </SecondaryButton>
          </div>
        </form>
      </BottomSheetModal>

      {/* Comments Sheet */}
      <BottomSheetModal
        open={Boolean(activeMoment)}
        onClose={() => setActiveMoment(null)}
        title="التعليقات"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setActiveMoment(null)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-4">
          <div className="max-h-72 overflow-y-auto space-y-2.5">
            {comments.length === 0 ? (
              <p className="text-center text-xs text-[#9A9AA6] py-6">لا توجد تعليقات بعد.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="bg-[#1F1F26] rounded-2xl p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <VipUsername
                        name={c.authorName}
                        vipLevel={c.authorVipLevel}
                        className="font-bold"
                      />
                      <VipBadge level={c.authorVipLevel} size="sm" />
                    </div>
                    <span className="text-[10px] text-[#737380]">{formatTimeAgo(c.createdAt)}</span>
                  </div>
                  <p className="text-white leading-relaxed">{c.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={300}
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="أضف تعليقاً..."
              className="flex-1 min-h-[44px] bg-[#1F1F26] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-3.5 text-sm text-white outline-none"
            />
            <GoldButton type="submit" size="sm" disabled={!commentInput.trim()}>
              <Send className="w-4 h-4" />
            </GoldButton>
          </form>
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
