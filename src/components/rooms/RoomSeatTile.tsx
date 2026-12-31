import React from 'react';
import { Crown, Lock, MicOff, Plus } from 'lucide-react';
import { RoomMember, vipColors } from '../../types/app';
import { GoldAvatar, VipUsername, VipVoiceWaves } from '../ui/LuxUI';
import { SeatRelationBadge } from './SeatRelationLayer';
import { RelationEmblemShapes } from '../relations/RelationEmblem';

type RoomVipPalette = {
  color: string;
  iconColor: string;
  rimGradient: string;
  background: string;
  glow: string;
  tier: 'silver' | 'emerald' | 'sapphire' | 'royal' | 'crimson' | 'imperial';
  sheenColor: string;
};

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [221, 216, 203];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getRoomVipPalette(level: number): RoomVipPalette {
  const clamped = Math.min(23, Math.max(1, Math.floor(level)));
  const [c1, c2] = vipColors(clamped);

  if (clamped >= 18) {
    const isV23 = clamped >= 23;
    const isV22 = clamped === 22;
    const isV21 = clamped === 21;
    const isV20 = clamped === 20;
    const isV19 = clamped === 19;
    return {
      tier: 'imperial',
      color: isV23
        ? '#FFFFFF'
        : isV22
          ? '#F8FAFC'
          : isV21
            ? '#FFF2F9'
            : isV20
              ? '#FFF9DC'
              : isV19
                ? '#ECFEFF'
                : '#FFF7D6',
      iconColor: isV23
        ? '#FFFFFF'
        : isV22
          ? '#E2E8F0'
          : isV21
            ? '#FFE4F4'
            : isV20
              ? '#FFE885'
              : isV19
                ? '#A5F3FC'
                : '#FFE47A',
      rimGradient: isV23
        ? 'linear-gradient(125deg, #FFFFFF 0%, #E4E4E7 28%, #111114 52%, #FFFFFF 76%, #D4D4D8 100%)'
        : isV22
          ? 'linear-gradient(125deg, #FFFFFF 0%, #CBD5E1 34%, #475569 62%, #E2E8F0 100%)'
          : isV21
            ? 'linear-gradient(125deg, #FFF0F8 0%, #FF75C3 32%, #FDE68A 58%, #EC4899 84%, #FBCFE8 100%)'
            : isV20
              ? 'linear-gradient(125deg, #FFFBEB 0%, #F5B82E 32%, #FFF3B0 56%, #E11D48 84%, #FDE68A 100%)'
              : isV19
                ? 'linear-gradient(125deg, #F0FDFF 0%, #67E8F9 34%, #FFF3C4 58%, #38BDF8 84%, #E0F2FE 100%)'
                : 'linear-gradient(125deg, #FFFBEB 0%, #FFE47A 35%, #D8B4FE 62%, #9333EA 88%, #FDE68A 100%)',
      background: isV23
        ? 'linear-gradient(140deg, #000000 0%, #1C1C20 52%, #000000 100%)'
        : isV22
          ? 'linear-gradient(140deg, #0F172A 0%, #334155 52%, #090D16 100%)'
          : isV21
            ? 'linear-gradient(140deg, #5A082A 0%, #BE185D 50%, #3B071E 100%)'
            : isV20
              ? 'linear-gradient(140deg, #4A0D27 0%, #9D174D 48%, #3B0764 100%)'
              : isV19
                ? 'linear-gradient(140deg, #072244 0%, #0E7490 52%, #1E3A8A 100%)'
                : 'linear-gradient(140deg, #3B0F5C 0%, #6D28D9 48%, #1E1030 100%)',
      glow: isV23
        ? 'rgba(255, 255, 255, 0.85)'
        : isV22
          ? 'rgba(226, 232, 240, 0.65)'
          : isV21
            ? 'rgba(255, 117, 195, 0.72)'
            : isV20
              ? 'rgba(255, 224, 115, 0.68)'
              : isV19
                ? 'rgba(103, 232, 249, 0.68)'
                : 'rgba(255, 228, 122, 0.64)',
      sheenColor: isV23 ? 'rgba(255, 255, 255, 0.98)' : 'rgba(255, 255, 255, 0.85)',
    };
  }

  if (clamped === 16) {
    return {
      tier: 'crimson',
      color: '#FFF2DC',
      iconColor: '#E5B974',
      rimGradient:
        'linear-gradient(125deg, #FFF2D0 0%, #E5B974 26%, #B81D46 54%, #5C0720 78%, #E5B974 100%)',
      background: 'linear-gradient(142deg, #3C0314 0%, #7C0D2C 52%, #26020C 100%)',
      glow: 'rgba(184, 29, 70, 0.72)',
      sheenColor: 'rgba(255, 240, 206, 0.92)',
    };
  }

  const tier: RoomVipPalette['tier'] =
    clamped >= 15
      ? 'crimson'
      : clamped >= 12
        ? 'royal'
        : clamped >= 9
          ? 'sapphire'
          : clamped >= 4
            ? 'emerald'
            : 'silver';

  const tintTop = mixHex(c1, '#0E0C16', tier === 'silver' ? 0.62 : 0.42);
  const tintMid = mixHex(c2, '#0A0912', tier === 'silver' ? 0.56 : 0.28);
  const tintBot = mixHex(c2, '#06050B', 0.68);
  const rimLight = mixHex(c1, '#FFFFFF', tier === 'silver' ? 0.35 : 0.45);

  return {
    tier,
    color: tier === 'silver' ? '#F3F6FC' : mixHex(c1, '#FFFFFF', 0.55),
    iconColor: tier === 'silver' ? '#E2E8F0' : mixHex(c1, '#FFF8D6', 0.35),
    rimGradient: `linear-gradient(130deg, ${rimLight} 0%, ${c1} 45%, ${c2} 78%, ${rimLight} 100%)`,
    background: `linear-gradient(145deg, ${hexToRgba(tintTop, 0.96)} 0%, ${hexToRgba(tintMid, 0.96)} 52%, ${hexToRgba(tintBot, 0.98)} 100%)`,
    glow: hexToRgba(c1, tier === 'crimson' ? 0.55 : tier === 'royal' ? 0.46 : tier === 'sapphire' ? 0.4 : 0.28),
    sheenColor: tier === 'silver' ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.68)',
  };
}

