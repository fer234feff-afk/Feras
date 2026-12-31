import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { hapticLight } from '../../utils/haptics';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Headphones,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  PublicIdStyleId,
  formatPublicId,
  isNonRandomPublicId,
  resolvePublicIdStyle,
  resolveStaffBadge,
  vipColors,
  vipNameVisualFor,
} from '../../types/app';

export const GoldButton: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ children, onClick, disabled, type = 'button', className = '', size = 'md' }) => {
  const sizeClass =
    size === 'sm'
      ? 'min-h-[40px] px-4 py-2 text-xs rounded-xl'
      : size === 'lg'
        ? 'min-h-[50px] px-6 py-3.5 text-base rounded-2xl'
        : 'min-h-[44px] px-5 py-2.5 text-sm rounded-2xl';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`relative overflow-hidden lux-gold-gradient text-black font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,184,46,0.26),inset_0_1px_0_rgba(255,255,255,0.62)] hover:brightness-[1.06] hover:shadow-[0_10px_28px_rgba(245,184,46,0.34),inset_0_1px_0_rgba(255,255,255,0.72)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE68A] transition-all duration-150 disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${sizeClass} ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent"
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
};

export const SecondaryButton: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  variant?: 'neutral' | 'teal' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({
  children,
  onClick,
  disabled,
  type = 'button',
  variant = 'neutral',
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    size === 'sm'
      ? 'min-h-[40px] px-4 py-2 text-xs rounded-xl'
      : size === 'lg'
        ? 'min-h-[50px] px-6 py-3.5 text-base rounded-2xl'
        : 'min-h-[44px] px-5 py-2.5 text-sm rounded-2xl';

  const toneClass =
    variant === 'teal'
      ? 'relative overflow-hidden lux-teal-gradient text-black font-black shadow-[0_8px_24px_rgba(45,212,191,0.25),inset_0_1px_0_rgba(255,255,255,0.56)] hover:brightness-[1.06]'
      : variant === 'danger'
        ? 'bg-[#E5484D]/12 dark:bg-[#E5484D]/14 border border-[#E5484D]/40 dark:border-[#E5484D]/45 text-[#DC2626] dark:text-[#FF8C90] hover:bg-[#E5484D]/20 dark:hover:bg-[#E5484D]/22 font-extrabold'
        : variant === 'ghost'
          ? 'bg-transparent text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.045] dark:text-[#9A9AA6] dark:hover:text-white dark:hover:bg-white/[0.05] font-bold'
          : 'bg-gradient-to-b from-white to-[#F2EFE8] dark:from-[#20202B] dark:to-[#171720] border border-black/[0.1] dark:border-white/[0.1] text-[#15161D] dark:text-white hover:border-black/20 dark:hover:border-white/25 dark:hover:from-[#262634] dark:hover:to-[#1C1C27] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_3px_10px_rgba(20,20,30,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_4px_12px_rgba(0,0,0,0.24)] font-extrabold';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 transition-all duration-150 disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${sizeClass} ${toneClass} ${className}`}
    >
      {children}
    </button>
  );
};

export const SurfaceCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}> = ({ children, className = '', elevated = false }) => (
  <div
    className={`rounded-2xl sm:rounded-3xl ${
      elevated ? 'lux-surface-elevated' : 'lux-surface'
    } ${className}`}
  >
    {children}
  </div>
);

