import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  Megaphone,
  Power,
  PowerOff,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import {
  adminBroadcastNotification,
  adminSetAllRoomsActive,
  adminUpdateRoomFlags,
} from '../../services/firestoreService';
import {
  UserProfile,
  VIP_LEVELS,
  VoiceRoom,
  formatNum,
  formatShortRoomId,
} from '../../types/app';
import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldButton,
  SecondaryButton,
  useToast,
} from '../ui/LuxUI';

export type QuickAdminMode = 'rooms' | 'broadcast';

interface QuickAdminControlsSheetProps {
  open: boolean;
  onClose: () => void;
  actor: UserProfile;
  initialMode?: QuickAdminMode;
  onOpenFullAdmin?: () => void;
  onChanged?: () => void;
}

const BROADCAST_TEMPLATES: Array<{
  label: string;
  title: string;
  body: string;
  type: 'system' | 'room' | 'vip';
}> = [
  {
    label: 'تنبيه إداري',
    title: 'تنبيه هام من إدارة التطبيق',
    body: 'نرجو من جميع الأعضاء الالتزام بقواعد المجتمع للحفاظ على تجربة ممتعة وآمنة للجميع.',
    type: 'system',
  },
  {
    label: 'فعالية جديدة',
    title: 'فعالية مباشرة تبدأ الآن!',
    body: 'انضموا إلينا الآن في الغرف الصوتية المميزة للمشاركة في السهرة والتحديات والجوائز اليومية.',
    type: 'room',
  },
  {
    label: 'صيانة مجدولة',
    title: 'إشعار صيانة وتحسينات',
    body: 'سيتم تنفيذ صيانة قصيرة خلال الدقائق القادمة لتحسين جودة الصوت والأداء. شكراً لتفهمكم.',
    type: 'system',
  },
  {
    label: 'مزايا VIP',
    title: 'تحديث خاص لأعضاء VIP',
    body: 'تمت إضافة تحسينات ومزايا حصرية جديدة لأعضاء VIP. تصفح ملفك الشخصي لاكتشافها.',
    type: 'vip',
  },
];