export const RoomVipTag: React.FC<{
  level: number;
  compact?: boolean;
  size?: 'compact' | 'normal' | 'md';
}> = React.memo(({
  level,
  compact = false,
  size,
}) => {
  const reactId = React.useId();
  if (level <= 0) return null;

  const clamped = Math.min(23, Math.max(1, Math.floor(level)));
  const palette = getRoomVipPalette(clamped);
  const [c1, c2] = vipColors(clamped);
  const isV23 = clamped >= 23;
  const isSilver = clamped <= 3;
  const isImperial = palette.tier === 'imperial';
  const showSheen = clamped >= 7;
  const isFast = clamped >= 15;
  const uid = `rvip_${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isDouble = clamped >= 10;

  // Saturated jewel stops matched cleanly to each VIP tier
  const topColor = isV23
    ? '#3F3F46'
    : isSilver
      ? mixHex(c1, '#94A3B8', 0.35)
      : mixHex(c1, '#FFFFFF', 0.28);
  const midColor = isV23
    ? '#141418'
    : isSilver
      ? '#475569'
      : c1;
  const botColor = isV23
    ? '#000000'
    : isSilver
      ? '#1E293B'
      : mixHex(c2, '#03060A', 0.45);
  const outlineColor = isV23
    ? '#000000'
    : mixHex(c2, '#020408', 0.72);
  const rimTop = '#FFFFFF';
  const rimBot = isV23 ? '#D4D4D8' : '#E5E7EB';

  const hexOuter = '23,1.5 43.5,10 43.5,28 23,36.5 2.5,28 2.5,10';
  const hexTrench = '23,3.5 41.4,11.2 41.4,26.8 23,34.5 4.6,26.8 4.6,11.2';
  const hexFace = '23,4.8 40,12 40,26 23,33.2 6,26 6,12';

  const resolvedSize = size ?? (compact ? 'compact' : 'normal');
  const sizeCls =
    resolvedSize === 'compact'
      ? 'h-[18px] w-[22px]'
      : resolvedSize === 'md'
        ? 'h-[26px] w-[32px]'
        : 'h-[21px] w-[26px]';

  return (
    <span
      dir="ltr"
      title={`VIP ${clamped}`}
      aria-label={`VIP ${clamped}`}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${sizeCls}`}
      style={{
        filter: isV23
          ? 'drop-shadow(0 0 4px rgba(255,255,255,0.55)) drop-shadow(0 1px 2px rgba(0,0,0,0.85))'
          : isImperial
            ? `drop-shadow(0 0 4px ${palette.glow}) drop-shadow(0 1px 2px rgba(0,0,0,0.8))`
            : 'drop-shadow(0 1px 2px rgba(0,0,0,0.72))',
      }}
    >
      <svg
        viewBox="0 0 46 38"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}_rim`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={rimTop} />
            <stop offset="100%" stopColor={rimBot} />
          </linearGradient>
          <linearGradient id={`${uid}_face`} x1="18%" y1="0%" x2="82%" y2="100%">
            <stop offset="0%" stopColor={topColor} />
            <stop offset="48%" stopColor={midColor} />
            <stop offset="100%" stopColor={botColor} />
          </linearGradient>
          <linearGradient id={`${uid}_gloss`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${uid}_clip`}>
            <polygon points={hexFace} />
          </clipPath>
        </defs>

        {/* Crisp metallic white outer hexagon rim */}
        <polygon
          points={hexOuter}
          fill={`url(#${uid}_rim)`}
          strokeLinejoin="round"
        />

        {/* Thin dark inner groove for crisp 3D depth */}
        <polygon points={hexTrench} fill={outlineColor} strokeLinejoin="round" />

        {/* Rich glossy jewel face */}
        <polygon points={hexFace} fill={`url(#${uid}_face)`} />

        {/* Minimal clean 3D bevel shading */}
        <g clipPath={`url(#${uid}_clip)`}>
          {/* Smooth upper crown sheen */}
          <polygon points="23,4.8 40,12 23,19.5 6,12" fill={`url(#${uid}_gloss)`} />
          {/* Right-side subtle cool shade */}
          <polygon points="23,4.8 40,12 40,26 23,33.2" fill="rgba(0,0,0,0.16)" />
          {/* Bottom deep jewel bevel */}
          <polygon points="6,26 23,33.2 40,26 23,23.5" fill="rgba(0,0,0,0.28)" />
          {/* Crisp top-edge jewel specular highlight */}
          <polyline
            points="6.5,12.5 23,5.4 39.5,12.5"
            fill="none"
            stroke="rgba(255,255,255,0.68)"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* Bold italic white V# label */}
        <text
          x={isDouble ? '22.4' : '22.2'}
          y={isDouble ? '25.0' : '26.0'}
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
          fontSize={isDouble ? '16.5' : '19.5'}
          fontWeight="900"
          fontStyle="italic"
          letterSpacing={isDouble ? '-0.8' : '-0.4'}
          fill="#FFFFFF"
          stroke={outlineColor}
          strokeWidth={isDouble ? '3.8' : '4.4'}
          strokeLinejoin="round"
          paintOrder="stroke fill"
        >
          V{clamped}
        </text>
      </svg>

      {/* Subtle animated sheen sweep for higher tiers */}
      {showSheen && (
        <span
          aria-hidden="true"
          style={{
            clipPath: 'polygon(50% 4%, 94.5% 26%, 94.5% 74%, 50% 96%, 5.5% 74%, 5.5% 26%)',
          }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <span
            className={`absolute -inset-y-1 left-0 w-3.5 ${
              isFast ? 'room-vip-sheen room-vip-sheen-fast' : 'room-vip-sheen'
            }`}
            style={{
              background: `linear-gradient(90deg, transparent, ${palette.sheenColor}, transparent)`,
            }}
          />
        </span>
      )}
    </span>
  );
});

