import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Camera,
  ChevronLeft,
  Copy,
  Crown,
  Dices,
  Film,
  Flag,
  Flame,
  Gift,
  Hash,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  Music,
  Pause,
  Pencil,
  Play,
  Power,
  Radio,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Sprout,
  SunMedium,
  Swords,
  Timer,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import { auth } from '../../firebase';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import type { RoomTrack } from '../../services/localMusicStore';
import {
  RoomMember,
  VoiceRoom,
  WalletData,
  formatNum,
} from '../../types/app';

import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldButton,
  SecondaryButton,
  useToast,
} from '../ui/LuxUI';

export type { RoomTrack };

export interface RoomVideoItem {
  id: string;
  title: string;
  source: string;
  kind: 'mp4' | 'youtube';
  duration: string;
}

export const ROOM_VIDEO_CLIPS: RoomVideoItem[] = [
  {
    id: 'vid_blazes',
    title: 'عرض النجوم المباشر — افتتاح الحفل',
    source: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    kind: 'mp4',
    duration: '00:15',
  },
  {
    id: 'vid_escapes',
    title: 'جولة المغامرة والتحديات الجماعية',
    source: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    kind: 'mp4',
    duration: '00:15',
  },
  {
    id: 'vid_joy',
    title: 'احتفالية الفائزين — FFF KSA',
    source: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
    kind: 'mp4',
    duration: '00:15',
  },
];

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segs[0])) {
        const id = segs[1];
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function parseVideoLink(rawUrl: string): { source: string; kind: 'mp4' | 'youtube' } | null {
  const url = rawUrl.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    const ytId = extractYouTubeId(url);
    if (ytId) {
      return { source: `https://www.youtube.com/embed/${ytId}`, kind: 'youtube' };
    }
    return { source: parsed.toString(), kind: 'mp4' };
  } catch {
    return null;
  }
}

export function fmtSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type RoomToolCategory = 'all' | 'play' | 'media' | 'admin';

interface RoomToolItem {
  id: string;
  label: string;
  category: Exclude<RoomToolCategory, 'all'>;
  icon: React.ReactNode;
  compactIcon: React.ReactNode;
  hue: number;
  modOnly: boolean;
  hasPermission: boolean;
  active?: boolean;
  onRun: () => Promise<void> | void;
}

const RECENT_TOOLS_STORAGE_KEY = 'fff_recent_room_tools';
const DEFAULT_RECENT_TOOL_IDS = ['farm_wheel', 'music', 'dice', 'lucky_bag', 'resync', 'fx', 'challenge'];

function loadRecentToolIds(): string[] {
  if (typeof window === 'undefined') return DEFAULT_RECENT_TOOL_IDS;
  try {
    const raw = window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY);
    if (!raw) return DEFAULT_RECENT_TOOL_IDS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_RECENT_TOOL_IDS;
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return DEFAULT_RECENT_TOOL_IDS;
  }
}

function saveRecentToolIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_TOOLS_STORAGE_KEY, JSON.stringify(ids.slice(0, 8)));
  } catch {
    // ignore storage failures
  }
}