export const SectionHeader: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  trailing?: React.ReactNode;
}> = ({ title, actionLabel, onAction, trailing }) => (
  <div className="flex items-center justify-between gap-3">
    <h3 className="font-display text-lg font-extrabold text-[#15161D] dark:text-white">{title}</h3>
    {trailing}
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[36px] px-2 text-xs font-bold text-[#0D9488] hover:text-[#0F766E] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] inline-flex items-center gap-1 transition-colors cursor-pointer"
      >
        <span>{actionLabel}</span>
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

export const MenuGroup: React.FC<{
  label?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, children, className = '' }) => (
  <div className={`space-y-2 ${className}`}>
    {label && (
      <p className="text-[11px] font-extrabold text-[#5C6070] dark:text-[#9A9AA8] tracking-wide px-1.5 flex items-center gap-2">
        <span>{label}</span>
        <span aria-hidden="true" className="flex-1 h-px bg-gradient-to-l from-black/[0.08] dark:from-white/[0.09] to-transparent" />
      </p>
    )}
    <div className="lux-surface rounded-2xl overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.055]">
      {children}
    </div>
  </div>
);

export const MenuListItem: React.FC<{
  icon: React.ReactNode;
  iconClass?: string;
  iconBgClass?: string;
  title: string;
  subtitle?: string;
  rightBadge?: React.ReactNode;
  hideChevron?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({
  icon,
  iconClass = 'text-[#0D9488] dark:text-[#2DD4BF]',
  iconBgClass = 'bg-black/[0.04] dark:bg-white/[0.04]',
  title,
  subtitle,
  rightBadge,
  hideChevron = false,
  disabled = false,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="group w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-gradient-to-l hover:from-black/[0.03] dark:hover:from-white/[0.045] hover:to-transparent active:bg-black/[0.05] dark:active:bg-white/[0.06] focus-visible:outline-none focus-visible:bg-black/[0.03] dark:focus-visible:bg-white/[0.045] transition-all duration-150 text-right cursor-pointer disabled:opacity-50"
  >
    <div className="flex items-center gap-3.5 min-w-0 flex-1">
      <span
        className={`w-10 h-10 rounded-xl ${iconBgClass} ${iconClass} border border-black/[0.06] dark:border-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.05]`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <span className="text-[15px] font-extrabold text-[#15161D] group-hover:text-black dark:text-[#F6F6F9] dark:group-hover:text-white block truncate transition-colors">
          {title}
        </span>
        {subtitle && (
          <span className="text-xs text-[#5C6070] dark:text-[#90909E] block truncate mt-0.5">{subtitle}</span>
        )}
      </div>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {rightBadge}
      {!hideChevron && (
        <ChevronLeft className="w-4 h-4 text-[#8C90A0] group-hover:text-[#15161D] dark:text-[#7C7C88] dark:group-hover:text-[#D4D4DE] group-hover:-translate-x-0.5 transition-all duration-150" />
      )}
    </div>
  </button>
);

export const ActionSheetOption: React.FC<{
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  variant?: 'teal' | 'gold' | 'default' | 'danger' | 'ghost';
  disabled?: boolean;
  trailing?: React.ReactNode;
  onClick: () => void;
}> = ({
  label,
  hint,
  icon,
  variant = 'default',
  disabled = false,
  trailing,
  onClick,
}) => {
  const toneClass =
    variant === 'teal'
      ? 'lux-teal-gradient text-black font-black shadow-[0_6px_18px_rgba(45,212,191,0.25)]'
      : variant === 'gold'
        ? 'lux-gold-gradient text-black font-black shadow-[0_6px_18px_rgba(245,184,46,0.25)]'
        : variant === 'danger'
          ? 'bg-[#E5484D]/10 dark:bg-[#E5484D]/14 border border-[#E5484D]/35 text-[#DC2626] dark:text-[#FF8C90] hover:bg-[#E5484D]/18 dark:hover:bg-[#E5484D]/22 font-extrabold'
          : variant === 'ghost'
            ? 'bg-transparent text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.04] dark:text-[#9A9AA6] dark:hover:text-white dark:hover:bg-white/[0.04] font-bold'
            : 'bg-white dark:bg-[#1C1C23] border border-black/[0.08] dark:border-white/[0.07] hover:border-black/20 dark:hover:border-white/20 hover:bg-[#F7F5F0] dark:hover:bg-[#22222B] text-[#15161D] dark:text-white font-bold';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-[48px] px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-sm active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/70 transition-all cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${toneClass}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && <span className="shrink-0">{icon}</span>}
        <div className="text-right min-w-0">
          <span className="block truncate">{label}</span>
          {hint && (
            <span
              className={`block text-[11px] font-medium truncate ${
                variant === 'teal' || variant === 'gold' ? 'text-black/70' : 'text-[#8E8E9B]'
              }`}
            >
              {hint}
            </span>
          )}
        </div>
      </div>
      {trailing && <span className="shrink-0">{trailing}</span>}
    </button>
  );
};

export interface TabOption<T extends string> {
  id: T;
  label: string;
  badge?: number | string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  accent = 'teal',
  fullWidth = false,
  className = '',
}: {
  options: readonly TabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  accent?: 'teal' | 'gold' | 'surface';
  fullWidth?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-1 bg-black/[0.05] dark:bg-[#121218]/90 p-1 rounded-2xl border border-black/[0.07] dark:border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${
        fullWidth ? 'w-full grid' : ''
      } ${className}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        const activeClass =
          accent === 'gold'
            ? 'lux-gold-gradient text-black font-black shadow-[0_3px_12px_rgba(245,184,46,0.28)]'
            : accent === 'surface'
              ? 'bg-white text-[#0F766E] dark:bg-[#22222D] dark:text-[#2DD4BF] font-black shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
              : 'lux-teal-gradient text-black font-black shadow-[0_3px_12px_rgba(45,212,191,0.26)]';

        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer ${
              active ? activeClass : 'text-[#5C6070] hover:text-[#15161D] dark:text-[#9A9AA6] dark:hover:text-white font-bold'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span className="tabular-nums opacity-85">({opt.badge})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface VipWaveMeta {
  tier: number;
  title: string;
  description: string;
  primary: string;
  secondary: string;
  accent: string;
  ringCount: number;
  wide: boolean;
  hasOrbit: boolean;
  hasDoubleOrbit: boolean;
  sparkCount: number;
}

export function vipWaveMeta(vipLevel: number): VipWaveMeta {
  if (vipLevel >= 23) {
    return {
      tier: 11,
      title: 'موجات الأوبسيديان الملكي (V23)',
      description: 'موجات سوداء فاخرة خماسية الحلقات بتوهج أبيض نقي وهالة إمبراطورية',
      primary: '#FFFFFF',
      secondary: '#111114',
      accent: '#FFFFFF',
      ringCount: 5,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 8,
    };
  }
  if (vipLevel >= 22) {
    return {
      tier: 10,
      title: 'موجات العرش البلاتيني (V22)',
      description: 'موجات بلاتينية وفضية داكنة رباعية الحلقات بهالة مزدوجة',
      primary: '#E2E8F0',
      secondary: '#334155',
      accent: '#FFFFFF',
      ringCount: 4,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 7,
    };
  }
  if (vipLevel >= 21) {
    return {
      tier: 9,
      title: 'موجات التاج الوردي الإمبراطوري (V21)',
      description: 'موجات وردية ماسية متوهجة مع بريق ذهبي وهالة تاج مزدوجة',
      primary: '#FF75C3',
      secondary: '#FDE68A',
      accent: '#FFF0F8',
      ringCount: 4,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 7,
    };
  }
  if (vipLevel >= 20) {
    return {
      tier: 8,
      title: 'موجات القمة الإمبراطورية (V20)',
      description: 'موجات إمبراطورية رباعية بالذهب والقرمزي مع هالة تاج مزدوجة',
      primary: '#FFE885',
      secondary: '#FF4FA3',
      accent: '#FFF8D6',
      ringCount: 4,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 6,
    };
  }
  if (vipLevel >= 19) {
    return {
      tier: 7,
      title: 'موجات التاج الماسي (V19)',
      description: 'موجات بلورية سماوية وبلاتينية رباعية الحلقات عالية النقاء',
      primary: '#67E8F9',
      secondary: '#2563EB',
      accent: '#ECFEFF',
      ringCount: 4,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 5,
    };
  }
  if (vipLevel >= 17) {
    return {
      tier: 6,
      title: 'موجات الإمبراطورية (V17–V18)',
      description: 'موجات حريرية وردية وذهبية مع هالة ضوئية مزدوجة فائقة النعومة',
      primary: '#FF4FA3',
      secondary: '#FDE68A',
      accent: '#FCE7F3',
      ringCount: 3,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 4,
    };
  }
  if (vipLevel === 16) {
    return {
      tier: 6,
      title: 'موجات البرغندي الملكي (V16)',
      description: 'موجات برغندي مخملية بلمسة ذهب شامبانيا وهالة ضوئية مزدوجة فاخرة',
      primary: '#B81D46',
      secondary: '#E5B974',
      accent: '#FDE4EB',
      ringCount: 4,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 5,
    };
  }
  if (vipLevel >= 13) {
    return {
      tier: 5,
      title: 'موجات نارية ذهبية (V13–V15)',
      description: 'نبضات عنبرية وذهبية ناعمة مع طوق إضاءة حريري مزدوج',
      primary: '#FF7A45',
      secondary: '#F5B82E',
      accent: '#FEF3C7',
      ringCount: 3,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: true,
      sparkCount: 2,
    };
  }
  if (vipLevel >= 10) {
    return {
      tier: 4,
      title: 'موجات ملكية أرجوانية (V10–V12)',
      description: 'تموجات بنفسجية ناعمة مع مسار ضوئي حريري حول الصورة',
      primary: '#C084FC',
      secondary: '#7C3AED',
      accent: '#F3E8FF',
      ringCount: 3,
      wide: true,
      hasOrbit: true,
      hasDoubleOrbit: false,
      sparkCount: 0,
    };
  }
  if (vipLevel >= 7) {
    return {
      tier: 3,
      title: 'موجات سماوية متطورة (V7–V9)',
      description: 'موجات سماوية شفافة مع هالة ضوئية متصلة تدور بنعومة',
      primary: '#4FC3FF',
      secondary: '#1769C2',
      accent: '#E0F2FE',
      ringCount: 2,
      wide: false,
      hasOrbit: true,
      hasDoubleOrbit: false,
      sparkCount: 0,
    };
  }
  if (vipLevel >= 4) {
    return {
      tier: 2,
      title: 'موجات زمردية ثنائية (V4–V6)',
      description: 'موجتان زمرديتان ناعمتان مع توهج هادئ حول الإطار',
      primary: '#5BE0A0',
      secondary: '#168A55',
      accent: '#D1FAE5',
      ringCount: 2,
      wide: false,
      hasOrbit: false,
      hasDoubleOrbit: false,
      sparkCount: 0,
    };
  }
  if (vipLevel >= 1) {
    return {
      tier: 1,
      title: 'موجات فضية ثنائية (V1–V3)',
      description: 'نبضة فضية راقية وخفيفة متفاعلة مع الصوت',
      primary: '#E2E4F0',
      secondary: '#7E8299',
      accent: '#FFFFFF',
      ringCount: 2,
      wide: false,
      hasOrbit: false,
      hasDoubleOrbit: false,
      sparkCount: 0,
    };
  }
  return {
    tier: 0,
    title: 'موجة صوتية أساسية (VIP 0)',
    description: 'هالة صوتية ناعمة ومتفاعلة مع نبض المايك',
    primary: '#2DD4BF',
    secondary: '#0D9488',
    accent: '#CCFBF1',
    ringCount: 2,
    wide: false,
    hasOrbit: false,
    hasDoubleOrbit: false,
    sparkCount: 0,
  };
}

export const VipVoiceWaves: React.FC<{
  vipLevel?: number;
  active: boolean;
  intensity?: number;
}> = React.memo(({ vipLevel = 0, active, intensity = 55 }) => {
  if (!active) return null;

  const meta = vipWaveMeta(vipLevel);
  const clampedIntensity = Math.min(100, Math.max(0, intensity));
  const baseDuration = meta.tier >= 5 ? 1650 : meta.tier >= 3 ? 1850 : 2050;
  const ampScale = 1 + clampedIntensity * 0.0009;
  const auraOpacity = 0.42 + (clampedIntensity / 100) * 0.34;
  const waveAnim = meta.wide ? 'vipWaveExpandWide' : 'vipWaveExpand';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-full transition-transform duration-300 ease-out"
      style={{ transform: `scale(${ampScale})` }}
    >
      {/* Velvety reactive ambient halo */}
      <span
        className="absolute -inset-[6px] rounded-full blur-[7px] will-change-transform"
        style={{
          opacity: auraOpacity,
          background: `radial-gradient(circle, ${meta.primary}44 35%, ${meta.secondary}22 68%, transparent 100%)`,
          animation: 'vipNeonBreath 2.1s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        }}
      />

      {/* Hairline luminous inner rim */}
      <span
        className="absolute -inset-[1.5px] rounded-full will-change-transform"
        style={{
          border: `1.5px solid ${meta.accent}AA`,
          boxShadow: `0 0 10px ${meta.primary}66, inset 0 0 5px ${meta.primary}33`,
          animation: 'vipNeonRimPulse 1.8s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        }}
      />

      {/* Smooth silk expanding acoustic ripples */}
      {Array.from({ length: meta.ringCount }).map((_, idx) => {
        const ringColor = idx % 2 === 1 ? meta.secondary : meta.primary;
        const delayMs = Math.round((baseDuration / meta.ringCount) * idx);
        return (
          <span
            key={idx}
            className="absolute inset-0 rounded-full will-change-transform"
            style={{
              border: `1px solid ${ringColor}B3`,
              boxShadow: `0 0 6px ${ringColor}40`,
              animation: `${waveAnim} ${baseDuration}ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms infinite`,
            }}
          />
        );
      })}

      {/* Conic liquid-light sweep (Tier 3+) */}
      {meta.hasOrbit && (
        <span
          className="vip-silk-ring absolute -inset-[3px] rounded-full p-[1.5px] will-change-transform"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${meta.primary}E6 55deg, ${meta.accent} 95deg, ${meta.secondary}88 145deg, transparent 215deg, transparent 360deg)`,
            filter: `drop-shadow(0 0 5px ${meta.primary}66)`,
            animation: `vipOrbitSpin ${meta.tier >= 5 ? 2.4 : 3.2}s linear infinite`,
          }}
        />
      )}

      {/* Counter-rotating subtle secondary prism sweep (Tier 5-6) */}
      {meta.hasDoubleOrbit && (
        <span
          className="vip-silk-ring absolute -inset-[6px] rounded-full p-[1.25px] will-change-transform"
          style={{
            background: `conic-gradient(from 180deg, transparent 0deg, ${meta.secondary}CC 50deg, #FFFFFFCC 85deg, ${meta.primary}80 130deg, transparent 195deg, transparent 360deg)`,
            opacity: 0.78,
            animation: 'vipOrbitCounterSpin 3.6s linear infinite',
          }}
        />
      )}
    </div>
  );
});

const AVATAR_FRAME_STYLES: Record<string, { ringClass: string; shadowStyle?: string }> = {
  frame_obsidian_gold: {
    ringClass: 'p-[2.5px] bg-gradient-to-tr from-[#B45309] via-[#FDE68A] to-[#F5B82E]',
    shadowStyle: '0 0 14px rgba(245,184,46,0.45)',
  },
  frame_desert_teal: {
    ringClass: 'p-[2.5px] bg-gradient-to-tr from-[#0D9488] via-[#99F6E4] to-[#2DD4BF]',
    shadowStyle: '0 0 14px rgba(45,212,191,0.45)',
  },
  frame_royal_violet: {
    ringClass: 'p-[2.5px] bg-gradient-to-tr from-[#7E22CE] via-[#F5DE9A] to-[#C084FC]',
    shadowStyle: '0 0 16px rgba(168,85,247,0.5)',
  },
  frame_celestial_nova: {
    ringClass: 'p-[3px] bg-[conic-gradient(from_180deg,#38BDF8,#F5B82E,#EC4899,#2DD4BF,#38BDF8)]',
    shadowStyle: '0 0 18px rgba(56,189,248,0.55)',
  },
};

export const GoldAvatar: React.FC<{
  url?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  frameId?: string;
  vipLevel?: number;
  isSpeaking?: boolean;
  speakingIntensity?: number;
  isMuted?: boolean;
  onImageError?: () => void;
  onImageLoad?: () => void;
}> = React.memo(({
  url,
  name = '؟',
  size = 'md',
  frameId = '',
  vipLevel = 0,
  isSpeaking = false,
  speakingIntensity = 55,
  onImageError,
  onImageLoad,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [url]);

  const dims =
    size === 'xs'
      ? 'w-8 h-8 text-xs'
      : size === 'sm'
        ? 'w-11 h-11 text-sm'
        : size === 'lg'
          ? 'w-16 h-16 text-xl'
          : size === 'xl'
            ? 'w-24 h-24 text-3xl'
            : 'w-14 h-14 text-base';

  const initial = name.trim().charAt(0) || '؟';
  const cleanUrl = url?.trim() || '';
  const frameSpec = frameId ? AVATAR_FRAME_STYLES[frameId] || null : null;

  return (
    <div className={`relative rounded-full shrink-0 ${dims}`}>
      <VipVoiceWaves
        vipLevel={vipLevel}
        active={isSpeaking}
        intensity={speakingIntensity}
      />
      <div
        style={frameSpec?.shadowStyle ? { boxShadow: frameSpec.shadowStyle } : undefined}
        className={`relative z-10 w-full h-full rounded-full transition-transform duration-300 ease-out ${
          frameSpec ? frameSpec.ringClass : ''
        } ${isSpeaking ? 'scale-[1.03]' : ''}`}
      >
        <div
          className={`w-full h-full rounded-full overflow-hidden bg-[#1E1C27] flex items-center justify-center ${
            frameSpec ? 'ring-1 ring-[#0B0B10]' : ''
          }`}
        >
          {cleanUrl && !imgError ? (
            <img
              src={cleanUrl}
              alt={name}
              decoding="async"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
              onLoad={() => {
                setImgError(false);
                onImageLoad?.();
              }}
              onError={() => {
                setImgError(true);
                onImageError?.();
              }}
            />
          ) : (
            <span className="font-extrabold text-[#D4AF37] select-none">{initial}</span>
          )}
        </div>
      </div>
    </div>
  );
});

export const VipUsername: React.FC<{
  name: string;
  vipLevel?: number;
  suffix?: string;
  truncate?: boolean;
  className?: string;
}> = React.memo(({ name, vipLevel = 0, suffix = '', truncate = true, className = '' }) => {
  const display = suffix ? `${name}${suffix}` : name;
  const spec = vipNameVisualFor(vipLevel);

  // Strip any accidental overflow-hidden utility from outer wrapper so drop-shadow glow is never clipped
  const wrapperClass = className
    .split(/\s+/)
    .filter((tok) => tok && tok !== 'truncate')
    .join(' ');

  if (spec.tier === 'none') {
    return (
      <span className={`inline-flex items-center max-w-full min-w-0 align-middle ${wrapperClass}`}>
        <span
          className={`text-[#171820] dark:text-[#F7F3E8] ${truncate ? 'inline-block max-w-full truncate' : 'inline-block'}`}
        >
          {display}
        </span>
      </span>
    );
  }

  let backgroundImage = spec.baseGradient;
  let backgroundSize = '100% 100%';
  let glyphAnimClass = '';
  let wrapperAnimClass = '';

  if (spec.tier === 'shimmer') {
    const shimmerBeam = `linear-gradient(108deg, transparent 0%, transparent 31%, rgba(255,255,255,0.08) 38%, rgba(255,255,255,0.28) 44%, ${spec.highlightColor} 50%, rgba(255,255,255,0.28) 56%, rgba(255,255,255,0.08) 62%, transparent 69%, transparent 100%)`;
    backgroundImage = `${shimmerBeam}, ${spec.baseGradient}`;
    backgroundSize = '270% 100%, 100% 100%';
    glyphAnimClass = 'vip-name-shimmer';
  } else if (spec.tier === 'glow_shimmer') {
    if (vipLevel === 16) {
      const goldEdge =
        'linear-gradient(106deg, transparent 0%, transparent 34%, rgba(229,185,116,0.28) 42%, rgba(255,244,214,0.96) 50%, rgba(229,185,116,0.68) 54%, rgba(214,52,95,0.24) 60%, transparent 66%, transparent 100%)';
      const velvetWave =
        'linear-gradient(112deg, transparent 0%, transparent 24%, rgba(163,22,59,0.22) 34%, rgba(255,214,224,0.48) 46%, rgba(255,248,230,0.78) 52%, rgba(184,29,70,0.3) 60%, transparent 72%, transparent 100%)';
      backgroundImage = `${goldEdge}, ${velvetWave}, ${spec.baseGradient}`;
      backgroundSize = '250% 100%, 300% 100%, 100% 100%';
      glyphAnimClass = 'vip-name-shimmer-strong';
      wrapperAnimClass = 'vip-name-burgundy-aura';
    } else {
      const strongBeam = `linear-gradient(108deg, transparent 0%, transparent 26%, rgba(255,255,255,0.12) 33%, rgba(255,255,255,0.3) 39%, transparent 43%, rgba(255,255,255,0.36) 46%, ${spec.highlightColor} 51%, rgba(255,255,255,0.36) 56%, transparent 61%, rgba(255,255,255,0.18) 66%, transparent 72%, transparent 100%)`;
      backgroundImage = `${strongBeam}, ${spec.baseGradient}`;
      backgroundSize = '290% 100%, 100% 100%';
      glyphAnimClass = 'vip-name-shimmer-strong';
    }
  } else if (spec.tier === 'obsidian') {
    const obsidianEdge =
      'linear-gradient(106deg, transparent 0%, transparent 38%, rgba(255,255,255,0.42) 45%, rgba(255,255,255,1) 50%, rgba(228,228,231,0.78) 53.5%, rgba(255,255,255,0.22) 58%, transparent 63%, transparent 100%)';
    const silverVoidWave =
      'linear-gradient(114deg, transparent 0%, transparent 24%, rgba(255,255,255,0.14) 34%, rgba(244,244,245,0.52) 44%, rgba(255,255,255,0.92) 50%, rgba(24,24,27,0.42) 57%, rgba(255,255,255,0.16) 66%, transparent 74%, transparent 100%)';
    backgroundImage = `${obsidianEdge}, ${silverVoidWave}, ${spec.baseGradient}`;
    backgroundSize = '240% 100%, 290% 100%, 100% 100%';
    glyphAnimClass = 'vip-name-obsidian';
    wrapperAnimClass = 'vip-name-obsidian-aura';
  } else if (spec.tier === 'legendary') {
    const isV22 = vipLevel === 22;
    const isV21 = vipLevel === 21;
    const isV20 = vipLevel === 20;
    const isV19 = vipLevel === 19;
    const edgeCrystal = isV22
      ? 'linear-gradient(106deg, transparent 0%, transparent 37%, rgba(248,250,252,0.32) 44%, rgba(255,255,255,0.96) 50%, rgba(203,213,225,0.72) 53.5%, rgba(255,255,255,0.18) 58%, transparent 63%, transparent 100%)'
      : isV21
        ? 'linear-gradient(106deg, transparent 0%, transparent 37%, rgba(255,228,242,0.34) 44%, rgba(255,240,250,0.98) 50%, rgba(255,117,195,0.72) 53.5%, rgba(255,228,242,0.2) 58%, transparent 63%, transparent 100%)'
        : isV20
          ? 'linear-gradient(106deg, transparent 0%, transparent 37%, rgba(255,248,214,0.32) 44%, rgba(255,253,230,0.96) 50%, rgba(255,79,163,0.68) 53.5%, rgba(255,248,214,0.2) 58%, transparent 63%, transparent 100%)'
          : isV19
            ? 'linear-gradient(106deg, transparent 0%, transparent 37%, rgba(224,249,255,0.34) 44%, rgba(240,253,255,0.96) 50%, rgba(103,232,249,0.74) 53.5%, rgba(224,249,255,0.2) 58%, transparent 63%, transparent 100%)'
            : 'linear-gradient(106deg, transparent 0%, transparent 37%, rgba(255,253,230,0.32) 44%, rgba(255,253,230,0.96) 50%, rgba(255,244,176,0.72) 53.5%, rgba(255,253,230,0.2) 58%, transparent 63%, transparent 100%)';
    const tierWave = isV22
      ? 'linear-gradient(114deg, transparent 0%, transparent 26%, rgba(226,232,240,0.22) 35%, rgba(248,250,252,0.58) 43%, rgba(255,255,255,0.86) 50%, rgba(100,116,139,0.38) 58%, rgba(51,65,85,0.14) 65%, transparent 72%, transparent 100%)'
      : isV21
        ? 'linear-gradient(114deg, transparent 0%, transparent 26%, rgba(255,117,195,0.24) 35%, rgba(255,180,224,0.6) 43%, rgba(255,240,250,0.88) 50%, rgba(236,72,153,0.42) 58%, rgba(236,72,153,0.14) 65%, transparent 72%, transparent 100%)'
        : isV20
          ? 'linear-gradient(114deg, transparent 0%, transparent 26%, rgba(255,232,133,0.24) 35%, rgba(255,238,160,0.6) 43%, rgba(255,252,230,0.86) 50%, rgba(255,79,163,0.4) 58%, rgba(225,29,72,0.14) 65%, transparent 72%, transparent 100%)'
          : isV19
            ? 'linear-gradient(114deg, transparent 0%, transparent 26%, rgba(103,232,249,0.24) 35%, rgba(165,243,252,0.58) 43%, rgba(240,253,255,0.88) 50%, rgba(56,189,248,0.42) 58%, rgba(37,99,235,0.14) 65%, transparent 72%, transparent 100%)'
            : 'linear-gradient(114deg, transparent 0%, transparent 26%, rgba(255,214,92,0.22) 35%, rgba(255,222,115,0.58) 43%, rgba(255,242,165,0.85) 50%, rgba(212,130,255,0.4) 58%, rgba(212,130,255,0.12) 65%, transparent 72%, transparent 100%)';
    backgroundImage = `${edgeCrystal}, ${tierWave}, ${spec.baseGradient}`;
    backgroundSize = '255% 100%, 310% 100%, 100% 100%';
    glyphAnimClass = 'vip-name-legend';
    wrapperAnimClass = isV22
      ? 'vip-name-platinum-aura'
      : isV21
        ? 'vip-name-rose-aura'
        : isV20
          ? 'vip-name-imperial-aura'
          : isV19
            ? 'vip-name-diamond-aura'
            : 'vip-name-legend-aura';
  }

  const hasAnimatedAura = spec.tier === 'legendary' || spec.tier === 'obsidian';

  return (
    <span
      style={hasAnimatedAura ? undefined : { filter: spec.glowFilter }}
      className={`inline-flex items-center max-w-full min-w-0 align-middle ${wrapperAnimClass} ${wrapperClass}`}
    >
      <span
        style={{
          backgroundImage,
          backgroundSize,
          backgroundPosition: hasAnimatedAura
            ? '0% 0%, 0% 0%, 0% 0%'
            : spec.tier === 'shimmer' || spec.tier === 'glow_shimmer'
              ? '0% 0%, 0% 0%'
              : '0% 0%',
        }}
        className={`vip-name-glyph py-[1px] ${glyphAnimClass} ${
          truncate ? 'max-w-full truncate' : ''
        }`}
      >
        {display}
      </span>
    </span>
  );
});

export const VipBadge: React.FC<{ level: number; size?: 'xs' | 'sm' | 'md' | 'lg'; staticMode?: boolean }> = React.memo(({
  level,
  size = 'sm',
  staticMode = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [level]);

  if (level <= 0) return null;

  const clamped = Math.min(23, Math.max(1, Math.floor(level)));
  const usePngAsset = clamped >= 4 && clamped <= 18 && !imgFailed;
  const [c1, c2] = vipColors(clamped);

  const heightClass =
    size === 'lg'
      ? 'h-14'
      : size === 'md'
        ? 'h-9'
        : size === 'xs'
          ? 'h-[20px]'
          : 'h-[26px]';

  if (clamped === 23) {
    return (
      <span
        dir="ltr"
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${heightClass}`}
        title="VIP 23"
      >
        {/* Stark monochrome black & pure-white pulsing aura glow */}
        {!staticMode && (
          <>
            <span
              aria-hidden="true"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.3) 34%, rgba(0,0,0,0.82) 68%, transparent 86%)',
              }}
              className="pointer-events-none absolute -inset-2 rounded-full vip-badge-aura-obsidian"
            />
            <span
              aria-hidden="true"
              style={{
                border: '1px solid rgba(255,255,255,0.34)',
                boxShadow: '0 0 14px rgba(255,255,255,0.28), inset 0 0 10px rgba(0,0,0,0.85)',
              }}
              className="pointer-events-none absolute -inset-[3px] rounded-full opacity-70 vip-badge-aura-glow"
            />
          </>
        )}
        <svg
          viewBox="0 0 384 128"
          aria-label="VIP 23"
          style={
            staticMode
              ? undefined
              : {
                  filter:
                    'drop-shadow(0 0 11px rgba(255,255,255,0.78)) drop-shadow(0 3px 9px rgba(0,0,0,0.96))',
                }
          }
          className={`relative z-10 ${heightClass} w-auto overflow-visible`}
        >
          <defs>
            <linearGradient id="vip-bezel-v23" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="22%" stopColor="#E4E4E7" />
              <stop offset="46%" stopColor="#27272A" />
              <stop offset="68%" stopColor="#FFFFFF" />
              <stop offset="86%" stopColor="#71717A" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
            <linearGradient id="vip-plate-v23" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#000000" />
              <stop offset="28%" stopColor="#141417" />
              <stop offset="50%" stopColor="#050506" />
              <stop offset="72%" stopColor="#1C1C20" />
              <stop offset="100%" stopColor="#000000" />
            </linearGradient>
            <linearGradient id="vip-facet-v23" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="50%" stopColor="rgba(255,255,255,0.18)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
            <linearGradient id="vip-gloss-v23" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
              <stop offset="42%" stopColor="rgba(255,255,255,0.05)" />
              <stop offset="50%" stopColor="rgba(0,0,0,0.34)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.16)" />
            </linearGradient>
            <linearGradient id="vip-crown-v23" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="36%" stopColor="#E4E4E7" />
              <stop offset="70%" stopColor="#A1A1AA" />
              <stop offset="100%" stopColor="#18181B" />
            </linearGradient>
            <linearGradient id="vip-text-v23" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="45%" stopColor="#F4F4F5" />
              <stop offset="60%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#D4D4D8" />
            </linearGradient>
            <clipPath id="vip-clip-v23">
              <polygon points="40,36 344,36 368,62 346,112 38,112 16,62" />
            </clipPath>
          </defs>

          {/* Outer pitch-black shadow silhouette with crisp white hairline */}
          <polygon
            points="28,31 356,31 380,62 356,119 28,119 4,62"
            fill="#000000"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Primary sculpted white-chrome bevel */}
          <polygon
            points="33,34 351,34 373,62 351,114 33,114 11,62"
            fill="url(#vip-bezel-v23)"
            stroke="#000000"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Recessed pure black trench */}
          <polygon
            points="40,39 344,39 364,62 344,108 40,108 20,62"
            fill="#020203"
            stroke="url(#vip-bezel-v23)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Inner liquid-obsidian jewel plate */}
          <polygon
            points="45,43 339,43 357,62 339,104 45,104 27,62"
            fill="url(#vip-plate-v23)"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Subtle diamond-cut facet reflections */}
          <g clipPath="url(#vip-clip-v23)" opacity="0.9">
            <polygon points="95,43 155,43 120,104 60,104" fill="url(#vip-facet-v23)" />
            <polygon points="229,43 289,43 324,104 264,104" fill="url(#vip-facet-v23)" />
            <line x1="45" y1="62" x2="339" y2="62" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          </g>

          {/* Gloss top coat */}
          <polygon
            points="45,43 339,43 357,62 339,104 45,104 27,62"
            fill="url(#vip-gloss-v23)"
            clipPath="url(#vip-clip-v23)"
          />

          {/* Twin monochrome imperial chevron wings */}
          <polyline
            points="66,52 50,73.5 66,95"
            fill="none"
            stroke="url(#vip-bezel-v23)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="78,56 64,73.5 78,91"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.82"
          />
          <polyline
            points="318,52 334,73.5 318,95"
            fill="none"
            stroke="url(#vip-bezel-v23)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="306,56 320,73.5 306,91"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.82"
          />

          {/* Flanked white diamond studs */}
          <polygon points="86,73.5 92,67.5 98,73.5 92,79.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.2" />
          <polygon points="298,73.5 292,67.5 286,73.5 292,79.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.2" />

          {/* Corner white rivets */}
          <circle cx="48" cy="49" r="2.2" fill="#FFFFFF" />
          <circle cx="336" cy="49" r="2.2" fill="#FFFFFF" />
          <circle cx="48" cy="98" r="2.2" fill="#FFFFFF" />
          <circle cx="336" cy="98" r="2.2" fill="#FFFFFF" />

          {/* Fine monochrome divider bars */}
          <line x1="108" y1="49" x2="136" y2="49" stroke="#FFFFFF" strokeWidth="1.8" opacity="0.82" />
          <line x1="248" y1="49" x2="276" y2="49" stroke="#FFFFFF" strokeWidth="1.8" opacity="0.82" />
          <line x1="108" y1="98" x2="136" y2="98" stroke="#FFFFFF" strokeWidth="1.8" opacity="0.82" />
          <line x1="248" y1="98" x2="276" y2="98" stroke="#FFFFFF" strokeWidth="1.8" opacity="0.82" />

          {/* Grand 7-point Black & White Sovereign Crown */}
          <g>
            <polygon
              points="142,37 131,15 154,25 166,10 179,23 192,4 205,23 218,10 230,25 253,15 242,37"
              fill="url(#vip-crown-v23)"
              stroke="#000000"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Black enamel inner crown inlay */}
            <polygon
              points="151,33 145,21 161,28 172,18 184,27 192,13 200,27 212,18 223,28 239,21 233,33"
              fill="#000000"
              opacity="0.82"
            />
            <rect
              x="141"
              y="32"
              width="102"
              height="6.5"
              rx="3"
              fill="url(#vip-bezel-v23)"
              stroke="#000000"
              strokeWidth="1.8"
            />
            {/* Pure white tip pearls & sovereign diamond */}
            <circle cx="131" cy="14" r="3.4" fill="#FFFFFF" stroke="#000000" strokeWidth="1.4" />
            <circle cx="166" cy="9" r="3.6" fill="#E4E4E7" stroke="#000000" strokeWidth="1.4" />
            <circle cx="192" cy="3.5" r="4.4" fill="#FFFFFF" stroke="#000000" strokeWidth="1.5" />
            <circle cx="218" cy="9" r="3.6" fill="#E4E4E7" stroke="#000000" strokeWidth="1.4" />
            <circle cx="253" cy="14" r="3.4" fill="#FFFFFF" stroke="#000000" strokeWidth="1.4" />
            <polygon points="192,18 199,26 192,34 185,26" fill="#FFFFFF" stroke="#000000" strokeWidth="1.3" />
          </g>

          {/* Razor-sharp pure white italic typography */}
          <text
            x="192"
            y="86"
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="40"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="1.6"
            fill="url(#vip-text-v23)"
            stroke="#000000"
            strokeWidth="8"
            paintOrder="stroke fill"
          >
            VIP 23
          </text>
        </svg>

        {/* Crisp white diagonal sheen sweep clipped to plate */}
        {!staticMode && (
          <span
            aria-hidden="true"
            style={{
              clipPath: 'polygon(11% 28%, 89% 28%, 95% 49%, 89% 87%, 11% 87%, 5% 49%)',
            }}
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
          >
            <span
              style={{
                background:
                  'linear-gradient(106deg, transparent 0%, rgba(255,255,255,0.3) 26%, rgba(255,255,255,1) 50%, rgba(255,255,255,0.36) 74%, transparent 100%)',
              }}
              className="vip-badge-sheen vip-badge-sheen-obsidian"
            />
          </span>
        )}
      </span>
    );
  }

  if (clamped >= 19) {
    const isV22 = clamped === 22;
    const isV21 = clamped === 21;
    const isV20 = clamped === 20;
    const uid = isV22 ? 'v22' : isV21 ? 'v21' : isV20 ? 'v20' : 'v19';

    const badgeGlow = isV22
      ? 'drop-shadow(0 0 8px rgba(226,232,240,0.72)) drop-shadow(0 0 14px rgba(51,65,85,0.65)) drop-shadow(0 2px 5px rgba(0,0,0,0.65))'
      : isV21
        ? 'drop-shadow(0 0 9px rgba(255,117,195,0.8)) drop-shadow(0 0 16px rgba(236,72,153,0.52)) drop-shadow(0 2px 5px rgba(0,0,0,0.55))'
        : isV20
          ? 'drop-shadow(0 0 8px rgba(255,232,133,0.72)) drop-shadow(0 0 14px rgba(255,79,163,0.48)) drop-shadow(0 2px 5px rgba(0,0,0,0.55))'
          : 'drop-shadow(0 0 8px rgba(103,232,249,0.72)) drop-shadow(0 0 14px rgba(37,99,235,0.48)) drop-shadow(0 2px 5px rgba(0,0,0,0.55))';

    const sheenGradient = isV22
      ? 'linear-gradient(106deg, transparent 0%, rgba(226,232,240,0.28) 26%, rgba(255,255,255,0.92) 50%, rgba(148,163,184,0.32) 74%, transparent 100%)'
      : isV21
        ? 'linear-gradient(106deg, transparent 0%, rgba(255,214,238,0.26) 26%, rgba(255,255,255,0.92) 50%, rgba(255,117,195,0.32) 74%, transparent 100%)'
        : isV20
          ? 'linear-gradient(106deg, transparent 0%, rgba(255,246,196,0.22) 26%, rgba(255,255,255,0.88) 50%, rgba(255,140,192,0.28) 74%, transparent 100%)'
          : 'linear-gradient(106deg, transparent 0%, rgba(207,250,254,0.22) 26%, rgba(255,255,255,0.88) 50%, rgba(103,232,249,0.28) 74%, transparent 100%)';

    const accentStroke = isV22 ? '#E2E8F0' : isV21 ? '#FBCFE8' : isV20 ? '#FDE68A' : '#A5F3FC';
    const pipFill = isV22 ? '#F8FAFC' : isV21 ? '#FFF0F8' : isV20 ? '#FFF3B0' : '#E0F2FE';
    const tickStroke = isV22 ? '#CBD5E1' : isV21 ? '#F9A8D4' : isV20 ? '#FDE68A' : '#BAE6FD';

    return (
      <span
        dir="ltr"
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${heightClass}`}
        title={`VIP ${clamped}`}
      >
        {!staticMode && (
          <span
            aria-hidden="true"
            style={{
              background: isV22
                ? 'radial-gradient(ellipse at center, rgba(226,232,240,0.42) 0%, rgba(51,65,85,0.32) 55%, transparent 78%)'
                : isV21
                  ? 'radial-gradient(ellipse at center, rgba(255,117,195,0.48) 0%, rgba(236,72,153,0.26) 55%, transparent 78%)'
                  : isV20
                    ? 'radial-gradient(ellipse at center, rgba(255,232,133,0.44) 0%, rgba(255,79,163,0.24) 55%, transparent 78%)'
                    : 'radial-gradient(ellipse at center, rgba(103,232,249,0.42) 0%, rgba(37,99,235,0.24) 55%, transparent 78%)',
            }}
            className="pointer-events-none absolute -inset-1 rounded-full blur-[4px] vip-badge-aura-glow"
          />
        )}
        <svg
          viewBox="0 0 360 120"
          aria-label={`VIP ${clamped}`}
          style={staticMode ? undefined : { filter: badgeGlow }}
          className={`relative z-10 ${heightClass} w-auto overflow-visible`}
        >
          <defs>
            <linearGradient id={`vip-bezel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              {isV22 ? (
                <>
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="30%" stopColor="#CBD5E1" />
                  <stop offset="56%" stopColor="#64748B" />
                  <stop offset="82%" stopColor="#E2E8F0" />
                  <stop offset="100%" stopColor="#F8FAFC" />
                </>
              ) : isV21 ? (
                <>
                  <stop offset="0%" stopColor="#FFF0F8" />
                  <stop offset="30%" stopColor="#FF75C3" />
                  <stop offset="55%" stopColor="#FDE68A" />
                  <stop offset="80%" stopColor="#EC4899" />
                  <stop offset="100%" stopColor="#FBCFE8" />
                </>
              ) : isV20 ? (
                <>
                  <stop offset="0%" stopColor="#FFF7CC" />
                  <stop offset="30%" stopColor="#F5B82E" />
                  <stop offset="55%" stopColor="#FFF0A8" />
                  <stop offset="80%" stopColor="#B87614" />
                  <stop offset="100%" stopColor="#FFE57F" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#F0FDFF" />
                  <stop offset="32%" stopColor="#7DD3FC" />
                  <stop offset="56%" stopColor="#FFF3C4" />
                  <stop offset="82%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#E0F2FE" />
                </>
              )}
            </linearGradient>
            <linearGradient id={`vip-plate-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              {isV22 ? (
                <>
                  <stop offset="0%" stopColor="#0F172A" />
                  <stop offset="35%" stopColor="#334155" />
                  <stop offset="55%" stopColor="#475569" />
                  <stop offset="78%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#090D16" />
                </>
              ) : isV21 ? (
                <>
                  <stop offset="0%" stopColor="#500724" />
                  <stop offset="32%" stopColor="#BE185D" />
                  <stop offset="54%" stopColor="#FF4DA6" />
                  <stop offset="76%" stopColor="#9D174D" />
                  <stop offset="100%" stopColor="#3B071E" />
                </>
              ) : isV20 ? (
                <>
                  <stop offset="0%" stopColor="#3B0B24" />
                  <stop offset="34%" stopColor="#831843" />
                  <stop offset="54%" stopColor="#BE185D" />
                  <stop offset="76%" stopColor="#4C1D95" />
                  <stop offset="100%" stopColor="#1E0B24" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#081C3A" />
                  <stop offset="36%" stopColor="#0E4A7B" />
                  <stop offset="54%" stopColor="#0891B2" />
                  <stop offset="76%" stopColor="#1E3A8A" />
                  <stop offset="100%" stopColor="#09152E" />
                </>
              )}
            </linearGradient>
            <linearGradient id={`vip-gloss-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.44)" />
              <stop offset="48%" stopColor="rgba(255,255,255,0.08)" />
              <stop offset="52%" stopColor="rgba(0,0,0,0.12)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.1)" />
            </linearGradient>
            <linearGradient id={`vip-crown-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              {isV22 ? (
                <>
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="48%" stopColor="#CBD5E1" />
                  <stop offset="100%" stopColor="#334155" />
                </>
              ) : isV21 ? (
                <>
                  <stop offset="0%" stopColor="#FFF0F8" />
                  <stop offset="45%" stopColor="#FF75C3" />
                  <stop offset="100%" stopColor="#BE185D" />
                </>
              ) : isV20 ? (
                <>
                  <stop offset="0%" stopColor="#FFFBEB" />
                  <stop offset="45%" stopColor="#FBBF24" />
                  <stop offset="100%" stopColor="#B45309" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#F0FDFF" />
                  <stop offset="48%" stopColor="#67E8F9" />
                  <stop offset="100%" stopColor="#0284C7" />
                </>
              )}
            </linearGradient>
            <clipPath id={`vip-clip-${uid}`}>
              <polygon points="36,34 324,34 344,54 328,104 32,104 16,54" />
            </clipPath>
          </defs>

          {/* Outer dark shadow frame */}
          <polygon
            points="30,30 330,30 352,52 334,110 26,110 8,52"
            fill="#140E18"
            stroke="#09070D"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Double metallic gold / platinum / rose-gold bevel */}
          <polygon
            points="33,33 327,33 347,53 331,107 29,107 13,53"
            fill={`url(#vip-bezel-${uid})`}
            stroke="#2D1E08"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="39,38 321,38 338,55 324,101 36,101 22,55"
            fill="#1A1220"
            stroke={`url(#vip-bezel-${uid})`}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Inner jewel plate */}
          <polygon
            points="43,41 317,41 333,56 320,98 40,98 27,56"
            fill={`url(#vip-plate-${uid})`}
            stroke={accentStroke}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Gloss top reflection */}
          <polygon
            points="43,41 317,41 333,56 320,98 40,98 27,56"
            fill={`url(#vip-gloss-${uid})`}
            clipPath={`url(#vip-clip-${uid})`}
          />

          {/* Side chevron wings & diamond pips */}
          <polyline
            points="66,49 51,69 66,89"
            fill="none"
            stroke={accentStroke}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.82"
          />
          <polyline
            points="294,49 309,69 294,89"
            fill="none"
            stroke={accentStroke}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.82"
          />
          <polygon points="82,69 87,64 92,69 87,74" fill={pipFill} />
          <polygon points="278,69 273,64 268,69 273,74" fill={pipFill} />

          {/* Top & bottom precision ticks */}
          <line x1="94" y1="47" x2="114" y2="47" stroke={tickStroke} strokeWidth="2" opacity="0.75" />
          <line x1="246" y1="47" x2="266" y2="47" stroke={tickStroke} strokeWidth="2" opacity="0.75" />
          <line x1="94" y1="92" x2="114" y2="92" stroke={tickStroke} strokeWidth="2" opacity="0.75" />
          <line x1="246" y1="92" x2="266" y2="92" stroke={tickStroke} strokeWidth="2" opacity="0.75" />

          {/* Royal Crown seated on upper bezel */}
          {isV21 ? (
            <g>
              <polygon
                points="141,34 134,14 156,24 168,8 180,22 192,8 204,24 226,14 219,34"
                fill={`url(#vip-crown-${uid})`}
                stroke="#3B071E"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <rect x="141" y="31" width="78" height="6" rx="2.5" fill="#FBCFE8" stroke="#3B071E" strokeWidth="1.8" />
              <circle cx="134" cy="13" r="3.4" fill="#FFF0F8" stroke="#3B071E" strokeWidth="1.4" />
              <circle cx="168" cy="7" r="3.8" fill="#FDE68A" stroke="#3B071E" strokeWidth="1.4" />
              <circle cx="192" cy="7" r="3.8" fill="#FDE68A" stroke="#3B071E" strokeWidth="1.4" />
              <circle cx="226" cy="13" r="3.4" fill="#FFF0F8" stroke="#3B071E" strokeWidth="1.4" />
              <polygon points="180,18 186,25 180,32 174,25" fill="#FFFFFF" stroke="#3B071E" strokeWidth="1.2" />
            </g>
          ) : isV20 ? (
            <g>
              <polygon
                points="141,34 134,14 156,24 168,8 180,22 192,8 204,24 226,14 219,34"
                fill={`url(#vip-crown-${uid})`}
                stroke="#2D1606"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <rect x="141" y="31" width="78" height="6" rx="2.5" fill="#FDE68A" stroke="#2D1606" strokeWidth="1.8" />
              <circle cx="134" cy="13" r="3.4" fill="#FFFBEB" stroke="#2D1606" strokeWidth="1.4" />
              <circle cx="168" cy="7" r="3.8" fill="#FF4FA3" stroke="#2D1606" strokeWidth="1.4" />
              <circle cx="192" cy="7" r="3.8" fill="#FF4FA3" stroke="#2D1606" strokeWidth="1.4" />
              <circle cx="226" cy="13" r="3.4" fill="#FFFBEB" stroke="#2D1606" strokeWidth="1.4" />
              <polygon points="180,19 185,25 180,31 175,25" fill="#FF2E7E" stroke="#2D1606" strokeWidth="1.2" />
            </g>
          ) : (
            <g>
              <polygon
                points="146,34 140,14 163,24 180,7 197,24 220,14 214,34"
                fill={`url(#vip-crown-${uid})`}
                stroke="#0B1B34"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <rect x="146" y="31" width="68" height="6" rx="2.5" fill="#BAE6FD" stroke="#0B1B34" strokeWidth="1.8" />
              <circle cx="140" cy="13" r="3.4" fill="#F0FDFF" stroke="#0B1B34" strokeWidth="1.4" />
              <circle cx="180" cy="6" r="4.2" fill="#FFFBEB" stroke="#0B1B34" strokeWidth="1.4" />
              <circle cx="220" cy="13" r="3.4" fill="#F0FDFF" stroke="#0B1B34" strokeWidth="1.4" />
              <polygon points="180,19 185,25 180,31 175,25" fill="#38BDF8" stroke="#0B1B34" strokeWidth="1.2" />
            </g>
          )}

          {/* Bold Italic VIP Label */}
          <text
            x="180"
            y="81"
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="36"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="1.2"
            fill={isV22 ? '#F8FAFC' : isV21 ? '#FFF0F8' : isV20 ? '#FFFBEB' : '#F0FDFF'}
            stroke="#130E1A"
            strokeWidth="7"
            paintOrder="stroke fill"
          >
            {`VIP ${clamped}`}
          </text>
        </svg>

        {/* Animated crystalline sheen sweep clipped to plate */}
        {!staticMode && (
          <span
            aria-hidden="true"
            style={{
              clipPath: 'polygon(11% 28%, 89% 28%, 94% 46%, 89% 87%, 11% 87%, 6% 46%)',
            }}
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
          >
            <span
              style={{ background: sheenGradient }}
              className="vip-badge-sheen vip-badge-sheen-fast"
            />
          </span>
        )}
      </span>
    );
  }

  if (usePngAsset) {
    const badgeSrc =
      clamped === 16 ? `/assets/vip/vip-16.png?v=burgundy` : `/assets/vip/vip-${clamped}.png`;
    const isV16 = clamped === 16;
    const badgeGlow =
      clamped >= 18
        ? `drop-shadow(0 0 7px ${c1}aa) drop-shadow(0 0 12px rgba(168,85,247,0.45)) drop-shadow(0 2px 5px rgba(0,0,0,0.5))`
        : isV16
          ? `drop-shadow(0 0 8px rgba(184,29,70,0.82)) drop-shadow(0 0 14px rgba(229,185,116,0.38)) drop-shadow(0 2px 6px rgba(0,0,0,0.62))`
          : clamped >= 15
            ? `drop-shadow(0 0 6px ${c1}88) drop-shadow(0 2px 5px rgba(0,0,0,0.48))`
            : clamped >= 11
              ? `drop-shadow(0 0 4px ${c1}66) drop-shadow(0 2px 4px rgba(0,0,0,0.45))`
              : 'drop-shadow(0 2px 5px rgba(0,0,0,0.45))';

    const sheenGradient =
      clamped >= 18
        ? 'linear-gradient(106deg, transparent 0%, rgba(255,244,178,0.18) 28%, rgba(255,253,228,0.78) 50%, rgba(255,220,120,0.22) 72%, transparent 100%)'
        : isV16
          ? 'linear-gradient(106deg, transparent 0%, rgba(229,185,116,0.18) 26%, rgba(255,242,208,0.88) 49%, rgba(229,185,116,0.34) 62%, transparent 80%)'
          : clamped >= 15
            ? 'linear-gradient(106deg, transparent 0%, rgba(255,255,255,0.12) 28%, rgba(255,250,242,0.72) 50%, rgba(255,255,255,0.14) 72%, transparent 100%)'
            : 'linear-gradient(106deg, transparent 0%, rgba(255,255,255,0.08) 30%, rgba(255,255,255,0.56) 50%, rgba(255,255,255,0.08) 70%, transparent 100%)';

    return (
      <span
        dir="ltr"
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${heightClass}`}
        title={`VIP ${clamped}`}
      >
        {!staticMode && isV16 ? (
          <span
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(184,29,70,0.52) 0%, rgba(229,185,116,0.24) 48%, transparent 78%)',
            }}
            className="pointer-events-none absolute -inset-1.5 rounded-full blur-[5px] vip-badge-aura-burgundy"
          />
        ) : (
          !staticMode &&
          clamped >= 15 && (
            <span
              aria-hidden="true"
              style={{
                background:
                  clamped >= 18
                    ? `radial-gradient(ellipse at center, ${c1}40 0%, rgba(168,85,247,0.2) 55%, transparent 78%)`
                    : `radial-gradient(ellipse at center, ${c1}36 0%, transparent 75%)`,
              }}
              className="pointer-events-none absolute -inset-1 rounded-full blur-[4px] vip-badge-aura-glow"
            />
          )
        )}
        <img
          src={badgeSrc}
          alt={`VIP ${clamped}`}
          decoding="async"
          draggable={false}
          onError={() => setImgFailed(true)}
          style={staticMode ? undefined : { filter: badgeGlow }}
          className={`relative z-10 ${heightClass} w-auto object-contain`}
        />
        {!staticMode && clamped >= 7 && (
          <span
            aria-hidden="true"
            style={{
              WebkitMaskImage: `url(${badgeSrc})`,
              WebkitMaskSize: 'contain',
              WebkitMaskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center',
              maskImage: `url(${badgeSrc})`,
              maskSize: 'contain',
              maskRepeat: 'no-repeat',
              maskPosition: 'center',
            }}
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
          >
            <span
              style={{ background: sheenGradient }}
              className={`vip-badge-sheen ${clamped >= 15 ? 'vip-badge-sheen-fast' : ''}`}
            />
          </span>
        )}
        {!staticMode && isV16 && (size === 'md' || size === 'lg') && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-0.5 right-[18%] z-30 h-1.5 w-1.5 rounded-full bg-[#FFF2D0] shadow-[0_0_6px_#E5B974,0_0_10px_#B81D46] animate-pulse"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[6%] left-[16%] z-30 h-1 w-1 rounded-full bg-[#FFE4B5] shadow-[0_0_5px_#E5B974] animate-pulse"
              style={{ animationDelay: '0.9s' }}
            />
          </>
        )}
      </span>
    );
  }

  const sizeClass =
    size === 'lg'
      ? 'h-11 px-5 text-xl rounded-2xl border-2 gap-2'
      : size === 'md'
        ? 'h-7 px-3 text-sm rounded-xl border-[1.5px] gap-1.5'
        : size === 'xs'
          ? 'h-[18px] px-2 text-[9.5px] rounded-full border gap-1'
          : 'h-[22px] px-2.5 text-[11px] rounded-full border gap-1';

  const gemClass =
    size === 'lg'
      ? 'w-5 h-5'
      : size === 'md'
        ? 'w-3.5 h-3.5'
        : size === 'xs'
          ? 'w-2.5 h-2.5'
          : 'w-3 h-3';

  return (
    <span
      dir="ltr"
      title={`VIP ${clamped}`}
      style={{
        background: `linear-gradient(135deg, ${c1} 0%, ${c2} 55%, ${c1} 100%)`,
        borderColor: clamped <= 3 ? '#E2E8F0' : c1,
        boxShadow: `0 0 8px ${c1}66, 0 2px 6px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.42)`,
      }}
      className={`relative overflow-hidden inline-flex items-center justify-center font-black italic text-white tracking-wide shrink-0 select-none ${sizeClass}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent"
      />
      {!staticMode && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-1 left-0 w-4 room-vip-sheen"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)',
          }}
        />
      )}
      <svg viewBox="0 0 14 14" aria-hidden="true" className={`relative z-10 shrink-0 ${gemClass}`} fill="none">
        <path
          d="M7 1.2L12.6 5.6L7 12.8L1.4 5.6L7 1.2Z"
          fill="#FFFFFF"
          fillOpacity="0.92"
          stroke={clamped <= 3 ? '#475569' : '#1E1624'}
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
      <span className="relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
        VIP {clamped}
      </span>
    </span>
  );
});