export const QuickAdminControlsSheet: React.FC<QuickAdminControlsSheetProps> = ({
  open,
  onClose,
  actor,
  initialMode = 'rooms',
  onOpenFullAdmin,
  onChanged,
}) => {
  const [mode, setMode] = useState<QuickAdminMode>(initialMode);
  const [rooms, setRooms] = useState<VoiceRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<'active' | 'inactive' | 'all'>('active');
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Broadcast form
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [notifType, setNotifType] = useState<'system' | 'room' | 'vip'>('system');
  const [audience, setAudience] = useState<'all' | 'vip'>('all');
  const [memberEstimate, setMemberEstimate] = useState<{ all: number; vip: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  // Safety confirmation
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'broadcast' }
    | { kind: 'disable_all' }
    | { kind: 'enable_all' }
    | null
  >(null);

  const { showToast } = useToast();

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  // Live rooms subscription while open in rooms mode
  useEffect(() => {
    if (!open || mode !== 'rooms') return;
    setLoadingRooms(true);
    const unsub = onSnapshot(
      query(collection(db, 'voiceRooms'), orderBy('memberCount', 'desc'), limit(60)),
      (snap) => {
        setRooms(snap.docs.map((d) => ({ ...(d.data() as Omit<VoiceRoom, 'id'>), id: d.id })));
        setLoadingRooms(false);
      },
      () => {
        setLoadingRooms(false);
      }
    );
    return unsub;
  }, [open, mode]);

  // Lightweight recipient count estimates for broadcast tab
  useEffect(() => {
    if (!open || mode !== 'broadcast') return;
    let cancelled = false;
    void Promise.allSettled([
      getCountFromServer(query(collection(db, 'profiles'), where('isBanned', '==', false))),
      getCountFromServer(
        query(collection(db, 'profiles'), where('vipPoints', '>=', VIP_LEVELS[0].totalPoints))
      ),
    ]).then(([allRes, vipRes]) => {
      if (cancelled) return;
      setMemberEstimate({
        all: allRes.status === 'fulfilled' ? allRes.value.data().count : 0,
        vip: vipRes.status === 'fulfilled' ? vipRes.value.data().count : 0,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [open, mode]);

  const activeRooms = useMemo(() => rooms.filter((r) => r.isActive), [rooms]);
  const inactiveRooms = useMemo(() => rooms.filter((r) => !r.isActive), [rooms]);

  const visibleRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((rm) => {
      if (roomFilter === 'active' && !rm.isActive) return false;
      if (roomFilter === 'inactive' && rm.isActive) return false;
      if (!q) return true;
      const idTerm = q.replace(/^id\s*:?\s*/i, '');
      return (
        rm.title.toLowerCase().includes(q) ||
        rm.ownerName.toLowerCase().includes(q) ||
        rm.category.toLowerCase().includes(q) ||
        (idTerm.length > 0 && formatShortRoomId(rm.id).includes(idTerm))
      );
    });
  }, [rooms, roomFilter, roomSearch]);

  const handleToggleRoom = async (rm: VoiceRoom) => {
    if (busyRoomId || bulkBusy) return;
    setBusyRoomId(rm.id);
    const nextActive = !rm.isActive;
    try {
      await adminUpdateRoomFlags({
        actor,
        room: rm,
        patch: { isActive: nextActive },
        actionLabel: nextActive ? 'تفعيل سريع للغرفة' : 'تعطيل سريع للغرفة',
      });
      onChanged?.();
      showToast(
        nextActive ? `تم إعادة تفعيل "${rm.title}"` : `تم تعطيل "${rm.title}" فوراً`,
        nextActive ? 'success' : 'gold'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تغيير حالة الغرفة.', 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleConfirmExecute = async () => {
    if (!confirmAction) return;

    if (confirmAction.kind === 'disable_all' || confirmAction.kind === 'enable_all') {
      const targetActive = confirmAction.kind === 'enable_all';
      setBulkBusy(true);
      setProgress(null);
      try {
        const { updatedCount } = await adminSetAllRoomsActive({
          actor,
          isActive: targetActive,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        onChanged?.();
        setConfirmAction(null);
        if (updatedCount === 0) {
          showToast(
            targetActive ? 'لا توجد غرف متوقفة حالياً.' : 'لا توجد غرف نشطة حالياً.',
            'gold'
          );
        } else {
          showToast(
            targetActive
              ? `تم إعادة تفعيل ${formatNum(updatedCount)} غرفة بنجاح`
              : `تم تعطيل ${formatNum(updatedCount)} غرفة نشطة بنجاح`,
            targetActive ? 'success' : 'gold'
          );
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'تعذر تحديث حالة الغرف.', 'error');
      } finally {
        setBulkBusy(false);
        setProgress(null);
      }
      return;
    }

    // Global broadcast notification
    setSending(true);
    setProgress(null);
    try {
      const { sentCount } = await adminBroadcastNotification({
        actor,
        title,
        body,
        type: notifType,
        audience,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setTitle('');
      setBody('');
      setConfirmAction(null);
      onChanged?.();
      showToast(`تم إرسال الإشعار العام إلى ${formatNum(sentCount)} عضو بنجاح`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إرسال الإشعار العام.', 'error');
    } finally {
      setSending(false);
      setProgress(null);
    }
  };

  const targetCountLabel =
    audience === 'vip'
      ? memberEstimate
        ? `${formatNum(memberEstimate.vip)} عضو VIP`
        : 'أعضاء VIP'
      : memberEstimate
        ? `${formatNum(memberEstimate.all)} عضو نشط`
        : 'جميع الأعضاء';

  const confirmDialogProps = useMemo(() => {
    if (!confirmAction) return null;
    if (confirmAction.kind === 'disable_all') {
      return {
        title: 'تأكيد تعطيل جميع الغرف النشطة',
        message: `سيتم إيقاف ${formatNum(activeRooms.length)} غرفة نشطة فوراً وإخفاؤها عن الأعضاء حتى تعيد تفعيلها.`,
        confirmLabel: 'تعطيل الجميع الآن',
        tone: 'danger' as const,
      };
    }
    if (confirmAction.kind === 'enable_all') {
      return {
        title: 'تأكيد إعادة تفعيل الغرف',
        message: `سيتم إعادة تنشيط ${formatNum(inactiveRooms.length)} غرفة متوقفة وإظهارها لجميع الأعضاء.`,
        confirmLabel: 'تفعيل الجميع',
        tone: 'teal' as const,
      };
    }
    return {
      title: 'تأكيد إرسال الإشعار العام',
      message: `سيصل الإشعار "${title.trim()}" فوراً إلى ${targetCountLabel}. هل تريد المتابعة؟`,
      confirmLabel: 'إرسال للجميع',
      tone: 'gold' as const,
    };
  }, [confirmAction, activeRooms.length, inactiveRooms.length, title, targetCountLabel]);

  return (
    <>
      <BottomSheetModal
        open={open}
        backdropBlur={false}
        onClose={() => {
          if (!sending && !bulkBusy) onClose();
        }}
        title="أدوات التحكم الإدارية السريعة"
      >
        <div className="space-y-4">
          {/* Quick Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-black/[0.04] dark:bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => setMode('rooms')}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mode === 'rooms'
                  ? 'bg-white text-[#15161D] shadow-sm dark:bg-white/[0.12] dark:text-white'
                  : 'text-[#5C6070] hover:text-[#15161D] dark:text-white/55 dark:hover:text-white'
              }`}
            >
              <PowerOff className="w-4 h-4 text-rose-500 dark:text-rose-400" />
              <span>تعطيل الغرف</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('broadcast')}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mode === 'broadcast'
                  ? 'bg-white text-[#15161D] shadow-sm dark:bg-white/[0.12] dark:text-white'
                  : 'text-[#5C6070] hover:text-[#15161D] dark:text-white/55 dark:hover:text-white'
              }`}
            >
              <Megaphone className="w-4 h-4 text-[#B47709] dark:text-[#F5B82E]" />
              <span>إشعار عام للجميع</span>
            </button>
          </div>

          {mode === 'rooms' ? (
            <div className="space-y-3">
              {/* Bulk Room Controls */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={bulkBusy || activeRooms.length === 0}
                  onClick={() => setConfirmAction({ kind: 'disable_all' })}
                  className="min-h-[44px] px-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/18 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-45"
                >
                  <PowerOff className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    تعطيل الكل ({formatNum(activeRooms.length)})
                  </span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy || inactiveRooms.length === 0}
                  onClick={() => setConfirmAction({ kind: 'enable_all' })}
                  className="min-h-[44px] px-3 rounded-2xl border border-[#0D9488]/35 dark:border-teal-500/35 bg-[#0D9488]/10 dark:bg-teal-500/12 hover:bg-[#0D9488]/18 dark:hover:bg-teal-500/20 text-[#0F766E] dark:text-teal-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-45"
                >
                  <Power className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    تفعيل المتوقفة ({formatNum(inactiveRooms.length)})
                  </span>
                </button>
              </div>

              {/* Search + Filter */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8090] dark:text-white/35" />
                  <input
                    value={roomSearch}
                    onChange={(e) => setRoomSearch(e.target.value)}
                    placeholder="ابحث باسم الغرفة أو رقمها..."
                    className="h-10 w-full rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04] pr-10 pl-9 text-xs text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-white/35 outline-none focus:border-[#0D9488]/60 dark:focus:border-white/30"
                  />
                  {roomSearch && (
                    <button
                      type="button"
                      onClick={() => setRoomSearch('')}
                      aria-label="مسح البحث"
                      className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-[#5C6070] dark:text-white/45 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] grid place-items-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-0.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] p-0.5 border border-black/[0.06] dark:border-white/[0.07] shrink-0">
                  {(
                    [
                      { id: 'active', label: 'نشطة' },
                      { id: 'inactive', label: 'معطلة' },
                      { id: 'all', label: 'الكل' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRoomFilter(f.id)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                        roomFilter === f.id
                          ? 'bg-white text-[#15161D] shadow-sm dark:bg-white/[0.14] dark:text-white'
                          : 'text-[#5C6070] dark:text-white/50 hover:text-[#15161D] dark:hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rooms List */}
              <div className="max-h-72 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06] rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.015] dark:bg-white/[0.02]">
                {loadingRooms ? (
                  <div className="py-10 text-center text-xs text-[#5C6070] dark:text-white/45 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري تحميل الغرف...</span>
                  </div>
                ) : visibleRooms.length === 0 ? (
                  <div className="py-10 text-center space-y-1">
                    <Radio className="w-6 h-6 text-[#7C8090] dark:text-white/30 mx-auto" />
                    <p className="text-xs font-bold text-[#3C3F4D] dark:text-white/65">
                      لا توجد غرف مطابقة
                    </p>
                  </div>
                ) : (
                  visibleRooms.map((rm) => {
                    const isBusy = busyRoomId === rm.id || bulkBusy;
                    return (
                      <div
                        key={rm.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-extrabold text-[#15161D] dark:text-white truncate">
                              {rm.title}
                            </span>
                            {rm.isPrivate && (
                              <Lock className="w-3 h-3 text-[#B47709] dark:text-amber-300 shrink-0" />
                            )}
                            {!rm.isActive && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 shrink-0">
                                معطلة
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#5C6070] dark:text-white/45 truncate tabular-nums mt-0.5">
                            ID {formatShortRoomId(rm.id)} · {rm.ownerName} · {formatNum(rm.memberCount || 0)} متواجد
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleRoom(rm)}
                          className={`min-h-[36px] px-3 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-50 ${
                            rm.isActive
                              ? 'border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/18 text-rose-700 dark:text-rose-300'
                              : 'border-[#0D9488]/35 dark:border-teal-500/35 bg-[#0D9488]/10 dark:bg-teal-500/12 hover:bg-[#0D9488]/18 dark:hover:bg-teal-500/22 text-[#0F766E] dark:text-teal-300'
                          }`}
                        >
                          {busyRoomId === rm.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : rm.isActive ? (
                            <PowerOff className="w-3.5 h-3.5" />
                          ) : (
                            <Power className="w-3.5 h-3.5" />
                          )}
                          <span>{rm.isActive ? 'تعطيل' : 'تفعيل'}</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!title.trim() || !body.trim()) {
                  showToast('يرجى إدخال عنوان ونص الإشعار.', 'error');
                  return;
                }
                setConfirmAction({ kind: 'broadcast' });
              }}
              className="space-y-3.5"
            >
              {/* Quick Templates */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#5C6070] dark:text-white/55">
                  قوالب جاهزة:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {BROADCAST_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setTitle(tpl.title);
                        setBody(tpl.body);
                        setNotifType(tpl.type);
                      }}
                      className="min-h-[32px] px-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] text-[11px] font-bold text-[#2D303A] dark:text-white/80 cursor-pointer transition"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audience + Type */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAudience('all')}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    audience === 'all'
                      ? 'border-[#0D9488]/45 bg-[#0D9488]/10 text-[#0F766E] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                      : 'border-black/[0.08] bg-black/[0.025] text-[#5C6070] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white/55'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    الجميع {memberEstimate ? `(${formatNum(memberEstimate.all)})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAudience('vip')}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    audience === 'vip'
                      ? 'border-[#B47709]/45 bg-[#F5B82E]/16 text-[#92580A] dark:border-amber-400/50 dark:bg-amber-400/15 dark:text-amber-300'
                      : 'border-black/[0.08] bg-black/[0.025] text-[#5C6070] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white/55'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>
                    VIP فقط {memberEstimate ? `(${formatNum(memberEstimate.vip)})` : ''}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#5C6070] dark:text-white/55 shrink-0 ml-1">
                  التصنيف:
                </span>
                {(
                  [
                    { id: 'system', label: 'عام / نظام' },
                    { id: 'room', label: 'غرف / فعالية' },
                    { id: 'vip', label: 'VIP' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setNotifType(t.id)}
                    className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                      notifType === t.id
                        ? 'border-[#15161D]/25 bg-[#15161D] text-white dark:border-white/30 dark:bg-white/[0.14] dark:text-white'
                        : 'border-black/[0.07] dark:border-white/[0.08] text-[#5C6070] dark:text-white/55 hover:text-[#15161D] dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Title & Body */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-[#3C3F4D] dark:text-white/70">
                      عنوان الإشعار
                    </label>
                    <span className="text-[10px] text-[#6B7080] dark:text-white/40 tabular-nums">
                      {title.length}/100
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: سهرة مباشرة تبدأ بعد قليل!"
                    className="w-full h-11 px-3.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.025] dark:bg-white/[0.04] text-sm text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-white/30 outline-none focus:border-[#0D9488]/60 dark:focus:border-amber-400/60"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-[#3C3F4D] dark:text-white/70">
                      نص الإشعار
                    </label>
                    <span className="text-[10px] text-[#6B7080] dark:text-white/40 tabular-nums">
                      {body.length}/300
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={300}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="اكتب الرسالة التي ستصل إلى صندوق إشعارات الأعضاء..."
                    className="w-full p-3.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] bg-black/[0.025] dark:bg-white/[0.04] text-sm text-[#15161D] dark:text-white placeholder:text-[#7C8090] dark:placeholder:text-white/30 outline-none resize-none leading-relaxed focus:border-[#0D9488]/60 dark:focus:border-amber-400/60"
                  />
                </div>
              </div>

              {/* Live Preview */}
              {(title.trim() || body.trim()) && (
                <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-black/[0.025] dark:bg-white/[0.03] p-3 flex items-start gap-2.5">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      notifType === 'vip'
                        ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                        : notifType === 'room'
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                          : 'bg-[#F5B82E]/16 text-[#B47709] dark:text-[#F5B82E]'
                    }`}
                  >
                    {notifType === 'vip' ? (
                      <Crown className="w-4 h-4" />
                    ) : notifType === 'room' ? (
                      <Radio className="w-4 h-4" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#15161D] dark:text-white truncate">
                        {title.trim() || 'عنوان الإشعار'}
                      </p>
                      <span className="text-[10px] text-[#6B7080] dark:text-white/40 shrink-0">
                        الآن
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C6070] dark:text-white/65 leading-relaxed mt-0.5 line-clamp-2">
                      {body.trim() || 'معاينة نص الإشعار كما سيظهر للأعضاء.'}
                    </p>
                  </div>
                </div>
              )}

              {sending && progress && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#0F766E] dark:text-teal-300 tabular-nums">
                    <span>جاري إرسال الإشعارات...</span>
                    <span>
                      {formatNum(progress.done)} / {formatNum(progress.total)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-[#0D9488] dark:bg-[#2DD4BF] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <SecondaryButton
                  variant="neutral"
                  size="lg"
                  disabled={sending}
                  onClick={onClose}
                >
                  إغلاق
                </SecondaryButton>
                <GoldButton
                  type="submit"
                  size="lg"
                  disabled={sending || !title.trim() || !body.trim()}
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{sending ? 'جاري الإرسال...' : `إرسال إلى ${targetCountLabel}`}</span>
                </GoldButton>
              </div>
            </form>
          )}

          {/* Optional shortcut to full Admin Panel */}
          {onOpenFullAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullAdmin();
              }}
              className="w-full pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07] text-xs font-bold text-[#5C6070] hover:text-[#15161D] dark:text-white/55 dark:hover:text-white flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <ShieldCheck className="w-4 h-4 text-[#B47709] dark:text-[#F5B82E]" />
              <span>فتح لوحة الإدارة الكاملة</span>
            </button>
          )}

          {bulkBusy && progress && (
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#0F766E] dark:text-teal-300 tabular-nums">
              <CheckCircle2 className="w-4 h-4 animate-pulse" />
              <span>
                جاري التحديث ({formatNum(progress.done)} / {formatNum(progress.total)})...
              </span>
            </div>
          )}
        </div>
      </BottomSheetModal>

      <ConfirmDialogModal
        open={Boolean(confirmAction && confirmDialogProps)}
        onClose={() => {
          if (!sending && !bulkBusy) setConfirmAction(null);
        }}
        title={confirmDialogProps?.title || ''}
        message={confirmDialogProps?.message || ''}
        confirmLabel={confirmDialogProps?.confirmLabel || 'تأكيد'}
        tone={confirmDialogProps?.tone || 'gold'}
        loading={sending || bulkBusy}
        onConfirm={handleConfirmExecute}
      />
    </>
  );
};
