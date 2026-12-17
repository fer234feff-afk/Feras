import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  Crown,
  Gift,
  MessageSquarePlus,
  Radio,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { db } from '../../firebase';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/firestoreService';
import {
  AppNotification,
  GIFT_CATALOG,
  GiftRecord,
  UserProfile,
  formatNum,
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
  SegmentedTabs,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';

export const NotificationsPanel: React.FC<{
  notifications: AppNotification[];
  onBack: () => void;
}> = ({ notifications, onBack }) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busyAll, setBusyAll] = useState(false);
  const { showToast } = useToast();

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.isRead).map((n) => n.id),
    [notifications]
  );

  const visibleNotifs = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, filter]
  );

  const iconForType = (type: AppNotification['type']) => {
    switch (type) {
      case 'gift':
        return { icon: <Gift className="w-4 h-4" />, cls: 'bg-[#F5B82E]/15 text-[#F5B82E]' };
      case 'friend':
        return { icon: <UserPlus className="w-4 h-4" />, cls: 'bg-[#2DD4BF]/15 text-[#2DD4BF]' };
      case 'vip':
        return { icon: <Crown className="w-4 h-4" />, cls: 'bg-[#A855F7]/20 text-[#C084FC]' };
      case 'room':
        return { icon: <Radio className="w-4 h-4" />, cls: 'bg-[#38BDF8]/15 text-[#38BDF8]' };
      case 'relation':
        return { icon: <Sparkles className="w-4 h-4" />, cls: 'bg-[#EC4899]/18 text-[#F472B6]' };
      default:
        return { icon: <Bell className="w-4 h-4" />, cls: 'bg-white/[0.06] text-[#D4D4DC]' };
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#121217]">
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-[#16161C]/95 backdrop-blur-md border-b border-white/[0.06] flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-white/[0.06] text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <div>
            <h2 className="text-base font-extrabold text-white">إشعارات النظام</h2>
            <p className="text-[11px] text-[#8E8E9B] tabular-nums">
              {unreadIds.length > 0 ? `${unreadIds.length} غير مقروءة` : 'الكل مقروء'}
            </p>
          </div>
        </div>

        {unreadIds.length > 0 && (
          <button
            type="button"
            disabled={busyAll}
            onClick={async () => {
              setBusyAll(true);
              try {
                await markAllNotificationsRead(unreadIds);
                showToast('تم تحديد جميع الإشعارات كمقروءة', 'success');
              } finally {
                setBusyAll(false);
              }
            }}
            className="min-h-[38px] px-3 rounded-xl bg-[#2DD4BF]/12 hover:bg-[#2DD4BF]/20 text-[#2DD4BF] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" />
            <span>قراءة الكل</span>
          </button>
        )}
      </header>

      <div className="shrink-0 px-4 sm:px-6 pt-3 pb-2">
        <SegmentedTabs
          fullWidth
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'الكل', badge: notifications.length },
            { id: 'unread', label: 'غير مقروءة', badge: unreadIds.length },
          ]}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-6">
        {visibleNotifs.length === 0 ? (
          <div className="py-20 text-center">
            <Bell className="w-11 h-11 text-[#5A5A66] mx-auto mb-3" />
            <p className="text-sm font-bold text-white">
              {filter === 'unread' ? 'لا توجد إشعارات غير مقروءة' : 'لا توجد إشعارات حالياً'}
            </p>
            <p className="text-xs text-[#8E8E9B] mt-1">
              ستظهر هنا تنبيهات الهدايا وطلبات الصداقة والعمليات المهمة.
            </p>
          </div>
        ) : (
          <div className="bg-[#1A1A21] border border-white/[0.06] rounded-2xl overflow-hidden divide-y divide-white/[0.05]">
            {visibleNotifs.map((n) => {
              const badge = iconForType(n.type);
              return (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.isRead) void markNotificationRead(n.id);
                  }}
                  className={`p-3.5 sm:p-4 flex items-start gap-3 transition-colors cursor-pointer ${
                    n.isRead ? 'hover:bg-white/[0.02]' : 'bg-[#2DD4BF]/[0.05] hover:bg-[#2DD4BF]/[0.08]'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-xl ${badge.cls} flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    {badge.icon}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-white truncate flex items-center gap-1.5">
                        {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#2DD4BF] shrink-0" />}
                        <span className="truncate">{n.title}</span>
                      </span>
                      <span className="text-[11px] text-[#8E8E9B] tabular-nums shrink-0">
                        {formatTimeAgo(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[#B8B8C4] leading-relaxed mt-1">{n.body}</p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteNotification(n.id);
                    }}
                    aria-label="حذف الإشعار"
                    className="min-w-[34px] min-h-[34px] rounded-lg text-[#6E6E7A] hover:text-[#FB7185] hover:bg-white/[0.04] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const GiftsInboxPanel: React.FC<{
  receivedGifts: GiftRecord[];
  sentGifts: GiftRecord[];
  claimingId: string | null;
  onClaimGift: (giftId: string) => Promise<void>;
  onClaimAllGifts: () => Promise<void>;
  onBack: () => void;
}> = ({ receivedGifts, sentGifts, claimingId, onClaimGift, onClaimAllGifts, onBack }) => {
  const [boxTab, setBoxTab] = useState<'received' | 'sent'>('received');
  const [claimingAll, setClaimingAll] = useState(false);

  const unclaimed = useMemo(
    () => receivedGifts.filter((g) => !g.claimed),
    [receivedGifts]
  );

  const totalPendingReward = useMemo(
    () => unclaimed.reduce((acc, g) => acc + Math.max(1, Math.floor(g.coinCost * 0.7)), 0),
    [unclaimed]
  );

  const shownList = boxTab === 'received' ? receivedGifts : sentGifts;

  const emojiForGift = (giftId: string): string =>
    GIFT_CATALOG.find((item) => item.id === giftId)?.emoji || '🎁';

  return (
    <div className="flex flex-col h-full bg-[#121217]">
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-[#16161C]/95 backdrop-blur-md border-b border-white/[0.06] flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-white/[0.06] text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <div>
            <h2 className="text-base font-extrabold text-white">صندوق الهدايا</h2>
            <p className="text-[11px] text-[#8E8E9B] tabular-nums">
              {unclaimed.length > 0
                ? `${unclaimed.length} هدية جاهزة للاستلام`
                : 'كل الهدايا مستلمة'}
            </p>
          </div>
        </div>

        {boxTab === 'received' && unclaimed.length > 1 && (
          <GoldButton
            size="sm"
            disabled={claimingAll}
            onClick={async () => {
              setClaimingAll(true);
              try {
                await onClaimAllGifts();
              } finally {
                setClaimingAll(false);
              }
            }}
          >
            {claimingAll ? 'جاري الاستلام...' : `استلام الكل (${formatNum(totalPendingReward)})`}
          </GoldButton>
        )}
      </header>

      <div className="shrink-0 px-4 sm:px-6 pt-3 pb-2 space-y-3">
        <SegmentedTabs
          fullWidth
          value={boxTab}
          onChange={setBoxTab}
          accent="gold"
          options={[
            { id: 'received', label: 'الهدايا الواردة', badge: receivedGifts.length },
            { id: 'sent', label: 'الهدايا المرسلة', badge: sentGifts.length },
          ]}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-6">
        {shownList.length === 0 ? (
          <div className="py-20 text-center">
            <Sparkles className="w-11 h-11 text-[#F5B82E]/50 mx-auto mb-3" />
            <p className="text-sm font-bold text-white">
              {boxTab === 'received' ? 'لم تستلم أي هدايا بعد' : 'لم ترسل أي هدايا بعد'}
            </p>
            <p className="text-xs text-[#8E8E9B] mt-1">
              الهدايا المرسلة والمستلمة في الغرف أو المحادثات الخاصة تُحفظ هنا.
            </p>
          </div>
        ) : (
          <div className="bg-[#1A1A21] border border-white/[0.06] rounded-2xl overflow-hidden divide-y divide-white/[0.05]">
            {shownList.map((g) => {
              const reward = Math.max(1, Math.floor(g.coinCost * 0.7));
              return (
                <div
                  key={g.id}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[#24242E] border border-[#F5B82E]/20 flex items-center justify-center text-2xl shrink-0">
                      {emojiForGift(g.giftId)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white truncate">{g.giftName}</p>
                      <p className="text-xs text-[#9A9AA6] truncate mt-0.5 tabular-nums">
                        {boxTab === 'received' ? `من ${g.senderName}` : `إلى ${g.recipientName}`} ·{' '}
                        {formatTimeAgo(g.createdAt)}
                      </p>
                    </div>
                  </div>

                  {boxTab === 'received' ? (
                    g.claimed ? (
                      <span className="text-xs font-extrabold text-[#2DD4BF] inline-flex items-center gap-1 shrink-0 tabular-nums">
                        <Check className="w-4 h-4" />
                        <span>+{formatNum(reward)}</span>
                      </span>
                    ) : (
                      <GoldButton
                        size="sm"
                        disabled={claimingId === g.id || claimingAll}
                        onClick={() => void onClaimGift(g.id)}
                      >
                        {claimingId === g.id ? '...' : `استلام +${formatNum(reward)}`}
                      </GoldButton>
                    )
                  ) : (
                    <span className="text-xs font-extrabold text-[#F5B82E] tabular-nums shrink-0">
                      {formatNum(g.coinCost)} عملة
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const NewChatModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  friendIds: Set<string>;
  blockedIds: Set<string>;
  onSelectUser: (target: UserProfile) => Promise<void>;
}> = ({ open, onClose, profile, friendIds, blockedIds, onSelectUser }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearchTerm('');
    setLoading(true);
    void getDocs(
      query(
        collection(db, 'profiles'),
        where('isBanned', '==', false),
        orderBy('vipPoints', 'desc'),
        limit(35)
      )
    )
      .then((snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserProfile)
          .filter((u) => u.id !== profile.id && !blockedIds.has(u.id));
        setUsers(list);
      })
      .catch(() => {
        setUsers([]);
      })
      .finally(() => setLoading(false));
  }, [open, profile.id, blockedIds]);

  useEffect(() => {
    if (!open) return;
    const clean = searchTerm.trim();
    if (!/^\d{2,12}$/.test(clean)) return;
    const numId = Number(clean);
    if (!Number.isFinite(numId) || numId <= 0) return;

    const timer = window.setTimeout(() => {
      void getDocs(query(collection(db, 'profiles'), where('publicId', '==', numId), limit(5)))
        .then((snap) => {
          const matches = snap.docs
            .map((d) => d.data() as UserProfile)
            .filter((u) => !u.isBanned && u.id !== profile.id && !blockedIds.has(u.id));
          if (matches.length === 0) return;
          setUsers((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...matches.filter((m) => !seen.has(m.id)), ...prev];
          });
        })
        .catch(() => {});
    }, 250);

    return () => window.clearTimeout(timer);
  }, [open, searchTerm, profile.id, blockedIds]);

  const orderedUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = q
      ? users.filter(
          (u) =>
            u.displayName.toLowerCase().includes(q) ||
            matchesPublicIdQuery(u.publicId, q)
        )
      : users;
    return [...filtered].sort((a, b) => {
      const aFriend = friendIds.has(a.id) ? 1 : 0;
      const bFriend = friendIds.has(b.id) ? 1 : 0;
      if (aFriend !== bFriend) return bFriend - aFriend;
      return b.vipPoints - a.vipPoints;
    });
  }, [users, searchTerm, friendIds]);

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="محادثة جديدة"
      subtitle="اختر صديقاً أو ابحث بالاسم أو ID"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث بالاسم أو رقم ID..."
            className="w-full min-h-[44px] bg-[#1C1C23] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
          />
        </div>

        {loading ? (
          <p className="text-center text-xs text-[#8E8E9B] py-10">جاري تحميل المستخدمين...</p>
        ) : orderedUsers.length === 0 ? (
          <div className="text-center py-10">
            <MessageSquarePlus className="w-9 h-9 text-[#5A5A66] mx-auto mb-2" />
            <p className="text-xs text-[#8E8E9B]">لم يتم العثور على مستخدم مطابق.</p>
          </div>
        ) : (
          <div className="bg-[#1A1A21] border border-white/[0.06] rounded-2xl overflow-hidden divide-y divide-white/[0.05] max-h-80 overflow-y-auto">
            {orderedUsers.map((u) => {
              const vip = vipLevelFor(u.vipPoints);
              const isFr = friendIds.has(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  disabled={startingId === u.id}
                  onClick={async () => {
                    setStartingId(u.id);
                    try {
                      await onSelectUser(u);
                    } finally {
                      setStartingId(null);
                    }
                  }}
                  className="w-full min-h-[60px] px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] text-right transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GoldAvatar url={u.avatarUrl} name={u.displayName} size="sm" frameId={u.activeFrameId} vipLevel={vip} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <VipUsername
                          name={u.displayName}
                          vipLevel={vip}
                          className="text-sm font-extrabold"
                        />
                        {vip > 0 && <VipBadge level={vip} size="sm" />}
                      </div>
                      <p className="text-[11px] text-[#8E8E9B] tabular-nums">
                        ID {formatPublicId(u.publicId)}
                        {isFr ? ' · صديق' : ''}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-extrabold text-[#2DD4BF] shrink-0">
                    {startingId === u.id ? 'فتح...' : 'مراسلة'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
};
