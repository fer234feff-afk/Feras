import React, { useMemo } from 'react';
import {
  CloudRain,
  Flame,
  Globe,
  Loader2,
  RotateCcw,
  Sparkles,
  SunMedium,
  User,
  Waves,
  CircleOff,
  Check,
  Orbit,
  Radio,
  Eye,
} from 'lucide-react';
import { DARK_CONTRAST_MODES, useTheme } from '../../context/ThemeContext';
import { BottomSheetModal, GoldButton, SecondaryButton } from '../ui/LuxUI';

export type AmbiencePresetId =
  | 'off'
  | 'obsidian'
  | 'aurora'
  | 'sunset'
  | 'neon'
  | 'starlight'
  | 'emerald'
  | 'velvet';

export type AmbienceMoodId =
  | 'none'
  | 'sparkles'
  | 'floating_orbs'
  | 'embers'
  | 'rain'
  | 'pulse';

export interface RoomAmbienceConfig {
  preset: AmbiencePresetId;
  mood: AmbienceMoodId;
  intensity: number; // 0..100
  dim: number; // 0..70
}

export const DEFAULT_AMBIENCE: RoomAmbienceConfig = {
  preset: 'off',
  mood: 'none',
  intensity: 65,
  dim: 0,
};

const VALID_PRESETS: readonly AmbiencePresetId[] = [
  'off',
  'obsidian',
  'aurora',
  'sunset',
  'neon',
  'starlight',
  'emerald',
  'velvet',
];

const VALID_MOODS: readonly AmbienceMoodId[] = [
  'none',
  'sparkles',
  'floating_orbs',
  'embers',
  'rain',
  'pulse',
];

export function sanitizeAmbienceConfig(
  raw?: Partial<{
    preset: string;
    mood: string;
    intensity: number;
    dim: number;
  }> | null
): RoomAmbienceConfig {
  if (!raw) return DEFAULT_AMBIENCE;
  const preset = VALID_PRESETS.includes(raw.preset as AmbiencePresetId)
    ? (raw.preset as AmbiencePresetId)
    : 'off';
  const mood = VALID_MOODS.includes(raw.mood as AmbienceMoodId)
    ? (raw.mood as AmbienceMoodId)
    : 'none';
  const rawIntensity = Number(raw.intensity);
  const intensity = Number.isFinite(rawIntensity)
    ? Math.max(0, Math.min(100, Math.round(rawIntensity)))
    : DEFAULT_AMBIENCE.intensity;
  const rawDim = Number(raw.dim);
  const dim = Number.isFinite(rawDim)
    ? Math.max(0, Math.min(70, Math.round(rawDim)))
    : DEFAULT_AMBIENCE.dim;
  return { preset, mood, intensity, dim };
}

export interface AmbiencePresetMeta {
  id: AmbiencePresetId;
  label: string;
  swatch: string;
  primaryGlow: string;
  secondaryGlow: string;
  topBeam: string;
  accentColor: string;
  pulseColor: string;
}