export const SettingsSwitchRow: React.FC<{
  icon: React.ReactNode;
  iconClass?: string;
  iconBgClass?: string;
  title: string;
  subtitle?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}> = ({
  icon,
  iconClass = 'text-[#0D9488] dark:text-[#2DD4BF]',
  iconBgClass = 'bg-black/[0.04] dark:bg-white/[0.04]',
  title,
  subtitle,
  checked,
  onChange,
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => {
      hapticLight();
      onChange(!checked);
    }}
    className="group w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.03] active:bg-black/[0.04] dark:active:bg-white/[0.04] transition-colors text-right cursor-pointer disabled:opacity-50"
  >
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <span
        className={`w-9 h-9 rounded-xl ${iconBgClass} ${iconClass} flex items-center justify-center shrink-0`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <span className="text-[15px] font-extrabold text-[#15161D] dark:text-[#F4F4F7] block truncate">{title}</span>
        {subtitle && (
          <span className="text-xs text-[#5C6070] dark:text-[#8E8E9B] block truncate mt-0.5">{subtitle}</span>
        )}
      </div>
    </div>
    <span
      dir="ltr"
      className={`ios-switch-track w-[50px] h-[30px] rounded-full p-[3px] flex items-center shrink-0 ${
        checked
          ? 'bg-[#0D9488] dark:bg-[#2DD4BF] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]'
          : 'bg-[#D6D3CB] dark:bg-[#2F2F3B] shadow-[inset_0_1px_3px_rgba(0,0,0,0.2)]'
      }`}
    >
      <span
        className={`ios-switch-thumb w-6 h-6 rounded-full bg-white shadow-[0_2px_5px_rgba(0,0,0,0.26),0_0_1px_rgba(0,0,0,0.18)] ${
          checked ? 'translate-x-5 ios-switch-thumb-on' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);

export const PushSubView: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  footer,
  children,
  maxWidthClass = 'md:max-w-3xl',
}) => {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const renderedRef = useRef(rendered);
  renderedRef.current = rendered;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useBodyScrollLock(rendered && !closing);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) {
      setRendered(true);
      setClosing(false);
      setSwipeX(0);
      setSwiping(false);
      return;
    }
    if (renderedRef.current) {
      setClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
        setSwipeX(0);
      }, 240);
    }
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // iOS RTL edge swipe-to-go-back (drag leftward from left edge or rightward from edge)
  const handleEdgeTouchStart = (e: React.TouchEvent) => {
    if (typeof window === 'undefined' || window.innerWidth >= 768) return;
    const t = e.touches[0];
    // PushSubView enters from left edge (-100%), so dragging left edge inward or from right edge
    if (t.clientX <= 28 || t.clientX >= window.innerWidth - 28) {
      swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
    }
  };

  const handleEdgeTouchMove = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    if (!start) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    if (!swiping) {
      if (dy > 16 && dy > Math.abs(dx)) {
        swipeStartRef.current = null;
        return;
      }
      if (Math.abs(dx) > 8) {
        setSwiping(true);
      }
    }
    // Slide toward the left edge where the RTL pushed screen came from
    if (dx < 0) {
      setSwipeX(dx);
    } else if (start.x <= 28 && dx > 0) {
      setSwipeX(-dx * 0.25);
    }
  };

  const handleEdgeTouchEnd = () => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = Math.abs(swipeX) / elapsed;
    setSwiping(false);
    if (Math.abs(swipeX) > 96 || (velocity > 0.55 && Math.abs(swipeX) > 36)) {
      hapticLight();
      setSwipeX(0);
      onClose();
      return;
    }
    setSwipeX(0);
  };

  if (!rendered) return null;

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex flex-col md:items-center md:justify-center md:p-6"
    >
      <div
        className={`hidden md:block absolute inset-0 bg-black/75 backdrop-blur-sm ${
          closing
            ? 'animate-[fadeOut_0.2s_ease-in_forwards]'
            : 'animate-[fadeIn_0.2s_ease-out]'
        }`}
        onClick={onClose}
      />
      <div
        onTouchStart={handleEdgeTouchStart}
        onTouchMove={handleEdgeTouchMove}
        onTouchEnd={handleEdgeTouchEnd}
        style={
          swipeX !== 0
            ? { transform: `translate3d(${swipeX}px, 0, 0)` }
            : undefined
        }
        className={`relative z-10 w-full h-full md:h-auto ${maxWidthClass} md:max-h-[88dvh] flex flex-col bg-[#F5F3EE] dark:bg-[#07070A] md:bg-[#FAF8F4] md:dark:bg-[#111118] md:border md:border-black/[0.08] md:dark:border-white/[0.11] md:rounded-3xl shadow-[-16px_0_40px_rgba(0,0,0,0.28)] md:shadow-[0_24px_60px_rgba(20,20,30,0.18)] md:dark:shadow-[0_28px_80px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.1)] overflow-hidden ios-gpu ${
          swiping
            ? ''
            : 'transition-transform duration-300 ios-spring'
        } ${
          closing
            ? 'animate-[pushSlideOutRTL_0.24s_cubic-bezier(0.32,0.72,0,1)_forwards] md:animate-[modalScaleOut_0.2s_cubic-bezier(0.32,0.72,0,1)_forwards]'
            : 'animate-[pushSlideInRTL_0.34s_cubic-bezier(0.32,0.72,0,1)] md:animate-[modalScaleIn_0.26s_cubic-bezier(0.32,0.72,0,1)]'
        }`}
      >
        <header className="shrink-0 lux-glass border-b border-black/[0.06] dark:border-white/[0.07] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-5 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2 min-h-[58px]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="رجوع"
              className="min-w-[44px] min-h-[44px] rounded-2xl hover:bg-black/[0.05] dark:hover:bg-white/[0.06] active:scale-95 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center transition-all ios-spring cursor-pointer shrink-0"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-black text-[#15161D] dark:text-white truncate leading-tight">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          {headerAction ? (
            <div className="shrink-0">{headerAction}</div>
          ) : (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="hidden md:flex min-w-[40px] min-h-[40px] rounded-2xl bg-black/[0.04] hover:bg-black/[0.08] text-[#5C6070] hover:text-[#15161D] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] dark:text-[#9A9AA6] dark:hover:text-white items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-black/[0.06] dark:border-white/[0.06] bg-white/95 dark:bg-[#121217]/95 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export const BottomSheetModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  backdropBlur?: boolean;
  zIndexClass?: string;
}> = ({ open, onClose, title, subtitle, footer, children, maxWidthClass = 'md:max-w-lg', backdropBlur = true, zIndexClass = 'z-[70]' }) => {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ y: number; time: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const renderedRef = useRef(rendered);
  renderedRef.current = rendered;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useBodyScrollLock(rendered && !closing);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) {
      setRendered(true);
      setClosing(false);
      setDragY(0);
      setDragging(false);
      startRef.current = null;
      return;
    }
    if (renderedRef.current) {
      setClosing(true);
      setDragging(false);
      startRef.current = null;
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
        setDragY(0);
      }, 240);
    }
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (scrollRef.current && scrollRef.current.scrollTop > 4) return;
    startRef.current = { y: e.touches[0].clientY, time: Date.now() };
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = startRef.current;
    if (!start) return;
    const delta = e.touches[0].clientY - start.y;
    if (delta > 0) {
      setDragY(Math.min(delta, 380));
    } else {
      // Soft iOS rubber-band pull resistance upward
      setDragY(-Math.pow(Math.abs(delta), 0.72) * 0.6);
    }
  };

  const handleTouchEnd = () => {
    const start = startRef.current;
    startRef.current = null;
    if (!start) return;
    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = dragY / elapsed;
    setDragging(false);
    // Flick dismiss OR drag past threshold (feels just like native iOS sheet!)
    if (dragY > 92 || (velocity > 0.5 && dragY > 28)) {
      hapticLight();
      setDragY(0);
      onClose();
      return;
    }
    setDragY(0);
  };

  if (!rendered) return null;

  const backdropOpacity = dragY > 0 ? Math.max(0.18, 1 - dragY / 320) : undefined;

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 ${zIndexClass} flex items-end md:items-center justify-center p-0 md:p-4`}
    >
      <div
        style={{ opacity: backdropOpacity }}
        className={`absolute inset-0 ${
          backdropBlur ? 'bg-black/75 backdrop-blur-sm' : 'bg-black/82'
        } transition-opacity duration-200 ${
          closing
            ? 'animate-[fadeOut_0.22s_ease-in_forwards]'
            : 'animate-[fadeIn_0.22s_ease-out]'
        }`}
        onClick={onClose}
      />
      <div
        style={
          dragY !== 0 && !closing
            ? { transform: `translate3d(0, ${dragY}px, 0)` }
            : undefined
        }
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90dvh] flex flex-col bg-gradient-to-b from-[#FFFFFF] via-[#FAF8F4] to-[#F4F1EA] dark:from-[#1B1B26] dark:via-[#13131B] dark:to-[#0E0E14] border border-black/[0.09] dark:border-white/[0.12] rounded-t-3xl md:rounded-3xl shadow-[0_24px_60px_rgba(20,20,30,0.2)] dark:shadow-[0_28px_80px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden ios-gpu ${
          dragging ? '' : 'transition-transform duration-300 ios-spring'
        } ${
          closing
            ? 'animate-[sheetSlideDown_0.24s_cubic-bezier(0.32,0.72,0,1)_forwards] md:animate-[modalScaleOut_0.2s_cubic-bezier(0.32,0.72,0,1)_forwards]'
            : 'animate-[sheetSlideUp_0.36s_cubic-bezier(0.32,0.72,0,1)] md:animate-[modalScaleIn_0.26s_cubic-bezier(0.32,0.72,0,1)]'
        }`}
      >
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div className="md:hidden w-10 h-1 bg-black/20 dark:bg-white/25 rounded-full mx-auto mt-2.5 mb-1.5" />
          {(title || subtitle) && (
            <div className="flex items-center justify-between gap-3 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] py-3 border-b border-black/[0.06] dark:border-white/[0.07]">
              <div className="min-w-0">
                {title && (
                  <h3 className="font-display text-lg font-black text-[#15161D] dark:text-white truncate">{title}</h3>
                )}
                {subtitle && (
                  <p className="text-xs text-[#5C6070] dark:text-[#9A9AA6] mt-0.5 truncate">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-black/[0.04] hover:bg-black/[0.08] text-[#5C6070] hover:text-[#15161D] dark:bg-white/[0.04] dark:hover:bg-white/[0.1] dark:text-[#9A9AA6] dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
        <div
          ref={scrollRef}
          className={`overflow-y-auto overscroll-contain min-h-0 flex-1 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-5 ${
            footer ? 'pb-5' : 'pb-[calc(1.25rem+env(safe-area-inset-bottom))]'
          }`}
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-black/[0.06] dark:border-white/[0.07] bg-white/95 dark:bg-[#121217]/95 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
};

export const PickerSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: readonly string[];
  selected: string;
  onSelect: (value: string) => void;
  columns?: 1 | 2;
}> = ({ open, onClose, title, subtitle, options, selected, onSelect, columns = 2 }) => (
  <BottomSheetModal
    open={open}
    onClose={onClose}
    title={title}
    subtitle={subtitle}
    footer={
      <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
        إغلاق
      </SecondaryButton>
    }
  >
    <div className={columns === 2 ? 'grid grid-cols-2 gap-2.5' : 'space-y-2'}>
      {options.map((item) => {
        const isSelected = item === selected;
        return (
          <button
            key={item}
            type="button"
            onClick={() => {
              onSelect(item);
              onClose();
            }}
            className={`min-h-[48px] px-4 rounded-2xl text-sm font-bold flex items-center justify-between gap-2 border transition-all cursor-pointer ${
              isSelected
                ? 'bg-[#0D9488]/12 dark:bg-[#2DD4BF]/18 border-[#0D9488]/60 dark:border-[#2DD4BF]/70 text-[#0F766E] dark:text-[#2DD4BF]'
                : 'bg-white dark:bg-[#1C1C23] border-black/[0.08] dark:border-white/[0.07] text-[#15161D] dark:text-white hover:border-black/20 dark:hover:border-white/20'
            }`}
          >
            <span className="truncate">{item}</span>
            {isSelected && <Check className="w-4 h-4 shrink-0" />}
          </button>
        );
      })}
    </div>
  </BottomSheetModal>
);

export const ConfirmDialogModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'teal' | 'gold';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}> = ({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  cancelLabel = 'إلغاء',
  tone = 'teal',
  loading = false,
  onConfirm,
}) => (
  <BottomSheetModal
    open={open}
    onClose={onClose}
    title={title}
    maxWidthClass="md:max-w-md"
    zIndexClass="z-[75]"
    footer={
      <div className="grid grid-cols-2 gap-2.5">
        <SecondaryButton variant="neutral" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </SecondaryButton>
        {tone === 'gold' ? (
          <GoldButton onClick={() => void onConfirm()} disabled={loading}>
            {loading ? 'جاري التنفيذ...' : confirmLabel}
          </GoldButton>
        ) : (
          <SecondaryButton
            variant={tone === 'danger' ? 'danger' : 'teal'}
            onClick={() => void onConfirm()}
            disabled={loading}
          >
            {loading ? 'جاري التنفيذ...' : confirmLabel}
          </SecondaryButton>
        )}
      </div>
    }
  >
    <p className="text-sm text-[#2D303A] dark:text-[#E4E4EA] leading-relaxed">{message}</p>
  </BottomSheetModal>
);

interface ToastItem {
  id: number;
  message: string;
  tone: 'gold' | 'error' | 'success';
}

const ToastContext = createContext<{
  showToast: (message: string, tone?: 'gold' | 'error' | 'success') => void;
}>({ showToast: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, tone: 'gold' | 'error' | 'success' = 'gold') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const toastContextValue = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={toastContextValue}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] flex flex-col gap-2 w-[90%] max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-2xl border backdrop-blur-md shadow-xl flex items-center gap-2.5 text-sm font-semibold pointer-events-auto animate-[modalScaleIn_0.18s_ease-out] ${
              t.tone === 'error'
                ? 'bg-[#2A1417]/95 border-[#E5484D]/60 text-[#FFD8DA]'
                : t.tone === 'success'
                  ? 'bg-[#12261D]/95 border-[#3DD68C]/50 text-[#D8FFF0]'
                  : 'bg-[#1E1C27]/95 border-[#F5B82E]/50 text-[#F7F3E8]'
            }`}
          >
            {t.tone === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-[#E5484D] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
            )}
            <span className="leading-snug">{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  return useContext(ToastContext);
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { hasError: true, message: err.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A0A0F] text-[#F7F3E8] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#E5484D]/15 border border-[#E5484D]/40 flex items-center justify-center mb-4">
            <AlertTriangle className="w-8 h-8 text-[#E5484D]" />
          </div>
          <h2 className="font-display text-2xl font-bold mb-2">حدث خطأ غير متوقع</h2>
          <p className="text-sm text-[#9A9AA6] max-w-md mb-6">
            تعذر إكمال العملية الحالية. يمكنك إعادة تحميل الواجهة للمتابعة.
          </p>
          <GoldButton onClick={() => window.location.reload()}>إعادة تحميل التطبيق</GoldButton>
        </div>
      );
    }
    return this.props.children;
  }
}

