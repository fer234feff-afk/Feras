import React, { useEffect, useState } from 'react';
import { Crown, Dices, Flame, Hash, RefreshCw, Sparkles, Trophy, X } from 'lucide-react';
import type { RoomStageActivityPayload } from '../../services/livekitRoomService';
import {
  GIFT_CATALOG,
  GiftMessageThemeId,
  GiftMotionEffectId,
  ROOM_GIFT_CATALOG,
  formatNum,
  resolveGiftMotionEffect,
  resolveGiftTheme,
  vipColors,
} from '../../types/app';
import { GoldAvatar, VipBadge, VipUsername } from '../ui/LuxUI';

export interface StageGiftShowcaseEvent {
  id: string;
  senderName: string;
  senderAvatar: string;
  senderVipLevel: number;
  recipientName: string;
  giftName: string;
  giftCoins: number;
  emoji: string;
  tierColor: string;
  quantity?: number;
  customMessage?: string;
  themeId?: GiftMessageThemeId;
  effectId?: GiftMotionEffectId;
}

export interface StageEntranceEvent {
  id: string;
  name: string;
  avatarUrl: string;
  vipLevel: number;
  frameId: string;
  entryEffectId: string;
}

export interface FloatingStageReaction {
  id: string;
  emoji: string;
  xPct: number;
  driftX: number;
  scale: number;
}

export interface PkVictoryEvent {
  id: string;
  winnerLabel: string;
  teamAName: string;
  teamAScore: number;
  teamBName: string;
  teamBScore: number;
  isTie: boolean;
}

export function resolveGiftVisual(giftName: string): {
  baseName: string;
  quantity: number;
  emoji: string;
  tierColor: string;
} {
  const match = giftName.trim().match(/^(.*?)\s+[x×](\d+)$/);
  const baseName = match ? match[1].trim() : giftName.trim();
  const quantity = match ? Math.max(1, parseInt(match[2], 10) || 1) : 1;
  const found =
    ROOM_GIFT_CATALOG.find((g) => g.name === baseName) ||
    GIFT_CATALOG.find((g) => g.name === baseName);
  if (found) return { baseName, quantity, emoji: found.emoji, tierColor: found.tierColor };
  return { baseName, quantity, emoji: '🎁', tierColor: '#F5B82E' };
}

const DIE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const AnimatedDiceFace: React.FC<{ value: number; nonce: number }> = ({ value, nonce }) => {
  const [rolling, setRolling] = useState(true);
  const [displayFace, setDisplayFace] = useState(value);

  useEffect(() => {
    setRolling(true);
    let ticks = 0;
    const id = window.setInterval(() => {
      ticks += 1;
      if (ticks < 7) {
        setDisplayFace((Math.floor(Math.random() * 6) + 1));
      } else {
        setDisplayFace(value);
        setRolling(false);
        window.clearInterval(id);
      }
    }, 90);
    return () => window.clearInterval(id);
  }, [value, nonce]);

  const pips = DIE_PIPS[displayFace] || DIE_PIPS[6];

  return (
    <div
      key={nonce}
      className={`w-13 h-13 rounded-2xl bg-gradient-to-br from-white via-[#F5F5F7] to-[#D4D4DF] p-2 shadow-[0_10px_24px_rgba(96,165,250,0.4)] border border-white grid grid-cols-3 grid-rows-3 gap-0.5 shrink-0 ${
        rolling ? 'animate-[diceRollSpin_550ms_ease-in-out_infinite]' : ''
      }`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className="flex items-center justify-center">
          {pips.includes(i) && (
            <span
              className={`w-2 h-2 rounded-full ${
                displayFace === 1 ? 'bg-[#E5484D] w-2.5 h-2.5' : 'bg-[#12121A]'
              }`}
            />
          )}
        </span>
      ))}
    </div>
  );
};

const AnimatedRouletteText: React.FC<{
  candidates: string[];
  winnerName: string;
  nonce: number;
}> = ({ candidates, winnerName, nonce }) => {
  const [idx, setIdx] = useState(0);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    setSettled(false);
    const pool = candidates.length > 0 ? candidates : [winnerName];
    let step = 0;
    const id = window.setInterval(() => {
      step += 1;
      if (step < 11) {
        setIdx(step % pool.length);
      } else {
        setSettled(true);
        window.clearInterval(id);
      }
    }, 95);
    return () => window.clearInterval(id);
  }, [candidates, winnerName, nonce]);

  const shownName = settled ? winnerName : (candidates[idx] || winnerName);

  return (
    <div className="flex items-center gap-2 min-w-0">
      <span
        className={`text-sm font-black truncate transition-colors ${
          settled ? 'text-[#34D399]' : 'text-[#F5DE9A]'
        }`}
      >
        {shownName}
      </span>
      {settled && (
        <span className="px-2 py-0.5 rounded-full bg-[#34D399]/20 border border-[#34D399]/40 text-[10px] font-black text-[#6EE7B7] shrink-0">
          الفائز!
        </span>
      )}
    </div>
  );
};