export const AMBIENCE_PRESETS: readonly AmbiencePresetMeta[] = [
  {
    id: 'off',
    label: 'صافي',
    swatch: 'linear-gradient(135deg, #161619 0%, #09090B 100%)',
    primaryGlow: 'transparent',
    secondaryGlow: 'transparent',
    topBeam: 'transparent',
    accentColor: '#8E8E95',
    pulseColor: 'rgba(255,255,255,0.12)',
  },
  {
    id: 'obsidian',
    label: 'خافت دافئ',
    swatch: 'radial-gradient(circle at 50% 25%, rgba(246,227,161,0.42), #15120D 68%, #070708 100%)',
    primaryGlow: 'rgba(245, 208, 128, 0.24)',
    secondaryGlow: 'rgba(212, 175, 55, 0.14)',
    topBeam: 'rgba(255, 232, 174, 0.18)',
    accentColor: '#F6E3A1',
    pulseColor: 'rgba(245, 198, 92, 0.24)',
  },
  {
    id: 'aurora',
    label: 'شفق قطبي',
    swatch: 'radial-gradient(circle at 22% 18%, rgba(45,212,191,0.58), transparent 62%), radial-gradient(circle at 82% 72%, rgba(99,102,241,0.5), #070B14 100%)',
    primaryGlow: 'rgba(45, 212, 191, 0.28)',
    secondaryGlow: 'rgba(99, 102, 241, 0.26)',
    topBeam: 'rgba(94, 234, 212, 0.2)',
    accentColor: '#5EEAD4',
    pulseColor: 'rgba(45, 212, 191, 0.28)',
  },
  {
    id: 'sunset',
    label: 'غروب دافئ',
    swatch: 'radial-gradient(circle at 50% 18%, rgba(255,101,66,0.6), transparent 60%), radial-gradient(circle at 18% 85%, rgba(244,63,94,0.42), #16090B 100%)',
    primaryGlow: 'rgba(255, 107, 69, 0.3)',
    secondaryGlow: 'rgba(244, 63, 94, 0.22)',
    topBeam: 'rgba(255, 152, 102, 0.22)',
    accentColor: '#FF8750',
    pulseColor: 'rgba(255, 101, 66, 0.3)',
  },
  {
    id: 'neon',
    label: 'نيون سهرة',
    swatch: 'radial-gradient(circle at 16% 24%, rgba(192,132,252,0.58), transparent 56%), radial-gradient(circle at 85% 76%, rgba(56,189,248,0.54), #0E071B 100%)',
    primaryGlow: 'rgba(192, 132, 252, 0.3)',
    secondaryGlow: 'rgba(56, 189, 248, 0.26)',
    topBeam: 'rgba(232, 121, 249, 0.22)',
    accentColor: '#C084FC',
    pulseColor: 'rgba(192, 132, 252, 0.32)',
  },
  {
    id: 'starlight',
    label: 'ليلة نجوم',
    swatch: 'radial-gradient(circle at 50% 15%, rgba(96,165,250,0.48), transparent 62%), radial-gradient(circle at 80% 80%, rgba(129,140,248,0.34), #050814 100%)',
    primaryGlow: 'rgba(96, 165, 250, 0.26)',
    secondaryGlow: 'rgba(129, 140, 248, 0.22)',
    topBeam: 'rgba(186, 230, 253, 0.16)',
    accentColor: '#93C5FD',
    pulseColor: 'rgba(96, 165, 250, 0.26)',
  },
  {
    id: 'emerald',
    label: 'واحة زمرد',
    swatch: 'radial-gradient(circle at 75% 20%, rgba(16,185,129,0.55), transparent 60%), radial-gradient(circle at 20% 80%, rgba(245,184,46,0.28), #06130F 100%)',
    primaryGlow: 'rgba(16, 185, 129, 0.28)',
    secondaryGlow: 'rgba(245, 184, 46, 0.16)',
    topBeam: 'rgba(52, 211, 153, 0.2)',
    accentColor: '#34D399',
    pulseColor: 'rgba(16, 185, 129, 0.28)',
  },
  {
    id: 'velvet',
    label: 'مخملي ملكي',
    swatch: 'radial-gradient(circle at 50% 18%, rgba(225,29,72,0.52), transparent 62%), radial-gradient(circle at 22% 82%, rgba(168,85,247,0.32), #14050B 100%)',
    primaryGlow: 'rgba(225, 29, 72, 0.26)',
    secondaryGlow: 'rgba(168, 85, 247, 0.22)',
    topBeam: 'rgba(251, 113, 133, 0.2)',
    accentColor: '#FB7185',
    pulseColor: 'rgba(244, 63, 94, 0.28)',
  },
];

export const AMBIENCE_MOODS: readonly {
  id: AmbienceMoodId;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'none', label: 'بدون', icon: <CircleOff className="w-4 h-4" /> },
  { id: 'sparkles', label: 'بريق', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'floating_orbs', label: 'أضواء عائمة', icon: <Orbit className="w-4 h-4" /> },
  { id: 'embers', label: 'شرارات', icon: <Flame className="w-4 h-4" /> },
  { id: 'rain', label: 'مطر هادئ', icon: <CloudRain className="w-4 h-4" /> },
  { id: 'pulse', label: 'نبض صوتي', icon: <Waves className="w-4 h-4" /> },
];

