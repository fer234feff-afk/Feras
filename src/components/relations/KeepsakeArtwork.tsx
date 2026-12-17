import React, { useId } from 'react';
import { KeepsakeDefinition, keepsakeEvolutionTier } from '../../types/app';

interface KeepsakeTierVisual {
  minLevel: number;
  ringColor: string;
  glowPx: number;
  hasOrbit: boolean;
  hasParticles: boolean;
}

const KEEPSAKE_LEVEL_THEMES: KeepsakeTierVisual[] = [
  { minLevel: 60, ringColor: '#FDE047', glowPx: 14, hasOrbit: true, hasParticles: true },
  { minLevel: 30, ringColor: '#C084FC', glowPx: 12, hasOrbit: true, hasParticles: true },
  { minLevel: 15, ringColor: '#F5B82E', glowPx: 9, hasOrbit: true, hasParticles: true },
  { minLevel: 5, ringColor: '#2DD4BF', glowPx: 6, hasOrbit: false, hasParticles: false },
  { minLevel: 1, ringColor: '#9A9AA6', glowPx: 0, hasOrbit: false, hasParticles: false },
];

function resolveTierVisual(level: number): KeepsakeTierVisual {
  return KEEPSAKE_LEVEL_THEMES.find((t) => level >= t.minLevel) || KEEPSAKE_LEVEL_THEMES[4];
}

