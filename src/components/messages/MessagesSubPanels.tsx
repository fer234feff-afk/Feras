import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronRight,
  Crown,
  Gift,
  MessageCircle,
  MessageSquarePlus,
  Radio,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { db } from '../../firebase';
import {
  deleteNotification,
  deleteReadNotifications,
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

type NotifCategoryFilter = 'all' | 'unread' | 'security' | 'social' | 'rooms';

const BROWSER_NOTIF_KEY = 'fff_browser_notifs_enabled';

export const NotificationsPanel: React.FC<{
  notifications: AppNotification[];
  onBack: () => void;
  onOpenRoomById?: (roomId: string) => void;
  onOpenUserProfile?: (uid: string) => void;
  onStartChatWithUser?: (uid: string) => void;
}> = ({ notifications, onBack, onOpenRoomById, onOpenUserProfile, onStartChatWithUser }) => {
  const [filter, setFilter] = useState<NotifCategoryFilter>('all');
  const [busyAll, setBusyAll] = useState(false);
  const [busyClear, setBusyClear] = useState(false);
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => {
    try {
      return (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        localStorage.getItem(BROWSER_NOTIF_KEY) === 'true'
      );
    } catch {
      return false;
    }
  });
  const { showToast } = useToast();

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.isRead).map((n) => n.id),
    [notifications]
  );

  const readIds = useMemo(
    () => notifications.filter((n) => n.isRead).map((n) => n.id),
    [notifications]
  );

  const categoryCounts = useMemo(() => {
    let security = 0;
    let social = 0;
    let rooms = 0;
    for (const n of notifications) {
      if (n.type === 'warning' || n.type === 'security') security += 1;
      else if (n.type === 'gift' || n.type === 'friend' || n.type === 'relation' || n.type === 'vip') social += 1;
      else if (n.type === 'room' || n.type === 'reply') rooms += 1;
    }
    return { security, social, rooms };
  }, [notifications]);

  const visibleNotifs = useMemo(() => {
    switch (filter) {
      case 'unread':
        return notifications.filter((n) => !n.isRead);
      case 'security':
        return notifications.filter((n) => n.type === 'warning' || n.type === 'security');
      case 'social':
        return notifications.filter(
          (n) =>
            n.type === 'gift' ||
            n.type === 'friend' ||
            n.type === 'relation' ||
            n.type === 'vip'
        );
      case 'rooms':
        return notifications.filter((n) => n.type === 'room' || n.type === 'reply');
      default:
        return notifications;
    }
  }, [notifications, filter]);

  const handleTogglePush = async () => {
    if (typeof Notification === 'undefined') {
      showToast('المتصفح الحالي لا يدعم التنبيهات الفورية.', 'error');
      return;
    }
    if (pushEnabled) {
      try {
        localStorage.setItem(BROWSER_NOTIF_KEY, 'false');
      } catch {
        // ignore storage restrictions
      }
      setPushEnabled(false);
      showToast('تم إيقاف تنبيهات المتصفح', 'gold');
      return;
    }
    try {
      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (perm === 'granted') {
        try {
          localStorage.setItem(BROWSER_NOTIF_KEY, 'true');
        } catch {
          // ignore
        }
        setPushEnabled(true);
        showToast('تم تفعيل تنبيهات المتصفح الفورية', 'success');
      } else {
        try {
          localStorage.setItem(BROWSER_NOTIF_KEY, 'false');
        } catch {
          // ignore
        }
        setPushEnabled(false);
        showToast('تم رفض إذن التنبيهات من المتصفح', 'error');
      }
    } catch {
      showToast('تعذر تفعيل تنبيهات المتصفح حالياً', 'error');
    }
  };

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
      case 'reply':
        return { icon: <MessageCircle className="w-4 h-4" />, cls: 'bg-[#2DD4BF]/15 text-[#5EEAD4]' };
      case 'relation':
        return { icon: <Sparkles className="w-4 h-4" />, cls: 'bg-[#EC4899]/18 text-[#F472B6]' };
      case 'warning':
        return { icon: <AlertTriangle className="w-4 h-4" />, cls: 'bg-[#F59E0B]/18 text-[#FBBF24]' };
      case 'security':
        return { icon: <ShieldAlert className="w-4 h-4" />, cls: 'bg-[#E5484D]/18 text-[#FB7185]' };
      default:
        return { icon: <Bell className="w-4 h-4" />, cls: 'bg-white/[0.06] text-[#D4D4DC]' };
    }
  };

  const filterChips: Array<{ id: NotifCategoryFilter; label: string; count: number }> = [
    { id: 'all', label: 'الكل', count: notifications.length },
    { id: 'unread', label: 'غير مقروءة', count: unreadIds.length },
    { id: 'security', label: 'الأمان والإنذارات', count: categoryCounts.security },
    { id: 'social', label: 'الهدايا والتفاعل', count: categoryCounts.social },
    { id: 'rooms', label: 'الغرف والردود', count: categoryCounts.rooms },
  ];

  return (
    <div className="flex flex-col h-full bg-[#F5F3EE] dark:bg-[#121217]">
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-white/90 dark:bg-[#16161C]/95 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#15161D] dark:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#15161D] dark:text-white truncate">مركز الإشعارات</h2>
            <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
              {unreadIds.length > 0 ? `${unreadIds.length} غير مقروءة` : 'الكل مقروء'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleTogglePush()}
            title={pushEnabled ? 'إيقاف تنبيهات المتصفح' : 'تفعيل تنبيهات المتصفح'}
            aria-label={pushEnabled ? 'إيقاف تنبيهات المتصفح' : 'تفعيل تنبيهات المتصفح'}
            className={`min-h-[36px] min-w-[36px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              pushEnabled
                ? 'bg-[#0D9488]/12 dark:bg-[#2DD4BF]/18 text-[#0F766E] dark:text-[#2DD4BF] border border-[#0D9488]/28 dark:border-[#2DD4BF]/30'
                : 'bg-black/[0.04] dark:bg-white/[0.05] text-[#5C6070] dark:text-[#B8B8C4] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-black/[0.06] dark:border-white/[0.06]'
            }`}
          >
            <BellRing className="w-4 h-4" />
            <span className="hidden sm:inline">{pushEnabled ? 'التنبيهات مفعّلة' : 'تنبيهات المتصفح'}</span>
          </button>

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
              className="min-h-[36px] px-2.5 rounded-xl bg-[#0D9488]/10 hover:bg-[#0D9488]/18 dark:bg-[#2DD4BF]/12 dark:hover:bg-[#2DD4BF]/20 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <CheckCheck className="w-4 h-4" />
              <span className="hidden sm:inline">قراءة الكل</span>
            </button>
          )}

          {readIds.length > 0 && (
            <button
              type="button"
              disabled={busyClear}
              onClick={async () => {
                setBusyClear(true);
                try {
                  await deleteReadNotifications(readIds);
                  showToast('تم مسح الإشعارات المقروءة', 'success');
                } finally {
                  setBusyClear(false);
                }
              }}
              className="min-h-[36px] px-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#E5484D]/12 dark:hover:bg-[#E5484D]/15 text-[#5C6070] dark:text-[#B8B8C4] hover:text-[#DC2626] dark:hover:text-[#FB7185] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مسح المقروءة</span>
            </button>
          )}
        </div>
      </header>

      <div className="shrink-0 px-4 sm:px-6 pt-3 pb-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 min-w-max">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer border lux-press ${
                  active
                    ? chip.id === 'security'
                      ? 'bg-[#E5484D]/12 dark:bg-[#E5484D]/18 border-[#E5484D]/35 dark:border-[#E5484D]/40 text-[#DC2626] dark:text-[#FB7185]'
                      : 'bg-[#0D9488]/12 dark:bg-[#2DD4BF]/18 border-[#0D9488]/35 dark:border-[#2DD4BF]/40 text-[#0F766E] dark:text-[#5EEAD4]'
                    : 'bg-white dark:bg-[#1A1A21] border-black/[0.07] dark:border-white/[0.06] text-[#5C6070] dark:text-[#9A9AA6] hover:text-[#15161D] dark:hover:text-white hover:border-black/[0.14] dark:hover:border-white/[0.12]'
                }`}
              >
                <span>{chip.label}</span>
                {chip.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                      active
                        ? chip.id === 'security'
                          ? 'bg-[#DC2626]/18 dark:bg-[#E5484D]/25 text-[#991B1B] dark:text-white'
                          : 'bg-[#0D9488]/18 dark:bg-[#2DD4BF]/25 text-[#0F766E] dark:text-white'
                        : 'bg-black/[0.06] dark:bg-white/[0.06] text-[#5C6070] dark:text-[#C8C8D2]'
                    }`}
                  >
                    {chip.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-6">
        {visibleNotifs.length === 0 ? (
          <div className="py-20 text-center">
            <Bell className="w-11 h-11 text-[#8E92A4] dark:text-[#5A5A66] mx-auto mb-3" />
            <p className="text-sm font-bold text-[#15161D] dark:text-white">
              {filter === 'unread'
                ? 'لا توجد إشعارات غير مقروءة'
                : filter === 'security'
                ? 'لا توجد تنبيهات أمان أو إنذارات'
                : 'لا توجد إشعارات في هذا التصنيف'}
            </p>
            <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] mt-1">
              ستظهر هنا دعوات الغرف والهدايا والردود والتنبيهات الأمنية لحظياً.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleNotifs.map((n) => {
              const badge = iconForType(n.type);
              const isCritical = n.severity === 'critical';
              const isWarn = n.severity === 'warning' || n.type === 'warning';
              const canJumpRoom = Boolean(n.roomId && onOpenRoomById);
              const canJumpProfile = Boolean(!n.roomId && n.senderId && onOpenUserProfile);

              return (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.isRead) void markNotificationRead(n.id);
                  }}
                  className={`p-3.5 sm:p-4 rounded-2xl border flex items-start gap-3 transition-all cursor-pointer shadow-[0_2px_10px_rgba(20,20,30,0.03)] dark:shadow-none ${
                    isCritical
                      ? 'bg-[#E5484D]/[0.07] dark:bg-[#E5484D]/[0.08] border-[#E5484D]/35 hover:bg-[#E5484D]/[0.11]'
                      : isWarn && !n.isRead
                      ? 'bg-[#F59E0B]/[0.08] border-[#F59E0B]/35 dark:border-[#F59E0B]/30 hover:bg-[#F59E0B]/[0.12]'
                      : n.isRead
                      ? 'bg-white dark:bg-[#1A1A21] border-black/[0.06] dark:border-white/[0.06] hover:bg-[#FAF8F4] dark:hover:bg-white/[0.03]'
                      : 'bg-[#0D9488]/[0.06] dark:bg-[#2DD4BF]/[0.06] border-[#0D9488]/25 dark:border-[#2DD4BF]/25 hover:bg-[#0D9488]/[0.09] dark:hover:bg-[#2DD4BF]/[0.09]'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-xl ${badge.cls} flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    {badge.icon}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#15161D] dark:text-white truncate flex items-center gap-1.5">
                        {!n.isRead && (
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isCritical ? 'bg-[#E5484D] dark:bg-[#FB7185]' : isWarn ? 'bg-[#F59E0B] dark:bg-[#FBBF24]' : 'bg-[#0D9488] dark:bg-[#2DD4BF]'
                            }`}
                          />
                        )}
                        <span className="truncate">{n.title}</span>
                      </span>
                      <span className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] tabular-nums shrink-0">
                        {formatTimeAgo(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5060] dark:text-[#C2C2CE] leading-relaxed mt-1">{n.body}</p>

                    {(canJumpRoom || canJumpProfile || (!n.roomId && n.senderId && onStartChatWithUser)) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {canJumpRoom && n.roomId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!n.isRead) void markNotificationRead(n.id);
                              onOpenRoomById?.(n.roomId!);
                            }}
                            className="min-h-[32px] px-3 rounded-lg bg-[#0284C7]/12 dark:bg-[#38BDF8]/15 hover:bg-[#0284C7]/20 dark:hover:bg-[#38BDF8]/25 text-[#0369A1] dark:text-[#7DD3FC] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Radio className="w-3.5 h-3.5" />
                            <span>{n.actionLabel || 'دخول الغرفة'}</span>
                          </button>
                        )}
                        {canJumpProfile && n.senderId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!n.isRead) void markNotificationRead(n.id);
                              onOpenUserProfile?.(n.senderId!);
                            }}
                            className="min-h-[32px] px-3 rounded-lg bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.1] text-[#15161D] dark:text-[#E4E4EC] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <span>{n.actionLabel || 'عرض الملف'}</span>
                          </button>
                        )}
                        {!n.roomId && n.senderId && onStartChatWithUser && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!n.isRead) void markNotificationRead(n.id);
                              onStartChatWithUser(n.senderId!);
                            }}
                            className="min-h-[32px] px-3 rounded-lg bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 hover:bg-[#0D9488]/20 dark:hover:bg-[#2DD4BF]/25 text-[#0F766E] dark:text-[#2DD4BF] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>مراسلة</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteNotification(n.id);
                    }}
                    aria-label="حذف الإشعار"
                    className="min-w-[34px] min-h-[34px] rounded-lg text-[#7C8090] dark:text-[#6E6E7A] hover:text-[#DC2626] dark:hover:text-[#FB7185] hover:bg-black/[0.04] dark:hover:bg-white/[0.04] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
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
    () => unclaimed.reduce((acc, g) => acc + Math.max(1, Math.floor(((g.coinCost || 0) * 70) / 100)), 0),
    [unclaimed]
  );

  const shownList = boxTab === 'received' ? receivedGifts : sentGifts;

  const emojiForGift = (giftId: string): string =>
    GIFT_CATALOG.find((item) => item.id === giftId)?.emoji || '🎁';

  return (
    <div className="flex flex-col h-full bg-[#F5F3EE] dark:bg-[#121217]">
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-white/90 dark:bg-[#16161C]/95 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#15161D] dark:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <div>
            <h2 className="text-base font-extrabold text-[#15161D] dark:text-white">صندوق الهدايا</h2>
            <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
              {unclaimed.length > 0
                ? `${unclaimed.length} هدية قيد الإضافة للمحفظة`
                : 'تُضاف 70% من الهدايا تلقائياً إلى محفظتك'}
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
            {claimingAll ? 'جاري الإضافة...' : `إضافة للمحفظة (${formatNum(totalPendingReward)})`}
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
            <Sparkles className="w-11 h-11 text-[#D97706]/50 dark:text-[#F5B82E]/50 mx-auto mb-3" />
            <p className="text-sm font-bold text-[#15161D] dark:text-white">
              {boxTab === 'received' ? 'لم تستلم أي هدايا بعد' : 'لم ترسل أي هدايا بعد'}
            </p>
            <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] mt-1">
              الهدايا المرسلة والمستلمة في الغرف أو المحادثات الخاصة تُحفظ هنا.
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#1A1A21] border border-black/[0.06] dark:border-white/[0.06] rounded-2xl overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.05] shadow-[0_2px_10px_rgba(20,20,30,0.03)] dark:shadow-none">
            {shownList.map((g) => {
              const reward = Math.max(1, Math.floor((g.coinCost * 70) / 100));
              return (
                <div
                  key={g.id}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[#F4F1EA] dark:bg-[#24242E] border border-[#D97706]/20 dark:border-[#F5B82E]/20 flex items-center justify-center text-2xl shrink-0">
                      {emojiForGift(g.giftId)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#15161D] dark:text-white truncate">{g.giftName}</p>
                      <p className="text-xs text-[#5C6070] dark:text-[#9A9AA6] truncate mt-0.5 tabular-nums">
                        {boxTab === 'received' ? `من ${g.senderName}` : `إلى ${g.recipientName}`} ·{' '}
                        {formatTimeAgo(g.createdAt)}
                      </p>
                    </div>
                  </div>

                  {boxTab === 'received' ? (
                    g.claimed ? (
                      <span className="text-xs font-extrabold text-[#0D9488] dark:text-[#2DD4BF] inline-flex items-center gap-1 shrink-0 tabular-nums">
                        <Check className="w-4 h-4" />
                        <span>+{formatNum(reward)}</span>
                      </span>
                    ) : (
                      <GoldButton
                        size="sm"
                        disabled={claimingId === g.id || claimingAll}
                        onClick={() => void onClaimGift(g.id)}
                      >
                        {claimingId === g.id ? '...' : `إضافة +${formatNum(reward)}`}
                      </GoldButton>
                    )
                  ) : (
                    <span className="text-xs font-extrabold text-[#B47709] dark:text-[#F5B82E] tabular-nums shrink-0">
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
          <Search className="w-4 h-4 text-[#7C8090] dark:text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث بالاسم أو رقم ID..."
            className="w-full min-h-[44px] bg-black/[0.04] dark:bg-[#1C1C23] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#0D9488] dark:focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-[#7C7C88] outline-none transition-colors"
          />
        </div>

        {loading ? (
          <p className="text-center text-xs text-[#5C6070] dark:text-[#8E8E9B] py-10">جاري تحميل المستخدمين...</p>
        ) : orderedUsers.length === 0 ? (
          <div className="text-center py-10">
            <MessageSquarePlus className="w-9 h-9 text-[#8E92A4] dark:text-[#5A5A66] mx-auto mb-2" />
            <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B]">لم يتم العثور على مستخدم مطابق.</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#1A1A21] border border-black/[0.06] dark:border-white/[0.06] rounded-2xl overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.05] max-h-80 overflow-y-auto">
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
                  className="w-full min-h-[60px] px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] text-right transition-colors cursor-pointer disabled:opacity-50"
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
                      <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
                        ID {formatPublicId(u.publicId)}
                        {isFr ? ' · صديق' : ''}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-extrabold text-[#0D9488] dark:text-[#2DD4BF] shrink-0">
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
