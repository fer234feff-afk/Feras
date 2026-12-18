import React, { useState } from 'react';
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
  Gamepad2,
  Gift,
  Hash,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  Music,
  Pause,
  Pencil,
  Play,
  Repeat,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
} from 'lucide-react';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import type { RoomTrack } from '../../services/localMusicStore';
import {
  GameType,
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

function emitFffEvent(type: string, data: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  const payload = { type, ...data };
  window.dispatchEvent(new CustomEvent('fff', { detail: payload }));
}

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

export function parseVideoLink(rawUrl: string): { source: string; kind: 'mp4' | 'youtube' } | null {
  const url = rawUrl.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return { source: `https://www.youtube.com/embed/${v}?autoplay=1`, kind: 'youtube' };
      if (parsed.pathname.startsWith('/embed/')) {
        return { source: `https://www.youtube.com${parsed.pathname}?autoplay=1`, kind: 'youtube' };
      }
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.replace('/', '').trim();
      if (id) return { source: `https://www.youtube.com/embed/${id}?autoplay=1`, kind: 'youtube' };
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

export const RoomToolsSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  isModerator: boolean;
  videoMode: boolean;
  seatsLockedAll?: boolean;
  canLockSeats?: boolean;
  canClearChat?: boolean;
  onOpenMusic: () => void;
  onLuckyNumber: () => Promise<void>;
  onRollDice: () => Promise<void>;
  onOpenLuckyBag: () => void;
  onVideoTool: () => void;
  onOpenReport: () => void;
  onPlayFx: () => Promise<void>;
  onRandomDraw: () => Promise<void>;
  onOpenEvent: () => void;
  onStartTimer: (seconds: number) => Promise<void>;
  onStartPk: () => Promise<void>;
  onOpenPoll: () => void;
  onChallenge: () => Promise<void>;
  onOpenGame: (game: GameType) => void;
  onToggleLockAllSeats?: () => Promise<void>;
  onClearChat?: () => Promise<void>;
  onOpenSettings?: () => void;
  onLeaveRoom?: () => void;
}> = ({
  open,
  onClose,
  isModerator,
  videoMode,
  seatsLockedAll = false,
  canLockSeats = false,
  canClearChat = false,
  onOpenMusic,
  onLuckyNumber,
  onRollDice,
  onOpenLuckyBag,
  onVideoTool,
  onOpenReport,
  onPlayFx,
  onRandomDraw,
  onOpenEvent,
  onStartTimer,
  onStartPk,
  onOpenPoll,
  onChallenge,
  onOpenGame,
  onToggleLockAllSeats,
  onClearChat,
  onOpenSettings,
  onLeaveRoom,
}) => {
  const [timerPresetOpen, setTimerPresetOpen] = useState(false);

  const tools = [
    {
      id: 'dice',
      label: 'النرد',
      icon: <Dices className="w-6 h-6" />,
      hue: 280,
      modBadge: false,
      onRun: async () => {
        onClose();
        await onRollDice();
      },
    },
    {
      id: 'ffcat',
      label: 'ff cat',
      icon: <span className="text-xl font-black">🐱</span>,
      hue: 38,
      modBadge: false,
      onRun: () => {
        onClose();
        emitFffEvent('tool', { name: 'ffcat' });
      },
    },
    {
      id: 'draw',
      label: 'القرعة',
      icon: <Crown className="w-6 h-6" />,
      hue: 10,
      modBadge: false,
      onRun: async () => {
        onClose();
        await onRandomDraw();
      },
    },
    {
      id: 'timer',
      label: 'مؤقت',
      icon: <Timer className="w-6 h-6" />,
      hue: 30,
      modBadge: !isModerator,
      onRun: () => {
        setTimerPresetOpen((v) => !v);
      },
    },
    {
      id: 'poll',
      label: 'تصويت',
      icon: <BarChart2 className="w-6 h-6" />,
      hue: 260,
      modBadge: !isModerator,
      onRun: () => {
        onClose();
        onOpenPoll();
      },
    },
    {
      id: 'music',
      label: 'الموسيقى',
      icon: <Music className="w-6 h-6" />,
      hue: 165,
      modBadge: false,
      onRun: () => {
        onClose();
        onOpenMusic();
      },
    },
    {
      id: 'lucky_bag',
      label: 'كيس الحظ',
      icon: <Gift className="w-6 h-6" />,
      hue: 350,
      modBadge: false,
      onRun: () => {
        onClose();
        onOpenLuckyBag();
      },
    },
    {
      id: 'lucky_num',
      label: 'رقم الحظ',
      icon: <Hash className="w-6 h-6" />,
      hue: 42,
      modBadge: false,
      onRun: async () => {
        onClose();
        await onLuckyNumber();
      },
    },
    {
      id: 'challenge',
      label: 'صراحة وتحدي',
      icon: <Flame className="w-6 h-6" />,
      hue: 330,
      modBadge: false,
      onRun: async () => {
        onClose();
        await onChallenge();
      },
    },
    {
      id: 'pk',
      label: 'PK',
      icon: <Swords className="w-6 h-6" />,
      hue: 16,
      modBadge: !isModerator,
      onRun: async () => {
        onClose();
        await onStartPk();
      },
    },
    {
      id: 'video',
      label: videoMode ? 'إدارة الفيديو' : 'الفيديو',
      icon: <Film className="w-6 h-6" />,
      hue: 270,
      modBadge: !isModerator,
      onRun: () => {
        onClose();
        onVideoTool();
      },
    },
    {
      id: 'fx',
      label: 'المؤثرات',
      icon: <Sparkles className="w-6 h-6" />,
      hue: 48,
      modBadge: false,
      onRun: async () => {
        onClose();
        await onPlayFx();
      },
    },
    {
      id: 'event',
      label: 'حدث',
      icon: <Flame className="w-6 h-6" />,
      hue: 315,
      modBadge: false,
      onRun: () => {
        onClose();
        onOpenEvent();
      },
    },
    ...(canLockSeats && onToggleLockAllSeats
      ? [
          {
            id: 'lock',
            label: seatsLockedAll ? 'فتح المقاعد' : 'قفل المقاعد',
            icon: <Lock className="w-6 h-6" />,
            hue: 215,
            modBadge: false,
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
            icon: <Trash2 className="w-6 h-6" />,
            hue: 0,
            modBadge: false,
            onRun: async () => {
              onClose();
              await onClearChat();
            },
          },
        ]
      : []),
    {
      id: 'problem',
      label: 'بلاغ',
      icon: <Flag className="w-6 h-6" />,
      hue: 356,
      modBadge: false,
      onRun: () => {
        onClose();
        onOpenReport();
      },
    },
  ];

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="الأدوات"
      subtitle="أدوات التفاعل والموسيقى والألعاب داخل الغرفة"
      maxWidthClass="md:max-w-xl"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2.5">
          {tools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => void tool.onRun()}
              className="relative flex flex-col items-center gap-2 py-2 px-1 rounded-2xl hover:bg-white/[0.04] active:scale-95 transition-all cursor-pointer"
            >
              {tool.modBadge && (
                <span className="absolute top-1 left-1 z-10 px-1 rounded bg-black/75 border border-white/15 text-[9px] font-bold text-[#F6E3A1]">
                  إدارة
                </span>
              )}
              <div
                style={{
                  background: `linear-gradient(160deg, hsl(${tool.hue} 65% 60%), hsl(${tool.hue} 60% 36%))`,
                  boxShadow: `0 6px 18px hsl(${tool.hue} 60% 45% / 0.35)`,
                }}
                className="w-14 h-14 rounded-[17px] text-white flex items-center justify-center"
              >
                {tool.icon}
              </div>
              <span className="text-[11px] font-semibold text-white text-center leading-tight">
                {tool.label}
              </span>
            </button>
          ))}
        </div>

        {timerPresetOpen && (
          <div className="bg-[#201E28] border border-[#38BDF8]/35 rounded-2xl p-3 space-y-2">
            <p className="text-xs font-extrabold text-[#38BDF8]">اختر مدة المؤقت المتزامن للغرفة:</p>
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
                  className="min-h-[38px] rounded-xl bg-[#15141B] border border-white/10 hover:border-[#38BDF8] text-xs font-black text-white cursor-pointer"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-[#9C98A8]">الألعاب المصغرة داخل الغرفة</h4>
            <span className="text-[11px] text-[#35D39A] font-bold inline-flex items-center gap-1">
              <LayoutGrid className="w-3 h-3" />
              لا يقطع الصوت
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'xo', title: 'تحدي XO أونلاين', sub: '1 ضد 1 مباشر' },
                { id: 'connect4', title: 'الأربعة في صف', sub: '1 ضد 1 مباشر' },
                { id: 'ludo', title: 'لودو الملكي', sub: '+350 عملة' },
                { id: 'domino', title: 'دومينو النخبة', sub: '+300 عملة' },
                { id: 'uno', title: 'كروت الألوان', sub: '+280 عملة' },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGame(g.id);
                }}
                className="bg-[#201E28] border border-white/[0.08] hover:border-[#D4AF37]/60 rounded-2xl p-3 flex items-center justify-between text-right cursor-pointer"
              >
                <div>
                  <p className="font-extrabold text-sm text-white">{g.title}</p>
                  <p className="text-[11px] text-[#F6E3A1] font-bold">{g.sub}</p>
                </div>
                <Gamepad2 className="w-5 h-5 text-[#D4AF37]" />
              </button>
            ))}
          </div>
        </div>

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
        <div className="bg-[#1C1C23] border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl lux-teal-gradient text-black flex items-center justify-center shrink-0">
                <Music className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-black text-sm text-white truncate">
                  {currentTrack ? currentTrack.title : 'لا يوجد مقطع قيد التشغيل'}
                </p>
                <p className="text-xs text-[#9A9AA6] truncate">
                  {currentTrack ? currentTrack.artist : 'أضف ملفات صوتية من جهازك للتشغيل'}
                </p>
              </div>
            </div>
            {currentTrack && (
              <span className="text-xs font-bold text-[#2DD4BF] tabular-nums shrink-0">
                {fmtSec(musicProgress)}
                {hasDuration ? ` / ${fmtSec(currentTrack.durationSec)}` : ''}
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
              className="w-full accent-[#2DD4BF] cursor-pointer"
            />
          )}

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="تشغيل عشوائي"
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer ${
                musicShuffle ? 'text-[#2DD4BF]' : 'text-[#7C7C88]'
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
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <SkipForward className="w-5 h-5" />
              </button>
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={onTogglePlay}
                aria-label={musicPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="w-11 h-11 rounded-full lux-teal-gradient text-black flex items-center justify-center shadow cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {musicPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </button>
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={onNext}
                aria-label="المقطع التالي"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <SkipBack className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleRepeat}
              aria-label="تكرار المقطع"
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer ${
                musicRepeat ? 'text-[#2DD4BF]' : 'text-[#7C7C88]'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Volume2 className="w-4 h-4 text-[#9A9AA6] shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={musicVolume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="flex-1 accent-[#F5B82E] cursor-pointer"
            />
            <span className="text-[11px] font-bold text-[#9A9AA6] w-8 tabular-nums text-left">
              {musicVolume}%
            </span>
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
            className="w-full min-h-[46px] rounded-2xl bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/25 border border-[#2DD4BF]/40 text-[#2DD4BF] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            <span>{addingTracks ? 'جاري إضافة المقاطع...' : 'إضافة موسيقى من الجهاز'}</span>
          </button>
        </div>

        {tracks.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={musicQuery}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder="ابحث في مقاطعك المضافة..."
              className="w-full min-h-[42px] bg-[#1C1C23] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
            />
          </div>
        )}

        {tracks.length === 0 ? (
          <div className="bg-[#1C1C23] border border-white/[0.06] rounded-2xl py-8 px-4 text-center space-y-2">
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
          <div className="divide-y divide-white/[0.05] max-h-60 overflow-y-auto">
            {filteredTracks.map((trk) => {
              const isCurrent = currentTrack?.id === trk.id;
              return (
                <div
                  key={trk.id}
                  className="py-2 px-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] rounded-xl"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(trk)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer py-1"
                  >
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isCurrent ? 'lux-teal-gradient text-black' : 'bg-[#1C1C23] text-[#9A9AA6]'
                      }`}
                    >
                      {isCurrent && musicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-extrabold truncate ${
                          isCurrent ? 'text-[#2DD4BF]' : 'text-white'
                        }`}
                      >
                        {trk.title}
                      </p>
                      <p className="text-[11px] text-[#7C7C88] truncate">{trk.artist}</p>
                    </div>
                    {trk.durationSec > 0 && (
                      <span className="text-xs font-bold text-[#9A9AA6] tabular-nums shrink-0">
                        {fmtSec(trk.durationSec)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDeleteTrack(trk.id)}
                    aria-label={`حذف ${trk.title}`}
                    className="w-9 h-9 rounded-xl hover:bg-[#E5484D]/15 text-[#7C7C88] hover:text-[#FB7185] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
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

export const RoomVideoSetupModals: React.FC<{
  videoConfirmOpen: boolean;
  onCloseConfirm: () => void;
  onConfirmEnable: () => Promise<void>;
  videoRemovedAlertOpen: boolean;
  onCloseRemovedAlert: () => void;
  addVideoOpen: boolean;
  onCloseAddVideo: () => void;
  onSelectVideo: (video: RoomVideoItem) => Promise<void>;
}> = ({
  videoConfirmOpen,
  onCloseConfirm,
  onConfirmEnable,
  videoRemovedAlertOpen,
  onCloseRemovedAlert,
  addVideoOpen,
  onCloseAddVideo,
  onSelectVideo,
}) => {
  const [customVideoUrl, setCustomVideoUrl] = useState('');
  const { showToast } = useToast();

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
        title="إضافة فيديو"
        subtitle="أدخل رابط يوتيوب/MP4 أو اختر من قائمة الغرفة"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={onCloseAddVideo}>
            إلغاء
          </SecondaryButton>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[#9A9AA6]">إضافة مقطع (رابط MP4 أو YouTube)</p>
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
                <Link2 className="w-4 h-4 text-[#7C7C88] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={customVideoUrl}
                  onChange={(e) => setCustomVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/... أو رابط mp4"
                  className="w-full min-h-[42px] bg-[#1C1C23] border border-white/10 focus:border-[#2DD4BF] rounded-2xl pr-9 pl-3 text-xs text-white outline-none"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-2xl lux-teal-gradient text-black font-black text-xs cursor-pointer"
              >
                تشغيل
              </button>
            </form>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[#9A9AA6]">قوائم الغرفة</p>
            <div className="space-y-2">
              {ROOM_VIDEO_CLIPS.map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={async () => {
                    await onSelectVideo(clip);
                    onCloseAddVideo();
                  }}
                  className="w-full bg-[#1C1C23] border border-white/[0.06] hover:border-[#2DD4BF] rounded-2xl p-3 flex items-center justify-between text-right cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] flex items-center justify-center shrink-0">
                      <Play className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white truncate">{clip.title}</p>
                      <p className="text-[11px] text-[#7C7C88]">{clip.duration}</p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-[#2DD4BF] shrink-0">عرض</span>
                </button>
              ))}
            </div>
          </div>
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

  React.useEffect(() => {
    if (!open) return;
    setFailedMemberIds({});
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