export function getAmbiencePresetMeta(id: AmbiencePresetId): AmbiencePresetMeta {
  return AMBIENCE_PRESETS.find((p) => p.id === id) || AMBIENCE_PRESETS[0];
}

// Deterministic particle coordinates to avoid layout jitter across re-renders
const SPARKLE_SPECS = [
  { left: '9%', top: '14%', size: 3, dur: '3.8s', delay: '0s' },
  { left: '22%', top: '34%', size: 2.5, dur: '4.4s', delay: '0.6s' },
  { left: '38%', top: '12%', size: 3.5, dur: '3.2s', delay: '1.1s' },
  { left: '54%', top: '26%', size: 2.5, dur: '4.7s', delay: '0.3s' },
  { left: '71%', top: '16%', size: 3, dur: '3.6s', delay: '1.5s' },
  { left: '88%', top: '30%', size: 2.5, dur: '4.2s', delay: '0.9s' },
  { left: '15%', top: '58%', size: 3, dur: '4.8s', delay: '1.9s' },
  { left: '31%', top: '72%', size: 2.5, dur: '3.9s', delay: '0.4s' },
  { left: '63%', top: '62%', size: 3, dur: '4.5s', delay: '1.2s' },
  { left: '82%', top: '56%', size: 3.5, dur: '3.4s', delay: '0.2s' },
  { left: '47%', top: '44%', size: 2, dur: '5.1s', delay: '2.1s' },
  { left: '93%', top: '74%', size: 2.5, dur: '3.7s', delay: '1.4s' },
  { left: '6%', top: '82%', size: 2.5, dur: '4.1s', delay: '0.8s' },
  { left: '75%', top: '84%', size: 3, dur: '4.3s', delay: '1.7s' },
];

const ORB_SPECS = [
  { left: '14%', bottom: '-12%', size: 96, dur: '15s', delay: '0s', drift: '18px' },
  { left: '44%', bottom: '-16%', size: 124, dur: '18s', delay: '3s', drift: '-22px' },
  { left: '74%', bottom: '-14%', size: 88, dur: '14s', delay: '6s', drift: '-14px' },
  { left: '28%', bottom: '-10%', size: 68, dur: '12s', delay: '9s', drift: '20px' },
  { left: '62%', bottom: '-12%', size: 78, dur: '16s', delay: '1.5s', drift: '16px' },
];

const EMBER_SPECS = [
  { left: '10%', size: 3, dur: '6.5s', delay: '0s', drift: '16px' },
  { left: '20%', size: 2.5, dur: '7.4s', delay: '1.2s', drift: '-12px' },
  { left: '34%', size: 3.5, dur: '5.8s', delay: '2.4s', drift: '18px' },
  { left: '48%', size: 2.5, dur: '7.9s', delay: '0.7s', drift: '-16px' },
  { left: '58%', size: 3, dur: '6.2s', delay: '1.9s', drift: '14px' },
  { left: '69%', size: 2.5, dur: '7.1s', delay: '3.1s', drift: '-18px' },
  { left: '81%', size: 3.5, dur: '6.8s', delay: '0.4s', drift: '12px' },
  { left: '91%', size: 2.5, dur: '7.6s', delay: '2.7s', drift: '-10px' },
  { left: '26%', size: 2, dur: '8.2s', delay: '3.8s', drift: '10px' },
  { left: '75%', size: 2, dur: '8.0s', delay: '1.6s', drift: '-14px' },
];

const RAIN_SPECS = [
  { left: '6%', h: 52, dur: '1.15s', delay: '0s' },
  { left: '14%', h: 40, dur: '0.98s', delay: '0.32s' },
  { left: '23%', h: 58, dur: '1.28s', delay: '0.68s' },
  { left: '32%', h: 44, dur: '1.05s', delay: '0.18s' },
  { left: '41%', h: 54, dur: '1.22s', delay: '0.84s' },
  { left: '50%', h: 42, dur: '0.96s', delay: '0.46s' },
  { left: '59%', h: 60, dur: '1.34s', delay: '0.12s' },
  { left: '68%', h: 46, dur: '1.12s', delay: '0.58s' },
  { left: '77%', h: 52, dur: '1.2s', delay: '0.26s' },
  { left: '86%', h: 44, dur: '1.02s', delay: '0.76s' },
  { left: '94%', h: 56, dur: '1.25s', delay: '0.4s' },
];