export const PublicIdBadge: React.FC<{
  publicId: number | string | null | undefined;
  styleId?: PublicIdStyleId | string | null;
  size?: 'xs' | 'sm' | 'md';
  showCopy?: boolean;
  forceGlow?: boolean;
  bare?: boolean;
  onClick?: () => void;
  id?: string;
  className?: string;
}> = ({
  publicId,
  styleId,
  size = 'sm',
  showCopy = false,
  forceGlow = false,
  bare = true,
  onClick,
  id,
  className = '',
}) => {
  const [bursting, setBursting] = useState(false);
  const spec = resolvePublicIdStyle(styleId);
  const formatted = formatPublicId(publicId);
  const isSpecialId = forceGlow || spec.id !== 'default' || isNonRandomPublicId(publicId);

  const handleTap = () => {
    setBursting(true);
    window.setTimeout(() => setBursting(false), 540);
    onClick?.();
  };

  if (bare) {
    const bareSizeClass =
      size === 'xs'
        ? 'text-[11px] gap-1'
        : size === 'md'
          ? 'text-[14.5px] gap-1.5'
          : 'text-[13px] gap-1.5';

    const bareContent = (
      <>
        <span className="font-bold text-[0.82em] text-[#6B7080] dark:text-[#8E8E9B] tracking-wide">
          ID
        </span>
        <span className="relative inline-flex items-center isolate">
          <span aria-hidden="true" className="public-id-bare-halo" />
          <span
            dir="ltr"
            className="public-id-glow-digits relative z-[1] font-mono font-black tabular-nums tracking-[0.07em]"
          >
            {formatted}
          </span>
        </span>
        {showCopy && (
          <Copy
            className={`text-[#6B7080] dark:text-[#8E8E9B] group-hover:text-[#0D9488] dark:group-hover:text-[#2DD4BF] transition-colors shrink-0 ${
              size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5'
            }`}
          />
        )}
      </>
    );

    const bareClasses = `public-id-bare public-id-badge--${spec.id} group inline-flex items-center bg-transparent border-0 shadow-none p-0 transition-transform active:scale-[0.97] ${bareSizeClass} ${
      onClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/60 rounded' : ''
    } ${className}`;

    if (onClick) {
      return (
        <button
          type="button"
          id={id}
          onClick={handleTap}
          title={`نسخ المعرّف: ${formatted}`}
          className={bareClasses}
        >
          {bareContent}
        </button>
      );
    }

    return (
      <span id={id} className={bareClasses}>
        {bareContent}
      </span>
    );
  }

  if (isSpecialId) {
    const plaqueSizeClass =
      size === 'xs'
        ? 'gap-1.5 ps-1 pe-2 py-[2px]'
        : size === 'md'
          ? 'gap-2.5 ps-1.5 pe-3 py-[4px]'
          : 'gap-2 ps-1 pe-2.5 py-[3px]';

    const chipSizeClass =
      size === 'xs'
        ? 'h-[16px] px-1.5 text-[9px] rounded-full'
        : size === 'md'
          ? 'h-[24px] px-2.5 text-[11px] rounded-full'
          : 'h-[20px] px-2 text-[10px] rounded-full';

    const digitSizeClass =
      size === 'xs'
        ? 'text-[11px] tracking-[0.06em]'
        : size === 'md'
          ? 'text-[16px] sm:text-[17px] tracking-[0.08em]'
          : 'text-[13px] tracking-[0.07em]';

    const glowContent = (
      <>
        <span aria-hidden="true" className="public-id-glow-glass" />
        {size !== 'xs' && (
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            fill="currentColor"
            className={`public-id-glow-sparkle ${
              size === 'md' ? 'w-3 h-3 -top-1.5 -right-1' : 'w-2.5 h-2.5 -top-1 -right-0.5'
            }`}
          >
            <path d="M6 0L7.45 4.55L12 6L7.45 7.45L6 12L4.55 7.45L0 6L4.55 4.55L6 0Z" />
          </svg>
        )}
        {size === 'md' && (
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            fill="currentColor"
            className="public-id-glow-sparkle public-id-glow-sparkle--b w-2.5 h-2.5 -bottom-1 left-2.5"
          >
            <path d="M6 0L7.45 4.55L12 6L7.45 7.45L6 12L4.55 7.45L0 6L4.55 4.55L6 0Z" />
          </svg>
        )}
        <span className={`public-id-glow-chip ${chipSizeClass} shrink-0`}>ID</span>
        <span
          dir="ltr"
          className={`public-id-glow-digits font-mono font-black tabular-nums ${digitSizeClass}`}
        >
          {formatted}
        </span>
        {showCopy && (
          <Copy
            className={`relative z-[1] text-white/80 opacity-85 shrink-0 ${
              size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3'
            }`}
          />
        )}
      </>
    );

    const glowClasses = `public-id-glow public-id-badge--${spec.id} ${plaqueSizeClass} ${
      bursting ? 'public-id-glow--burst' : ''
    } ${onClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/60' : ''} ${className}`;

    if (onClick) {
      return (
        <button
          type="button"
          id={id}
          onClick={handleTap}
          title={`نسخ المعرّف المميز: ${formatted}`}
          className={glowClasses}
        >
          {glowContent}
        </button>
      );
    }

    return (
      <span id={id} className={glowClasses}>
        {glowContent}
      </span>
    );
  }

  const sizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px]'
      : size === 'md'
        ? 'px-3 py-1 text-[12px]'
        : 'px-2.5 py-0.5 text-[11px]';

  const interactiveClass = onClick
    ? 'public-id-badge--interactive cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/60'
    : 'public-id-badge--interactive';

  const content = (
    <>
      <span className="public-id-badge-prefix">ID</span>
      <span dir="ltr" className="font-mono font-extrabold tabular-nums tracking-wider">
        {formatted}
      </span>
      {showCopy && <Copy className="w-3 h-3 opacity-75 shrink-0" />}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        id={id}
        onClick={handleTap}
        title={`نسخ المعرّف: ${formatted}`}
        className={`public-id-badge public-id-badge--${spec.id} ${interactiveClass} ${sizeClass} ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      id={id}
      className={`public-id-badge public-id-badge--${spec.id} ${interactiveClass} ${sizeClass} ${className}`}
    >
      {content}
    </span>
  );
};

const StaffCrestEmblem: React.FC<{
  icon: 'crown' | 'shield_crown' | 'shield_check' | 'star_shield' | 'headset' | 'sparkles';
  accent: string;
  secondary: string;
  className?: string;
}> = ({ icon, accent, secondary, className = 'w-6 h-6' }) => {
  if (icon === 'crown') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
        <path
          d="M4 21.5L2.5 11L9.5 15.5L16 6.5L22.5 15.5L29.5 11L28 21.5H4Z"
          fill={accent}
          stroke={secondary}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M9.5 15.5L16 9L22.5 15.5L16 20L9.5 15.5Z" fill="#FFFFFF" fillOpacity="0.42" />
        <rect x="4.5" y="21.5" width="23" height="3.2" rx="1.6" fill="#FFF8DC" stroke={secondary} strokeWidth="1.2" />
        <circle cx="16" cy="5.5" r="2" fill="#FFFFFF" />
        <circle cx="2.8" cy="10.2" r="1.5" fill="#FFF6CF" />
        <circle cx="29.2" cy="10.2" r="1.5" fill="#FFF6CF" />
        <circle cx="16" cy="16" r="1.9" fill={secondary} stroke="#FFFFFF" strokeWidth="0.9" />
      </svg>
    );
  }
  if (icon === 'shield_crown') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
        <path
          d="M16 3L26.5 7.5V15.5C26.5 22.1 21.9 26.8 16 29C10.1 26.8 5.5 22.1 5.5 15.5V7.5L16 3Z"
          fill={secondary}
          stroke={accent}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M16 5.4L24.2 8.9V15.2C24.2 20.5 20.6 24.4 16 26.3C11.4 24.4 7.8 20.5 7.8 15.2V8.9L16 5.4Z"
          fill="#000000"
          fillOpacity="0.28"
          stroke="#FFFFFF"
          strokeOpacity="0.25"
          strokeWidth="0.8"
        />
        <path
          d="M10.5 18.8L9.6 12.6L13.1 15L16 10.6L18.9 15L22.4 12.6L21.5 18.8H10.5Z"
          fill={accent}
        />
        <rect x="11" y="18.6" width="10" height="1.8" rx="0.9" fill="#FFF2D0" />
      </svg>
    );
  }
  if (icon === 'shield_check') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
        <path
          d="M16 3L26.5 7.5V15.5C26.5 22.1 21.9 26.8 16 29C10.1 26.8 5.5 22.1 5.5 15.5V7.5L16 3Z"
          fill={secondary}
          stroke={accent}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M11.2 16.2L14.6 19.6L21.2 12.6"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="7.4" r="1.3" fill={accent} />
      </svg>
    );
  }
  if (icon === 'star_shield') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
        <path
          d="M16 3L26.5 7.5V15.5C26.5 22.1 21.9 26.8 16 29C10.1 26.8 5.5 22.1 5.5 15.5V7.5L16 3Z"
          fill={secondary}
          stroke={accent}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M16 9.5L18.1 13.8L22.8 14.5L19.4 17.8L20.2 22.4L16 20.2L11.8 22.4L12.6 17.8L9.2 14.5L13.9 13.8L16 9.5Z"
          fill={accent}
        />
      </svg>
    );
  }
  if (icon === 'headset') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
        <path
          d="M7.5 16.5V15C7.5 10.3 11.3 6.5 16 6.5C20.7 6.5 24.5 10.3 24.5 15V16.5"
          stroke={accent}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <rect x="5.5" y="15" width="4.6" height="8" rx="2.3" fill={accent} stroke={secondary} strokeWidth="1.1" />
        <rect x="21.9" y="15" width="4.6" height="8" rx="2.3" fill={accent} stroke={secondary} strokeWidth="1.1" />
        <path d="M24 22.5C24 25 21.5 26 18 26H16" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="15" cy="26" r="1.6" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
      <path
        d="M16 4L18.8 12.6L27.5 15.5L18.8 18.4L16 27L13.2 18.4L4.5 15.5L13.2 12.6L16 4Z"
        fill={accent}
        stroke="#FFFFFF"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <circle cx="24.5" cy="7.5" r="1.9" fill="#FDE68A" />
      <circle cx="7.5" cy="23.5" r="1.4" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  );
};

export const StaffProfileBanner: React.FC<{
  badgeId?: string | null;
  customTitle?: string | null;
  variant?: 'banner' | 'compact' | 'pill';
  className?: string;
}> = React.memo(({ badgeId, customTitle, variant = 'banner', className = '' }) => {
  const spec = resolveStaffBadge(badgeId, customTitle);
  if (!spec) return null;

  const isSovereign = spec.id === 'founder' || spec.id === 'director';

  if (variant === 'pill') {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center rounded-full p-[1px] overflow-hidden select-none ${className}`}
        style={{
          background: spec.borderCss,
          boxShadow: `0 0 8px ${spec.accentHex}4d, 0 1px 4px rgba(0,0,0,0.45)`,
        }}
        title={spec.displayTitle}
      >
        <span
          className="relative inline-flex items-center gap-1 rounded-full px-2 py-[1.5px] text-[9.5px] font-black leading-tight whitespace-nowrap overflow-hidden"
          style={{
            background: spec.bgCss,
            color: spec.textHex,
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 staff-banner-texture opacity-70"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-y-1 left-0 w-6 staff-banner-sheen"
            style={{
              background: `linear-gradient(90deg, transparent, ${spec.accentHex}66, rgba(255,255,255,0.65), transparent)`,
            }}
          />
          <StaffCrestEmblem
            icon={spec.icon}
            accent={spec.accentHex}
            secondary={spec.secondaryHex}
            className="w-3 h-3 relative z-10 shrink-0"
          />
          <span
            className="relative z-10"
            style={{
              backgroundImage: spec.titleGradientCss,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            {spec.displayTitle}
          </span>
        </span>
      </span>
    );
  }

  const isCompact = variant === 'compact';

  return (
    <div
      className={`relative inline-flex w-fit max-w-full overflow-hidden select-none ${
        isCompact ? 'rounded-[11px] p-[1px]' : 'rounded-[12px] p-[1px]'
      } ${className}`}
      style={{
        background: spec.borderCss,
        boxShadow: isCompact
          ? `0 0 12px ${spec.accentHex}38, 0 3px 10px rgba(0,0,0,0.52)`
          : `0 0 16px ${spec.accentHex}44, 0 4px 14px rgba(0,0,0,0.55)`,
      }}
      title={spec.subtitle}
    >
      <div
        className={`relative flex items-center justify-between gap-2 overflow-hidden ${
          isCompact
            ? 'rounded-[10px] px-2 py-[4px]'
            : 'rounded-[11px] px-2.5 py-[5px]'
        }`}
        style={{ background: spec.bgCss }}
      >
        {/* Minted engraved guilloche texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 staff-banner-texture opacity-90"
        />

        {/* Soft upper satin bevel reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[52%] bg-gradient-to-b from-white/[0.14] via-white/[0.04] to-transparent"
        />

        {/* Bottom metallic hairline reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 bottom-0 h-px opacity-55"
          style={{
            background: `linear-gradient(90deg, transparent, ${spec.accentHex}, transparent)`,
          }}
        />

        {/* Ambient right breathing glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 w-16 h-16 rounded-full blur-xl opacity-38 staff-banner-aura"
          style={{ background: spec.accentHex }}
        />

        {/* Silky sweeping diagonal sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-3 left-0 w-16 staff-banner-sheen"
          style={{
            background: `linear-gradient(90deg, transparent, ${spec.accentHex}48, rgba(255,255,255,0.6), transparent)`,
          }}
        />

        {/* Sovereign jewel micro-glint */}
        {isSovereign && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 left-[30%] w-1 h-1 rotate-45 rounded-[0.5px] staff-banner-glint"
            style={{
              backgroundColor: '#FFFFFF',
              boxShadow: `0 0 6px ${spec.accentHex}`,
            }}
          />
        )}

        {/* Compact Emblem + Title */}
        <div className="relative z-10 flex items-center gap-1.5 min-w-0">
          <div
            className={`relative flex items-center justify-center shrink-0 p-[1px] ${
              isCompact ? 'w-[22px] h-[22px] rounded-[7px]' : 'w-[26px] h-[26px] rounded-[8px]'
            }`}
            style={{
              background: spec.borderCss,
              boxShadow: `0 0 10px ${spec.accentHex}48, 0 2px 5px rgba(0,0,0,0.5)`,
            }}
          >
            <div
              className={`relative w-full h-full flex items-center justify-center overflow-hidden ${
                isCompact ? 'rounded-[6px]' : 'rounded-[7px]'
              }`}
              style={{
                background: `radial-gradient(circle at 30% 25%, ${spec.accentHex}42, rgba(0,0,0,0.72) 74%)`,
              }}
            >
              <StaffCrestEmblem
                icon={spec.icon}
                accent={spec.accentHex}
                secondary={spec.secondaryHex}
                className={
                  isCompact
                    ? 'w-3.5 h-3.5 room-vip-crown-pulse'
                    : 'w-4 h-4 room-vip-crown-pulse'
                }
              />
            </div>
          </div>

          <div className="min-w-0 flex items-center gap-1">
            <span
              className={`font-black leading-none truncate whitespace-nowrap ${
                isCompact ? 'text-[11px]' : 'text-[12px]'
              }`}
              style={{
                backgroundImage: spec.titleGradientCss,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.75))',
              }}
            >
              {spec.displayTitle}
            </span>
            <CheckCircle2
              className={`${isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0`}
              style={{
                color: spec.accentHex,
                filter: `drop-shadow(0 0 4px ${spec.accentHex}88)`,
              }}
            />
          </div>
        </div>

        {/* Tiny embossed metallic official seal */}
        <span
          className="relative z-10 shrink-0 inline-flex items-center rounded-full p-[1px]"
          style={{
            background: spec.borderCss,
            boxShadow: `0 0 7px ${spec.accentHex}38`,
          }}
        >
          <span
            className={`inline-flex items-center gap-1 rounded-full font-black leading-none whitespace-nowrap ${
              isCompact ? 'px-1.5 py-[2px] text-[8px]' : 'px-2 py-[2.5px] text-[8.5px]'
            }`}
            style={{
              background: 'rgba(10, 10, 14, 0.78)',
              color: spec.accentHex,
            }}
          >
            <span
              className="w-1 h-1 rounded-full shrink-0"
              style={{
                backgroundColor: spec.accentHex,
                boxShadow: `0 0 4px ${spec.accentHex}`,
              }}
            />
            {spec.sealLabel}
          </span>
        </span>
      </div>
    </div>
  );
});