export const RoomToolsSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  isModerator: boolean;
  canManageMedia?: boolean;
  videoMode: boolean;
  seatsLockedAll?: boolean;
  canLockSeats?: boolean;
  canClearChat?: boolean;
  handRaisedCount?: number;
  claimableBagsCount?: number;
  claimingBag?: boolean;
  musicPlaying?: boolean;
  timerActive?: boolean;
  onOpenMusic: () => void;
  onLuckyNumber: () => Promise<void>;
  onRollDice: () => Promise<void>;
  onOpenLuckyBag: () => void;
  onClaimNextBag?: () => Promise<void> | void;
  onOpenRaisedHands?: () => void;
  onVideoTool: () => void;
  onOpenReport: () => void;
  onPlayFx: () => Promise<void>;
  onRandomDraw: () => Promise<void>;
  onOpenEvent: () => void;
  onStartTimer: (seconds: number) => Promise<void>;
  onStartPk: () => Promise<void>;
  onOpenPoll: () => void;
  onChallenge: () => Promise<void>;
  onToggleLockAllSeats?: () => Promise<void>;
  onClearChat?: () => Promise<void>;
  onOpenSettings?: () => void;
  onLeaveRoom?: () => void;
  onOpenAmbience?: () => void;
  onOpenFarmGame?: () => void;
  onResyncRoom?: () => Promise<void>;
  resyncingRoom?: boolean;
}> = ({
  open,
  onClose,
  isModerator,
  canManageMedia,
  videoMode,
  seatsLockedAll = false,
  canLockSeats = false,
  canClearChat = false,
  handRaisedCount = 0,
  claimableBagsCount = 0,
  claimingBag = false,
  musicPlaying = false,
  timerActive = false,
  onOpenMusic,
  onLuckyNumber,
  onRollDice,
  onOpenLuckyBag,
  onClaimNextBag,
  onOpenRaisedHands,
  onVideoTool,
  onOpenReport,
  onPlayFx,
  onRandomDraw,
  onOpenEvent,
  onStartTimer,
  onStartPk,
  onOpenPoll,
  onChallenge,
  onToggleLockAllSeats,
  onClearChat,
  onOpenSettings,
  onLeaveRoom,
  onOpenAmbience,
  onOpenFarmGame,
  onResyncRoom,
  resyncingRoom = false,
}) => {
  const [activeCategory, setActiveCategory] = useState<RoomToolCategory>('all');
  const [timerPresetOpen, setTimerPresetOpen] = useState(false);
  const [recentToolIds, setRecentToolIds] = useState<string[]>(() => loadRecentToolIds());
  const timerBoxRef = useRef<HTMLDivElement | null>(null);

  const canControlMedia = canManageMedia ?? isModerator;

  useEffect(() => {
    if (!open) {
      setTimerPresetOpen(false);
    }
  }, [open]);

  useEffect(() => {
    if (timerPresetOpen && timerBoxRef.current) {
      timerBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [timerPresetOpen]);

  const recordToolUse = (toolId: string) => {
    setRecentToolIds((prev) => {
      const next = [toolId, ...prev.filter((id) => id !== toolId)].slice(0, 8);
      saveRecentToolIds(next);
      return next;
    });
  };

  const handleRunTool = (tool: RoomToolItem) => {
    recordToolUse(tool.id);
    void tool.onRun();
  };

  const tools: RoomToolItem[] = [
    // التفاعل والألعاب (Play & Interactive)
    ...(onOpenFarmGame
      ? [
          {
            id: 'farm_wheel',
            label: 'لعبة المزرعة',
            category: 'play' as const,
            icon: <Sprout className="w-6 h-6" />,
            compactIcon: <Sprout className="w-4 h-4" />,
            hue: 128,
            modOnly: false,
            hasPermission: true,
            onRun: () => {
              onClose();
              onOpenFarmGame();
            },
          },
        ]
      : []),
    {
      id: 'dice',
      label: 'النرد',
      category: 'play',
      icon: <Dices className="w-6 h-6" />,
      compactIcon: <Dices className="w-4 h-4" />,
      hue: 280,
      modOnly: false,
      hasPermission: true,
      onRun: async () => {
        onClose();
        await onRollDice();
      },
    },
    {
      id: 'lucky_num',
      label: 'رقم الحظ',
      category: 'play',
      icon: <Hash className="w-6 h-6" />,
      compactIcon: <Hash className="w-4 h-4" />,
      hue: 42,
      modOnly: false,
      hasPermission: true,
      onRun: async () => {
        onClose();
        await onLuckyNumber();
      },
    },
    {
      id: 'challenge',
      label: 'صراحة وتحدي',
      category: 'play',
      icon: <Flame className="w-6 h-6" />,
      compactIcon: <Flame className="w-4 h-4" />,
      hue: 330,
      modOnly: false,
      hasPermission: true,
      onRun: async () => {
        onClose();
        await onChallenge();
      },
    },
    {
      id: 'draw',
      label: 'القرعة',
      category: 'play',
      icon: <Crown className="w-6 h-6" />,
      compactIcon: <Crown className="w-4 h-4" />,
      hue: 10,
      modOnly: false,
      hasPermission: true,
      onRun: async () => {
        onClose();
        await onRandomDraw();
      },
    },
    {
      id: 'lucky_bag',
      label: 'كيس الحظ',
      category: 'play',
      icon: <Gift className="w-6 h-6" />,
      compactIcon: <Gift className="w-4 h-4" />,
      hue: 350,
      modOnly: false,
      hasPermission: true,
      active: claimableBagsCount > 0,
      onRun: () => {
        onClose();
        onOpenLuckyBag();
      },
    },
    {
      id: 'fx',
      label: 'المؤثرات',
      category: 'play',
      icon: <Sparkles className="w-6 h-6" />,
      compactIcon: <Sparkles className="w-4 h-4" />,
      hue: 48,
      modOnly: false,
      hasPermission: true,
      onRun: async () => {
        onClose();
        await onPlayFx();
      },
    },
    {
      id: 'event',
      label: 'حدث',
      category: 'play',
      icon: <Flame className="w-6 h-6" />,
      compactIcon: <Flame className="w-4 h-4" />,
      hue: 315,
      modOnly: false,
      hasPermission: true,
      onRun: () => {
        onClose();
        onOpenEvent();
      },
    },

    // الصوت والعرض (Media & Ambience)
    {
      id: 'music',
      label: 'الموسيقى',
      category: 'media',
      icon: <Music className="w-6 h-6" />,
      compactIcon: <Music className="w-4 h-4" />,
      hue: 165,
      modOnly: false,
      hasPermission: true,
      active: musicPlaying,
      onRun: () => {
        onClose();
        onOpenMusic();
      },
    },
    ...(onOpenAmbience
      ? [
          {
            id: 'ambience',
            label: 'الأجواء',
            category: 'media' as const,
            icon: <SunMedium className="w-6 h-6" />,
            compactIcon: <SunMedium className="w-4 h-4" />,
            hue: 18,
            modOnly: false,
            hasPermission: true,
            onRun: () => {
              onClose();
              onOpenAmbience();
            },
          },
        ]
      : []),
    {
      id: 'video',
      label: videoMode ? 'إدارة الفيديو' : 'الفيديو',
      category: 'media',
      icon: <Film className="w-6 h-6" />,
      compactIcon: <Film className="w-4 h-4" />,
      hue: 270,
      modOnly: true,
      hasPermission: canControlMedia,
      active: videoMode,
      onRun: () => {
        onClose();
        onVideoTool();
      },
    },

    // إدارة الغرفة والأمان (Room Admin & Utilities)
    {
      id: 'timer',
      label: 'مؤقت',
      category: 'admin',
      icon: <Timer className="w-6 h-6" />,
      compactIcon: <Timer className="w-4 h-4" />,
      hue: 30,
      modOnly: true,
      hasPermission: canControlMedia,
      active: timerActive,
      onRun: () => {
        setTimerPresetOpen((v) => !v);
      },
    },
    {
      id: 'poll',
      label: 'تصويت',
      category: 'admin',
      icon: <BarChart2 className="w-6 h-6" />,
      compactIcon: <BarChart2 className="w-4 h-4" />,
      hue: 260,
      modOnly: true,
      hasPermission: canControlMedia,
      onRun: () => {
        onClose();
        onOpenPoll();
      },
    },
    {
      id: 'pk',
      label: 'PK',
      category: 'admin',
      icon: <Swords className="w-6 h-6" />,
      compactIcon: <Swords className="w-4 h-4" />,
      hue: 16,
      modOnly: true,
      hasPermission: canControlMedia,
      onRun: async () => {
        onClose();
        await onStartPk();
      },
    },
    ...(canLockSeats && onToggleLockAllSeats
      ? [
          {
            id: 'lock',
            label: seatsLockedAll ? 'فتح المقاعد' : 'قفل المقاعد',
            category: 'admin' as const,
            icon: <Lock className="w-6 h-6" />,
            compactIcon: <Lock className="w-4 h-4" />,
            hue: 215,
            modOnly: true,
            hasPermission: true,
            active: seatsLockedAll,
            onRun: async () => {
              onClose();
              await onToggleLockAllSeats();
            },
          },
        ]
      : []),
    ...(canClearChat && onClearChat
      ? [
          {
            id: 'trash',
            label: 'مسح الشات',
            category: 'admin' as const,
            icon: <Trash2 className="w-6 h-6" />,
            compactIcon: <Trash2 className="w-4 h-4" />,
            hue: 0,
            modOnly: true,
            hasPermission: true,
            onRun: async () => {
              onClose();
              await onClearChat();
            },
          },
        ]
      : []),
    ...(onResyncRoom
      ? [
          {
            id: 'resync',
            label: resyncingRoom ? 'جاري المزامنة' : 'مزامنة المقاعد',
            category: 'admin' as const,
            icon: <RefreshCw className={`w-6 h-6 ${resyncingRoom ? 'animate-spin' : ''}`} />,
            compactIcon: <RefreshCw className={`w-4 h-4 ${resyncingRoom ? 'animate-spin' : ''}`} />,
            hue: 174,
            modOnly: false,
            hasPermission: true,
            onRun: async () => {
              onClose();
              await onResyncRoom();
            },
          },
        ]
      : []),
    {
      id: 'problem',
      label: 'بلاغ',
      category: 'admin',
      icon: <Flag className="w-6 h-6" />,
      compactIcon: <Flag className="w-4 h-4" />,
      hue: 356,
      modOnly: false,
      hasPermission: true,
      onRun: () => {
        onClose();
        onOpenReport();
      },
    },
  ];

  const playTools = tools.filter((t) => t.category === 'play');
  const mediaTools = tools.filter((t) => t.category === 'media');
  const adminTools = tools.filter((t) => t.category === 'admin');

  const toolMap = new Map(tools.map((t) => [t.id, t]));
  const quickTools: RoomToolItem[] = [];
  const quickCandidateIds = [...recentToolIds, ...DEFAULT_RECENT_TOOL_IDS];
  for (const id of quickCandidateIds) {
    if (quickTools.length >= 4) break;
    const matched = toolMap.get(id);
    if (!matched) continue;
    if (quickTools.some((item) => item.id === matched.id)) continue;
    if (matched.modOnly && !matched.hasPermission) continue;
    quickTools.push(matched);
  }

  const categoryTabs: Array<{ id: RoomToolCategory; label: string; count: number }> = [
    { id: 'all', label: 'الكل', count: tools.length },
    { id: 'play', label: 'التفاعل والأنشطة', count: playTools.length },
    { id: 'media', label: 'الصوت والعرض', count: mediaTools.length },
    { id: 'admin', label: 'الإدارة والأمان', count: adminTools.length },
  ];

  const hasLiveAlerts =
    claimableBagsCount > 0 ||
    (isModerator && handRaisedCount > 0 && Boolean(onOpenRaisedHands));

  const renderToolGrid = (items: RoomToolItem[]) => (
    <div className="grid grid-cols-4 gap-2">
      {items.map((tool) => {
        const isLockedForUser = tool.modOnly && !tool.hasPermission;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => handleRunTool(tool)}
            aria-label={tool.modOnly ? `${tool.label} — أداة للمشرفين` : tool.label}
            className={`relative flex flex-col items-center gap-1.5 py-2 px-1 rounded-2xl transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/70 active:scale-95 ${
              isLockedForUser
                ? 'bg-white/[0.015] opacity-75 hover:opacity-95 hover:bg-white/[0.04]'
                : 'hover:bg-white/[0.05]'
            }`}
          >
            {tool.modOnly && (
              <span
                className={`absolute top-1 left-1 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold leading-none ${
                  isLockedForUser
                    ? 'bg-[#121118]/90 border-[#D4AF37]/30 text-[#F6E3A1]/90'
                    : 'bg-[#D4AF37]/18 border-[#D4AF37]/45 text-[#F6E3A1]'
                }`}
              >
                {isLockedForUser ? <Lock className="w-2.5 h-2.5" /> : <Crown className="w-2.5 h-2.5" />}
                <span>مشرف</span>
              </span>
            )}
            {tool.active && (
              <span className="absolute top-1 right-1 z-10 px-1.5 py-0.5 rounded-md bg-[#35D39A]/20 border border-[#35D39A]/45 text-[9px] font-extrabold text-[#35D39A] leading-none">
                نشط
              </span>
            )}
            <div
              style={{
                background: `linear-gradient(160deg, hsl(${tool.hue} 65% 60%), hsl(${tool.hue} 60% 36%))`,
                boxShadow: `0 6px 16px hsl(${tool.hue} 60% 45% / ${isLockedForUser ? '0.2' : '0.32'})`,
              }}
              className="w-13 h-13 rounded-[16px] text-white flex items-center justify-center"
            >
              {tool.icon}
            </div>
            <span className="text-[11px] font-semibold text-white text-center leading-tight line-clamp-2">
              {tool.label}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="الأدوات"
      subtitle="اختصارات سريعة وأدوات مصنّفة داخل الغرفة"
      maxWidthClass="md:max-w-xl"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-4">
        {/* Top Quick Access Strip (Live Room Alerts + Persisted Frequent Tools) */}
        <div className="bg-[#1A1822]/90 border border-white/[0.08] rounded-2xl p-2.5 space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-black text-[#F6E3A1] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>وصول سريع</span>
            </span>
            <span className="text-[10px] font-semibold text-[#9C98A8]">الأكثر استخداماً بضغطة واحدة</span>
          </div>

          {hasLiveAlerts && (
            <div className="flex flex-wrap gap-2">
              {claimableBagsCount > 0 && (
                <button
                  type="button"
                  disabled={claimingBag}
                  onClick={async () => {
                    if (onClaimNextBag) {
                      onClose();
                      await onClaimNextBag();
                    } else {
                      onClose();
                      onOpenLuckyBag();
                    }
                  }}
                  className="flex-1 min-w-[140px] min-h-[42px] px-3 py-2 rounded-xl bg-gradient-to-l from-[#D4AF37]/25 to-[#F0516B]/20 border border-[#D4AF37]/50 hover:border-[#F6E3A1] flex items-center justify-between gap-2 text-right transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base leading-none shrink-0">🧧</span>
                    <span className="text-xs font-black text-[#F6E3A1] truncate">
                      {claimingBag ? 'جاري فتح كيس الحظ...' : 'استلام كيس الحظ'}
                    </span>
                  </span>
                  <span className="px-1.5 py-0.5 rounded-lg bg-[#D4AF37] text-black text-[10px] font-black tabular-nums shrink-0">
                    {claimableBagsCount}
                  </span>
                </button>
              )}

              {isModerator && handRaisedCount > 0 && onOpenRaisedHands && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRaisedHands();
                  }}
                  className="flex-1 min-w-[140px] min-h-[42px] px-3 py-2 rounded-xl bg-[#35D39A]/15 border border-[#35D39A]/45 hover:border-[#35D39A] flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Mic className="w-4 h-4 text-[#35D39A] shrink-0" />
                    <span className="text-xs font-black text-[#35D39A] truncate">طلبات المايك</span>
                  </span>
                  <span className="px-1.5 py-0.5 rounded-lg bg-[#35D39A] text-black text-[10px] font-black tabular-nums shrink-0">
                    {handRaisedCount}
                  </span>
                </button>
              )}
            </div>
          )}

          {quickTools.length > 0 && (
            <div className="grid grid-cols-4 gap-1.5">
              {quickTools.map((tool) => (
                <button
                  key={`quick_${tool.id}`}
                  type="button"
                  onClick={() => handleRunTool(tool)}
                  className="relative min-h-[42px] px-1.5 py-1.5 rounded-xl bg-[#23202D] hover:bg-[#2B2738] border border-white/[0.08] hover:border-[#D4AF37]/45 flex flex-col items-center justify-center gap-1 text-center transition-all active:scale-95 cursor-pointer"
                >
                  {tool.active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#35D39A]"
                    />
                  )}
                  <span
                    style={{
                      background: `linear-gradient(160deg, hsl(${tool.hue} 65% 58%), hsl(${tool.hue} 60% 38%))`,
                    }}
                    className="w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0"
                  >
                    {tool.compactIcon}
                  </span>
                  <span className="text-[10px] font-bold text-[#F2F2F7] leading-tight truncate max-w-full">
                    {tool.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category Segmented Tabs */}
        <div
          role="tablist"
          aria-label="أقسام الأدوات"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {categoryTabs.map((tab) => {
            const isSelected = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isSelected}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#D4AF37]/18 border-[#D4AF37]/60 text-[#F6E3A1]'
                    : 'bg-[#1D1B25] border-white/[0.08] text-[#9C98A8] hover:text-white hover:border-white/20'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                    isSelected ? 'bg-[#D4AF37]/25 text-[#F6E3A1]' : 'bg-white/[0.06] text-[#9C98A8]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Inline Timer Duration Selector (shown right below tabs so it never hides off-screen) */}
        {timerPresetOpen && (
          <div
            ref={timerBoxRef}
            className="bg-[#201E28] border border-[#38BDF8]/40 rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#38BDF8]">اختر مدة المؤقت المتزامن للغرفة:</p>
              <button
                type="button"
                onClick={() => setTimerPresetOpen(false)}
                aria-label="إغلاق خيارات المؤقت"
                className="p-1 rounded-lg text-[#9C98A8] hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { sec: 60, label: '1 دقيقة' },
                { sec: 180, label: '3 دقائق' },
                { sec: 300, label: '5 دقائق' },
              ].map((t) => (
                <button
                  key={t.sec}
                  type="button"
                  onClick={async () => {
                    setTimerPresetOpen(false);
                    onClose();
                    await onStartTimer(t.sec);
                  }}
                  className="min-h-[40px] rounded-xl bg-[#15141B] border border-white/10 hover:border-[#38BDF8] text-xs font-black text-white cursor-pointer"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Categorized Sections */}
        {(activeCategory === 'all' || activeCategory === 'play') && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-[#D4D2DF]">التفاعل والأنشطة الحية</h4>
              <span className="text-[10px] font-bold text-[#35D39A]">متاحة للجميع</span>
            </div>
            {renderToolGrid(playTools)}
          </section>
        )}

        {(activeCategory === 'all' || activeCategory === 'media') && (
          <section
            className={`space-y-2 ${activeCategory === 'all' ? 'pt-2.5 border-t border-white/[0.08]' : ''}`}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-[#D4D2DF]">الصوت والعرض البصري</h4>
              <span className="text-[10px] font-semibold text-[#9C98A8]">موسيقى · أجواء · فيديو</span>
            </div>
            {renderToolGrid(mediaTools)}
          </section>
        )}

        {(activeCategory === 'all' || activeCategory === 'admin') && (
          <section
            className={`space-y-2 ${activeCategory === 'all' ? 'pt-2.5 border-t border-white/[0.08]' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-black text-[#D4D2DF]">أدوات الغرفة والإدارة</h4>
              <span className="text-[10px] font-bold text-[#F6E3A1] inline-flex items-center gap-1">
                <Crown className="w-3 h-3 text-[#D4AF37]" />
                <span>المشرفون مميّزون بشارة</span>
              </span>
            </div>
            {renderToolGrid(adminTools)}
          </section>
        )}

        {(onOpenSettings || onLeaveRoom) && (
          <div className="pt-2 border-t border-white/[0.08] grid grid-cols-2 gap-2.5">
            {isModerator && onOpenSettings && (
              <SecondaryButton
                variant="neutral"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
              >
                <Settings className="w-4 h-4 text-[#D4AF37]" />
                <span>إعدادات الغرفة</span>
              </SecondaryButton>
            )}
            {onLeaveRoom && (
              <SecondaryButton
                variant="danger"
                className={!isModerator || !onOpenSettings ? 'col-span-2' : ''}
                onClick={() => {
                  onClose();
                  onLeaveRoom();
                }}
              >
                <LogOut className="w-4 h-4" />
                <span>مغادرة الغرفة</span>
              </SecondaryButton>
            )}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
};

export const RoomMusicModal: React.FC<{
  open: boolean;
  onClose: () => void;
  tracks: RoomTrack[];
  addingTracks: boolean;
  currentTrack: RoomTrack | null;
  musicPlaying: boolean;
  musicProgress: number;
  musicVolume: number;
  musicShuffle: boolean;
  musicRepeat: boolean;
  musicQuery: string;
  onChangeQuery: (q: string) => void;
  onAddFiles: (files: FileList) => Promise<void>;
  onDeleteTrack: (trackId: string) => Promise<void>;
  onSelectTrack: (track: RoomTrack) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onChangeProgress: (val: number) => void;
  onChangeVolume: (val: number) => void;
  broadcastState?: {
    canBroadcast: boolean;
    lkStatus: string;
    mediaBroadcastActive: boolean;
  };
  syncedState?: {
    active: boolean;
    title: string;
    djName: string;
    positionSec: number;
    volume: number;
  };
}> = ({
  open,
  onClose,
  tracks,
  addingTracks,
  currentTrack,
  musicPlaying,
  musicProgress,
  musicVolume,
  musicShuffle,
  musicRepeat,
  musicQuery,
  onChangeQuery,
  onAddFiles,
  onDeleteTrack,
  onSelectTrack,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleShuffle,
  onToggleRepeat,
  onChangeProgress,
  onChangeVolume,
  broadcastState,
  syncedState,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const term = musicQuery.trim().toLowerCase();
  const filteredTracks = term
    ? tracks.filter(
        (t) => t.title.toLowerCase().includes(term) || t.artist.toLowerCase().includes(term)
      )
    : tracks;

  const hasDuration = Boolean(currentTrack && currentTrack.durationSec > 0);

  return (
    <BottomSheetModal open={open} onClose={onClose} title="الموسيقى" maxWidthClass="md:max-w-xl">
      <div className="space-y-4">
        {broadcastState && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-[11.5px] font-bold flex items-center gap-2.5 border ${
              broadcastState.mediaBroadcastActive
                ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/30 text-[#5EEAD4]'
                : broadcastState.canBroadcast && broadcastState.lkStatus === 'connected'
                  ? 'bg-white/[0.03] border-white/[0.08] text-[#D4D4DC]'
                  : !broadcastState.canBroadcast
                    ? 'bg-[#F5B82E]/10 border-[#F5B82E]/30 text-[#F6E3A1]'
                    : 'bg-white/[0.03] border-white/[0.08] text-[#9A9AA6]'
            }`}
          >
            <Radio
              className={`w-4 h-4 shrink-0 ${
                broadcastState.mediaBroadcastActive
                  ? 'text-[#2DD4BF]'
                  : !broadcastState.canBroadcast
                    ? 'text-[#F5B82E]'
                    : 'text-[#35D39A]'
              }`}
            />
            <span className="truncate leading-snug">
              {broadcastState.mediaBroadcastActive
                ? 'بث مباشر متزامن — الجميع على نفس الثانية ونفس مستوى الصوت'
                : !broadcastState.canBroadcast
                  ? 'اجلس على مقعد (أو كن مشرفاً) لبث الأغاني لجميع الغرفة'
                  : broadcastState.lkStatus === 'connected'
                    ? 'جاهز للبث المتزامن — التوقيت ومستوى الصوت يتزامنان تلقائياً'
                    : broadcastState.lkStatus === 'unconfigured'
                      ? 'خادم البث الصوتي غير مفعّل — التشغيل محلي لك فقط'
                      : 'جاري الاتصال بخادم الصوت للبث الجماعي...'}
            </span>
          </div>
        )}

        {syncedState?.active && !musicPlaying && (
          <div className="rounded-xl px-3.5 py-2.5 bg-[#11191E] border border-[#2DD4BF]/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#2DD4BF]/15 text-[#5EEAD4] flex items-center justify-center shrink-0">
                <Music className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white truncate">
                  يعزف الآن: {syncedState.title || 'مقطع موسيقي'}
                </p>
                <p className="text-[11px] font-medium text-[#5EEAD4]/90 truncate">
                  {syncedState.djName ? `بواسطة ${syncedState.djName} · ` : ''}
                  مزامنة الغرفة
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 text-[11px] font-bold text-[#F6E3A1] tabular-nums">
              <span className="font-mono">{fmtSec(syncedState.positionSec)}</span>
              <span className="text-white/25">·</span>
              <span className="inline-flex items-center gap-1">
                {syncedState.volume <= 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#9A9AA6]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                )}
                <span>{syncedState.volume}%</span>
              </span>
            </div>
          </div>
        )}

        {/* Unified Obsidian Player Deck */}
        <div className="rounded-2xl bg-[radial-gradient(ellipse_at_top_right,rgba(45,212,191,0.12),transparent_62%),linear-gradient(180deg,#181822_0%,#111118_100%)] border border-white/[0.09] shadow-[0_14px_34px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-12 h-12 rounded-xl lux-teal-gradient text-black flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(45,212,191,0.28)]">
                {musicPlaying ? (
                  <span className="inline-flex items-end gap-[3px] h-4" aria-hidden="true">
                    <span className="w-[3px] h-2 bg-black rounded-full animate-pulse" />
                    <span className="w-[3px] h-4 bg-black rounded-full animate-pulse [animation-delay:140ms]" />
                    <span className="w-[3px] h-2.5 bg-black rounded-full animate-pulse [animation-delay:280ms]" />
                  </span>
                ) : (
                  <Music className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-extrabold text-[14.5px] text-white truncate">
                  {currentTrack ? currentTrack.title : 'لا يوجد مقطع قيد التشغيل'}
                </p>
                <p className="text-xs text-[#9A9AA6] truncate mt-0.5">
                  {currentTrack ? currentTrack.artist : 'أضف ملفات صوتية من جهازك للتشغيل'}
                </p>
              </div>
            </div>
            {currentTrack && (
              <span className="text-xs font-bold font-mono text-[#5EEAD4] tabular-nums shrink-0">
                {fmtSec(musicProgress)}
                {hasDuration ? (
                  <span className="text-white/45"> / {fmtSec(currentTrack.durationSec)}</span>
                ) : null}
              </span>
            )}
          </div>

          {hasDuration && currentTrack && (
            <input
              type="range"
              min={0}
              max={currentTrack.durationSec}
              value={Math.min(musicProgress, currentTrack.durationSec)}
              onChange={(e) => onChangeProgress(Number(e.target.value))}
              aria-label="تقدم المقطع الصوتي"
              className="w-full h-1.5 accent-[#2DD4BF] cursor-pointer"
            />
          )}

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="تشغيل عشوائي"
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                musicShuffle ? 'bg-[#2DD4BF]/15 text-[#2DD4BF]' : 'text-[#7C7C88] hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={onPrev}
                aria-label="المقطع السابق"
                className="min-w-[42px] min-h-[42px] rounded-xl hover:bg-white/[0.06] flex items-center justify-center text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <SkipForward className="w-5 h-5" />
              </button>
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={onTogglePlay}
                aria-label={musicPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="w-12 h-12 rounded-full lux-teal-gradient text-black flex items-center justify-center shadow-[0_8px_22px_rgba(45,212,191,0.38)] active:scale-95 transition-transform cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {musicPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </button>
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={onNext}
                aria-label="المقطع التالي"
                className="min-w-[42px] min-h-[42px] rounded-xl hover:bg-white/[0.06] flex items-center justify-center text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <SkipBack className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleRepeat}
              aria-label="تكرار المقطع"
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                musicRepeat ? 'bg-[#2DD4BF]/15 text-[#2DD4BF]' : 'text-[#7C7C88] hover:text-white'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-2.5 border-t border-white/[0.07] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#9A9AA6]">
              <span>
                {broadcastState?.canBroadcast
                  ? 'مستوى الصوت المتزامن للغرفة'
                  : 'مستوى الصوت في الغرفة'}
              </span>
              <span className="tabular-nums font-mono text-[#F6E3A1]">{musicVolume}%</span>
            </div>
            <div className="flex items-center gap-2.5">
              {musicVolume <= 0 ? (
                <VolumeX className="w-4 h-4 text-[#9A9AA6] shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#F5B82E] shrink-0" />
              )}
              <input
                type="range"
                min={0}
                max={100}
                value={musicVolume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="مستوى صوت الموسيقى"
                className="flex-1 h-1.5 accent-[#F5B82E] cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Upload audio from device */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.opus"
            multiple
            onChange={(e) => {
              const files = e.target.files;
              if (files && files.length > 0) {
                void onAddFiles(files);
              }
              e.target.value = '';
            }}
            className="sr-only"
          />
          <button
            type="button"
            disabled={addingTracks}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[46px] rounded-xl bg-[#2DD4BF]/12 hover:bg-[#2DD4BF]/20 border border-[#2DD4BF]/35 text-[#5EEAD4] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            <span>{addingTracks ? 'جاري إضافة المقاطع...' : 'إضافة موسيقى من الجهاز'}</span>
          </button>
        </div>

        {tracks.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={musicQuery}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder="ابحث في مقاطعك المضافة..."
              className="w-full min-h-[42px] bg-[#14141B] border border-white/[0.09] focus:border-[#2DD4BF]/70 rounded-xl pr-10 pl-4 text-sm text-white placeholder:text-[#7C7C88] outline-none transition-colors"
            />
          </div>
        )}

        {tracks.length === 0 ? (
          <div className="bg-[#14141B] border border-white/[0.07] rounded-2xl py-8 px-4 text-center space-y-2">
            <Music className="w-8 h-8 text-[#2DD4BF]/70 mx-auto" />
            <p className="text-sm font-bold text-white">لا توجد مقاطع صوتية مضافة بعد</p>
            <p className="text-xs text-[#8E8E9B]">
              اضغط على «إضافة موسيقى من الجهاز» لاختيار ملفات الصوت من جهازك.
            </p>
          </div>
        ) : filteredTracks.length === 0 ? (
          <p className="text-center text-xs text-[#8E8E9B] py-6">
            لا توجد مقاطع مطابقة للبحث.
          </p>
        ) : (
          <div className="rounded-2xl bg-[#121219] border border-white/[0.07] divide-y divide-white/[0.05] max-h-60 overflow-y-auto">
            {filteredTracks.map((trk) => {
              const isCurrent = currentTrack?.id === trk.id;
              return (
                <div
                  key={trk.id}
                  className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                    isCurrent ? 'bg-[#2DD4BF]/[0.07]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(trk)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer py-0.5"
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isCurrent ? 'lux-teal-gradient text-black' : 'bg-white/[0.05] text-[#9A9AA6]'
                      }`}
                    >
                      {isCurrent && musicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[13.5px] font-bold truncate ${
                          isCurrent ? 'text-[#5EEAD4]' : 'text-white'
                        }`}
                      >
                        {trk.title}
                      </p>
                      <p className="text-[11px] text-[#8E8E9B] truncate">{trk.artist}</p>
                    </div>
                    {trk.durationSec > 0 && (
                      <span className="text-xs font-medium font-mono text-[#9A9AA6] tabular-nums shrink-0">
                        {fmtSec(trk.durationSec)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDeleteTrack(trk.id)}
                    aria-label={`حذف ${trk.title}`}
                    className="w-9 h-9 rounded-lg hover:bg-[#E5484D]/15 text-[#7C7C88] hover:text-[#FB7185] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
};

export const RoomLuckyBagModal: React.FC<{
  open: boolean;
  onClose: () => void;
  wallet: WalletData | null;
  busy: boolean;
  onCreateBag: (coins: number, shares: number) => Promise<void>;
}> = ({ open, onClose, wallet, busy, onCreateBag }) => {
  const [coins, setCoins] = useState(250);
  const [shares, setShares] = useState(5);

  return (
    <BottomSheetModal open={open} onClose={onClose} title="إطلاق كيس حظ للغرفة">
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-[#1C1C23] border border-[#F5B82E]/25 rounded-2xl px-4 py-3 text-xs">
          <span className="text-[#9A9AA6]">رصيد محفظتك المتاح</span>
          <span className="font-black text-[#F5B82E] tabular-nums">
            {formatNum(wallet?.balance || 0)} عملة
          </span>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[#9A9AA6]">اختر قيمة كيس الحظ</p>
          <div className="grid grid-cols-4 gap-2">
            {[100, 250, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setCoins(v)}
                className={`min-h-[42px] rounded-xl text-xs font-black border tabular-nums cursor-pointer ${
                  coins === v
                    ? 'lux-gold-gradient text-black border-transparent'
                    : 'bg-[#1C1C23] text-white border-white/10'
                }`}
              >
                {formatNum(v)}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[#9A9AA6]">عدد الفائزين (الحصص)</p>
          <div className="grid grid-cols-3 gap-2">
            {[2, 5, 10].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setShares(s)}
                className={`min-h-[42px] rounded-xl text-xs font-black border tabular-nums cursor-pointer ${
                  shares === s
                    ? 'lux-teal-gradient text-black border-transparent'
                    : 'bg-[#1C1C23] text-white border-white/10'
                }`}
              >
                {s} فائزين
              </button>
            ))}
          </div>
        </div>

        <GoldButton
          size="lg"
          disabled={busy || (wallet?.balance || 0) < coins}
          onClick={() => void onCreateBag(coins, shares)}
          className="w-full"
        >
          {busy ? 'جاري الإطلاق...' : `إطلاق كيس الحظ (${formatNum(coins)} عملة)`}
        </GoldButton>
      </div>
    </BottomSheetModal>
  );
};

interface YouTubeBrowseItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
}

const YOUTUBE_BROWSE_CHIPS: Array<{ label: string; query: string }> = [
  { label: 'الرائج الآن', query: 'ترند السعودية أغاني وشيلات' },
  { label: 'شيلات', query: 'شيلات حماسية جديدة' },
  { label: 'أغاني خليجية', query: 'أغاني خليجية طرب' },
  { label: 'عود وجلسات', query: 'جلسات عود وطرب' },
  { label: 'قرآن كريم', query: 'تلاوة قرآن كريم هادئة' },
  { label: 'مباريات', query: 'أهداف مباريات اليوم' },
  { label: 'كوميديا', query: 'مقاطع مضحكة عربية' },
  { label: 'موسيقى هادئة', query: 'موسيقى استرخاء هادئة' },
];

export const RoomVideoSetupModals: React.FC<{
  videoConfirmOpen: boolean;
  onCloseConfirm: () => void;
  onConfirmEnable: () => Promise<void>;
  videoRemovedAlertOpen: boolean;
  onCloseRemovedAlert: () => void;
  addVideoOpen: boolean;
  onCloseAddVideo: () => void;
  onSelectVideo: (video: RoomVideoItem) => Promise<void>;
  videoMode?: boolean;
  closingVideo?: boolean;
  onCloseVideoMode?: () => Promise<void>;
}> = ({
  videoConfirmOpen,
  onCloseConfirm,
  onConfirmEnable,
  videoRemovedAlertOpen,
  onCloseRemovedAlert,
  addVideoOpen,
  onCloseAddVideo,
  onSelectVideo,
  videoMode = false,
  closingVideo = false,
  onCloseVideoMode,
}) => {
  const [videoTab, setVideoTab] = useState<'youtube' | 'link' | 'presets'>('youtube');
  const [customVideoUrl, setCustomVideoUrl] = useState('');
  const [ytQuery, setYtQuery] = useState('');
  const [ytActiveChip, setYtActiveChip] = useState(YOUTUBE_BROWSE_CHIPS[0].query);
  const [ytResults, setYtResults] = useState<YouTubeBrowseItem[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const ytReqIdRef = useRef(0);
  const { showToast } = useToast();

  const runYouTubeSearch = async (searchTerm: string) => {
    const reqId = ++ytReqIdRef.current;
    setYtLoading(true);
    setYtError(null);
    try {
      const user = auth.currentUser;
      let token = user ? await user.getIdToken(false) : null;
      if (!token) {
        if (reqId === ytReqIdRef.current) {
          setYtError('يلزم تسجيل الدخول للبحث في يوتيوب.');
        }
        return;
      }

      const fetchWith = async (bearer: string) =>
        fetch(`/api/youtube-search?q=${encodeURIComponent(searchTerm)}`, {
          headers: { Authorization: `Bearer ${bearer}` },
        });

      let resp = await fetchWith(token);
      if (resp.status === 401 && user) {
        token = await user.getIdToken(true);
        resp = await fetchWith(token);
      }

      const data = (await resp.json().catch(() => ({}))) as {
        items?: YouTubeBrowseItem[];
        error?: string;
      };
      if (reqId !== ytReqIdRef.current) return;

      if (!resp.ok) {
        setYtError(data.error || 'تعذر تحميل نتائج يوتيوب حالياً.');
        return;
      }
      setYtResults(Array.isArray(data.items) ? data.items : []);
    } catch {
      if (reqId === ytReqIdRef.current) {
        setYtError('تعذر الاتصال بخدمة البحث عن يوتيوب.');
      }
    } finally {
      if (reqId === ytReqIdRef.current) {
        setYtLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!addVideoOpen) return;
    if (videoTab === 'youtube' && ytResults.length === 0 && !ytLoading) {
      void runYouTubeSearch(ytActiveChip);
    }
  }, [addVideoOpen, videoTab]);

  return (
    <>
      <ConfirmDialogModal
        open={videoConfirmOpen}
        onClose={onCloseConfirm}
        title="تشغيل الفيديو؟"
        message="بعد تشغيل وضع الفيديو، سيتم إخلاء مقاعد المايك مؤقتاً لإظهار الشاشة الجماعية. هل أنت متأكد من التشغيل؟"
        confirmLabel="تشغيل الفيديو"
        cancelLabel="إلغاء"
        tone="teal"
        onConfirm={onConfirmEnable}
      />

      <BottomSheetModal
        open={videoRemovedAlertOpen}
        onClose={onCloseRemovedAlert}
        title="غير مسموح"
        maxWidthClass="md:max-w-md"
        footer={
          <SecondaryButton variant="teal" className="w-full" onClick={onCloseRemovedAlert}>
            حسناً
          </SecondaryButton>
        }
      >
        <p className="text-sm text-[#E4E4EA] leading-relaxed">
          الفيديو يحتاج المنصة، لذلك تمت إزالتك من المايك. يمكنك أخذ مقعد مرة أخرى بعد إيقاف الفيديو.
        </p>
      </BottomSheetModal>

      <BottomSheetModal
        open={addVideoOpen}
        onClose={onCloseAddVideo}
        title="فتح يوتيوب والفيديو"
        subtitle="تصفح وابحث في يوتيوب مباشرة أو ألصق رابطاً"
        maxWidthClass="md:max-w-xl"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={onCloseAddVideo}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-3.5">
          {videoMode && onCloseVideoMode && (
            <div className="rounded-xl bg-[#E5484D]/12 border border-[#E5484D]/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">وضع الفيديو الجماعي مفعل الآن</p>
                <p className="text-[11px] text-[#FCA5A5]">يمكنك إيقافه والعودة لمقاعد المايك في أي وقت</p>
              </div>
              <button
                type="button"
                disabled={closingVideo}
                onClick={() => void onCloseVideoMode()}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#E5484D] hover:bg-[#F0516B] text-white text-xs font-black inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Power className="w-3.5 h-3.5" />
                <span>{closingVideo ? 'جاري الإغلاق...' : 'إغلاق الفيديو'}</span>
              </button>
            </div>
          )}

          {/* Sleek Segmented Switch */}
          <div className="grid grid-cols-3 gap-1 bg-white/[0.04] border border-white/[0.08] rounded-xl p-1">
            {(
              [
                { id: 'youtube', label: 'تصفح يوتيوب', icon: <Youtube className="w-3.5 h-3.5 text-[#FF4E45]" /> },
                { id: 'link', label: 'رابط مباشر', icon: <Link2 className="w-3.5 h-3.5 text-[#2DD4BF]" /> },
                { id: 'presets', label: 'قائمة الغرفة', icon: <Film className="w-3.5 h-3.5 text-[#F6E3A1]" /> },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVideoTab(tab.id)}
                className={`min-h-[38px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  videoTab === tab.id
                    ? 'bg-[#1D1C26] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                    : 'text-[#8E8E9B] hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {videoTab === 'youtube' && (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const term = ytQuery.trim() || ytActiveChip;
                  void runYouTubeSearch(term);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={ytQuery}
                    onChange={(e) => setYtQuery(e.target.value)}
                    placeholder="ابحث في يوتيوب بدون رابط... أغاني، شيلات، بودكاست"
                    className="w-full min-h-[42px] bg-[#14141B] border border-white/[0.1] focus:border-[#FF4E45]/75 rounded-xl pr-10 pl-9 text-xs text-white placeholder:text-[#7C7C88] outline-none transition-colors"
                  />
                  {ytQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setYtQuery('');
                        void runYouTubeSearch(ytActiveChip);
                      }}
                      aria-label="مسح البحث"
                      className="w-7 h-7 rounded-lg flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 text-[#7C7C88] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={ytLoading}
                  className="min-h-[42px] px-4 rounded-xl bg-[#FF4E45] hover:bg-[#ff5f57] active:scale-95 text-white font-black text-xs shrink-0 shadow-[0_6px_16px_rgba(255,78,69,0.28)] transition-all cursor-pointer disabled:opacity-50"
                >
                  {ytLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'بحث'}
                </button>
              </form>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {YOUTUBE_BROWSE_CHIPS.map((chip) => {
                  const active = !ytQuery.trim() && ytActiveChip === chip.query;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setYtQuery('');
                        setYtActiveChip(chip.query);
                        void runYouTubeSearch(chip.query);
                      }}
                      className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold shrink-0 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FF4E45] text-white shadow-[0_4px_12px_rgba(255,78,69,0.28)]'
                          : 'bg-white/[0.04] border border-white/[0.08] text-[#B6B6C4] hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {ytLoading ? (
                <div className="rounded-2xl bg-[#121219] border border-white/[0.07] divide-y divide-white/[0.05] overflow-hidden">
                  {[0, 1, 2, 3].map((row) => (
                    <div key={row} className="p-2.5 flex items-center gap-3 animate-pulse">
                      <div className="w-28 sm:w-32 aspect-video rounded-lg bg-white/[0.07] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 bg-white/[0.08] rounded w-4/5" />
                        <div className="h-2.5 bg-white/[0.05] rounded w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : ytError ? (
                <div className="bg-[#14141B] border border-[#F0516B]/30 rounded-2xl p-6 text-center space-y-3">
                  <p className="text-xs font-bold text-[#FFA3B1]">{ytError}</p>
                  <button
                    type="button"
                    onClick={() => void runYouTubeSearch(ytQuery.trim() || ytActiveChip)}
                    className="min-h-[36px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              ) : ytResults.length === 0 ? (
                <div className="bg-[#14141B] border border-white/[0.07] rounded-2xl py-8 px-4 text-center space-y-1.5">
                  <Youtube className="w-8 h-8 text-[#FF4E45]/75 mx-auto" />
                  <p className="text-xs font-bold text-white">لم يتم العثور على مقاطع مطابقة</p>
                  <p className="text-[11px] text-[#8E8E9B]">جرّب البحث بكلمة أخرى أو اختر من الأقسام أعلاه.</p>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#121219] border border-white/[0.07] divide-y divide-white/[0.06] max-h-[350px] overflow-y-auto">
                  {ytResults.map((item) => (
                    <button
                      key={item.videoId}
                      type="button"
                      onClick={async () => {
                        await onSelectVideo({
                          id: `yt_${item.videoId}`,
                          title: item.title,
                          source: `https://www.youtube.com/embed/${item.videoId}`,
                          kind: 'youtube',
                          duration: item.duration || 'مباشر',
                        });
                        onCloseAddVideo();
                      }}
                      className="group w-full p-2.5 flex items-center gap-3 text-right hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <div className="relative w-28 sm:w-32 aspect-video rounded-lg overflow-hidden bg-black shrink-0 ring-1 ring-white/[0.08]">
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
                        />
                        {item.duration && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/85 text-[10px] font-bold font-mono text-white tabular-nums">
                            {item.duration}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[12.5px] font-bold text-white group-hover:text-[#FDE68A] transition-colors line-clamp-2 leading-snug">
                          {item.title}
                        </p>
                        <p className="text-[11px] font-medium text-[#8E8E9B] truncate">
                          {item.channel}
                          {item.views ? ` · ${item.views}` : ''}
                        </p>
                      </div>
                      <span className="w-9 h-9 rounded-full bg-white/[0.05] group-hover:bg-[#FF4E45] text-[#FF6B63] group-hover:text-white flex items-center justify-center shrink-0 transition-all">
                        <Play className="w-4 h-4" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {videoTab === 'link' && (
            <div className="rounded-2xl bg-[#121219] border border-white/[0.07] p-4 space-y-3">
              <p className="text-xs font-bold text-[#B6B6C4]">إضافة مقطع عبر رابط (MP4 أو YouTube)</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const parsed = parseVideoLink(customVideoUrl);
                  if (!parsed) {
                    showToast('أدخل رابط فيديو أو يوتيوب صالحاً (https://...)', 'error');
                    return;
                  }
                  await onSelectVideo({
                    id: `custom_${Date.now()}`,
                    title: 'مقطع مخصص للغرفة',
                    source: parsed.source,
                    kind: parsed.kind,
                    duration: 'مباشر',
                  });
                  setCustomVideoUrl('');
                  onCloseAddVideo();
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={customVideoUrl}
                    onChange={(e) => setCustomVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/... أو رابط mp4"
                    className="w-full min-h-[42px] bg-[#181822] border border-white/[0.1] focus:border-[#2DD4BF]/70 rounded-xl pr-10 pl-3 text-xs text-white placeholder:text-[#7C7C88] outline-none transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl lux-teal-gradient text-black font-black text-xs shrink-0 active:scale-95 transition-transform cursor-pointer"
                >
                  تشغيل
                </button>
              </form>
            </div>
          )}

          {videoTab === 'presets' && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#9A9AA6] px-1">مقاطع الغرفة الجاهزة</p>
              <div className="rounded-2xl bg-[#121219] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                {ROOM_VIDEO_CLIPS.map((clip) => (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={async () => {
                      await onSelectVideo(clip);
                      onCloseAddVideo();
                    }}
                    className="group w-full p-3 flex items-center justify-between gap-3 text-right hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-lg bg-[#2DD4BF]/12 text-[#5EEAD4] group-hover:bg-[#2DD4BF] group-hover:text-black flex items-center justify-center shrink-0 transition-colors">
                        <Play className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-white truncate">{clip.title}</p>
                        <p className="text-[11px] font-mono text-[#8E8E9B] tabular-nums">{clip.duration}</p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#5EEAD4] shrink-0">عرض</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </BottomSheetModal>
    </>
  );
};

export const RoomInfoModal: React.FC<{
  open: boolean;
  onClose: () => void;
  room: VoiceRoom;
  roomShortId: string;
  members: RoomMember[];
  isOwner: boolean;
  isModerator: boolean;
  onViewAllMembers: () => void;
  onSelectMember: (member: RoomMember) => void;
  onOpenSettings: () => void;
  onOpenEditAppearance?: () => void;
  onOpenReport: () => void;
  onInvite: () => void;
}> = ({
  open,
  onClose,
  room,
  roomShortId,
  members,
  isOwner,
  isModerator,
  onViewAllMembers,
  onSelectMember,
  onOpenSettings,
  onOpenEditAppearance,
  onOpenReport,
  onInvite,
}) => {
  const { showToast } = useToast();
  const [logoFailed, setLogoFailed] = React.useState(false);
  const [coverFailed, setCoverFailed] = React.useState(false);
  const [failedMemberIds, setFailedMemberIds] = React.useState<Record<string, boolean>>({});

  const logoSrc = room.logoUrl || room.coverUrl || '';

  React.useEffect(() => {
    setLogoFailed(false);
  }, [logoSrc, open]);

  React.useEffect(() => {
    setCoverFailed(false);
  }, [room.coverUrl, open]);

  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    setFailedMemberIds({});
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  const roleRank = (m: RoomMember): number => {
    if (m.userId === room.ownerId || m.role === 'host') return 0;
    if (m.role === 'moderator') return 1;
    if (m.role === 'speaker') return 2;
    return 3;
  };

  const orderedMembers = [...members].sort((a, b) => roleRank(a) - roleRank(b));
  const activeSeatTotal = room.seatCount || 16;
  const seatRuleLabel =
    (room.lockedSeats?.length || 0) >= activeSeatTotal
      ? 'المشرفون فقط'
      : room.seatPermission === 'members'
        ? 'الأعضاء فقط'
        : 'الجميع';
  const chatRuleLabel =
    room.chatPermission === 'moderators'
      ? 'المشرفون فقط'
      : room.chatPermission === 'members'
        ? 'الأعضاء فقط'
        : 'الجميع';

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(roomShortId);
      showToast(`تم نسخ معرف الغرفة ID ${roomShortId}`, 'success');
    } catch {
      showToast(`ID ${roomShortId}`, 'gold');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="معلومات الغرفة"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4"
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px] animate-[fadeIn_0.18s_ease-out]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full md:max-w-lg max-h-[84dvh] flex flex-col bg-[#16151C] border-t md:border border-white/[0.08] rounded-t-[26px] md:rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden animate-[sheetSlideUp_0.22s_cubic-bezier(0.16,1,0.3,1)] md:animate-[modalScaleIn_0.2s_cubic-bezier(0.16,1,0.3,1)]">
        {/* Drag Handle + Centered Title matching reference */}
        <div className="shrink-0 pt-2.5 pb-2.5 px-4">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
          <h3 className="text-lg font-extrabold text-white text-center">معلومات الغرفة</h3>
        </div>

        {/* Scrollable Cards Stack */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-3 space-y-2.5">
          {/* 1. Room Cover Banner, Logo & Copyable ID Card */}
          <div className="relative bg-[#22212B] rounded-2xl overflow-hidden">
            {room.coverUrl && !coverFailed && (
              <>
                <img
                  src={room.coverUrl}
                  alt={room.title}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverFailed(true)}
                  className="w-full h-24 object-cover"
                />
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-t from-[#22212B] via-black/35 to-transparent" />
              </>
            )}
            <div className={`relative z-10 p-3.5 flex items-center gap-3.5 ${room.coverUrl && !coverFailed ? '-mt-7' : ''}`}>
              {isOwner ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onOpenEditAppearance) onOpenEditAppearance();
                    else onOpenSettings();
                  }}
                  aria-label="تغيير شعار وغلاف الغرفة"
                  className="relative w-[68px] h-[68px] rounded-2xl overflow-hidden shrink-0 bg-[#2C2B38] border border-white/15 shadow-lg group cursor-pointer"
                >
                  <img
                    src={logoFailed ? partyImg : logoSrc || partyImg}
                    alt={room.title}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="w-full h-full object-cover group-hover:brightness-90 transition-all"
                  />
                  <span className="absolute bottom-1 left-1 w-6 h-6 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white">
                    <Camera className="w-3.5 h-3.5" />
                  </span>
                </button>
              ) : (
                <img
                  src={logoFailed ? partyImg : logoSrc || partyImg}
                  alt={room.title}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-[68px] h-[68px] rounded-2xl object-cover shrink-0 bg-[#2C2B38] border border-white/10"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2 text-right">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h4 className="text-base font-extrabold text-white truncate">{room.title}</h4>
                    {room.isPrivate && <Lock className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />}
                  </div>
                  {isOwner && onOpenEditAppearance && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEditAppearance();
                      }}
                      aria-label="تعديل العنوان والشعار والغلاف"
                      className="min-h-[32px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#2DD4BF] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>تعديل</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2E2D3D] hover:bg-[#38364A] text-[#818CF8] text-xs font-extrabold tabular-nums transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>ID {roomShortId}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Members Card ("الأعضاء" + "عرض الكل") */}
          <div className="bg-[#22212B] rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-white tabular-nums">
                الأعضاء ({members.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewAllMembers();
                }}
                className="text-xs font-bold text-[#2DD4BF] hover:text-[#5EEAD4] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>عرض الكل</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {orderedMembers.length === 0 ? (
              <p className="text-xs text-[#7C7C88] py-2 text-center">لا يوجد أعضاء متواجدون حالياً</p>
            ) : (
              <div className="flex items-start gap-3 overflow-x-auto pb-0.5">
                {orderedMembers.slice(0, 10).map((m) => {
                  const isHostMember = m.userId === room.ownerId || m.role === 'host';
                  const isSuperMember = !isHostMember && m.role === 'moderator';
                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectMember(m);
                      }}
                      className="flex flex-col items-center gap-1.5 w-[56px] shrink-0 cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-full overflow-hidden bg-[#2E2D3C] border border-white/10 group-hover:border-white/30 flex items-center justify-center transition-colors">
                        {m.avatarUrl && !failedMemberIds[m.userId] ? (
                          <img
                            src={m.avatarUrl}
                            alt={m.displayName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedMemberIds((prev) => ({ ...prev, [m.userId]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-extrabold text-[#F5B82E]">
                            {m.displayName.charAt(0)}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-[#D4D4DC] truncate max-w-full text-center">
                        {m.displayName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
                          isHostMember
                            ? 'bg-[#3A3216] text-[#F5B82E]'
                            : isSuperMember
                              ? 'bg-[#143734] text-[#2DD4BF]'
                              : 'bg-white/[0.06] text-[#9A9AA6]'
                        }`}
                      >
                        {isHostMember
                          ? 'المالك'
                          : isSuperMember
                            ? 'سوبر'
                            : m.seatNumber !== null
                              ? 'مايك'
                              : 'عضو'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Room Rules Card ("قواعد الغرفة") */}
          <div className="bg-[#22212B] rounded-2xl p-3.5 space-y-3">
            <p className="text-xs font-bold text-[#9A9AA6]">قواعد الغرفة</p>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#E4E4EA]">
                  <Mic className="w-4 h-4 text-[#7C7C88] shrink-0" />
                  <span>من يمكنه الجلوس</span>
                </div>
                <span className="text-xs font-bold text-[#9A9AA6]">{seatRuleLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#E4E4EA]">
                  <MessageSquare className="w-4 h-4 text-[#7C7C88] shrink-0" />
                  <span>من يمكنه الدردشة</span>
                </div>
                <span className="text-xs font-bold text-[#9A9AA6]">{chatRuleLabel}</span>
              </div>
            </div>
          </div>

          {/* 4. Announcement Card ("الإعلان") */}
          <div className="bg-[#22212B] rounded-2xl p-3.5 min-h-[112px] flex flex-col">
            <p className="text-xs font-bold text-[#9A9AA6]">الإعلان</p>
            <div className="flex-1 flex items-center justify-center text-center px-3 py-4">
              <p className="text-sm font-semibold text-[#8E8E9B] leading-relaxed">
                {room.announcement?.trim() ? (
                  <span className="text-[#E4E4EA]">{room.announcement}</span>
                ) : (
                  'لا يوجد إعلان بعد.'
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Dual Action Bar matching screenshot */}
        <div className="shrink-0 bg-[#16151C] px-3.5 pt-2 pb-[calc(0.9rem+env(safe-area-inset-bottom))] flex items-center gap-2.5">
          {isModerator ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="flex-1 h-12 rounded-2xl bg-[#24213B] hover:bg-[#2E2A4A] text-[#818CF8] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>إعدادات الغرفة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReport();
              }}
              className="flex-1 h-12 rounded-2xl bg-[#2A1D24] hover:bg-[#38232D] text-[#FB7185] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              <span>إبلاغ</span>
            </button>
          )}

          <button
            type="button"
            onClick={onInvite}
            className="flex-1 h-12 rounded-2xl bg-[#112E2C] hover:bg-[#173B38] text-[#2DD4BF] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>دعوة</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const RoomReportModal: React.FC<{
  reportOpen: boolean;
  onCloseReport: () => void;
  onSubmitReport: (reason: 'spam' | 'harassment' | 'hate' | 'other', details: string) => Promise<void>;
}> = ({ reportOpen, onCloseReport, onSubmitReport }) => {
  const [reportReason, setReportReason] = useState<'spam' | 'harassment' | 'hate' | 'other'>('spam');
  const [reportDetails, setReportDetails] = useState('');

  return (
    <BottomSheetModal
      open={reportOpen}
      onClose={onCloseReport}
      title="الإبلاغ عن الغرفة"
      subtitle="اختر سبب البلاغ ليتم مراجعته"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 text-xs">
          {(
            [
              { id: 'spam', label: 'إزعاج أو سبام' },
              { id: 'harassment', label: 'تحرش أو إساءة' },
              { id: 'hate', label: 'خطاب كراهية' },
              { id: 'other', label: 'مخالفة أخرى' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReportReason(r.id)}
              className={`min-h-[42px] rounded-xl font-bold border cursor-pointer ${
                reportReason === r.id
                  ? 'lux-teal-gradient text-black border-transparent'
                  : 'bg-[#1C1C23] text-white border-white/10'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <textarea
          maxLength={1000}
          rows={3}
          value={reportDetails}
          onChange={(e) => setReportDetails(e.target.value)}
          placeholder="اكتب تفاصيل البلاغ..."
          className="w-full bg-[#1C1C23] border border-white/10 rounded-2xl p-3 text-sm text-white outline-none resize-none"
        />

        <div className="grid grid-cols-3 gap-2.5">
          <SecondaryButton variant="neutral" onClick={onCloseReport}>
            إلغاء
          </SecondaryButton>
          <GoldButton
            size="lg"
            className="col-span-2"
            onClick={async () => {
              await onSubmitReport(reportReason, reportDetails);
              setReportDetails('');
            }}
          >
            إرسال البلاغ
          </GoldButton>
        </div>
      </div>
    </BottomSheetModal>
  );
};

const PK_PRESETS: Array<{ a: string; b: string; label: string }> = [
  { a: 'الفريق الذهبي', b: 'الفريق الملكي', label: 'الذهبي × الملكي' },
  { a: 'الصقور', b: 'النمور', label: 'الصقور × النمور' },
  { a: 'فريق النخبة', b: 'فريق التحدي', label: 'النخبة × التحدي' },
];

export const RoomPkSetupModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onStartPk: (teamAName: string, teamBName: string, durationSec: number) => Promise<void>;
}> = ({ open, onClose, onStartPk }) => {
  const [teamA, setTeamA] = useState('الفريق الذهبي');
  const [teamB, setTeamB] = useState('الفريق الملكي');
  const [durationSec, setDurationSec] = useState(180);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onStartPk(teamA.trim() || 'الفريق الذهبي', teamB.trim() || 'الفريق الملكي', durationSec);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="إعداد تحدي PK مباشر"
      subtitle="خصّص أسماء الفريقين ومدة المعركة قبل الانطلاق"
      maxWidthClass="md:max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-[#9A9AA6]">أسماء سريعة</p>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {PK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setTeamA(p.a);
                  setTeamB(p.b);
                }}
                className="min-h-[34px] px-3 rounded-full bg-[#1C1C23] border border-white/10 hover:border-[#F5B82E]/50 text-[11px] font-extrabold text-[#FDE68A] whitespace-nowrap cursor-pointer shrink-0"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-[#F6E3A1] block">الفريق الأول</label>
            <input
              type="text"
              maxLength={30}
              value={teamA}
              onChange={(e) => setTeamA(e.target.value)}
              className="w-full min-h-[42px] bg-[#1C1C23] border border-[#D4AF37]/40 focus:border-[#F5B82E] rounded-2xl px-3 text-xs font-bold text-white outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-[#4FC3FF] block">الفريق الثاني</label>
            <input
              type="text"
              maxLength={30}
              value={teamB}
              onChange={(e) => setTeamB(e.target.value)}
              className="w-full min-h-[42px] bg-[#1C1C23] border border-[#4FC3FF]/40 focus:border-[#38BDF8] rounded-2xl px-3 text-xs font-bold text-white outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-bold text-[#9A9AA6]">مدة التحدي</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { sec: 60, label: 'دقيقة واحدة' },
              { sec: 180, label: '3 دقائق' },
              { sec: 300, label: '5 دقائق' },
            ].map((opt) => (
              <button
                key={opt.sec}
                type="button"
                onClick={() => setDurationSec(opt.sec)}
                className={`min-h-[42px] rounded-xl text-xs font-black border transition-colors cursor-pointer ${
                  durationSec === opt.sec
                    ? 'lux-teal-gradient text-black border-transparent'
                    : 'bg-[#1C1C23] text-white border-white/10 hover:border-white/25'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <SecondaryButton variant="neutral" onClick={onClose}>
            إلغاء
          </SecondaryButton>
          <GoldButton type="submit" size="lg" disabled={busy} className="col-span-2">
            <Swords className="w-4 h-4" />
            <span>{busy ? 'جاري البدء...' : 'ابدأ المعركة الآن'}</span>
          </GoldButton>
        </div>
      </form>
    </BottomSheetModal>
  );
};