const AnimatedLuckyNumber: React.FC<{ value: number; nonce: number }> = ({ value, nonce }) => {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    let step = 0;
    const id = window.setInterval(() => {
      step += 1;
      if (step < 8) {
        setShown(Math.floor(Math.random() * 100) + 1);
      } else {
        setShown(value);
        window.clearInterval(id);
      }
    }, 75);
    return () => window.clearInterval(id);
  }, [value, nonce]);

  return (
    <span
      dir="ltr"
      className="w-12 h-12 rounded-2xl lux-gold-gradient text-black font-black text-xl flex items-center justify-center shadow-[0_8px_22px_rgba(245,184,46,0.45)] tabular-nums shrink-0"
    >
      {shown}
    </span>
  );
};

export const RoomStageEffectsOverlay: React.FC<{
  entrance: StageEntranceEvent | null;
  giftShowcase: StageGiftShowcaseEvent | null;
  fxBurstText: string | null;
  floatingReactions?: FloatingStageReaction[];
  stageActivity?: RoomStageActivityPayload | null;
  pkVictory?: PkVictoryEvent | null;
  onDismissActivity?: () => void;
  onNextChallenge?: () => void;
  onCompleteChallenge?: (targetName: string) => void;
  onRerollDice?: () => void;
  onRedrawWheel?: () => void;
  onNewLuckyNumber?: () => void;
}> = ({
  entrance,
  giftShowcase,
  fxBurstText,
  floatingReactions = [],
  stageActivity = null,
  pkVictory = null,
  onDismissActivity,
  onNextChallenge,
  onCompleteChallenge,
  onRerollDice,
  onRedrawWheel,
  onNewLuckyNumber,
}) => {
  const hasTopCards = Boolean(
    entrance || giftShowcase || fxBurstText || stageActivity || pkVictory
  );
  if (!hasTopCards && floatingReactions.length === 0) return null;

  const comboQty = giftShowcase?.quantity || resolveGiftVisual(giftShowcase?.giftName || '').quantity;
  const giftCoins = giftShowcase?.giftCoins || 0;
  const isCinematicGrandGift = Boolean(giftShowcase && (giftCoins >= 5000 || comboQty >= 10));
  const isCinematicEpicGift = Boolean(giftShowcase && (giftCoins >= 1000 || comboQty >= 5));
  const isLuxuryGift =
    giftCoins >= 4999 ||
    comboQty >= 5 ||
    Boolean(giftShowcase?.customMessage);
  const isFalcon = entrance?.entryEffectId === 'entry_golden_falcon';
  const isMeteor = entrance?.entryEffectId === 'entry_royal_meteor';
  const isCinematicEntrance = Boolean(
    entrance && (entrance.vipLevel >= 12 || isFalcon || isMeteor)
  );
  const giftTheme = resolveGiftTheme(giftShowcase?.themeId);
  const giftEffect = resolveGiftMotionEffect(giftShowcase?.effectId);

  const confettiPieces = [
    { left: '6%', delay: '0ms', drift: '28px', sym: giftShowcase?.emoji || '✨', size: '24px' },
    { left: '14%', delay: '180ms', drift: '-22px', sym: '✨', size: '20px' },
    { left: '22%', delay: '90ms', drift: '34px', sym: '🌟', size: '22px' },
    { left: '30%', delay: '260ms', drift: '-26px', sym: '💫', size: '18px' },
    { left: '38%', delay: '40ms', drift: '20px', sym: giftEffect.particles[0] || '👑', size: '22px' },
    { left: '46%', delay: '310ms', drift: '-32px', sym: '✨', size: '19px' },
    { left: '54%', delay: '120ms', drift: '26px', sym: giftShowcase?.emoji || '💎', size: '26px' },
    { left: '62%', delay: '220ms', drift: '-18px', sym: '⭐', size: '20px' },
    { left: '70%', delay: '60ms', drift: '30px', sym: giftEffect.particles[1] || '✨', size: '21px' },
    { left: '78%', delay: '290ms', drift: '-28px', sym: '🌟', size: '22px' },
    { left: '86%', delay: '150ms', drift: '24px', sym: '💫', size: '18px' },
    { left: '93%', delay: '240ms', drift: '-22px', sym: giftShowcase?.emoji || '🔥', size: '24px' },
    { left: '18%', delay: '420ms', drift: '18px', sym: '💎', size: '18px' },
    { left: '42%', delay: '500ms', drift: '-20px', sym: '🎉', size: '21px' },
    { left: '66%', delay: '460ms', drift: '22px', sym: '👑', size: '22px' },
    { left: '82%', delay: '540ms', drift: '-24px', sym: '✨', size: '19px' },
  ];

  const entranceColors = entrance
    ? isMeteor
      ? ['#FF7A45', '#FFD95E', '#FF4FA3']
      : isFalcon
        ? ['#D4AF37', '#FFF0B3', '#2DD4BF']
        : (() => {
            const [c1, c2] = vipColors(entrance.vipLevel);
            return [c1, '#FFF3C4', c2];
          })()
    : ['#F5B82E', '#FFF3C4', '#2DD4BF'];

  return (
    <>
      {/* Full-Screen Cinematic Epic/Grand Gift Takeover */}
      {isCinematicEpicGift && giftShowcase && (
        <div
          key={`cine_gift_${giftShowcase.id}`}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden flex items-center justify-center p-4"
        >
          {/* Radial Dramatic Vignette & Theme Glow */}
          <div
            className="cinematic-anim absolute inset-0 animate-[cinematicBackdropFlash_4.8s_ease-in-out_both]"
            style={{
              background: isCinematicGrandGift
                ? `radial-gradient(circle at 50% 44%, ${giftTheme.primaryHex}55 0%, ${giftTheme.secondaryHex}28 28%, rgba(5,5,10,0.72) 72%, rgba(0,0,0,0.88) 100%)`
                : `radial-gradient(circle at 50% 44%, ${giftTheme.primaryHex}40 0%, rgba(5,5,10,0.48) 56%, rgba(0,0,0,0.68) 100%)`,
            }}
          />

          {/* Rotating Light Rays */}
          <div
            className="cinematic-anim absolute left-1/2 top-[44%] w-[150vmax] h-[150vmax] animate-[cinematicRaysSpin_4.8s_ease-out_both]"
            style={{
              background: `repeating-conic-gradient(from 0deg, ${giftTheme.primaryHex}30 0deg 10deg, transparent 10deg 30deg)`,
            }}
          />

          {/* Shockwave Rings */}
          <span
            className="cinematic-anim absolute left-1/2 top-[44%] w-40 h-40 rounded-full border-[3px] animate-[cinematicShockRing_1.8s_cubic-bezier(0.16,1,0.3,1)_forwards]"
            style={{ borderColor: giftTheme.primaryHex }}
          />
          <span
            className="cinematic-anim absolute left-1/2 top-[44%] w-40 h-40 rounded-full border-2 animate-[cinematicShockRing_2.1s_cubic-bezier(0.16,1,0.3,1)_260ms_forwards]"
            style={{ borderColor: giftTheme.secondaryHex }}
          />
          {isCinematicGrandGift && (
            <span
              className="cinematic-anim absolute left-1/2 top-[44%] w-44 h-44 rounded-full border-2 animate-[cinematicShockRing_2.2s_cubic-bezier(0.16,1,0.3,1)_520ms_forwards]"
              style={{ borderColor: '#FFF3C4' }}
            />
          )}

          {/* Full-Screen Confetti & Sparkle Shower */}
          {confettiPieces.map((pt, i) => (
            <span
              key={i}
              style={
                {
                  left: pt.left,
                  top: 0,
                  fontSize: pt.size,
                  animationDelay: pt.delay,
                  '--drift-x': pt.drift,
                } as React.CSSProperties
              }
              className="cinematic-anim absolute select-none animate-[cinematicConfettiFall_3.2s_cubic-bezier(0.22,1,0.36,1)_forwards] drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)]"
            >
              {pt.sym}
            </span>
          ))}

          {/* Giant Centerpiece Hero & Dedication Plaque */}
          <div className="cinematic-anim relative flex flex-col items-center text-center max-w-sm w-full animate-[cinematicGiftHero_4.8s_cubic-bezier(0.22,1,0.36,1)_both]">
            {isCinematicGrandGift && (
              <span
                className="mb-3 px-3.5 py-1 rounded-full text-[11px] font-black text-black tracking-wide shadow-[0_0_28px_rgba(245,184,46,0.75)]"
                style={{ background: giftTheme.badgeBgCss }}
              >
                احتفالية أسطورية!
              </span>
            )}

            <div
              className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full flex items-center justify-center border-2 mb-4"
              style={{
                background: `radial-gradient(circle, ${giftTheme.primaryHex}60 0%, ${giftTheme.secondaryHex}24 55%, rgba(0,0,0,0.5) 100%)`,
                borderColor: giftTheme.borderHex,
                boxShadow: `0 0 60px ${giftTheme.primaryHex}99, inset 0 0 28px ${giftTheme.secondaryHex}55`,
              }}
            >
              <span className="text-7xl sm:text-8xl drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)] select-none">
                {giftShowcase.emoji}
              </span>
              {comboQty > 1 && (
                <span
                  dir="ltr"
                  className="absolute -bottom-2 -left-2 px-3 py-1 rounded-2xl text-base font-black text-black shadow-[0_0_24px_rgba(255,228,122,0.8)] border border-white/60 tabular-nums"
                  style={{ background: giftTheme.badgeBgCss }}
                >
                  ×{comboQty}
                </span>
              )}
            </div>

            <div
              className="w-full rounded-[26px] border px-5 py-4 backdrop-blur-2xl"
              style={{
                borderColor: giftTheme.borderHex,
                background: 'linear-gradient(160deg, rgba(16,14,24,0.92), rgba(8,8,14,0.96))',
                boxShadow: `${giftTheme.glowShadow}, 0 24px 64px rgba(0,0,0,0.85)`,
              }}
            >
              <div className="flex items-center justify-center gap-2 flex-wrap mb-1.5">
                {giftShowcase.senderVipLevel > 0 && (
                  <VipBadge level={giftShowcase.senderVipLevel} size="sm" />
                )}
                <VipUsername
                  name={giftShowcase.senderName}
                  vipLevel={giftShowcase.senderVipLevel}
                  className="text-sm font-black"
                />
                <span className="text-xs font-bold text-[#A8A8B6]">أهدى</span>
                <span className="text-sm font-black text-white truncate max-w-[140px]">
                  {giftShowcase.recipientName}
                </span>
              </div>

              <p
                className="text-xl sm:text-2xl font-black drop-shadow"
                style={{ color: giftTheme.textHex }}
              >
                {resolveGiftVisual(giftShowcase.giftName).baseName}
              </p>

              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black text-black tabular-nums shadow" style={{ background: giftTheme.badgeBgCss }}>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{formatNum(giftShowcase.giftCoins)} عملة</span>
              </div>

              {giftShowcase.customMessage && (
                <p
                  className="mt-3 rounded-2xl border px-3.5 py-2 text-xs sm:text-sm font-extrabold leading-relaxed break-words"
                  style={{
                    backgroundColor: giftTheme.quoteBgCss,
                    borderColor: giftTheme.borderHex,
                    color: giftTheme.quoteHex,
                  }}
                >
                  «{giftShowcase.customMessage}»
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Cinematic High-VIP / Golden Falcon / Royal Meteor Entrance */}
      {isCinematicEntrance && entrance && (
        <div
          key={`cine_ent_${entrance.id}`}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden flex items-center justify-center p-4"
        >
          {/* Ambient Royal Backdrop */}
          <div
            className="cinematic-anim absolute inset-0 animate-[cinematicBackdropFlash_4.2s_ease-in-out_both]"
            style={{
              background: `radial-gradient(circle at 50% 42%, ${entranceColors[0]}45 0%, ${entranceColors[2]}1F 34%, rgba(5,5,10,0.7) 78%, rgba(0,0,0,0.85) 100%)`,
            }}
          />

          {/* Diagonal Royal Sweep Beams */}
          <div
            className="cinematic-anim absolute inset-y-0 left-0 w-44 animate-[cinematicVipSweep_2.6s_ease-in-out_both]"
            style={{
              background: `linear-gradient(90deg, transparent, ${entranceColors[1]}55, transparent)`,
            }}
          />
          <div
            className="cinematic-anim absolute inset-y-0 left-0 w-24 animate-[cinematicVipSweep_2.9s_ease-in-out_380ms_both]"
            style={{
              background: `linear-gradient(90deg, transparent, ${entranceColors[0]}65, transparent)`,
            }}
          />

          {/* Meteor Diagonal Streak */}
          {isMeteor && (
            <div
              className="cinematic-anim absolute top-1/4 left-1/2 w-80 h-2.5 rounded-full blur-[2px] animate-[cinematicMeteorTrail_2.2s_ease-out_forwards]"
              style={{
                background: 'linear-gradient(90deg, transparent, #FF7A45, #FFF3C4, #FF4FA3)',
                boxShadow: '0 0 36px #FF7A45',
              }}
            />
          )}

          {/* Shockwave Pulse Ring */}
          <span
            className="cinematic-anim absolute left-1/2 top-[45%] w-40 h-40 rounded-full border-2 animate-[cinematicShockRing_2s_cubic-bezier(0.16,1,0.3,1)_forwards]"
            style={{ borderColor: entranceColors[0] }}
          />

          {/* Center Royal Crest Card */}
          <div className="cinematic-anim relative flex flex-col items-center text-center max-w-xs w-full animate-[cinematicGiftHero_4.2s_cubic-bezier(0.22,1,0.36,1)_both]">
            <div
              className="mb-3 inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-xs font-black text-black shadow-[0_0_28px_rgba(245,184,46,0.65)]"
              style={{
                background: `linear-gradient(110deg, ${entranceColors[0]}, ${entranceColors[1]}, ${entranceColors[2]})`,
              }}
            >
              {isMeteor ? (
                <>
                  <Flame className="w-4 h-4" />
                  <span>دخول الشهاب الملكي</span>
                </>
              ) : isFalcon ? (
                <>
                  <Crown className="w-4 h-4" />
                  <span>دخول الصقر الذهبي</span>
                </>
              ) : (
                <>
                  <Crown className="w-4 h-4" />
                  <span>دخول أسطوري VIP</span>
                </>
              )}
            </div>

            <div
              className="relative p-1.5 rounded-full mb-3.5"
              style={{
                background: `linear-gradient(135deg, ${entranceColors[0]}, ${entranceColors[1]}, ${entranceColors[2]})`,
                boxShadow: `0 0 54px ${entranceColors[0]}99`,
              }}
            >
              <GoldAvatar
                url={entrance.avatarUrl}
                name={entrance.name}
                size="xl"
                frameId={entrance.frameId}
                vipLevel={entrance.vipLevel}
              />
            </div>

            <div
              className="w-full rounded-[24px] border px-5 py-3.5 backdrop-blur-2xl"
              style={{
                borderColor: `${entranceColors[0]}99`,
                background: 'linear-gradient(160deg, rgba(16,14,24,0.92), rgba(8,8,14,0.96))',
                boxShadow: `0 18px 50px rgba(0,0,0,0.85), 0 0 32px ${entranceColors[0]}45`,
              }}
            >
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <VipUsername
                  name={entrance.name}
                  vipLevel={entrance.vipLevel}
                  className="text-lg font-black"
                />
                {entrance.vipLevel > 0 && <VipBadge level={entrance.vipLevel} size="sm" />}
              </div>
              <p className="mt-1 text-xs font-bold text-[#D4D2DF]">
                شرّف الغرفة بحضوره المميز الآن
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Live Floating Emoji Particle Layer */}
      {floatingReactions.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
        >
          {floatingReactions.map((item) => (
            <span
              key={item.id}
              style={
                {
                  left: `${item.xPct}%`,
                  bottom: '22%',
                  fontSize: `${Math.round(26 * item.scale)}px`,
                  '--drift-x': `${item.driftX}px`,
                } as React.CSSProperties
              }
              className="absolute select-none will-change-transform animate-[floatUpFade_1.85s_cubic-bezier(0.22,1,0.36,1)_forwards] drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            >
              {item.emoji}
            </span>
          ))}
        </div>
      )}

      {hasTopCards && (
        <div className="pointer-events-none fixed inset-x-0 top-[max(4.4rem,calc(env(safe-area-inset-top)+3.6rem))] z-30 flex flex-col items-center gap-2.5 px-3">
          {/* Luxury VIP / Special Entry Banner (compact for standard VIP) */}
          {entrance && !isCinematicEntrance && (
            <div
              key={entrance.id}
              className="relative w-full max-w-md overflow-hidden rounded-[22px] p-[1px] shadow-[0_14px_40px_rgba(0,0,0,0.65)] animate-[stageCardIn_260ms_ease-out]"
              style={{
                background: isMeteor
                  ? 'linear-gradient(110deg, #FF7A45, #FFD95E, #FF4FA3)'
                  : isFalcon
                    ? 'linear-gradient(110deg, #D4AF37, #FFF0B3, #2DD4BF)'
                    : entrance.vipLevel >= 4
                      ? (() => {
                          const [c1, c2] = vipColors(entrance.vipLevel);
                          return `linear-gradient(110deg, ${c1}, #FFF3C4, ${c2})`;
                        })()
                      : 'linear-gradient(110deg, rgba(45,212,191,0.55), rgba(255,255,255,0.2))',
              }}
            >
              <div className="relative flex items-center justify-between gap-3 rounded-[21px] bg-[#0B0B10]/92 px-3.5 py-2.5 backdrop-blur-2xl">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-l from-white/[0.12] via-transparent to-transparent"
                />
                <div className="relative flex items-center gap-2.5 min-w-0">
                  <GoldAvatar
                    url={entrance.avatarUrl}
                    name={entrance.name}
                    size="sm"
                    frameId={entrance.frameId}
                    vipLevel={entrance.vipLevel}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-black tracking-wide text-[#F5DE9A]">
                      {isMeteor ? (
                        <>
                          <Flame className="w-3.5 h-3.5 text-[#FF7A45]" />
                          <span>دخول الشهاب الملكي</span>
                        </>
                      ) : isFalcon ? (
                        <>
                          <Crown className="w-3.5 h-3.5 text-[#F5B82E]" />
                          <span>دخول الصقر الذهبي</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-[#2DD4BF]" />
                          <span>انضمام مميز إلى الـ Room</span>
                        </>
                      )}
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      <VipUsername name={entrance.name} vipLevel={entrance.vipLevel} />
                    </div>
                  </div>
                </div>
                {entrance.vipLevel > 0 && <VipBadge level={entrance.vipLevel} size="sm" />}
              </div>
            </div>
          )}

          {/* PK Victory Celebration Banner */}
          {pkVictory && (
            <div
              key={pkVictory.id}
              className="relative w-full max-w-md overflow-hidden rounded-[22px] border border-[#F5B82E]/55 bg-gradient-to-l from-[#2A1D12]/95 via-[#171722]/95 to-[#12262B]/95 px-4 py-3 backdrop-blur-2xl shadow-[0_16px_42px_rgba(0,0,0,0.72)] animate-[stageCardIn_280ms_ease-out]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-2xl lux-gold-gradient text-black flex items-center justify-center shrink-0 shadow">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-black text-[#F5DE9A]">
                      {pkVictory.isTie ? 'انتهى تحدي PK بالتعادل!' : 'نتيجة تحدي PK المباشر'}
                    </p>
                    <p className="text-sm font-black text-white truncate">{pkVictory.winnerLabel}</p>
                  </div>
                </div>
                <div className="text-left text-[11px] font-extrabold tabular-nums shrink-0">
                  <p className="text-[#F5B82E]">
                    {pkVictory.teamAName}: {formatNum(pkVictory.teamAScore)}
                  </p>
                  <p className="text-[#4FC3FF]">
                    {pkVictory.teamBName}: {formatNum(pkVictory.teamBScore)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Stage Activity Cards (Dice / Wheel Draw / Lucky Number / Challenge) */}
          {stageActivity && (
            <div
              key={`${stageActivity.kind}_${stageActivity.nonce}`}
              className="pointer-events-auto relative w-full max-w-md overflow-hidden rounded-[22px] border border-white/15 bg-[#12121B]/95 px-3.5 py-3 backdrop-blur-2xl shadow-[0_18px_46px_rgba(0,0,0,0.72)] animate-[stageCardIn_260ms_ease-out]"
            >
              {stageActivity.kind === 'dice' && (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={onRerollDice}
                      aria-label="إعادة رمي النرد"
                      className="cursor-pointer active:scale-90 transition-transform"
                    >
                      <AnimatedDiceFace value={stageActivity.value} nonce={stageActivity.nonce} />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-[#60A5FA]">
                        <Dices className="w-3.5 h-3.5" />
                        <span>نرد الغرفة المباشر</span>
                      </div>
                      <p className="text-sm font-black text-white truncate">
                        رمى {stageActivity.actorName} النرد
                      </p>
                      <p className="text-[11px] text-[#A8A8B6] font-bold">
                        النتيجة: <span className="text-[#F5B82E] font-black">{stageActivity.value}</span> · اضغط النرد للإعادة
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onRerollDice && (
                      <button
                        type="button"
                        onClick={onRerollDice}
                        className="min-h-[34px] px-2.5 rounded-xl bg-[#2563EB]/25 hover:bg-[#2563EB]/40 border border-[#60A5FA]/40 text-[11px] font-black text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>رمي</span>
                      </button>
                    )}
                    {onDismissActivity && (
                      <button
                        type="button"
                        onClick={onDismissActivity}
                        aria-label="إغلاق"
                        className="w-8 h-8 rounded-xl bg-white/[0.06] text-[#9A9AA6] hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {stageActivity.kind === 'lucky_num' && (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AnimatedLuckyNumber value={stageActivity.value} nonce={stageActivity.nonce} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-[#F5B82E]">
                        <Hash className="w-3.5 h-3.5" />
                        <span>سحب رقم الحظ (1–100)</span>
                      </div>
                      <p className="text-sm font-black text-white truncate">
                        رقم {stageActivity.actorName}: {stageActivity.value}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onNewLuckyNumber && (
                      <button
                        type="button"
                        onClick={onNewLuckyNumber}
                        className="min-h-[34px] px-2.5 rounded-xl bg-[#F5B82E]/20 hover:bg-[#F5B82E]/35 border border-[#F5B82E]/40 text-[11px] font-black text-[#FDE68A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>سحب</span>
                      </button>
                    )}
                    {onDismissActivity && (
                      <button
                        type="button"
                        onClick={onDismissActivity}
                        aria-label="إغلاق"
                        className="w-8 h-8 rounded-xl bg-white/[0.06] text-[#9A9AA6] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {stageActivity.kind === 'draw' && (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#34D399] to-[#059669] text-black flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(52,211,153,0.4)]">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-black text-[#34D399]">
                        قرعة الروليت المباشرة · أدارها {stageActivity.actorName}
                      </p>
                      <AnimatedRouletteText
                        candidates={stageActivity.candidates}
                        winnerName={stageActivity.winnerName}
                        nonce={stageActivity.nonce}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onRedrawWheel && (
                      <button
                        type="button"
                        onClick={onRedrawWheel}
                        className="min-h-[34px] px-2.5 rounded-xl bg-[#34D399]/20 hover:bg-[#34D399]/35 border border-[#34D399]/40 text-[11px] font-black text-[#6EE7B7] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>إعادة</span>
                      </button>
                    )}
                    {onDismissActivity && (
                      <button
                        type="button"
                        onClick={onDismissActivity}
                        aria-label="إغلاق"
                        className="w-8 h-8 rounded-xl bg-white/[0.06] text-[#9A9AA6] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {stageActivity.kind === 'challenge' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
                          stageActivity.mode === 'truth'
                            ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                            : 'bg-[#FB7185]/20 text-[#FB7185]'
                        }`}
                      >
                        {stageActivity.mode === 'truth' ? 'صراحة' : 'تحدي'}
                      </span>
                      <span className="text-xs font-black text-white truncate">
                        الموجّه له: <span className="text-[#F5B82E]">{stageActivity.targetName}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onCompleteChallenge && (
                        <button
                          type="button"
                          onClick={() => onCompleteChallenge(stageActivity.targetName)}
                          className="min-h-[30px] px-2.5 rounded-xl bg-[#34D399]/20 hover:bg-[#34D399]/35 border border-[#34D399]/40 text-[11px] font-black text-[#6EE7B7] cursor-pointer"
                        >
                          تم 👏
                        </button>
                      )}
                      {onNextChallenge && (
                        <button
                          type="button"
                          onClick={onNextChallenge}
                          className="min-h-[30px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-extrabold text-[#F5DE9A] cursor-pointer"
                        >
                          جديد 🎲
                        </button>
                      )}
                      {onDismissActivity && (
                        <button
                          type="button"
                          onClick={onDismissActivity}
                          aria-label="إغلاق"
                          className="w-7 h-7 rounded-xl bg-white/[0.06] text-[#9A9AA6] hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#F4F4F7] leading-relaxed bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-2">
                    {stageActivity.prompt}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Stage Celebration / FX Burst */}
          {fxBurstText && (
            <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#F5B82E]/40 bg-[#121118]/92 px-4 py-2.5 text-[#F6E3A1] shadow-[0_12px_32px_rgba(0,0,0,0.6),0_0_24px_rgba(245,184,46,0.22)] backdrop-blur-2xl flex items-center justify-center gap-3 font-black text-xs animate-[stageCardIn_220ms_ease-out]">
              <span
                aria-hidden="true"
                className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0"
              >
                <span
                  className="w-[2.5px] h-3.5 rounded-full bg-[#2DD4BF] origin-bottom"
                  style={{ animation: 'vipAudioBar 0.65s ease-in-out infinite' }}
                />
                <span
                  className="w-[2.5px] h-3.5 rounded-full bg-[#F5B82E] origin-bottom"
                  style={{ animation: 'vipAudioBar 0.85s ease-in-out 0.14s infinite' }}
                />
                <span
                  className="w-[2.5px] h-3.5 rounded-full bg-[#2DD4BF] origin-bottom"
                  style={{ animation: 'vipAudioBar 0.58s ease-in-out 0.28s infinite' }}
                />
              </span>
              <span className="truncate text-white">{fxBurstText}</span>
              <span
                aria-hidden="true"
                className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0"
              >
                <span
                  className="w-[2.5px] h-3.5 rounded-full bg-[#F5B82E] origin-bottom"
                  style={{ animation: 'vipAudioBar 0.68s ease-in-out 0.2s infinite' }}
                />
                <span
                  className="w-[2.5px] h-3.5 rounded-full bg-[#2DD4BF] origin-bottom"
                  style={{ animation: 'vipAudioBar 0.88s ease-in-out 0.08s infinite' }}
                />
                <span
                  className="w-[2.5px] h-3.5 rounded-full bg-[#F5B82E] origin-bottom"
                  style={{ animation: 'vipAudioBar 0.6s ease-in-out 0.34s infinite' }}
                />
              </span>
            </div>
          )}

          {/* Luxury Customized Gift Stage Showcase (compact for standard gifts) */}
          {giftShowcase && !isCinematicEpicGift && (
            <div
              key={giftShowcase.id}
              className="relative w-full max-w-md overflow-hidden rounded-[26px] border px-4 py-3.5 backdrop-blur-2xl animate-[giftShowcaseEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
              style={{
                borderColor: giftTheme.borderHex,
                background: giftTheme.cardBgCss,
                boxShadow: `${giftTheme.glowShadow}, 0 20px 56px rgba(0,0,0,0.75)`,
              }}
            >
              {/* Ambient Luxury Halo */}
              {isLuxuryGift && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-60 h-28 rounded-full blur-2xl opacity-45"
                  style={{ background: giftTheme.primaryHex }}
                />
              )}

              {/* Diagonal Light Sheen Sweep (Golden Burst / Diamond Shimmer / Royal Shockwave) */}
              {(giftEffect.id === 'golden_burst' ||
                giftEffect.id === 'diamond_shimmer' ||
                giftEffect.id === 'royal_shockwave') && (
                <div
                  aria-hidden="true"
                  className="gift-sheen-bar"
                  style={{
                    background: `linear-gradient(90deg, transparent 0%, ${giftTheme.secondaryHex}30 48%, transparent 100%)`,
                  }}
                />
              )}

              {/* Starlight Cascade Effect Particles */}
              {giftEffect.id === 'starlight_cascade' && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  {[
                    { left: '14%', top: '8%', delay: '0ms', sym: giftEffect.particles[0] },
                    { left: '38%', top: '4%', delay: '220ms', sym: giftEffect.particles[1] },
                    { left: '66%', top: '10%', delay: '440ms', sym: giftEffect.particles[2] },
                    { left: '84%', top: '6%', delay: '660ms', sym: giftEffect.particles[3] },
                  ].map((pt, i) => (
                    <span
                      key={i}
                      style={{ left: pt.left, top: pt.top, animationDelay: pt.delay }}
                      className="absolute text-sm select-none animate-[giftStarDrop_1.65s_ease-in-out_infinite]"
                    >
                      {pt.sym}
                    </span>
                  ))}
                </div>
              )}

              {/* Floating Petals / Rising Glow Effect Particles */}
              {giftEffect.id === 'floating_petals' && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  {[
                    { left: '12%', delay: '0ms', drift: '14px', sym: giftEffect.particles[0] },
                    { left: '34%', delay: '320ms', drift: '-12px', sym: giftEffect.particles[1] },
                    { left: '62%', delay: '180ms', drift: '10px', sym: giftEffect.particles[2] },
                    { left: '82%', delay: '480ms', drift: '-14px', sym: giftEffect.particles[3] },
                  ].map((pt, i) => (
                    <span
                      key={i}
                      style={
                        {
                          left: pt.left,
                          bottom: '6%',
                          animationDelay: pt.delay,
                          '--drift-x': pt.drift,
                        } as React.CSSProperties
                      }
                      className="absolute text-sm select-none animate-[giftPetalFloat_1.9s_ease-out_infinite]"
                    >
                      {pt.sym}
                    </span>
                  ))}
                </div>
              )}

              {/* Golden Burst Radial Sparks */}
              {giftEffect.id === 'golden_burst' && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  {[
                    { right: '26px', top: '28px', tx: '-42px', ty: '-22px', delay: '0ms', sym: '✨' },
                    { right: '32px', top: '32px', tx: '-28px', ty: '28px', delay: '260ms', sym: '🌟' },
                    { right: '24px', top: '30px', tx: '30px', ty: '-24px', delay: '140ms', sym: '💫' },
                    { left: '24px', top: '26px', tx: '38px', ty: '18px', delay: '380ms', sym: '✨' },
                  ].map((sp, i) => (
                    <span
                      key={i}
                      style={
                        {
                          ...(sp.right ? { right: sp.right } : { left: sp.left }),
                          top: sp.top,
                          animationDelay: sp.delay,
                          '--tx': sp.tx,
                          '--ty': sp.ty,
                        } as React.CSSProperties & Record<'--tx' | '--ty', string>
                      }
                      className="absolute text-xs select-none animate-[giftRadialSpark_1.45s_ease-out_infinite]"
                    >
                      {sp.sym}
                    </span>
                  ))}
                </div>
              )}

              {/* Main Row */}
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    {/* Royal Shockwave Expanding Rings */}
                    {giftEffect.id === 'royal_shockwave' && (
                      <>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-2xl border-2 animate-[giftShockwaveRing_1.4s_cubic-bezier(0.16,1,0.3,1)_infinite]"
                          style={{ borderColor: giftTheme.primaryHex }}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-2xl border animate-[giftShockwaveRing_1.4s_cubic-bezier(0.16,1,0.3,1)_450ms_infinite]"
                          style={{ borderColor: giftTheme.secondaryHex }}
                        />
                      </>
                    )}

                    {/* Diamond Shimmer Facet Glints */}
                    {giftEffect.id === 'diamond_shimmer' && (
                      <>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-1.5 -right-1.5 text-[11px] animate-[giftDiamondGlint_1.5s_ease-in-out_infinite]"
                        >
                          💎
                        </span>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -bottom-1.5 -left-1.5 text-[11px] animate-[giftDiamondGlint_1.5s_ease-in-out_500ms_infinite]"
                        >
                          ✨
                        </span>
                      </>
                    )}

                    <div
                      className="relative w-12 h-12 rounded-2xl flex items-center justify-center text-2xl border shadow-inner"
                      style={{
                        background: `linear-gradient(145deg, ${giftTheme.primaryHex}30, rgba(0,0,0,0.55))`,
                        borderColor: giftTheme.borderHex,
                        boxShadow: `0 0 22px ${giftTheme.primaryHex}45`,
                      }}
                    >
                      <span className="animate-bounce">{giftShowcase.emoji}</span>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {giftShowcase.senderVipLevel > 0 && (
                        <VipBadge level={giftShowcase.senderVipLevel} size="xs" />
                      )}
                      <VipUsername
                        name={giftShowcase.senderName}
                        vipLevel={giftShowcase.senderVipLevel}
                        className="text-xs font-black"
                      />
                      <span className="text-[11px] font-bold text-[#A8A8B6]">أهدى</span>
                      <span className="text-xs font-black text-white truncate max-w-[110px]">
                        {giftShowcase.recipientName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-black truncate" style={{ color: giftTheme.textHex }}>
                        {resolveGiftVisual(giftShowcase.giftName).baseName}
                      </p>
                      {comboQty > 1 && (
                        <span
                          dir="ltr"
                          className="px-2 py-0.5 rounded-lg text-[11px] font-black text-black shadow-[0_0_16px_rgba(255,228,122,0.5)] tabular-nums"
                          style={{ background: giftTheme.badgeBgCss }}
                        >
                          ×{comboQty}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-left flex flex-col items-end gap-1">
                  <span
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black text-black tabular-nums shadow"
                    style={{ background: giftTheme.badgeBgCss }}
                  >
                    {formatNum(giftShowcase.giftCoins)}
                  </span>
                  <span
                    className="text-[10px] font-bold opacity-85"
                    style={{ color: giftTheme.textHex }}
                  >
                    {giftEffect.emojiHint} {giftEffect.label}
                  </span>
                </div>
              </div>

              {/* Customized Dedication Quote Banner */}
              {giftShowcase.customMessage && (
                <div
                  className="relative mt-2.5 rounded-2xl border px-3 py-2 flex items-center gap-2"
                  style={{
                    backgroundColor: giftTheme.quoteBgCss,
                    borderColor: giftTheme.borderHex,
                  }}
                >
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: giftTheme.primaryHex }}
                  />
                  <p
                    className="text-xs font-extrabold leading-relaxed break-words"
                    style={{ color: giftTheme.quoteHex }}
                  >
                    «{giftShowcase.customMessage}»
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};