export const RoomAmbienceLayer: React.FC<{
  config: RoomAmbienceConfig;
  audioActive?: boolean;
}> = React.memo(({ config, audioActive = false }) => {
  const { preset, mood, intensity, dim } = config;
  const meta = useMemo(() => getAmbiencePresetMeta(preset), [preset]);

  const hasLighting = preset !== 'off' && intensity > 0;
  const hasMood = mood !== 'none' && intensity > 0;
  const hasDim = dim > 0;

  if (!hasLighting && !hasMood && !hasDim) {
    return null;
  }

  const strength = Math.max(0, Math.min(1, intensity / 100));
  const dimOpacity = Math.max(0, Math.min(0.75, dim / 100));
  const moodColor = preset === 'off' ? '#F6E3A1' : meta.accentColor;
  const pulseBaseColor = preset === 'off' ? 'rgba(255, 135, 80, 0.22)' : meta.pulseColor;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Background dimmer veil */}
      {hasDim && (
        <div
          className="absolute inset-0 bg-black transition-opacity duration-300"
          style={{ opacity: dimOpacity }}
        />
      )}

      {/* Drifting ambient lighting gradients */}
      {hasLighting && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: strength }}
        >
          {/* Top overhead stage wash */}
          <div
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[140%] h-[58%] rounded-full blur-3xl room-ambience-drift-a"
            style={{
              background: `radial-gradient(ellipse at center, ${meta.topBeam} 0%, ${meta.primaryGlow} 42%, transparent 74%)`,
            }}
          />
          {/* Corner counter glow */}
          <div
            className="absolute top-[24%] -right-24 w-[80%] h-[55%] rounded-full blur-3xl room-ambience-drift-b"
            style={{
              background: `radial-gradient(circle, ${meta.primaryGlow} 0%, transparent 70%)`,
            }}
          />
          <div
            className="absolute -bottom-24 -left-20 w-[85%] h-[55%] rounded-full blur-3xl room-ambience-drift-a"
            style={{
              background: `radial-gradient(circle, ${meta.secondaryGlow} 0%, transparent 72%)`,
            }}
          />
        </div>
      )}

      {/* Mood Layer: Sparkles */}
      {hasMood && mood === 'sparkles' && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: Math.min(1, strength * 1.1) }}
        >
          {SPARKLE_SPECS.map((sp, i) => (
            <span
              key={i}
              className="absolute rounded-full room-ambience-twinkle"
              style={{
                left: sp.left,
                top: sp.top,
                width: `${sp.size}px`,
                height: `${sp.size}px`,
                backgroundColor: moodColor,
                boxShadow: `0 0 ${sp.size * 3.5}px ${moodColor}`,
                animationDuration: sp.dur,
                animationDelay: sp.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Mood Layer: Floating Bokeh Orbs */}
      {hasMood && mood === 'floating_orbs' && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: Math.min(0.95, strength * 0.9) }}
        >
          {ORB_SPECS.map((orb, i) => (
            <span
              key={i}
              className="absolute rounded-full blur-2xl room-ambience-orb"
              style={
                {
                  left: orb.left,
                  bottom: orb.bottom,
                  width: `${orb.size}px`,
                  height: `${orb.size}px`,
                  background: `radial-gradient(circle, ${moodColor} 0%, transparent 72%)`,
                  opacity: 0.42,
                  animationDuration: orb.dur,
                  animationDelay: orb.delay,
                  '--amb-drift': orb.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Mood Layer: Warm Rising Embers */}
      {hasMood && mood === 'embers' && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: Math.min(1, strength * 1.05) }}
        >
          {EMBER_SPECS.map((em, i) => (
            <span
              key={i}
              className="absolute bottom-[-8px] rounded-full room-ambience-ember"
              style={
                {
                  left: em.left,
                  width: `${em.size}px`,
                  height: `${em.size}px`,
                  backgroundColor: preset === 'off' ? '#FF9A62' : moodColor,
                  boxShadow: `0 0 10px ${preset === 'off' ? '#FF6542' : moodColor}`,
                  animationDuration: em.dur,
                  animationDelay: em.delay,
                  '--amb-drift': em.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Mood Layer: Calm Rain */}
      {hasMood && mood === 'rain' && (
        <div
          className="absolute inset-0 transition-opacity duration-500 overflow-hidden"
          style={{ opacity: Math.min(0.85, strength * 0.72) }}
        >
          {RAIN_SPECS.map((drop, i) => (
            <span
              key={i}
              className="absolute -top-20 w-[1.5px] rounded-full room-ambience-rain"
              style={{
                left: drop.left,
                height: `${drop.h}px`,
                background: `linear-gradient(180deg, transparent 0%, ${
                  preset === 'off' ? 'rgba(200,220,255,0.62)' : moodColor
                } 75%, transparent 100%)`,
                animationDuration: drop.dur,
                animationDelay: drop.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Mood Layer: Breathing / Audio-Reactive Pulse */}
      {hasMood && mood === 'pulse' && (
        <div
          className="absolute inset-0 flex items-start justify-center transition-opacity duration-500"
          style={{ opacity: Math.min(1, strength * (audioActive ? 1.15 : 0.78)) }}
        >
          <div
            className={`mt-[12%] w-[88%] max-w-[420px] aspect-square rounded-full blur-3xl ${
              audioActive ? 'room-ambience-pulse-fast' : 'room-ambience-pulse'
            }`}
            style={{
              background: `radial-gradient(circle, ${pulseBaseColor} 0%, transparent 68%)`,
            }}
          />
          <div
            className={`absolute top-[22%] w-[58%] max-w-[290px] aspect-square rounded-full border ${
              audioActive ? 'room-ambience-ring-fast' : 'room-ambience-ring'
            }`}
            style={{
              borderColor: moodColor,
              opacity: audioActive ? 0.24 : 0.12,
            }}
          />
        </div>
      )}
    </div>
  );
});

RoomAmbienceLayer.displayName = 'RoomAmbienceLayer';

export const RoomAmbiencePanel: React.FC<{
  open: boolean;
  onClose: () => void;
  draft: RoomAmbienceConfig;
  syncedConfig: RoomAmbienceConfig;
  hasLocalOverride: boolean;
  canSyncRoom: boolean;
  scope: 'room' | 'local';
  isSaving: boolean;
  onScopeChange: (scope: 'room' | 'local') => void;
  onChangeDraft: (next: RoomAmbienceConfig) => void;
  onApply: () => Promise<void>;
  onReset: () => Promise<void>;
}> = ({
  open,
  onClose,
  draft,
  syncedConfig,
  hasLocalOverride,
  canSyncRoom,
  scope,
  isSaving,
  onScopeChange,
  onChangeDraft,
  onApply,
  onReset,
}) => {
  const {
    theme,
    setTheme,
    darkContrast,
    setDarkContrast,
    voiceNightComfort,
    setVoiceNightComfort,
  } = useTheme();
  const activePreset = getAmbiencePresetMeta(draft.preset);
  const activeMoodLabel =
    AMBIENCE_MOODS.find((m) => m.id === draft.mood)?.label || 'بدون';

  const isDirtyRoom =
    scope === 'room' &&
    canSyncRoom &&
    (draft.preset !== syncedConfig.preset ||
      draft.mood !== syncedConfig.mood ||
      draft.intensity !== syncedConfig.intensity ||
      draft.dim !== syncedConfig.dim);

  const isEffectActive = draft.preset !== 'off' || draft.mood !== 'none' || draft.dim > 0;

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="أجواء وإضاءة الغرفة"
      subtitle={
        scope === 'room' && canSyncRoom
          ? 'تزامن مباشر لجميع الأعضاء داخل الغرفة'
          : 'تعديل خاص لشاشتك فقط دون التأثير على الآخرين'
      }
      footer={
        <div className="flex items-center gap-2.5">
          <SecondaryButton
            variant="neutral"
            onClick={() => void onReset()}
            disabled={isSaving || (!isEffectActive && !hasLocalOverride)}
            className="shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة ضبط</span>
          </SecondaryButton>
          {scope === 'room' && canSyncRoom ? (
            <GoldButton
              onClick={() => void onApply()}
              disabled={isSaving || (!isDirtyRoom && !hasLocalOverride)}
              className="flex-1"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Globe className="w-4 h-4" />
              )}
              <span>{isSaving ? 'جاري التطبيق...' : 'تطبيق للجميع'}</span>
            </GoldButton>
          ) : (
            <GoldButton onClick={onClose} className="flex-1">
              <Check className="w-4 h-4" />
              <span>حفظ وإغلاق</span>
            </GoldButton>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Live Mini Preview Strip */}
        <div className="relative h-20 rounded-2xl overflow-hidden border border-white/[0.1] bg-[#08080A] flex items-center justify-between px-4">
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{
              background: activePreset.swatch,
              opacity: draft.preset === 'off' ? 1 : Math.max(0.25, draft.intensity / 100),
            }}
          />
          {draft.dim > 0 && (
            <div
              className="absolute inset-0 bg-black transition-opacity duration-300"
              style={{ opacity: draft.dim / 100 }}
            />
          )}
          <div className="relative z-10 min-w-0">
            <p className="text-[11px] font-semibold text-white/65">المعاينة الحية</p>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="text-[15px] font-extrabold text-white">
                {activePreset.label}
              </span>
              <span className="w-1 h-1 rounded-full bg-white/40" aria-hidden="true" />
              <span className="text-[12px] font-bold text-white/80">
                {activeMoodLabel}
              </span>
            </div>
          </div>
          <div className="relative z-10 flex items-center gap-2 shrink-0">
            {draft.mood === 'pulse' && (
              <span className="w-8 h-8 rounded-full bg-black/35 border border-white/15 flex items-center justify-center text-white">
                <Radio className="w-4 h-4 animate-pulse" />
              </span>
            )}
            <span className="h-7 px-2.5 rounded-full bg-black/45 border border-white/15 text-[11px] font-bold text-white tabular-nums flex items-center gap-1">
              <SunMedium className="w-3.5 h-3.5" style={{ color: activePreset.accentColor }} />
              {draft.intensity}%
            </span>
          </div>
        </div>

        {/* Scope Toggle for Moderators / Hosts */}
        {canSyncRoom ? (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/[0.05] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => onScopeChange('room')}
              className={`h-9 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                scope === 'room'
                  ? 'bg-white/[0.14] text-white shadow-sm'
                  : 'text-white/55 hover:text-white/85'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>للغرفة كاملة</span>
            </button>
            <button
              type="button"
              onClick={() => onScopeChange('local')}
              className={`h-9 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                scope === 'local'
                  ? 'bg-white/[0.14] text-white shadow-sm'
                  : 'text-white/55 hover:text-white/85'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>لشاشتي فقط</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-[11.5px] font-medium text-white/65">
            <User className="w-3.5 h-3.5 shrink-0 text-white/50" />
            <span>وضع شخصي: التغييرات تظهر على شاشتك فقط، والمشرفون يضبطون أجواء الغرفة للجميع.</span>
          </div>
        )}

        {/* Lighting Presets Grid (4x2 swatches) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-extrabold text-white/90">الإضاءة الخلفية</span>
            <span className="text-[11px] font-medium text-white/45">8 ثيمات</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {AMBIENCE_PRESETS.map((preset) => {
              const selected = draft.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangeDraft({
                      ...draft,
                      preset: preset.id,
                      intensity:
                        preset.id !== 'off' && draft.intensity < 20 ? 65 : draft.intensity,
                    })
                  }
                  className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-2xl border transition-all cursor-pointer active:scale-95 ${
                    selected
                      ? 'border-white/70 bg-white/[0.09] shadow-[0_6px_16px_rgba(0,0,0,0.4)]'
                      : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.2]'
                  }`}
                >
                  <span
                    className="relative w-full h-11 rounded-xl border border-white/[0.1] overflow-hidden flex items-center justify-center"
                    style={{ background: preset.swatch }}
                  >
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-black/55 border border-white/60 flex items-center justify-center text-white">
                        <Check className="w-3 h-3 stroke-[2.6]" />
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10.5px] font-bold leading-tight truncate max-w-full ${
                      selected ? 'text-white' : 'text-white/65 group-hover:text-white/90'
                    }`}
                  >
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mood Effects Selector */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-extrabold text-white/90">مؤثرات المزاج</span>
            <span className="text-[11px] font-medium text-white/45">{activeMoodLabel}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {AMBIENCE_MOODS.map((m) => {
              const selected = draft.mood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeDraft({ ...draft, mood: m.id })}
                  className={`h-10 px-2.5 rounded-xl border text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                    selected
                      ? 'bg-[#FF6542]/18 border-[#FF6542]/65 text-white shadow-[0_0_12px_rgba(255,101,66,0.18)]'
                      : 'bg-white/[0.04] border-white/[0.08] text-white/70 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <span className={selected ? 'text-[#FF8750]' : 'text-white/60'}>
                    {m.icon}
                  </span>
                  <span className="truncate">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Precision Sliders */}
        <div className="space-y-3 rounded-2xl bg-white/[0.035] border border-white/[0.07] p-3.5">
          <div>
            <div className="flex items-center justify-between text-[12px] mb-1.5">
              <span className="font-bold text-white/90">شدة الإضاءة والمؤثر</span>
              <span className="font-extrabold tabular-nums text-white/80">
                {draft.intensity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={draft.intensity}
              onChange={(e) =>
                onChangeDraft({ ...draft, intensity: Number(e.target.value) })
              }
              aria-label="شدة الإضاءة والمؤثر"
              className="w-full h-1.5 rounded-full appearance-none bg-white/[0.14] accent-[#FF6542] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[12px] mb-1.5">
              <span className="font-bold text-white/90">تعتيم الخلفية</span>
              <span className="font-extrabold tabular-nums text-white/80">
                {draft.dim}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={70}
              step={5}
              value={draft.dim}
              onChange={(e) =>
                onChangeDraft({ ...draft, dim: Number(e.target.value) })
              }
              aria-label="تعتيم الخلفية"
              className="w-full h-1.5 rounded-full appearance-none bg-white/[0.14] accent-[#FF8750] cursor-pointer"
            />
          </div>
        </div>

        {/* Personal Night Contrast & Eye Comfort Controls */}
        <div className="rounded-2xl bg-white/[0.035] border border-white/[0.07] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-[#F5B82E]/15 text-[#F5B82E] flex items-center justify-center shrink-0">
                <Eye className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-extrabold text-white/95">
                  تباين الوضع الداكن وراحة العين
                </p>
                <p className="text-[10.5px] text-white/55 truncate">
                  تخصيص فوري لشاشتك في السهر الطويل
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') setTheme('dark');
                setVoiceNightComfort(!voiceNightComfort);
              }}
              aria-pressed={voiceNightComfort}
              className={`h-7 px-2.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer shrink-0 ${
                voiceNightComfort && theme === 'dark'
                  ? 'bg-[#F5B82E]/20 border-[#F5B82E]/60 text-[#FDE68A]'
                  : 'bg-white/[0.05] border-white/[0.1] text-white/70 hover:text-white'
              }`}
            >
              {voiceNightComfort && theme === 'dark' ? 'حماية مفعلة' : 'حماية العين'}
            </button>
          </div>

          <div
            className="grid grid-cols-3 gap-2"
            role="radiogroup"
            aria-label="تباين الغرفة في الوضع الداكن"
          >
            {DARK_CONTRAST_MODES.map((mode) => {
              const selected = theme === 'dark' && darkContrast === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    if (theme !== 'dark') setTheme('dark');
                    setDarkContrast(mode.id);
                  }}
                  className={`rounded-xl p-2 border text-right transition-all cursor-pointer active:scale-95 ${
                    selected
                      ? 'border-[#2DD4BF]/70 bg-[#2DD4BF]/[0.1] text-white'
                      : 'border-white/[0.08] bg-white/[0.025] text-white/70 hover:text-white hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: mode.previewBg }}
                    />
                    {selected && <Check className="w-3 h-3 text-[#2DD4BF] stroke-[2.8]" />}
                  </div>
                  <p className="text-[11px] font-extrabold truncate">{mode.shortLabel}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheetModal>
  );
};
