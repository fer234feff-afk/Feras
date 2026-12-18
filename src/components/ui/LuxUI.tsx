import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  X,
} from 'lucide-react';
import {
  PublicIdStyleId,
  formatPublicId,
  isNonRandomPublicId,
  resolvePublicIdStyle,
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
      className={`relative overflow-hidden lux-gold-gradient text-black font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,184,46,0.28),inset_0_1px_0_rgba(255,255,255,0.55)] hover:brightness-105 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE68A] transition-all duration-150 disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${sizeClass} ${className}`}
    >
      {children}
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
      ? 'lux-teal-gradient text-black font-black shadow-[0_8px_24px_rgba(45,212,191,0.26),inset_0_1px_0_rgba(255,255,255,0.5)] hover:brightness-105'
      : variant === 'danger'
        ? 'bg-[#E5484D]/14 border border-[#E5484D]/45 text-[#FF8C90] hover:bg-[#E5484D]/22 font-extrabold'
        : variant === 'ghost'
          ? 'bg-transparent text-[#9A9AA6] hover:text-white hover:bg-white/[0.04] font-bold'
          : 'bg-[#191922] border border-white/[0.09] text-white hover:border-white/25 hover:bg-[#22222E] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] font-extrabold';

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
    <h3 className="font-display text-lg font-extrabold text-white">{title}</h3>
    {trailing}
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[36px] px-2 text-xs font-bold text-[#2DD4BF] hover:text-[#5EEAD4] inline-flex items-center gap-1 cursor-pointer"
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
  <div className={`space-y-1.5 ${className}`}>
    {label && <p className="text-xs font-extrabold text-[#7C7C88] px-1">{label}</p>}
    <div className="lux-surface rounded-2xl overflow-hidden divide-y divide-white/[0.05]">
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
  iconClass = 'text-[#2DD4BF]',
  iconBgClass = 'bg-white/[0.04]',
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
    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] active:bg-white/[0.05] focus-visible:outline-none focus-visible:bg-white/[0.04] transition-colors text-right cursor-pointer disabled:opacity-50"
  >
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <span
        className={`w-9 h-9 rounded-xl ${iconBgClass} ${iconClass} flex items-center justify-center shrink-0`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <span className="text-[15px] font-extrabold text-[#F4F4F7] block truncate">{title}</span>
        {subtitle && (
          <span className="text-xs text-[#8E8E9B] block truncate mt-0.5">{subtitle}</span>
        )}
      </div>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {rightBadge}
      {!hideChevron && <ChevronLeft className="w-4 h-4 text-[#7C7C88]" />}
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
          ? 'bg-[#E5484D]/14 border border-[#E5484D]/35 text-[#FF8C90] hover:bg-[#E5484D]/22 font-extrabold'
          : variant === 'ghost'
            ? 'bg-transparent text-[#9A9AA6] hover:text-white hover:bg-white/[0.04] font-bold'
            : 'bg-[#1C1C23] border border-white/[0.07] hover:border-white/20 hover:bg-[#22222B] text-white font-bold';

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
      className={`inline-flex items-center gap-1 bg-[#121218]/90 p-1 rounded-2xl border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${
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
              ? 'bg-[#22222D] text-[#2DD4BF] font-black shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
              : 'lux-teal-gradient text-black font-black shadow-[0_3px_12px_rgba(45,212,191,0.26)]';

        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer ${
              active ? activeClass : 'text-[#9A9AA6] hover:text-white font-bold'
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
  if (vipLevel >= 16) {
    return {
      tier: 6,
      title: 'موجات الإمبراطورية (V16–V18)',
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
          style={{ color: spec.baseColor }}
          className={truncate ? 'inline-block max-w-full truncate' : 'inline-block'}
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
    const strongBeam = `linear-gradient(108deg, transparent 0%, transparent 26%, rgba(255,255,255,0.12) 33%, rgba(255,255,255,0.3) 39%, transparent 43%, rgba(255,255,255,0.36) 46%, ${spec.highlightColor} 51%, rgba(255,255,255,0.36) 56%, transparent 61%, rgba(255,255,255,0.18) 66%, transparent 72%, transparent 100%)`;
    backgroundImage = `${strongBeam}, ${spec.baseGradient}`;
    backgroundSize = '290% 100%, 100% 100%';
    glyphAnimClass = 'vip-name-shimmer-strong';
  } else if (spec.tier === 'legendary') {
    const edgeCrystal = `linear-gradient(106deg, transparent 0%, transparent 37%, rgba(255,253,230,0.32) 44%, rgba(255,253,230,0.96) 50%, rgba(255,244,176,0.72) 53.5%, rgba(255,253,230,0.2) 58%, transparent 63%, transparent 100%)`;
    const goldAmethystWave = `linear-gradient(114deg, transparent 0%, transparent 26%, rgba(255,214,92,0.22) 35%, rgba(255,222,115,0.58) 43%, rgba(255,242,165,0.85) 50%, rgba(212,130,255,0.4) 58%, rgba(212,130,255,0.12) 65%, transparent 72%, transparent 100%)`;
    backgroundImage = `${edgeCrystal}, ${goldAmethystWave}, ${spec.baseGradient}`;
    backgroundSize = '255% 100%, 310% 100%, 100% 100%';
    glyphAnimClass = 'vip-name-legend';
    wrapperAnimClass = 'vip-name-legend-aura';
  }

  return (
    <span
      style={spec.tier === 'legendary' ? undefined : { filter: spec.glowFilter }}
      className={`inline-flex items-center max-w-full min-w-0 align-middle ${wrapperAnimClass} ${wrapperClass}`}
    >
      <span
        style={{
          backgroundImage,
          backgroundSize,
          backgroundPosition:
            spec.tier === 'legendary'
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

export const VipBadge: React.FC<{ level: number; size?: 'xs' | 'sm' | 'md' | 'lg' }> = React.memo(({
  level,
  size = 'sm',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [level]);

  if (level <= 0) return null;

  const clamped = Math.min(21, Math.max(1, Math.floor(level)));
  const usePngAsset = clamped >= 4 && clamped <= 18 && !imgFailed;
  const [c1, c2] = vipColors(clamped);

  const heightClass =
    size === 'lg'
      ? 'h-14'
      : size === 'md'
        ? 'h-9'
        : size === 'xs'
          ? 'h-[17px]'
          : 'h-[26px]';

  if (clamped >= 19) {
    const isV21 = clamped === 21;
    const isV20 = clamped === 20;
    const uid = isV21 ? 'v21' : isV20 ? 'v20' : 'v19';

    const badgeGlow = isV21
      ? 'drop-shadow(0 0 9px rgba(255,117,195,0.8)) drop-shadow(0 0 16px rgba(236,72,153,0.52)) drop-shadow(0 2px 5px rgba(0,0,0,0.55))'
      : isV20
        ? 'drop-shadow(0 0 8px rgba(255,232,133,0.72)) drop-shadow(0 0 14px rgba(255,79,163,0.48)) drop-shadow(0 2px 5px rgba(0,0,0,0.55))'
        : 'drop-shadow(0 0 8px rgba(103,232,249,0.72)) drop-shadow(0 0 14px rgba(37,99,235,0.48)) drop-shadow(0 2px 5px rgba(0,0,0,0.55))';

    const sheenGradient = isV21
      ? 'linear-gradient(106deg, transparent 0%, rgba(255,214,238,0.26) 26%, rgba(255,255,255,0.92) 50%, rgba(255,117,195,0.32) 74%, transparent 100%)'
      : isV20
        ? 'linear-gradient(106deg, transparent 0%, rgba(255,246,196,0.22) 26%, rgba(255,255,255,0.88) 50%, rgba(255,140,192,0.28) 74%, transparent 100%)'
        : 'linear-gradient(106deg, transparent 0%, rgba(207,250,254,0.22) 26%, rgba(255,255,255,0.88) 50%, rgba(103,232,249,0.28) 74%, transparent 100%)';

    const accentStroke = isV21 ? '#FBCFE8' : isV20 ? '#FDE68A' : '#A5F3FC';
    const pipFill = isV21 ? '#FFF0F8' : isV20 ? '#FFF3B0' : '#E0F2FE';
    const tickStroke = isV21 ? '#F9A8D4' : isV20 ? '#FDE68A' : '#BAE6FD';

    return (
      <span
        dir="ltr"
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${heightClass}`}
        title={`VIP ${clamped}`}
      >
        <span
          aria-hidden="true"
          style={{
            background: isV21
              ? 'radial-gradient(ellipse at center, rgba(255,117,195,0.48) 0%, rgba(236,72,153,0.26) 55%, transparent 78%)'
              : isV20
                ? 'radial-gradient(ellipse at center, rgba(255,232,133,0.44) 0%, rgba(255,79,163,0.24) 55%, transparent 78%)'
                : 'radial-gradient(ellipse at center, rgba(103,232,249,0.42) 0%, rgba(37,99,235,0.24) 55%, transparent 78%)',
          }}
          className="pointer-events-none absolute -inset-1 rounded-full blur-[4px] vip-badge-aura-glow"
        />
        <svg
          viewBox="0 0 360 120"
          aria-label={`VIP ${clamped}`}
          style={{ filter: badgeGlow }}
          className={`relative z-10 ${heightClass} w-auto overflow-visible`}
        >
          <defs>
            <linearGradient id={`vip-bezel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              {isV21 ? (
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
              {isV21 ? (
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
              {isV21 ? (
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
            fill={isV21 ? '#FFF0F8' : isV20 ? '#FFFBEB' : '#F0FDFF'}
            stroke="#130E1A"
            strokeWidth="7"
            paintOrder="stroke fill"
          >
            {`VIP ${clamped}`}
          </text>
        </svg>

        {/* Animated crystalline sheen sweep clipped to plate */}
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
      </span>
    );
  }

  if (usePngAsset) {
    const badgeSrc = `/assets/vip/vip-${clamped}.png`;
    const badgeGlow =
      clamped >= 18
        ? `drop-shadow(0 0 7px ${c1}aa) drop-shadow(0 0 12px rgba(168,85,247,0.45)) drop-shadow(0 2px 5px rgba(0,0,0,0.5))`
        : clamped >= 15
          ? `drop-shadow(0 0 6px ${c1}88) drop-shadow(0 2px 5px rgba(0,0,0,0.48))`
          : clamped >= 11
            ? `drop-shadow(0 0 4px ${c1}66) drop-shadow(0 2px 4px rgba(0,0,0,0.45))`
            : 'drop-shadow(0 2px 5px rgba(0,0,0,0.45))';

    const sheenGradient =
      clamped >= 18
        ? 'linear-gradient(106deg, transparent 0%, rgba(255,244,178,0.18) 28%, rgba(255,253,228,0.78) 50%, rgba(255,220,120,0.22) 72%, transparent 100%)'
        : clamped >= 15
          ? 'linear-gradient(106deg, transparent 0%, rgba(255,255,255,0.12) 28%, rgba(255,250,242,0.72) 50%, rgba(255,255,255,0.14) 72%, transparent 100%)'
          : 'linear-gradient(106deg, transparent 0%, rgba(255,255,255,0.08) 30%, rgba(255,255,255,0.56) 50%, rgba(255,255,255,0.08) 70%, transparent 100%)';

    return (
      <span
        dir="ltr"
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${heightClass}`}
        title={`VIP ${clamped}`}
      >
        {clamped >= 15 && (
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
        )}
        <img
          src={badgeSrc}
          alt={`VIP ${clamped}`}
          decoding="async"
          draggable={false}
          onError={() => setImgFailed(true)}
          style={{ filter: badgeGlow }}
          className={`relative z-10 ${heightClass} w-auto object-contain`}
        />
        {clamped >= 7 && (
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
      </span>
    );
  }

  const sizeClass =
    size === 'lg'
      ? 'h-11 px-5 text-xl rounded-xl border-2'
      : size === 'md'
        ? 'h-7 px-3 text-sm rounded-lg border-[1.5px]'
        : size === 'xs'
          ? 'h-4 px-1.5 text-[9px] rounded border'
          : 'h-5 px-2.5 text-[11px] rounded-md border';

  return (
    <span
      dir="ltr"
      style={{
        background: `linear-gradient(135deg, ${c1}, ${c2})`,
        borderColor: clamped <= 3 ? '#D6DCE8' : c1,
        boxShadow: `0 2px 10px ${c1}55`,
      }}
      className={`relative overflow-hidden inline-flex items-center justify-center -skew-x-12 font-black italic text-white tracking-wide shrink-0 select-none ${sizeClass}`}
    >
      <span className="relative z-10 skew-x-12 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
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
  iconClass = 'text-[#2DD4BF]',
  iconBgClass = 'bg-white/[0.04]',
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
    onClick={() => onChange(!checked)}
    className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] active:bg-white/[0.04] transition-colors text-right cursor-pointer disabled:opacity-50"
  >
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <span
        className={`w-9 h-9 rounded-xl ${iconBgClass} ${iconClass} flex items-center justify-center shrink-0`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <span className="text-[15px] font-extrabold text-[#F4F4F7] block truncate">{title}</span>
        {subtitle && (
          <span className="text-xs text-[#8E8E9B] block truncate mt-0.5">{subtitle}</span>
        )}
      </div>
    </div>
    <span
      dir="ltr"
      className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
        checked ? 'bg-[#2DD4BF]' : 'bg-[#2A2A34]'
      }`}
    >
      <span
        className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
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
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col md:items-center md:justify-center md:p-6"
    >
      <div
        className="hidden md:block absolute inset-0 bg-black/75 backdrop-blur-sm animate-[fadeIn_0.18s_ease-out]"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full h-full md:h-auto ${maxWidthClass} md:max-h-[88dvh] flex flex-col bg-[#07070A] md:bg-[#111118] md:border md:border-white/[0.11] md:rounded-3xl md:shadow-[0_28px_80px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.1)] overflow-hidden animate-[sheetSlideUp_0.22s_cubic-bezier(0.16,1,0.3,1)] md:animate-[modalScaleIn_0.2s_cubic-bezier(0.16,1,0.3,1)]`}
      >
        <header className="shrink-0 lux-glass border-b border-white/[0.07] px-3 sm:px-5 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2 min-h-[58px]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="رجوع"
              className="min-w-[44px] min-h-[44px] rounded-2xl hover:bg-white/[0.06] active:scale-95 text-[#2DD4BF] flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-black text-white truncate leading-tight">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[11px] text-[#8E8E9B] truncate mt-0.5">{subtitle}</p>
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
              className="hidden md:flex min-w-[40px] min-h-[40px] rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] text-[#9A9AA6] hover:text-white items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-white/[0.06] bg-[#121217]/95 px-4 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const BottomSheetModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({ open, onClose, title, subtitle, footer, children, maxWidthClass = 'md:max-w-lg' }) => {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setDragging(false);
      startYRef.current = null;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (scrollRef.current && scrollRef.current.scrollTop > 4) return;
    startYRef.current = e.touches[0].clientY;
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null) return;
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      setDragY(Math.min(delta, 240));
    } else {
      setDragY(0);
    }
  };

  const handleTouchEnd = () => {
    if (dragY > 88) {
      setDragY(0);
      setDragging(false);
      startYRef.current = null;
      onClose();
      return;
    }
    setDragY(0);
    setDragging(false);
    startYRef.current = null;
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-[fadeIn_0.18s_ease-out]"
        onClick={onClose}
      />
      <div
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90dvh] flex flex-col bg-gradient-to-b from-[#171721] to-[#101016] border border-white/[0.11] rounded-t-3xl md:rounded-3xl shadow-[0_24px_70px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.11)] overflow-hidden ${
          dragging ? '' : 'transition-transform duration-200'
        } animate-[sheetSlideUp_0.22s_cubic-bezier(0.16,1,0.3,1)] md:animate-[modalScaleIn_0.2s_cubic-bezier(0.16,1,0.3,1)]`}
      >
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="shrink-0 touch-none"
        >
          <div className="md:hidden w-11 h-1.5 bg-white/25 rounded-full mx-auto mt-3 mb-1" />
          {(title || subtitle) && (
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/[0.07]">
              <div className="min-w-0">
                {title && (
                  <h3 className="font-display text-lg font-black text-white truncate">{title}</h3>
                )}
                {subtitle && (
                  <p className="text-xs text-[#9A9AA6] mt-0.5 truncate">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] text-[#9A9AA6] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
        <div ref={scrollRef} className="overflow-y-auto p-5 flex-1">
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-white/[0.07] bg-[#121217]/95 px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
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
                ? 'bg-[#2DD4BF]/18 border-[#2DD4BF]/70 text-[#2DD4BF]'
                : 'bg-[#1C1C23] border-white/[0.07] text-white hover:border-white/20'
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
    <p className="text-sm text-[#E4E4EA] leading-relaxed">{message}</p>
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

  return (
    <ToastContext.Provider value={{ showToast }}>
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
  onClick?: () => void;
  id?: string;
  className?: string;
}> = ({
  publicId,
  styleId,
  size = 'sm',
  showCopy = false,
  forceGlow = false,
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

  if (isSpecialId) {
    const chipSizeClass =
      size === 'xs'
        ? 'h-[16px] px-1.5 text-[9px] rounded-[5px]'
        : size === 'md'
          ? 'h-[24px] px-2 text-[11px] rounded-[7px]'
          : 'h-[19px] px-1.5 text-[10px] rounded-[6px]';

    const digitSizeClass =
      size === 'xs'
        ? 'text-[12px]'
        : size === 'md'
          ? 'text-[17px] sm:text-[19px]'
          : 'text-[14px]';

    const glowContent = (
      <>
        <span className={`public-id-glow-chip ${chipSizeClass} shrink-0`}>ID</span>
        <span
          dir="ltr"
          className={`public-id-glow-digits font-mono font-black tabular-nums tracking-wider ${digitSizeClass}`}
        >
          {formatted}
        </span>
        {showCopy && <Copy className="w-3 h-3 text-white/75 opacity-80 shrink-0" />}
      </>
    );

    const glowClasses = `public-id-glow public-id-badge--${spec.id} ${
      bursting ? 'public-id-glow--burst' : ''
    } ${onClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/60 rounded-xl' : ''} ${className}`;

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

