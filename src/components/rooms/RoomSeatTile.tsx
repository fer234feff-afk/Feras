import React from 'react';
import { Lock, MicOff, Plus } from 'lucide-react';
import { RoomMember, vipColors } from '../../types/app';
import { GoldAvatar, VipUsername, VipVoiceWaves } from '../ui/LuxUI';
import { SeatRelationBadge } from './SeatRelationLayer';
import { RelationEmblemShapes } from '../relations/RelationEmblem';

type RoomVipPalette = {
  color: string;
  border: string;
  background: string;
  glow: string;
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
  const clamped = Math.min(21, Math.max(1, Math.floor(level)));
  const [c1, c2] = vipColors(clamped);

  const tintTop = mixHex(c1, '#0C0B12', clamped <= 3 ? 0.74 : 0.7);
  const tintBottom = mixHex(c2, '#08070D', 0.8);

  return {
    color: clamped <= 3 ? '#E6EAF2' : mixHex(c1, '#FFFFFF', 0.28),
    border: clamped <= 3 ? 'rgba(205, 212, 224, 0.42)' : hexToRgba(c1, 0.52),
    background: `linear-gradient(135deg, ${hexToRgba(tintTop, 0.76)} 0%, ${hexToRgba(tintBottom, 0.84)} 100%)`,
    glow: hexToRgba(c1, clamped >= 15 ? 0.2 : 0.12),
  };
}

const RoomVipTag: React.FC<{ level: number; compact?: boolean }> = ({
  level,
  compact = false,
}) => {
  if (level <= 0) return null;

  const clamped = Math.min(21, Math.max(1, Math.floor(level)));
  const palette = getRoomVipPalette(clamped);

  return (
    <span
      dir="ltr"
      title={`V${clamped}`}
      aria-label={`V${clamped}`}
      className={`inline-flex shrink-0 items-center justify-center rounded-[5px] border font-extrabold leading-none tracking-tight tabular-nums whitespace-nowrap ${
        compact
          ? 'h-[17px] px-[4px] text-[8.5px]'
          : 'h-[18px] px-[5px] text-[9.5px]'
      }`}
      style={{
        color: palette.color,
        borderColor: palette.border,
        background: palette.background,
        boxShadow: `0 1px 3px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.12)`,
      }}
    >
      V{clamped}
    </span>
  );
};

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
      className="flex h-[18px] w-full min-w-0 flex-nowrap items-center justify-center gap-[3px] overflow-hidden px-0.5 whitespace-nowrap"
      dir="rtl"
    >
      <VipUsername
        name={occupant.displayName}
        vipLevel={occupant.vipLevel}
        className={`flex-initial min-w-0 whitespace-nowrap leading-[18px] ${textClassName}`}
      />
      {occupant.vipLevel > 0 && (
        <RoomVipTag level={occupant.vipLevel} compact={compact} />
      )}
    </div>
  );
}

export const RoomSeatTile: React.FC<{
  seatIdx: number;
  occupant?: RoomMember;
  isLocked?: boolean;
  isGloballyMuted?: boolean;
  isLocallyMuted?: boolean;
  isSelf?: boolean;
  localMicLevel?: number;
  seatReaction?: { emoji: string; nonce: number } | null;
  relation?: SeatRelationBadge | null;
  onRelationClick?: () => void;
  variant?: 'grid' | 'strip';
  onClick: () => void;
}> = ({
  seatIdx,
  occupant,
  isLocked = false,
  isGloballyMuted = false,
  isLocallyMuted = false,
  isSelf = false,
  localMicLevel = 0,
  seatReaction = null,
  relation = null,
  onRelationClick,
  variant = 'grid',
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
              className={`flex h-11 w-11 items-center justify-center rounded-full border-[1.6px] border-dashed ${
                isLocked
                  ? 'border-[#F0516B]/55 text-[#F0516B]/85'
                  : 'border-white/[0.22] text-[#DDDDDD]'
              }`}
            >
              {isLocked ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Plus className="h-4 w-4" />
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
      className="group flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-0.5 py-0.5 transition-transform active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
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
              <GoldAvatar
                url={occupant.avatarUrl}
                name={occupant.displayName}
                size="md"
                frameId={occupant.activeFrameId}
                vipLevel={occupant.vipLevel}
                isSpeaking={activelySpeaking}
                speakingIntensity={speakingIntensity}
              />
            ) : (
              <div className="relative h-[54px] w-[54px] sm:h-[62px] sm:w-[62px] [@media(max-height:720px)]:h-[46px] [@media(max-height:720px)]:w-[46px]">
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
            className={`flex h-[54px] w-[54px] items-center justify-center rounded-full border-[1.6px] border-dashed transition-colors sm:h-[62px] sm:w-[62px] [@media(max-height:720px)]:h-[46px] [@media(max-height:720px)]:w-[46px] ${
              isLocked
                ? 'border-[#F0516B]/55 text-[#F0516B]/85'
                : isSeatMuted
                  ? 'border-white/[0.14] text-[#9C98A8]'
                  : 'border-white/[0.22] text-[#DDDDDD] group-hover:border-[#D4AF37]/75 group-hover:text-[#F6E3A1]'
            }`}
          >
            {isLocked ? (
              <Lock className="h-4 w-4" />
            ) : isSeatMuted ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <span className="select-none text-[24px] font-normal leading-none">
                +
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex min-h-[18px] w-full min-w-0 flex-col items-center justify-start px-0.5">
        {occupant ? (
          <MemberNameRow
            occupant={occupant}
            textClassName="text-[10.5px] font-semibold sm:text-[11px]"
          />
        ) : (
          <span className="text-[11px] font-normal tabular-nums text-[#9C98A8]">
            {seatIdx + 1}
          </span>
        )}
      </div>
    </button>
  );
};