const KeepsakeArtworkInner: React.FC<{
  keepsake: KeepsakeDefinition;
  level?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  sparkleBackdrop?: boolean;
  className?: string;
}> = ({
  keepsake,
  level = 1,
  size = 'md',
  sparkleBackdrop = true,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const evo = keepsakeEvolutionTier(level);
  const tierVisual = resolveTierVisual(level);

  const dims =
    size === 'xs'
      ? 'w-11 h-11'
      : size === 'sm'
        ? 'w-14 h-14'
        : size === 'lg'
          ? 'w-24 h-24'
          : 'w-[72px] h-[72px]';

  const gMain = `ks_main_${uid}`;
  const gAccent = `ks_acc_${uid}`;
  const gGold = `ks_gold_${uid}`;
  const gHalo = `ks_halo_${uid}`;
  const gSheen = `ks_sheen_${uid}`;

  const renderShape = () => {
    if (keepsake.isStarter) {
      return (
        <g>
          {/* Ornate Gold & Turquoise Filigree Heart Locket */}
          <path
            d="M50 82 C50 82 20 62 20 39 C20 27 29 20 38 20 C44 20 48 24 50 28 C52 24 56 20 62 20 C71 20 80 27 80 39 C80 62 50 82 50 82 Z"
            fill={`url(#${gMain})`}
            stroke={`url(#${gGold})`}
            strokeWidth="3.5"
          />
          <path
            d="M50 71 C50 71 29 56 29 40 C29 33 34 28 40 28 C45 28 48 31 50 35 C52 31 55 28 60 28 C66 28 71 33 71 40 C71 56 50 71 50 71 Z"
            fill={`url(#${gAccent})`}
            opacity="0.88"
          />
          <circle cx="50" cy="46" r="7" fill="#FFFBEB" opacity="0.92" />
          <path d="M50 37 L53 44 L60 46 L53 49 L50 56 L47 49 L40 46 L47 44 Z" fill={`url(#${gGold})`} />
        </g>
      );
    }

    if (keepsake.category === 'bag') {
      const isSapphire = keepsake.variant === 'sapphire_night';
      const isClassic = keepsake.variant === 'classic_brown';
      const isPearl = keepsake.variant === 'pearl_white';
      return (
        <g>
          <path
            d={isSapphire ? 'M34 38 C34 19 66 19 66 38' : 'M35 37 C35 18 65 18 65 37'}
            fill="none"
            stroke={`url(#${gGold})`}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {isPearl && (
            <>
              <circle cx="38" cy="28" r="2.6" fill="#FFFDF7" />
              <circle cx="44" cy="22" r="2.8" fill="#FFFDF7" />
              <circle cx="50" cy="20" r="3" fill="#FFFDF7" />
              <circle cx="56" cy="22" r="2.8" fill="#FFFDF7" />
              <circle cx="62" cy="28" r="2.6" fill="#FFFDF7" />
            </>
          )}
          <path
            d="M24 37 L76 37 L81 76 C81.5 80 78.5 83 74 83 L26 83 C21.5 83 18.5 80 19 76 Z"
            fill={`url(#${gMain})`}
            stroke={`url(#${gGold})`}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M23 37 C23 35 25 34 28 34 L72 34 C75 34 77 35 77 37 L74 54 C62 59 38 59 26 54 Z"
            fill={`url(#${gAccent})`}
            stroke={`url(#${gGold})`}
            strokeWidth="1.8"
          />
          {isClassic ? (
            <g stroke="#FDE68A" strokeOpacity="0.4" strokeWidth="1.2">
              <line x1="34" y1="58" x2="34" y2="81" />
              <line x1="50" y1="59" x2="50" y2="82" />
              <line x1="66" y1="58" x2="66" y2="81" />
              <circle cx="25" cy="65" r="2.5" fill="#FDE68A" fillOpacity="0.45" />
              <circle cx="75" cy="65" r="2.5" fill="#FDE68A" fillOpacity="0.45" />
            </g>
          ) : (
            <g opacity="0.9">
              <circle cx="34" cy="68" r="3.4" fill="#FFF7ED" fillOpacity="0.85" />
              <circle cx="66" cy="68" r="3.4" fill="#FFF7ED" fillOpacity="0.85" />
              <circle cx="50" cy="73" r="2.8" fill="#FDE68A" />
              <circle cx="41" cy="61" r="2" fill="#FFF1F2" />
              <circle cx="59" cy="61" r="2" fill="#FFF1F2" />
            </g>
          )}
          <rect x="43" y="49" width="14" height="11" rx="3.5" fill={`url(#${gGold})`} />
          <circle cx="50" cy="54.5" r="2.4" fill="#16161B" />
          {isSapphire && (
            <path d="M21 44 Q12 60 22 72" fill="none" stroke={`url(#${gGold})`} strokeWidth="2.2" strokeDasharray="3 2" />
          )}
        </g>
      );
    }

    if (keepsake.category === 'flower') {
      const isBouquet = keepsake.variant === 'bouquet' || keepsake.variant === 'lavender';
      const isSunflower = keepsake.variant === 'sunflower' || keepsake.variant === 'dandelion';
      const isLotus = keepsake.variant === 'lotus';
      return (
        <g>
          <path d="M50 50 Q48 70 46 86" fill="none" stroke="#22C55E" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M48 68 Q33 63 30 74 Q41 78 48 68 Z" fill="#16A34A" />
          <path d="M48 63 Q64 57 67 68 Q56 72 48 63 Z" fill="#22C55E" />

          {isBouquet ? (
            <g>
              <path d="M31 53 L69 53 L50 86 Z" fill="#FFF1F2" fillOpacity="0.22" stroke={`url(#${gGold})`} strokeWidth="2" />
              <path d="M40 62 L60 62" stroke={`url(#${gGold})`} strokeWidth="3" strokeLinecap="round" />
              <circle cx="38" cy="40" r="11" fill={`url(#${gMain})`} />
              <circle cx="62" cy="40" r="11" fill={`url(#${gAccent})`} />
              <circle cx="50" cy="31" r="12.5" fill={`url(#${gMain})`} stroke="#FFFBEB" strokeWidth="1" strokeOpacity="0.5" />
              <circle cx="50" cy="45" r="10.5" fill={`url(#${gGold})`} opacity="0.9" />
              <circle cx="50" cy="31" r="4" fill="#FFFBEB" />
            </g>
          ) : isLotus ? (
            <g>
              <ellipse cx="32" cy="48" rx="13" ry="7" transform="rotate(-24 32 48)" fill={`url(#${gAccent})`} />
              <ellipse cx="68" cy="48" rx="13" ry="7" transform="rotate(24 68 48)" fill={`url(#${gAccent})`} />
              <ellipse cx="39" cy="40" rx="12" ry="16" transform="rotate(-18 39 40)" fill={`url(#${gMain})`} />
              <ellipse cx="61" cy="40" rx="12" ry="16" transform="rotate(18 61 40)" fill={`url(#${gMain})`} />
              <ellipse cx="50" cy="36" rx="11" ry="19" fill={`url(#${gMain})`} stroke="#FFFDF7" strokeOpacity="0.6" strokeWidth="1.2" />
              <circle cx="50" cy="43" r="6" fill={`url(#${gGold})`} />
            </g>
          ) : isSunflower ? (
            <g>
              {Array.from({ length: 12 }).map((_, i) => (
                <ellipse
                  key={i}
                  cx="50"
                  cy="22"
                  rx="5.2"
                  ry="13"
                  fill={`url(#${gMain})`}
                  transform={`rotate(${i * 30} 50 40)`}
                  opacity={i % 2 === 0 ? 0.96 : 0.78}
                />
              ))}
              <circle cx="50" cy="40" r="11.5" fill={`url(#${gAccent})`} stroke={`url(#${gGold})`} strokeWidth="2.2" />
              <circle cx="50" cy="40" r="5" fill="#FFFBEB" opacity="0.85" />
            </g>
          ) : (
            <g>
              {Array.from({ length: 6 }).map((_, i) => (
                <ellipse
                  key={i}
                  cx="50"
                  cy="28"
                  rx="11"
                  ry="15"
                  fill={`url(#${gMain})`}
                  transform={`rotate(${i * 60} 50 41)`}
                  opacity={0.86}
                  stroke="#FFFFFF"
                  strokeOpacity="0.28"
                  strokeWidth="0.9"
                />
              ))}
              <circle cx="50" cy="41" r="10.5" fill={`url(#${gAccent})`} />
              <path
                d="M44 41 C44 37 50 35 53 38 C56 41 52 46 48 45"
                fill="none"
                stroke="#FFFBEB"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
          )}
        </g>
      );
    }

    if (keepsake.category === 'ring') {
      const hasWings =
        keepsake.variant === 'phoenix_ring' ||
        keepsake.variant === 'wings_ring' ||
        keepsake.variant === 'butterfly_ring';
      return (
        <g>
          <ellipse
            cx="50"
            cy="58"
            rx="22"
            ry="19"
            fill="none"
            stroke={`url(#${gGold})`}
            strokeWidth="7"
          />
          <ellipse
            cx="50"
            cy="58"
            rx="22"
            ry="19"
            fill="none"
            stroke="#FFFBEB"
            strokeWidth="1.4"
            strokeDasharray="4 6"
            opacity="0.7"
          />
          {hasWings && (
            <g>
              <path
                d="M46 37 C34 22 18 22 20 35 C22 44 36 44 44 41 Z"
                fill={`url(#${gMain})`}
                stroke="#FFFBEB"
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              <path
                d="M54 37 C66 22 82 22 80 35 C78 44 64 44 56 41 Z"
                fill={`url(#${gAccent})`}
                stroke="#FFFBEB"
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
            </g>
          )}
          <polygon
            points="50,18 63,31 57,43 43,43 37,31"
            fill={`url(#${gMain})`}
            stroke="#FFFFFF"
            strokeOpacity="0.75"
            strokeWidth="1.5"
          />
          <polygon points="50,18 56,31 50,43 44,31" fill="#FFFFFF" opacity="0.32" />
          <circle cx="33" cy="45" r="3" fill="#FFFDF7" />
          <circle cx="67" cy="45" r="3" fill="#FFFDF7" />
          <circle cx="50" cy="27" r="2.5" fill="#FFFFFF" opacity="0.95" />
        </g>
      );
    }

    return (
      <g>
        <path
          d="M39 14 L61 14 L63 32 L37 32 Z"
          fill={`url(#${gAccent})`}
          stroke={`url(#${gGold})`}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M37 68 L63 68 L61 86 L39 86 Z"
          fill={`url(#${gAccent})`}
          stroke={`url(#${gGold})`}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="70" y="45" width="6" height="10" rx="2" fill={`url(#${gGold})`} />
        <circle cx="50" cy="50" r="22" fill={`url(#${gGold})`} />
        <circle cx="50" cy="50" r="17.5" fill="#101017" stroke={`url(#${gMain})`} strokeWidth="2.5" />
        <circle cx="50" cy="50" r="14" fill={`url(#${gMain})`} opacity="0.35" />
        <circle cx="50" cy="36.5" r="1.6" fill="#FFFBEB" />
        <circle cx="63.5" cy="50" r="1.6" fill="#FFFBEB" />
        <circle cx="50" cy="63.5" r="1.6" fill="#FFFBEB" />
        <circle cx="36.5" cy="50" r="1.6" fill="#FFFBEB" />
        <line x1="50" y1="50" x2="50" y2="39" stroke="#FFFBEB" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="50" y1="50" x2="58" y2="54" stroke={`url(#${gGold})`} strokeWidth="2" strokeLinecap="round" />
        <circle cx="50" cy="50" r="2.4" fill="#FFFBEB" />
      </g>
    );
  };

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${dims} ${className}`}>
      {/* Level Evolution Aura Ring */}
      {level >= 5 && (
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${tierVisual.ringColor}42 0%, transparent 70%)`,
            filter: `drop-shadow(0 0 ${tierVisual.glowPx}px ${tierVisual.ringColor})`,
          }}
        />
      )}

      {tierVisual.hasOrbit && (
        <div
          className="absolute inset-0.5 rounded-full border border-dashed pointer-events-none animate-[vipOrbitSpin_14s_linear_infinite] motion-reduce:animate-none"
          style={{
            borderColor: `${tierVisual.ringColor}88`,
          }}
        />
      )}

      <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]">
        <defs>
          <radialGradient id={gHalo} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={keepsake.accentHex} stopOpacity="0.45" />
            <stop offset="55%" stopColor={evo.auraHex} stopOpacity="0.2" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={gMain} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={keepsake.accentHex} />
            <stop offset="100%" stopColor={keepsake.secondaryHex} />
          </linearGradient>
          <linearGradient id={gAccent} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={keepsake.secondaryHex} />
            <stop offset="100%" stopColor={keepsake.accentHex} />
          </linearGradient>
          <linearGradient id={gGold} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F5B82E" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gSheen} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="44%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            <animateTransform
              attributeName="gradientTransform"
              type="translate"
              from="-90 -90"
              to="90 90"
              dur="4.4s"
              repeatCount="indefinite"
            />
          </linearGradient>
        </defs>

        {sparkleBackdrop && (
          <>
            <circle cx="50" cy="50" r="42" fill={`url(#${gHalo})`} />
            <circle cx="17" cy="24" r="1.4" fill="#FFFBEB" opacity="0.7" />
            <circle cx="84" cy="29" r="1.2" fill="#FDE68A" opacity="0.8" />
            <circle cx="21" cy="76" r="1.1" fill="#FFFBEB" opacity="0.55" />
            <circle cx="81" cy="74" r="1.5" fill={keepsake.accentHex} opacity="0.75" />
            <path d="M18 44 L19.5 47 L22.5 48.5 L19.5 50 L18 53 L16.5 50 L13.5 48.5 L16.5 47 Z" fill="#FFFBEB" opacity="0.75" />
            <path d="M82 18 L83.5 21 L86.5 22.5 L83.5 24 L82 27 L80.5 24 L77.5 22.5 L80.5 21 Z" fill="#FDE68A" opacity="0.85" />
            {tierVisual.hasParticles && (
              <g className="motion-reduce:hidden">
                <circle cx="12" cy="54" r="1.6" fill={tierVisual.ringColor} opacity="0.85" />
                <circle cx="88" cy="58" r="1.6" fill={tierVisual.ringColor} opacity="0.85" />
              </g>
            )}
          </>
        )}

        {renderShape()}

        {/* Subtle sheen overlay on keepsake */}
        <circle cx="50" cy="50" r="34" fill={`url(#${gSheen})`} className="pointer-events-none motion-reduce:hidden" />
      </svg>
    </div>
  );
};

export const KeepsakeArtwork = React.memo(KeepsakeArtworkInner);