function seatAvatarHue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  return hash;
}

function MemberNameRow({
  occupant,
  textClassName,
  compact = false,
}: {
  occupant: RoomMember;
  textClassName: string;
  compact?: boolean;
}) {
  return (
    <div
      className="flex h-[22px] w-full min-w-0 flex-nowrap items-center justify-center gap-[4px] px-0.5 whitespace-nowrap"
      dir="rtl"
    >
      {occupant.vipLevel > 0 && (
        <RoomVipTag level={occupant.vipLevel} compact={compact} />
      )}
      <VipUsername
        name={occupant.displayName}
        vipLevel={occupant.vipLevel}
        className={`flex-initial min-w-0 whitespace-nowrap leading-[18px] ${textClassName}`}
      />
    </div>
  );
}

export const RoomSeatTile: React.FC<{
  seatIdx: number;
  occupant?: RoomMember;
  isLocked?: boolean;
  isGloballyMuted?: boolean;
  isLocallyMuted?: boolean;
  reservedKind?: 'host' | 'vip' | null;
  vipMinLevel?: number;
  isSelf?: boolean;
  localMicLevel?: number;
  seatReaction?: { emoji: string; nonce: number } | null;
  relation?: SeatRelationBadge | null;
  onRelationClick?: () => void;
  variant?: 'grid' | 'strip';
  compact?: boolean;
  onClick: () => void;
}> = ({
  seatIdx,
  occupant,
  isLocked = false,
  isGloballyMuted = false,
  isLocallyMuted = false,
  reservedKind = null,
  vipMinLevel = 1,
  isSelf = false,
  localMicLevel = 0,
  seatReaction = null,
  relation = null,
  onRelationClick,
  variant = 'grid',
  compact = false,
  onClick,
}) => {
  const isSeatMuted = isGloballyMuted || isLocallyMuted;
  const activelySpeaking = Boolean(
    occupant &&
      !occupant.isMuted &&
      !isSeatMuted &&
      (isSelf ? localMicLevel > 6 || occupant.isSpeaking : occupant.isSpeaking)
  );
  const showMutedBadge = Boolean(occupant && (occupant.isMuted || isSeatMuted));
  const speakingIntensity = isSelf ? Math.max(35, localMicLevel) : 65;
  const hasVipFrame = Boolean(occupant && occupant.vipLevel >= 4);

  if (variant === 'strip') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={
          occupant
            ? `${occupant.displayName} — مقعد ${seatIdx + 1}`
            : `مقعد ${seatIdx + 1}`
        }
        className="flex w-14 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-xl py-0.5 transition-transform hover:bg-white/[0.04] active:scale-[0.93]"
      >
        <div className="relative" data-seat-avatar={seatIdx}>
          {seatReaction && (
            <span
              key={seatReaction.nonce}
              className="pointer-events-none absolute -right-1.5 -top-2.5 z-30 flex h-6 min-w-[24px] items-center justify-center rounded-full border border-[#D4AF37]/60 bg-[#15141B]/95 px-1 text-sm leading-none shadow-[0_4px_14px_rgba(0,0,0,0.6)] animate-[seatBubblePop_340ms_cubic-bezier(0.22,1,0.36,1)_both]"
            >
              {seatReaction.emoji}
            </span>
          )}

          {occupant ? (
            <div
              className="relative rounded-full"
              style={
                relation && !hasVipFrame
                  ? {
                      boxShadow: `0 0 12px ${relation.beamGlow}`,
                      borderRadius: '9999px',
                    }
                  : undefined
              }
            >
              {relation && hasVipFrame && (
                <div
                  className="pointer-events-none absolute -inset-[6px] z-10 rounded-full"
                  style={{
                    boxShadow: `0 0 16px ${relation.beamGlow}`,
                    opacity: 0.6,
                  }}
                />
              )}

              <GoldAvatar
                url={occupant.avatarUrl}
                name={occupant.displayName}
                size="sm"
                frameId={occupant.activeFrameId}
                vipLevel={occupant.vipLevel}
                isSpeaking={activelySpeaking}
                speakingIntensity={speakingIntensity}
              />

              {showMutedBadge && (
                <span className="absolute -bottom-0.5 -left-0.5 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-[#F0516B] text-white shadow">
                  <MicOff className="h-2.5 w-2.5" />
                </span>
              )}

              {relation && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.stopPropagation();
                    onRelationClick?.();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.stopPropagation();
                      event.preventDefault();
                      onRelationClick?.();
                    }
                  }}
                  className="absolute -bottom-1 -right-1 z-20 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-white/20 shadow-md transition-transform hover:scale-110"
                  style={{
                    background: `linear-gradient(135deg, ${relation.accentHex} 0%, ${relation.beamDeep} 100%)`,
                  }}
                  title="عرض تفاصيل العلاقة"
                >
                  <span className="flex h-2.5 w-2.5 items-center justify-center">
                    <RelationEmblemShapes
                      symbol={relation.symbol || 'heart'}
                      color="#FFFFFF"
                    />
                  </span>
                </span>
              )}
            </div>
          ) : (
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-dashed transition-colors ${
                isLocked
                  ? 'border-[#F0516B]/45 bg-[#F0516B]/[0.06] text-[#F0516B]'
                  : isSeatMuted
                    ? 'border-white/15 bg-white/[0.02] text-[#7C7C88]'
                    : reservedKind === 'host'
                      ? 'border-[#F5B82E]/60 bg-[#F5B82E]/[0.06] text-[#F6E3A1]'
                      : reservedKind === 'vip'
                        ? 'border-[#C084FC]/60 bg-[#C084FC]/[0.07] text-[#E9D5FF]'
                        : 'border-white/[0.22] bg-white/[0.02] text-white/45'
              }`}
            >
              {isLocked ? (
                <Lock className="h-3.5 w-3.5" />
              ) : isSeatMuted ? (
                <MicOff className="h-3.5 w-3.5" />
              ) : reservedKind === 'host' ? (
                <Crown className="h-3.5 w-3.5" />
              ) : reservedKind === 'vip' ? (
                <span className="text-[9.5px] font-black leading-none tracking-tight">
                  V{vipMinLevel}+
                </span>
              ) : (
                <Plus className="h-4 w-4 stroke-[1.75]" />
              )}
            </div>
          )}
        </div>

        {occupant ? (
          <MemberNameRow
            occupant={occupant}
            compact
            textClassName="text-[9px] font-bold"
          />
        ) : (
          <span className="w-full truncate text-center text-[10px] font-medium tabular-nums text-[#9C98A8]">
            {seatIdx + 1}
          </span>
        )}
      </button>
    );
  }

  const hue = occupant
    ? seatAvatarHue(occupant.userId || occupant.displayName)
    : 42;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        occupant
          ? `${occupant.displayName} — مقعد ${seatIdx + 1}`
          : `مقعد ${seatIdx + 1}`
      }
      className="group flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-0.5 py-0.5 transition-transform active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
    >
      <div className="relative" data-seat-avatar={seatIdx}>
        {seatReaction && (
          <span
            key={seatReaction.nonce}
            className="pointer-events-none absolute -right-2 -top-2.5 z-30 flex h-7 min-w-[28px] items-center justify-center rounded-full border border-[#D4AF37]/60 bg-[#15141B]/95 px-1.5 text-base leading-none shadow-[0_6px_18px_rgba(0,0,0,0.65)] animate-[seatBubblePop_340ms_cubic-bezier(0.22,1,0.36,1)_both]"
          >
            {seatReaction.emoji}
          </span>
        )}

        {occupant ? (
          <div
            className="relative flex items-center justify-center rounded-full"
            style={
              relation && !hasVipFrame
                ? {
                    boxShadow: `0 0 16px ${relation.beamGlow}`,
                    borderRadius: '9999px',
                  }
                : undefined
            }
          >
            {relation && hasVipFrame && (
              <div
                className="pointer-events-none absolute -inset-[6px] z-10 rounded-full"
                style={{
                  boxShadow: `0 0 20px ${relation.beamGlow}`,
                  opacity: 0.6,
                }}
              />
            )}

            {hasVipFrame ? (
              <div
                className={`${
                  compact
                    ? 'h-[42px] w-[42px] sm:h-[56px] sm:w-[56px] lg:h-[64px] lg:w-[64px]'
                    : 'h-[54px] w-[54px] sm:h-[62px] sm:w-[62px] lg:h-[66px] lg:w-[66px] [@media(max-height:700px)]:h-[46px] [@media(max-height:700px)]:w-[46px]'
                } [&>div]:h-full [&>div]:w-full flex items-center justify-center`}
              >
                <GoldAvatar
                  url={occupant.avatarUrl}
                  name={occupant.displayName}
                  size="lg"
                  frameId={occupant.activeFrameId}
                  vipLevel={occupant.vipLevel}
                  isSpeaking={activelySpeaking}
                  speakingIntensity={speakingIntensity}
                />
              </div>
            ) : (
              <div
                className={`relative ${
                  compact
                    ? 'h-[42px] w-[42px] sm:h-[56px] sm:w-[56px] lg:h-[64px] lg:w-[64px]'
                    : 'h-[54px] w-[54px] sm:h-[62px] sm:w-[62px] lg:h-[66px] lg:w-[66px] [@media(max-height:700px)]:h-[46px] [@media(max-height:700px)]:w-[46px]'
                }`}
              >
                <VipVoiceWaves
                  vipLevel={occupant.vipLevel || 0}
                  active={activelySpeaking}
                  intensity={speakingIntensity}
                />
                <div
                  style={
                    !occupant.avatarUrl
                      ? {
                          background: `linear-gradient(150deg, hsl(${hue} 45% 42%), hsl(${hue} 50% 18%))`,
                        }
                      : undefined
                  }
                  className={`relative z-10 flex h-full w-full items-center justify-center overflow-hidden rounded-full text-xl font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.4)] transition-transform duration-300 ease-out ${
                    activelySpeaking ? 'scale-[1.03]' : ''
                  }`}
                >
                  {occupant.avatarUrl ? (
                    <img
                      src={occupant.avatarUrl}
                      alt={occupant.displayName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{occupant.displayName.charAt(0)}</span>
                  )}
                </div>
              </div>
            )}

            {showMutedBadge && (
              <span
                className="absolute -bottom-[3px] -left-[3px] z-20 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#F0516B] text-white shadow-md"
                aria-label="المايك مكتوم"
              >
                <MicOff className="h-[10px] w-[10px] stroke-[2.3]" />
              </span>
            )}

            {relation && (
              <span
                role="button"
                tabIndex={0}
                onClick={(event) => {
                  event.stopPropagation();
                  onRelationClick?.();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.stopPropagation();
                    event.preventDefault();
                    onRelationClick?.();
                  }
                }}
                className="absolute -bottom-1 -right-1 z-20 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-white/20 shadow-md transition-transform hover:scale-110"
                style={{
                  background: `linear-gradient(135deg, ${relation.accentHex} 0%, ${relation.beamDeep} 100%)`,
                }}
                title="عرض تفاصيل العلاقة"
              >
                <span className="flex h-2.5 w-2.5 items-center justify-center">
                  <RelationEmblemShapes
                    symbol={relation.symbol || 'heart'}
                    color="#FFFFFF"
                  />
                </span>
              </span>
            )}
          </div>
        ) : (
          <div
            className={`flex items-center justify-center rounded-full border-[1.5px] border-dashed transition-colors ${
              compact
                ? 'h-[42px] w-[42px] sm:h-[56px] sm:w-[56px] lg:h-[64px] lg:w-[64px]'
                : 'h-[54px] w-[54px] sm:h-[62px] sm:w-[62px] lg:h-[66px] lg:w-[66px] [@media(max-height:700px)]:h-[46px] [@media(max-height:700px)]:w-[46px]'
            } ${
              isLocked
                ? 'border-[#F0516B]/55 bg-[#F0516B]/[0.06] text-[#F0516B]'
                : isSeatMuted
                  ? 'border-white/25 bg-white/[0.02] text-white/45'
                  : reservedKind === 'host'
                    ? 'border-[#F5B82E]/65 bg-[#F5B82E]/[0.07] text-[#F6E3A1]'
                    : reservedKind === 'vip'
                      ? 'border-[#C084FC]/65 bg-[#C084FC]/[0.08] text-[#E9D5FF]'
                      : 'border-[#6E6E75] bg-transparent text-white/85 group-hover:border-white/75 group-hover:bg-white/[0.03] group-hover:text-white'
            }`}
          >
            {isLocked ? (
              <Lock className={compact ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-4 w-4 sm:h-[18px] sm:w-[18px]'} />
            ) : isSeatMuted ? (
              <MicOff className={compact ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-4 w-4 sm:h-[18px] sm:w-[18px]'} />
            ) : reservedKind === 'host' ? (
              <Crown className={compact ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-4 w-4 sm:h-[18px] sm:w-[18px]'} />
            ) : reservedKind === 'vip' ? (
              <span className="text-[11px] font-black leading-none tracking-tight sm:text-xs">
                V{vipMinLevel}+
              </span>
            ) : (
              <Plus
                className={
                  compact
                    ? 'h-4 w-4 stroke-[1.5] sm:h-5 sm:w-5'
                    : 'h-[18px] w-[18px] stroke-[1.5] sm:h-5 sm:w-5 [@media(max-height:700px)]:h-4 [@media(max-height:700px)]:w-4'
                }
              />
            )}
          </div>
        )}
      </div>

      <div className="flex min-h-[14px] w-full min-w-0 flex-col items-center justify-start px-0.5">
        {occupant ? (
          <MemberNameRow
            occupant={occupant}
            textClassName="text-[10px] font-semibold sm:text-[10.5px]"
          />
        ) : reservedKind === 'host' ? (
          <span className="text-[10px] font-bold text-[#F6E3A1]/90 leading-none">
            مضيف · {seatIdx + 1}
          </span>
        ) : reservedKind === 'vip' ? (
          <span className="text-[10px] font-bold text-[#E9D5FF]/90 leading-none tabular-nums">
            VIP · {seatIdx + 1}
          </span>
        ) : (
          <span className="text-[11px] font-medium tabular-nums text-white/85 leading-none sm:text-[11.5px]">
            {seatIdx + 1}
          </span>
        )}
      </div>
    </button>
  );
};