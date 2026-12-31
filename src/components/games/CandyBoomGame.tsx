import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Flame,
  Hammer,
  Lightbulb,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import candyBackdrop from '../../assets/images/candy_boom_backdrop_1798413640159.jpg';
import {
  playCandyBoom,
  playCandyCrackObstacle,
  playCandyFeverStart,
  playCandyGameOver,
  playCandyHammerSmash,
  playCandyInvalid,
  playCandyLaser,
  playCandyPop,
  playCandySelect,
  playCandyShuffle,
  playCandySwap,
  playCandyWin,
  setCandyAudioMuted,
} from './candyBoomAudio';
import {
  BOARD_SIZE,
  BoosterInventory,
  CANDY_PALETTE,
  CandyBoard,
  CandyBoomSave,
  CandyKind,
  ClearStepResult,
  Coord,
  FrostGrid,
  LaserFx,
  NetGrid,
  PrismBeamFx,
  ShockwaveFx,
  SpecialKind,
  SwapPair,
  applyClearAndDrop,
  areAdjacent,
  cloneBoard,
  cloneFrost,
  cloneNets,
  computeLevelStars,
  countRemainingFrost,
  countRemainingNets,
  createInitialBoard,
  ensureAtLeastOneValidMove,
  findHintMove,
  findMatchGroups,
  getLevelConfig,
  loadCandyBoomSave,
  resolveHammerStrikeStep,
  resolveMatchGroupsStep,
  resolveSpecialSwapStep,
  saveCandyBoomProgress,
  shuffleBoard,
  swapOnBoard,
} from './candyBoomEngine';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';
type ActiveTool = 'none' | 'hammer';

interface FloatingCallout {
  id: number;
  r: number;
  c: number;
  text: string;
  subtext?: string;
  accent: string;
}

interface BurstParticle {
  id: number;
  r: number;
  c: number;
  dx: number;
  dy: number;
  color: string;
}

/* Single shared SVG <defs> rendered once instead of 64 duplicate gradient blocks */
const CandySharedDefs: React.FC = React.memo(() => (
  <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
    <defs>
      <radialGradient id="cb-g-strawberry" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stopColor="#FF9EB5" />
        <stop offset="42%" stopColor="#FF2E5B" />
        <stop offset="100%" stopColor="#940325" />
      </radialGradient>
      <radialGradient id="cb-g-lemon" cx="34%" cy="30%" r="72%">
        <stop offset="0%" stopColor="#FFF7AE" />
        <stop offset="48%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#B45309" />
      </radialGradient>
      <linearGradient id="cb-g-mint" x1="15%" y1="10%" x2="85%" y2="90%">
        <stop offset="0%" stopColor="#A7F3D0" />
        <stop offset="45%" stopColor="#14B8A6" />
        <stop offset="100%" stopColor="#0F524C" />
      </linearGradient>
      <radialGradient id="cb-g-berry" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stopColor="#BAE6FD" />
        <stop offset="48%" stopColor="#0284C7" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </radialGradient>
      <linearGradient id="cb-g-caramel" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FED7AA" />
        <stop offset="45%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#9A3412" />
      </linearGradient>
      <radialGradient id="cb-g-plum" cx="36%" cy="30%" r="72%">
        <stop offset="0%" stopColor="#F3E8FF" />
        <stop offset="45%" stopColor="#A855F7" />
        <stop offset="100%" stopColor="#4C1D95" />
      </radialGradient>
      <linearGradient id="cb-g-prism" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FF4D6D" />
        <stop offset="28%" stopColor="#FBBF24" />
        <stop offset="56%" stopColor="#2DD4BF" />
        <stop offset="82%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#C084FC" />
      </linearGradient>
    </defs>
  </svg>
));
CandySharedDefs.displayName = 'CandySharedDefs';

/* Isolated rolling score counter so 60fps counting never re-renders the 8x8 board */
const RollingScore: React.FC<{ target: number }> = React.memo(({ target }) => {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const currentRef = useRef(target);

  useEffect(() => {
    if (target === 0) {
      currentRef.current = 0;
      if (spanRef.current) spanRef.current.textContent = '0';
      return;
    }
    let rafId = 0;
    const animate = () => {
      const diff = target - currentRef.current;
      if (Math.abs(diff) <= 10) {
        currentRef.current = target;
        if (spanRef.current) {
          spanRef.current.textContent = target.toLocaleString('en-US');
        }
        return;
      }
      currentRef.current += diff > 0 ? Math.ceil(diff * 0.28) : Math.floor(diff * 0.28);
      if (spanRef.current) {
        spanRef.current.textContent = currentRef.current.toLocaleString('en-US');
      }
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [target]);

  return (
    <span ref={spanRef} className="tabular-nums">
      {target.toLocaleString('en-US')}
    </span>
  );
});
RollingScore.displayName = 'RollingScore';

/* Ultra-lightweight candy glyph: zero CSS filter:drop-shadow, zero per-tile <defs>, zero useId() */
const CandyGlyphSvg: React.FC<{ kind: CandyKind; special: SpecialKind }> = React.memo(
  ({ kind, special }) => {
    if (special === 'prism') {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full cb-prism-spin" aria-hidden="true">
          <circle cx="32" cy="32" r="23" fill="#1C102B" stroke="#FFFFFF" strokeOpacity="0.82" strokeWidth="2.2" />
          <polygon
            points="32,7 38,24 57,32 38,40 32,57 26,40 7,32 26,24"
            fill="url(#cb-g-prism)"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="32" r="7" fill="#FFFFFF" fillOpacity="0.95" />
        </svg>
      );
    }

    const renderBase = () => {
      switch (kind) {
        case 'strawberry':
          return (
            <>
              <path d="M22 14 C26 7, 38 7, 42 14 C37 16, 27 16, 22 14 Z" fill="#4ADE80" stroke="#166534" strokeWidth="1.5" />
              <path
                d="M32 56 C18 46, 10 34, 12 22 C13 15, 22 12, 32 16 C42 12, 51 15, 52 22 C54 34, 46 46, 32 56 Z"
                fill="url(#cb-g-strawberry)"
                stroke="#FFD6E0"
                strokeOpacity="0.58"
                strokeWidth="1.6"
              />
              <ellipse cx="23" cy="24" rx="4.5" ry="7.5" transform="rotate(-18 23 24)" fill="#FFFFFF" fillOpacity="0.4" />
              <circle cx="30" cy="34" r="1.6" fill="#FFE4E9" fillOpacity="0.72" />
              <circle cx="38" cy="29" r="1.6" fill="#FFE4E9" fillOpacity="0.72" />
              <circle cx="34" cy="43" r="1.6" fill="#FFE4E9" fillOpacity="0.72" />
            </>
          );
        case 'lemon':
          return (
            <>
              <path
                d="M22 10 L42 10 L54 22 L54 42 L42 54 L22 54 L10 42 L10 22 Z"
                fill="url(#cb-g-lemon)"
                stroke="#FEF3C7"
                strokeOpacity="0.72"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <polygon
                points="25,18 39,18 46,25 46,39 39,46 25,46 18,39 18,25"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.38"
                strokeWidth="1.4"
              />
              <ellipse cx="24" cy="22" rx="6" ry="3.2" transform="rotate(-25 24 22)" fill="#FFFFFF" fillOpacity="0.54" />
            </>
          );
        case 'mint':
          return (
            <>
              <path
                d="M32 7 L55 32 L32 57 L9 32 Z"
                fill="url(#cb-g-mint)"
                stroke="#CCFBF1"
                strokeOpacity="0.72"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path d="M32 15 L47 32 L32 49 L17 32 Z" fill="#FFFFFF" fillOpacity="0.15" />
              <path d="M21 25 L32 14 L39 21" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />
            </>
          );
        case 'berry':
          return (
            <>
              <polygon
                points="32,8 53,20 53,44 32,56 11,44 11,20"
                fill="url(#cb-g-berry)"
                stroke="#E0F2FE"
                strokeOpacity="0.72"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <polygon
                points="32,16 45,24 45,40 32,48 19,40 19,24"
                fill="none"
                stroke="#7DD3FC"
                strokeOpacity="0.58"
                strokeWidth="1.5"
              />
              <ellipse cx="24" cy="22" rx="5.5" ry="3" transform="rotate(-30 24 22)" fill="#FFFFFF" fillOpacity="0.5" />
            </>
          );
        case 'caramel':
          return (
            <>
              <rect
                x="11"
                y="11"
                width="42"
                height="42"
                rx="13"
                fill="url(#cb-g-caramel)"
                stroke="#FFEDD5"
                strokeOpacity="0.68"
                strokeWidth="1.8"
              />
              <path
                d="M16 32 C24 20, 40 44, 48 32"
                fill="none"
                stroke="#FFF7ED"
                strokeOpacity="0.58"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <ellipse cx="23" cy="20" rx="6" ry="2.6" transform="rotate(-12 23 20)" fill="#FFFFFF" fillOpacity="0.45" />
            </>
          );
        case 'plum':
          return (
            <>
              <path
                d="M32 7 L40 19 L54 19 L47 32 L54 45 L40 45 L32 57 L24 45 L10 45 L17 32 L10 19 L24 19 Z"
                fill="url(#cb-g-plum)"
                stroke="#F3E8FF"
                strokeOpacity="0.72"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <circle cx="32" cy="32" r="9" fill="#FFFFFF" fillOpacity="0.22" />
              <ellipse cx="25" cy="23" rx="4.5" ry="2.5" transform="rotate(-24 25 23)" fill="#FFFFFF" fillOpacity="0.52" />
            </>
          );
      }
    };

    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        {renderBase()}
        {special === 'striped_h' && (
          <>
            <rect x="8" y="21" width="48" height="4.5" rx="2.2" fill="#FFFFFF" fillOpacity="0.92" />
            <rect x="8" y="38.5" width="48" height="4.5" rx="2.2" fill="#FFFFFF" fillOpacity="0.92" />
            <path d="M5 32 L13 27 L13 37 Z M59 32 L51 27 L51 37 Z" fill="#FDE68A" />
          </>
        )}
        {special === 'striped_v' && (
          <>
            <rect x="21" y="8" width="4.5" height="48" rx="2.2" fill="#FFFFFF" fillOpacity="0.92" />
            <rect x="38.5" y="8" width="4.5" height="48" rx="2.2" fill="#FFFFFF" fillOpacity="0.92" />
            <path d="M32 5 L27 13 L37 13 Z M32 59 L27 51 L37 51 Z" fill="#FDE68A" />
          </>
        )}
        {special === 'bomb' && (
          <>
            <circle cx="32" cy="32" r="24" fill="none" stroke="#FEF08A" strokeWidth="2.8" strokeDasharray="6 4" />
            <circle cx="48" cy="14" r="5" fill="#FDE047" stroke="#EF4444" strokeWidth="1.5" />
          </>
        )}
      </svg>
    );
  }
);
CandyGlyphSvg.displayName = 'CandyGlyphSvg';

const CaramelNetOverlaySvg: React.FC = React.memo(() => (
  <svg
    viewBox="0 0 64 64"
    className="pointer-events-none absolute inset-0 w-full h-full z-20"
    aria-hidden="true"
  >
    <path
      d="M8 18 L46 56 M8 38 L26 56 M18 8 L56 46 M38 8 L56 26 M56 18 L18 56 M56 38 L38 56 M46 8 L8 46 M26 8 L8 26"
      stroke="#F59E0B"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeOpacity="0.92"
    />
    <path
      d="M8 18 L46 56 M18 8 L56 46 M56 18 L18 56 M46 8 L8 46"
      stroke="#FEF3C7"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeOpacity="0.72"
    />
    <rect
      x="2"
      y="2"
      width="60"
      height="60"
      rx="12"
      fill="none"
      stroke="#FBBF24"
      strokeWidth="2.4"
      strokeOpacity="0.88"
    />
  </svg>
));
CaramelNetOverlaySvg.displayName = 'CaramelNetOverlaySvg';

/* Memoized grid cell so single-tile selection/hint/focus never re-renders all 64 tiles */
interface CandyCellProps {
  r: number;
  c: number;
  uid: number;
  kind: CandyKind;
  special: SpecialKind;
  dropRows: number;
  justForged: boolean;
  frostDepth: number;
  hasNet: boolean;
  isSelected: boolean;
  isFocused: boolean;
  isClearing: boolean;
  isHinted: boolean;
  isInvalid: boolean;
  onCellPointerDown: (r: number, c: number, x: number, y: number) => void;
  onCellClick: (r: number, c: number) => void;
}

const CandyCell: React.FC<CandyCellProps> = React.memo(
  ({
    r,
    c,
    uid,
    kind,
    special,
    dropRows,
    justForged,
    frostDepth,
    hasNet,
    isSelected,
    isFocused,
    isClearing,
    isHinted,
    isInvalid,
    onCellPointerDown,
    onCellClick,
  }) => {
    const tileBg =
      frostDepth === 2
        ? 'bg-gradient-to-br from-[#BAE6FD]/50 to-[#0284C7]/50 border border-[#E0F2FE]/80'
        : frostDepth === 1
        ? 'bg-[#38BDF8]/25 border border-[#7DD3FC]/60'
        : (r + c) % 2 === 0
        ? 'bg-white/[0.048]'
        : 'bg-black/28';

    const stateClass = isSelected
      ? 'ring-2 ring-[#FEF08A] scale-110 z-10 bg-[#F5B82E]/22'
      : isHinted
      ? 'ring-2 ring-[#2DD4BF] animate-pulse z-10'
      : isFocused
      ? 'ring-1 ring-white/25'
      : '';

    const animClass = isClearing
      ? 'cb-tile-pop'
      : justForged
      ? 'cb-special-forge'
      : dropRows > 0
      ? 'cb-physics-drop'
      : '';

    return (
      <button
        type="button"
        aria-label={`${CANDY_PALETTE[kind].label} صف ${r + 1} عمود ${c + 1}`}
        onPointerDown={(e) => onCellPointerDown(r, c, e.clientX, e.clientY)}
        onClick={() => onCellClick(r, c)}
        className={`relative w-full h-full rounded-xl flex items-center justify-center p-1 cursor-pointer focus:outline-none ${tileBg} ${stateClass} ${
          isInvalid ? 'cb-invalid-shake ring-2 ring-[#EF4444]' : ''
        }`}
      >
        <div
          key={uid}
          style={dropRows > 0 ? ({ '--cb-drop': dropRows } as React.CSSProperties) : undefined}
          className={`w-full h-full flex items-center justify-center ${animClass}`}
        >
          <CandyGlyphSvg kind={kind} special={special} />
        </div>
        {hasNet && <CaramelNetOverlaySvg />}
      </button>
    );
  }
);
CandyCell.displayName = 'CandyCell';

const CandyBoomLogoSvg: React.FC = React.memo(() => (
  <svg
    viewBox="0 0 520 186"
    className="w-full max-w-[400px] h-auto drop-shadow-[0_10px_22px_rgba(0,0,0,0.6)]"
    role="img"
    aria-label="كاندي بوم"
  >
    <defs>
      <linearGradient id="cbTitleGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFF7CC" />
        <stop offset="45%" stopColor="#F5B82E" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
      <linearGradient id="cbTitlePink" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFE4EC" />
        <stop offset="50%" stopColor="#FF4D8D" />
        <stop offset="100%" stopColor="#A855F7" />
      </linearGradient>
      <radialGradient id="cbEmblemGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FDE047" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
      </radialGradient>
    </defs>

    <circle cx="260" cy="46" r="46" fill="url(#cbEmblemGlow)" />
    <g transform="translate(260, 42)">
      <path d="M-8 -18 Q0 -34 14 -30" fill="none" stroke="#FDE68A" strokeWidth="3.2" strokeLinecap="round" />
      <polygon points="16,-35 19,-28 26,-29 20,-24 23,-17 16,-21 10,-17 12,-24 7,-29 14,-28" fill="#FEF08A" />
      <circle cx="0" cy="4" r="22" fill="url(#cbTitlePink)" stroke="#FFFBEB" strokeWidth="2.4" />
      <path d="M-12 0 Q0 -12 12 0 Q0 12 -12 0 Z" fill="white" fillOpacity="0.22" />
      <ellipse cx="-7" cy="-5" rx="5" ry="3" transform="rotate(-24 -7 -5)" fill="white" fillOpacity="0.65" />
    </g>

    <text
      x="260"
      y="134"
      textAnchor="middle"
      fontFamily="'Changa', 'Cairo', sans-serif"
      fontSize="66"
      fontWeight="900"
      fill="#1A091E"
      stroke="#1A091E"
      strokeWidth="12"
      strokeLinejoin="round"
    >
      كاندي بوم
    </text>
    <text
      x="260"
      y="134"
      textAnchor="middle"
      fontFamily="'Changa', 'Cairo', sans-serif"
      fontSize="66"
      fontWeight="900"
      fill="url(#cbTitleGold)"
      stroke="#FFF7ED"
      strokeOpacity="0.55"
      strokeWidth="1.4"
      strokeLinejoin="round"
    >
      كاندي بوم
    </text>

    <text
      x="260"
      y="170"
      textAnchor="middle"
      fontFamily="'Cairo', sans-serif"
      fontSize="15"
      fontWeight="700"
      fill="#F5E6FF"
      fillOpacity="0.9"
    >
      طابق الحلوى، كسّر الشبكات وأشعل الانفجار السكري
    </text>
  </svg>
));
CandyBoomLogoSvg.displayName = 'CandyBoomLogoSvg';

const EMPTY_CLEAR_SET = new Set<string>();

export const CandyBoomGame: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [save, setSave] = useState<CandyBoomSave>(() => loadCandyBoomSave());
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeLevel, setActiveLevel] = useState<number>(() => loadCandyBoomSave().currentLevel);

  const [board, setBoard] = useState<CandyBoard>(() => createInitialBoard());
  const [frostGrid, setFrostGrid] = useState<FrostGrid>(() => getLevelConfig(1).frostPattern);
  const [netGrid, setNetGrid] = useState<NetGrid>(() => getLevelConfig(1).netPattern);

  const [score, setScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(20);
  const [combo, setCombo] = useState(0);

  const [feverCharge, setFeverCharge] = useState(0);
  const [feverTurns, setFeverTurns] = useState(0);

  const [activeTool, setActiveTool] = useState<ActiveTool>('none');
  const [selected, setSelected] = useState<Coord | null>(null);
  const [invalidPair, setInvalidPair] = useState<SwapPair | null>(null);
  const [focusedCoord, setFocusedCoord] = useState<Coord>({ r: 3, c: 3 });
  const [isBusy, setIsBusy] = useState(false);
  const [isFinale, setIsFinale] = useState(false);
  const [clearingKeys, setClearingKeys] = useState<Set<string>>(EMPTY_CLEAR_SET);
  const [hintPair, setHintPair] = useState<SwapPair | null>(null);
  const [flashAlpha, setFlashAlpha] = useState(0);
  const [shuffleNotice, setShuffleNotice] = useState(false);
  const [boosterRewardNote, setBoosterRewardNote] = useState<string | null>(null);

  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [lasers, setLasers] = useState<LaserFx[]>([]);
  const [shockwaves, setShockwaves] = useState<ShockwaveFx[]>([]);
  const [prismBeams, setPrismBeams] = useState<PrismBeamFx[]>([]);
  const [earnedStars, setEarnedStars] = useState(0);

  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const runTokenRef = useRef(0);
  const lastActivityRef = useRef<number>(Date.now());
  const pointerStartRef = useRef<{
    r: number;
    c: number;
    x: number;
    y: number;
    swiped: boolean;
  } | null>(null);
  const nextFxIdRef = useRef(1);

  const isBusyRef = useRef(isBusy);
  const phaseRef = useRef(phase);
  isBusyRef.current = isBusy;
  phaseRef.current = phase;

  const levelConfig = useMemo(() => getLevelConfig(activeLevel), [activeLevel]);
  const remainingFrost = useMemo(() => countRemainingFrost(frostGrid), [frostGrid]);
  const remainingNets = useMemo(() => countRemainingNets(netGrid), [netGrid]);

  const totalEarnedStars = useMemo(
    () => Object.values(save.levelStars).reduce((acc, s) => acc + (s || 0), 0),
    [save.levelStars]
  );

  // Trigger board shake purely via classList — NEVER remounts the 64-tile DOM tree!
  const triggerBoardShake = useCallback(() => {
    const el = boardContainerRef.current;
    if (!el) return;
    el.classList.remove('cb-board-shake');
    void el.offsetWidth;
    el.classList.add('cb-board-shake');
  }, []);

  // Sync audio mute
  useEffect(() => {
    setCandyAudioMuted(save.muted);
  }, [save.muted]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Cleanup on close/unmount + window pointerup safety
  useEffect(() => {
    if (!open) {
      runTokenRef.current += 1;
      clearAllTimers();
      setIsBusy(false);
      setIsFinale(false);
      setActiveTool('none');
      setClearingKeys(EMPTY_CLEAR_SET);
      setSelected(null);
      setHintPair(null);
      setGuideOpen(false);
      setPhase('TITLE_MENU');
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const resetPointer = () => {
      pointerStartRef.current = null;
    };
    window.addEventListener('pointerup', resetPointer);
    window.addEventListener('pointercancel', resetPointer);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('pointerup', resetPointer);
      window.removeEventListener('pointercancel', resetPointer);
      runTokenRef.current += 1;
      clearAllTimers();
    };
  }, [open, clearAllTimers]);

  // Idle Smart Hint after 5.5s inactivity
  useEffect(() => {
    if (!open || phase !== 'PLAYING' || isBusy || !save.autoHint) return;
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current > 5500) {
        const move = findHintMove(board, netGrid);
        if (move) {
          setHintPair(move);
          lastActivityRef.current = Date.now();
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open, phase, isBusy, save.autoHint, board, netGrid]);

  const persistUpdate = useCallback((updater: (prev: CandyBoomSave) => CandyBoomSave) => {
    setSave((prev) => {
      const next = updater(prev);
      saveCandyBoomProgress(next);
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    persistUpdate((prev) => ({ ...prev, muted: !prev.muted }));
  }, [persistUpdate]);

  const pushCallout = useCallback(
    (r: number, c: number, text: string, subtext: string | undefined, accent: string) => {
      const id = nextFxIdRef.current++;
      setCallouts((prev) => [...prev.slice(-3), { id, r, c, text, subtext, accent }]);
      schedule(() => {
        setCallouts((prev) => prev.filter((item) => item.id !== id));
      }, 620);
    },
    [schedule]
  );

  const spawnBurstParticles = useCallback(
    (cleared: Set<string>, sourceBoard: CandyBoard) => {
      const spawned: BurstParticle[] = [];
      let count = 0;
      cleared.forEach((key) => {
        if (count >= 16) return;
        const [rStr, cStr] = key.split(',');
        const r = Number(rStr);
        const c = Number(cStr);
        const tile = sourceBoard[r]?.[c];
        if (!tile) return;
        const color = CANDY_PALETTE[tile.kind].primary;
        const angle = Math.random() * Math.PI * 2;
        const dist = 18 + Math.random() * 24;
        spawned.push({
          id: nextFxIdRef.current++,
          r,
          c,
          dx: Math.round(Math.cos(angle) * dist),
          dy: Math.round(Math.sin(angle) * dist),
          color,
        });
        count++;
      });
      if (spawned.length === 0) return;
      const spawnedIds = new Set(spawned.map((p) => p.id));
      setParticles((prev) => [...prev.slice(-18), ...spawned]);
      schedule(() => {
        setParticles((prev) => prev.filter((p) => !spawnedIds.has(p.id)));
      }, 370);
    },
    [schedule]
  );

  const startLevel = useCallback(
    (targetLevel: number) => {
      runTokenRef.current += 1;
      clearAllTimers();
      const cfg = getLevelConfig(targetLevel);
      setActiveLevel(cfg.level);
      setFrostGrid(cloneFrost(cfg.frostPattern));
      setNetGrid(cloneNets(cfg.netPattern));
      setBoard(createInitialBoard(cfg.netPattern));
      setScore(0);
      setMovesLeft(cfg.moves);
      setCombo(0);
      setFeverCharge(0);
      setFeverTurns(0);
      setActiveTool('none');
      setSelected(null);
      setInvalidPair(null);
      setHintPair(null);
      setClearingKeys(EMPTY_CLEAR_SET);
      setCallouts([]);
      setParticles([]);
      setLasers([]);
      setShockwaves([]);
      setPrismBeams([]);
      setIsBusy(false);
      setIsFinale(false);
      setEarnedStars(0);
      setBoosterRewardNote(null);
      lastActivityRef.current = Date.now();
      setPhase('PLAYING');
      persistUpdate((prev) => ({
        ...prev,
        currentLevel: cfg.level,
      }));
      playCandySelect();
    },
    [clearAllTimers, persistUpdate]
  );

  const completeVictoryModal = useCallback(
    (grandTotal: number, cfgLevel: number, cfgTarget: number) => {
      const stars = computeLevelStars(grandTotal, cfgTarget);
      setScore(grandTotal);
      setEarnedStars(stars);
      setIsFinale(false);
      setIsBusy(false);
      setPhase('VICTORY');
      playCandyWin();

      let rewardNote: string | null = null;
      persistUpdate((prev) => {
        const prevStars = prev.levelStars[cfgLevel] ?? 0;
        const firstTimeClear = prevStars === 0;
        const nextBoosters: BoosterInventory = { ...prev.boosters };
        if (stars === 3 && prevStars < 3) {
          nextBoosters.hammer += 1;
          rewardNote = '+1 مطرقة سكرية (تقييم 3 نجوم!)';
        } else if (firstTimeClear) {
          if (cfgLevel % 2 === 0) {
            nextBoosters.shuffle += 1;
            rewardNote = '+1 خلط فوري مكافأة الفوز!';
          } else {
            nextBoosters.extraMoves += 1;
            rewardNote = '+1 بطاقة +5 نقلات مكافأة الفوز!';
          }
        }
        setBoosterRewardNote(rewardNote);
        return {
          ...prev,
          bestScore: Math.max(prev.bestScore, grandTotal),
          highestLevel: Math.max(prev.highestLevel, cfgLevel + 1),
          currentLevel: cfgLevel + 1,
          levelStars: {
            ...prev.levelStars,
            [cfgLevel]: Math.max(prevStars, stars),
          },
          boosters: nextBoosters,
          stats: {
            ...prev.stats,
            levelsCleared: prev.stats.levelsCleared + (firstTimeClear ? 1 : 0),
          },
        };
      });
    },
    [persistUpdate]
  );

  const runSugarFinale = useCallback(
    (currentScore: number, remMoves: number, cfgLevel: number, cfgTarget: number, token: number) => {
      if (remMoves <= 0) {
        completeVictoryModal(currentScore, cfgLevel, cfgTarget);
        return;
      }
      setIsFinale(true);
      let left = remMoves;
      let total = currentScore;

      const tickFinale = () => {
        if (runTokenRef.current !== token) return;
        if (left <= 0) {
          completeVictoryModal(total, cfgLevel, cfgTarget);
          return;
        }
        left -= 1;
        total += 120;
        setMovesLeft(left);
        setScore(total);
        const rr = Math.floor(Math.random() * BOARD_SIZE);
        const cc = Math.floor(Math.random() * BOARD_SIZE);
        playCandyPop(Math.min(8, remMoves - left), true);
        pushCallout(rr, cc, '+120', 'مكافأة النقلات', '#FDE047');
        setShockwaves([{ r: rr, c: cc, color: '#F5B82E', size: 'md' }]);
        schedule(tickFinale, 110);
      };

      schedule(tickFinale, 180);
    },
    [completeVictoryModal, pushCallout, schedule]
  );

  const runCascadeSequence = useCallback(
    (
      initialBoard: CandyBoard,
      initialFrost: FrostGrid,
      initialNets: NetGrid,
      initialScore: number,
      nextMovesLeft: number,
      currentFeverCharge: number,
      currentFeverTurns: number,
      preferredCoords: Coord[],
      preStep: ClearStepResult | null,
      token: number
    ) => {
      let currentBoard = initialBoard;
      let currentFrost = initialFrost;
      let currentNets = initialNets;
      let runningScore = initialScore;
      let stepIndex = 0;
      let workingFeverCharge = currentFeverCharge;
      let workingFeverTurns = currentFeverTurns;
      let totalCrushedRun = 0;
      let totalBombsRun = 0;
      let peakComboRun = 1;

      const processNextStep = (forcedStep: ClearStepResult | null) => {
        if (runTokenRef.current !== token) return;
        stepIndex += 1;
        const feverActiveNow = workingFeverTurns > 0;
        const step =
          forcedStep ??
          resolveMatchGroupsStep(
            currentBoard,
            currentFrost,
            currentNets,
            stepIndex,
            feverActiveNow,
            stepIndex === 1 ? preferredCoords : []
          );

        if (!step) {
          if (totalCrushedRun > 0 || totalBombsRun > 0) {
            persistUpdate((prev) => ({
              ...prev,
              stats: {
                ...prev.stats,
                totalCrushed: prev.stats.totalCrushed + totalCrushedRun,
                bombsDetonated: prev.stats.bombsDetonated + totalBombsRun,
                maxCombo: Math.max(prev.stats.maxCombo, peakComboRun),
              },
            }));
          }

          setCombo(0);
          setLasers([]);
          setShockwaves([]);
          setPrismBeams([]);

          if (workingFeverTurns === 0 && workingFeverCharge >= 100) {
            workingFeverCharge = 0;
            workingFeverTurns = 3;
            setFeverCharge(0);
            setFeverTurns(3);
            playCandyFeverStart();
            pushCallout(3, 3, 'وضع الحماس ×2!', 'نقاط مضاعفة لـ 3 نقلات', '#FDE047');

            const freeSpots: Coord[] = [];
            for (let r = 0; r < BOARD_SIZE; r++) {
              for (let c = 0; c < BOARD_SIZE; c++) {
                if (!currentNets[r][c] && currentBoard[r][c].special === 'none') {
                  freeSpots.push({ r, c });
                }
              }
            }
            if (freeSpots.length > 0) {
              const spot = freeSpots[Math.floor(Math.random() * freeSpots.length)];
              const nextB = cloneBoard(currentBoard);
              nextB[spot.r][spot.c] = {
                ...nextB[spot.r][spot.c],
                special: Math.random() > 0.5 ? 'bomb' : 'striped_h',
                justForged: true,
              };
              currentBoard = nextB;
              setBoard(currentBoard);
            }
          }

          if (findHintMove(currentBoard, currentNets) === null) {
            currentBoard = ensureAtLeastOneValidMove(
              shuffleBoard(currentBoard, currentNets),
              currentNets
            );
            setBoard(currentBoard);
            setShuffleNotice(true);
            playCandyShuffle();
            schedule(() => {
              if (runTokenRef.current === token) setShuffleNotice(false);
            }, 1200);
          }

          const frostLeft = countRemainingFrost(currentFrost);
          const netsLeft = countRemainingNets(currentNets);
          const won =
            runningScore >= levelConfig.targetScore &&
            (!levelConfig.requireFrostClear || frostLeft === 0) &&
            (!levelConfig.requireNetClear || netsLeft === 0);

          if (won) {
            runSugarFinale(
              runningScore,
              nextMovesLeft,
              levelConfig.level,
              levelConfig.targetScore,
              token
            );
            return;
          }

          if (nextMovesLeft <= 0) {
            setIsBusy(false);
            setPhase('GAME_OVER');
            playCandyGameOver();
            persistUpdate((prev) => ({
              ...prev,
              bestScore: Math.max(prev.bestScore, runningScore),
            }));
            return;
          }

          setIsBusy(false);
          return;
        }

        peakComboRun = Math.max(peakComboRun, stepIndex);
        totalCrushedRun += step.clearedKeys.size;
        totalBombsRun += step.bombsUsed;

        if (workingFeverTurns === 0) {
          workingFeverCharge = Math.min(
            100,
            workingFeverCharge + step.clearedKeys.size * 4 + (stepIndex > 1 ? 8 : 0)
          );
          setFeverCharge(workingFeverCharge);
        }

        setCombo(stepIndex);
        setClearingKeys(step.clearedKeys);
        setLasers(step.lasers);
        setShockwaves(step.shockwaves);
        setPrismBeams(step.prismBeams);
        spawnBurstParticles(step.clearedKeys, currentBoard);

        if (step.lasers.length > 0) playCandyLaser();
        if (step.frostCracked > 0 || step.netsBroken > 0) playCandyCrackObstacle();

        if (step.boomIntensity === 'heavy') {
          playCandyBoom('heavy');
          triggerBoardShake();
          setFlashAlpha(0.28);
          schedule(() => {
            if (runTokenRef.current === token) setFlashAlpha(0);
          }, 140);
        } else if (step.boomIntensity === 'medium') {
          playCandyBoom('medium');
          triggerBoardShake();
          playCandyPop(stepIndex, true);
        } else {
          playCandyPop(stepIndex, step.spawnedSpecials.length > 0);
        }

        runningScore += step.scoreGain;
        setScore(runningScore);
        currentFrost = step.nextFrost;
        currentNets = step.nextNets;
        setFrostGrid(currentFrost);
        setNetGrid(currentNets);

        const anchor = step.primaryBlastCoord ?? { r: 3, c: 3 };
        pushCallout(
          anchor.r,
          anchor.c,
          `+${step.scoreGain}`,
          step.callout ?? (feverActiveNow ? '×2 حماس!' : undefined),
          step.boomIntensity === 'heavy' ? '#FDE047' : '#FFFFFF'
        );

        schedule(() => {
          if (runTokenRef.current !== token) return;
          setClearingKeys(EMPTY_CLEAR_SET);
          setLasers([]);
          setShockwaves([]);
          setPrismBeams([]);
          currentBoard = applyClearAndDrop(currentBoard, step, currentNets);
          setBoard(currentBoard);

          schedule(() => {
            processNextStep(null);
          }, 210);
        }, 175);
      };

      processNextStep(preStep);
    },
    [
      levelConfig,
      persistUpdate,
      pushCallout,
      runSugarFinale,
      schedule,
      spawnBurstParticles,
      triggerBoardShake,
    ]
  );

  const attemptSwap = useCallback(
    (a: Coord, b: Coord) => {
      if (phase !== 'PLAYING' || isBusy || activeTool !== 'none') return;
      lastActivityRef.current = Date.now();

      if (netGrid[a.r]?.[a.c] || netGrid[b.r]?.[b.c]) {
        playCandyInvalid();
        setSelected(null);
        setInvalidPair({ a, b });
        schedule(() => setInvalidPair(null), 210);
        return;
      }

      if (!areAdjacent(a, b)) {
        setSelected(b);
        playCandySelect();
        return;
      }

      setSelected(null);
      setHintPair(null);
      setIsBusy(true);
      const token = runTokenRef.current;

      const swapped = swapOnBoard(board, a, b);
      const feverActive = feverTurns > 0;
      const specialStep = resolveSpecialSwapStep(swapped, frostGrid, netGrid, a, b, feverActive);
      const matchGroups = specialStep ? [] : findMatchGroups(swapped);

      if (!specialStep && matchGroups.length === 0) {
        setBoard(swapped);
        setInvalidPair({ a, b });
        playCandyInvalid();
        schedule(() => {
          if (runTokenRef.current !== token) return;
          setInvalidPair(null);
          setBoard(board);
          setIsBusy(false);
        }, 190);
        return;
      }

      playCandySwap();
      const nextMoves = Math.max(0, movesLeft - 1);
      const nextFeverTurns = feverTurns > 0 ? feverTurns - 1 : 0;
      setMovesLeft(nextMoves);
      setFeverTurns(nextFeverTurns);
      setBoard(swapped);

      schedule(() => {
        runCascadeSequence(
          swapped,
          frostGrid,
          netGrid,
          score,
          nextMoves,
          feverCharge,
          feverTurns,
          [b, a],
          specialStep,
          token
        );
      }, 95);
    },
    [
      activeTool,
      board,
      feverCharge,
      feverTurns,
      frostGrid,
      isBusy,
      movesLeft,
      netGrid,
      phase,
      runCascadeSequence,
      schedule,
      score,
    ]
  );

  const handleTileTapOrHammer = useCallback(
    (r: number, c: number) => {
      if (phase !== 'PLAYING' || isBusy) return;
      lastActivityRef.current = Date.now();

      if (activeTool === 'hammer') {
        if (save.boosters.hammer <= 0) {
          setActiveTool('none');
          return;
        }
        setActiveTool('none');
        setSelected(null);
        setHintPair(null);
        setIsBusy(true);
        const token = runTokenRef.current;
        playCandyHammerSmash();
        persistUpdate((prev) => ({
          ...prev,
          boosters: {
            ...prev.boosters,
            hammer: Math.max(0, prev.boosters.hammer - 1),
          },
        }));
        const hammerStep = resolveHammerStrikeStep(
          board,
          frostGrid,
          netGrid,
          { r, c },
          feverTurns > 0
        );
        runCascadeSequence(
          board,
          frostGrid,
          netGrid,
          score,
          movesLeft,
          feverCharge,
          feverTurns,
          [{ r, c }],
          hammerStep,
          token
        );
        return;
      }

      if (netGrid[r]?.[c]) {
        playCandyInvalid();
        setInvalidPair({ a: { r, c }, b: { r, c } });
        schedule(() => setInvalidPair(null), 200);
        return;
      }

      if (!selected) {
        setSelected({ r, c });
        playCandySelect();
        return;
      }
      if (selected.r === r && selected.c === c) {
        setSelected(null);
        return;
      }
      attemptSwap(selected, { r, c });
    },
    [
      activeTool,
      attemptSwap,
      board,
      feverCharge,
      feverTurns,
      frostGrid,
      isBusy,
      movesLeft,
      netGrid,
      persistUpdate,
      phase,
      runCascadeSequence,
      save.boosters.hammer,
      schedule,
      score,
      selected,
    ]
  );

  // Stable callbacks passed to memoized CandyCell instances
  const handleCellPointerDown = useCallback((r: number, c: number, x: number, y: number) => {
    if (phaseRef.current !== 'PLAYING' || isBusyRef.current) return;
    lastActivityRef.current = Date.now();
    pointerStartRef.current = { r, c, x, y, swiped: false };
    setFocusedCoord((prev) => (prev.r === r && prev.c === c ? prev : { r, c }));
  }, []);

  const handleUseShuffleBooster = useCallback(() => {
    if (phase !== 'PLAYING' || isBusy || save.boosters.shuffle <= 0) return;
    lastActivityRef.current = Date.now();
    setActiveTool('none');
    setSelected(null);
    setHintPair(null);
    const shuffled = ensureAtLeastOneValidMove(shuffleBoard(board, netGrid), netGrid);
    setBoard(shuffled);
    setShuffleNotice(true);
    playCandyShuffle();
    persistUpdate((prev) => ({
      ...prev,
      boosters: {
        ...prev.boosters,
        shuffle: Math.max(0, prev.boosters.shuffle - 1),
      },
    }));
    schedule(() => setShuffleNotice(false), 1200);
  }, [board, isBusy, netGrid, persistUpdate, phase, save.boosters.shuffle, schedule]);

  const handleUseExtraMovesBooster = useCallback(() => {
    if (isBusy || save.boosters.extraMoves <= 0) return;
    if (phase !== 'PLAYING' && phase !== 'GAME_OVER') return;
    lastActivityRef.current = Date.now();
    setActiveTool('none');
    playCandyFeverStart();
    setMovesLeft((m) => m + 5);
    if (phase === 'GAME_OVER') setPhase('PLAYING');
    pushCallout(3, 3, '+5 نقلات!', 'دفعة إنقاذ سريعة', '#4ADE80');
    persistUpdate((prev) => ({
      ...prev,
      boosters: {
        ...prev.boosters,
        extraMoves: Math.max(0, prev.boosters.extraMoves - 1),
      },
    }));
  }, [isBusy, persistUpdate, phase, pushCallout, save.boosters.extraMoves]);

  const handleTriggerHint = useCallback(() => {
    if (phase !== 'PLAYING' || isBusy) return;
    lastActivityRef.current = Date.now();
    const found = findHintMove(board, netGrid);
    if (found) {
      setHintPair(found);
      playCandySelect();
      schedule(() => {
        setHintPair(null);
      }, 2200);
    }
  }, [board, isBusy, netGrid, phase, schedule]);

  // Keyboard support across all game states
  useEffect(() => {
    if (!open || guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === 'M' || e.key === 'ة') {
        e.preventDefault();
        toggleMute();
        return;
      }

      if (phase === 'TITLE_MENU') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startLevel(activeLevel);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
        return;
      }

      if (phase === 'VICTORY') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startLevel(activeLevel + 1);
        }
        return;
      }

      if (phase === 'GAME_OVER') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startLevel(activeLevel);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeTool !== 'none') {
          setActiveTool('none');
          return;
        }
        setPhase((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }

      if (phase !== 'PLAYING' || isBusy) return;

      if (e.key === 'h' || e.key === 'H' || e.key === 'ا') {
        e.preventDefault();
        handleTriggerHint();
        return;
      }

      let dr = 0;
      let dc = 0;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dr = -1;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dr = 1;
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dc = -1;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dc = 1;
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleTileTapOrHammer(focusedCoord.r, focusedCoord.c);
        return;
      } else {
        return;
      }

      e.preventDefault();
      lastActivityRef.current = Date.now();
      const nr = Math.max(0, Math.min(BOARD_SIZE - 1, focusedCoord.r + dr));
      const nc = Math.max(0, Math.min(BOARD_SIZE - 1, focusedCoord.c + dc));
      if (selected) {
        attemptSwap(selected, { r: nr, c: nc });
        setFocusedCoord({ r: nr, c: nc });
      } else {
        setFocusedCoord({ r: nr, c: nc });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeLevel,
    activeTool,
    attemptSwap,
    focusedCoord,
    guideOpen,
    handleTileTapOrHammer,
    handleTriggerHint,
    isBusy,
    onClose,
    open,
    phase,
    selected,
    startLevel,
    toggleMute,
  ]);

  if (!open) return null;

  const progressPct = Math.min(100, Math.round((score / Math.max(1, levelConfig.targetScore)) * 100));
  const star1Pct = 57;
  const star2Pct = 74;
  const sagaTotalNodes = Math.max(12, Math.min(24, save.highestLevel + 2));
  const sagaLevels = Array.from({ length: sagaTotalNodes }, (_, i) => i + 1);
  const feverPct = feverTurns > 0 ? 100 : feverCharge;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] bg-[#0B0612] text-white select-none overflow-hidden flex flex-col"
    >
      {/* Shared SVG gradient definitions rendered once */}
      <CandySharedDefs />

      {/* Full-bleed Confectionery Key Art Backdrop */}
      <img
        src={candyBackdrop}
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full object-cover ${
          phase === 'TITLE_MENU' ? 'opacity-90' : 'opacity-28'
        }`}
      />
      <div
        className={`absolute inset-0 pointer-events-none ${
          phase === 'TITLE_MENU'
            ? 'bg-gradient-to-b from-[#0A0510]/85 via-[#0D0716]/55 to-[#0A0510]/95'
            : feverTurns > 0
            ? 'bg-gradient-to-b from-[#1D0B18]/88 via-[#190B24]/86 to-[#0B0512]/95'
            : 'bg-gradient-to-b from-[#0A0510]/90 via-[#120A1E]/88 to-[#090510]/95'
        }`}
      />

      {/* ==================== TITLE SCREEN / SAGA MAP ==================== */}
      {phase === 'TITLE_MENU' && (
        <div className="relative z-10 flex-1 flex flex-col justify-between p-4 sm:p-6 pt-[max(14px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] overflow-y-auto">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="العودة للتطبيق"
              className="w-11 h-11 rounded-2xl bg-black/55 border border-white/15 hover:border-white/35 flex items-center justify-center text-white/90 active:scale-95 transition-transform cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                aria-label="دليل اللعبة والإحصائيات"
                className="min-h-[44px] px-3 rounded-2xl bg-black/55 border border-white/15 hover:border-[#2DD4BF]/55 flex items-center gap-1.5 text-xs font-bold text-[#99F6E4] active:scale-95 transition-transform cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>الدليل</span>
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={save.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
                className="w-11 h-11 rounded-2xl bg-black/55 border border-white/15 hover:border-[#F5B82E]/50 flex items-center justify-center text-[#FDE68A] active:scale-95 transition-transform cursor-pointer"
              >
                {save.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center text-center my-auto px-1 max-w-xl mx-auto w-full">
            <CandyBoomLogoSvg />

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs font-bold text-[#F3E8FF]/90">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 border border-[#F5B82E]/35">
                <Trophy className="w-4 h-4 text-[#F5B82E]" />
                <span className="text-[#9A9AA6]">أعلى رقم:</span>
                <span className="text-[#FDE68A] tabular-nums">{save.bestScore.toLocaleString('en-US')}</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 border border-white/15">
                <Star className="w-4 h-4 text-[#FBBF24] fill-[#FBBF24]" />
                <span className="tabular-nums">{totalEarnedStars} نجمة</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 border border-white/15">
                <Hammer className="w-3.5 h-3.5 text-[#FB923C]" />
                <span className="tabular-nums">{save.boosters.hammer}</span>
                <span className="opacity-30">|</span>
                <Shuffle className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span className="tabular-nums">{save.boosters.shuffle}</span>
              </div>
            </div>

            <div className="mt-4 w-full rounded-2xl bg-black/50 border border-white/12 px-4 py-2.5 flex items-center justify-between gap-2 text-right">
              <div className="min-w-0">
                <div className="text-xs font-black text-[#FDE68A] truncate">
                  المرحلة {activeLevel}: {levelConfig.name}
                </div>
                <div className="text-[11px] text-[#D6D2E0]/85 truncate">{levelConfig.subtitle}</div>
              </div>
              <div className="text-left shrink-0 text-[11px] font-extrabold text-[#E9D5FF] tabular-nums">
                <div>الهدف: {levelConfig.targetScore.toLocaleString('en-US')}</div>
                <div className="text-[#9A9AA6]">{levelConfig.moves} نقلة</div>
              </div>
            </div>

            <div className="mt-3 w-full grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-[156px] overflow-y-auto px-0.5 py-1">
              {sagaLevels.map((lvl) => {
                const isUnlocked = lvl <= save.highestLevel;
                const stars = save.levelStars[lvl] ?? 0;
                const isSel = lvl === activeLevel;
                const cfg = getLevelConfig(lvl);
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => {
                      setActiveLevel(lvl);
                      playCandySelect();
                    }}
                    className={`relative min-h-[48px] rounded-xl border text-xs font-black tabular-nums transition-transform active:scale-95 flex flex-col items-center justify-center ${
                      !isUnlocked
                        ? 'bg-black/35 border-white/8 text-white/30 cursor-not-allowed'
                        : isSel
                        ? 'bg-gradient-to-b from-[#FEF08A] to-[#F5B82E] text-black border-[#FEF08A] shadow-[0_0_16px_rgba(245,184,46,0.5)] cursor-pointer'
                        : 'bg-black/55 text-white/90 border-white/15 hover:border-[#F5B82E]/50 cursor-pointer'
                    }`}
                  >
                    {!isUnlocked ? (
                      <Lock className="w-3.5 h-3.5 opacity-60" />
                    ) : (
                      <>
                        <span>{lvl}</span>
                        <span className={`text-[9px] leading-none mt-0.5 ${isSel ? 'text-amber-900' : 'text-[#FBBF24]'}`}>
                          {stars > 0 ? '★'.repeat(stars) : cfg.requireNetClear ? 'شبك' : cfg.requireFrostClear ? 'جليد' : '•••'}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => startLevel(activeLevel)}
              className="mt-5 w-full max-w-[290px] min-h-[54px] rounded-2xl lux-gold-gradient text-black font-display text-xl font-black tracking-wide shadow-[0_10px_28px_rgba(245,184,46,0.45),inset_0_1px_0_rgba(255,255,255,0.65)] hover:brightness-105 active:scale-95 transition-transform inline-flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Play className="w-6 h-6 fill-black" />
              <span>ابدأ المرحلة {activeLevel}</span>
            </button>
          </div>

          <p className="text-center text-[11px] sm:text-xs font-semibold text-[#D6D2E0]/75 px-3 pt-2 shrink-0">
            اسحب أو اضغط لتبديل الحلوى · H تلميح · M كتم الصوت · Esc إيقاف مؤقت
          </p>
        </div>
      )}

      {/* ==================== PLAYING / FINALE / OVERLAYS ==================== */}
      {phase !== 'TITLE_MENU' && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-between px-2.5 sm:px-5 pt-[max(6px,env(safe-area-inset-top))] pb-[max(8px,env(safe-area-inset-bottom))]">
          {/* Perimeter HUD */}
          <header className="w-full max-w-[552px] pointer-events-none flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 bg-black/60 border border-white/12 rounded-2xl px-3 py-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-black text-[#FDE68A] truncate">مرحلة {levelConfig.level}</span>
                <span className="font-extrabold text-white/95 tabular-nums">
                  <RollingScore target={score} /> / {levelConfig.targetScore.toLocaleString('en-US')}
                </span>
              </div>

              <div className="relative mt-1 h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#FEF08A] via-[#F5B82E] to-[#FF4D8D] transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
                <span className="absolute top-0 bottom-0 w-0.5 bg-white/40" style={{ right: `${star1Pct}%` }} />
                <span className="absolute top-0 bottom-0 w-0.5 bg-white/40" style={{ right: `${star2Pct}%` }} />
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[10px] font-bold">
                <div className="flex items-center gap-2 truncate">
                  {levelConfig.requireFrostClear && (
                    <span className={`tabular-nums ${remainingFrost === 0 ? 'text-[#4ADE80]' : 'text-[#BAE6FD]'}`}>
                      جليد: {remainingFrost === 0 ? '✓' : remainingFrost}
                    </span>
                  )}
                  {levelConfig.requireNetClear && (
                    <span className={`tabular-nums ${remainingNets === 0 ? 'text-[#4ADE80]' : 'text-[#FDBA74]'}`}>
                      شبك: {remainingNets === 0 ? '✓' : remainingNets}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Zap className={`w-3 h-3 ${feverTurns > 0 ? 'text-[#FDE047] fill-[#FDE047]' : 'text-[#FF85B3]'}`} />
                  <span className={feverTurns > 0 ? 'text-[#FDE047] font-black' : 'text-[#D6D2E0]'}>
                    {feverTurns > 0 ? `حماس ×2 (${feverTurns})` : `حماس ${feverPct}%`}
                  </span>
                </div>
              </div>
            </div>

            <div
              className={`shrink-0 min-w-[64px] rounded-2xl px-2.5 py-1.5 text-center border ${
                movesLeft <= 5
                  ? 'bg-[#EF4444]/25 border-[#EF4444]/70 text-[#FCA5A5]'
                  : 'bg-black/60 border-[#F5B82E]/35 text-white'
              }`}
            >
              <div className="text-[10px] font-bold opacity-80 leading-tight">النقلات</div>
              <div className="font-display text-xl sm:text-2xl font-black leading-none tabular-nums mt-0.5">
                {movesLeft}
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleTriggerHint}
                disabled={isBusy}
                title="تلميح (H)"
                aria-label="تلميح"
                className="w-11 h-11 rounded-2xl bg-black/60 border border-white/15 hover:border-[#F5B82E]/60 flex items-center justify-center text-[#FDE68A] disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
              >
                <Lightbulb className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                title="الصوت (M)"
                aria-label="الصوت"
                className="w-11 h-11 rounded-2xl bg-black/60 border border-white/15 hover:border-white/40 flex items-center justify-center text-white/90 active:scale-95 transition-transform cursor-pointer"
              >
                {save.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
                title="إيقاف مؤقت (Esc)"
                aria-label="إيقاف مؤقت"
                className="w-11 h-11 rounded-2xl bg-black/60 border border-white/15 hover:border-white/40 flex items-center justify-center text-white/90 active:scale-95 transition-transform cursor-pointer"
              >
                <Pause className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Centered Unobstructed 8x8 Playfield */}
          <div className="relative flex-1 w-full flex items-center justify-center my-1">
            <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 w-full px-2">
              {combo >= 2 && (
                <div className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#FF4D8D] to-[#F5B82E] text-black text-xs font-black inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 fill-black" />
                  <span className="tabular-nums">كومبو ×{combo}</span>
                </div>
              )}
              {isFinale && (
                <div className="px-3 py-1 rounded-xl bg-[#FDE047] text-black text-xs font-black">
                  فائض النقلات المتفجر!
                </div>
              )}
              {shuffleNotice && (
                <div className="px-3 py-1 rounded-xl bg-[#0F172A]/95 border border-[#38BDF8]/60 text-[#BAE6FD] text-xs font-extrabold inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تم إعادة خلط اللوح</span>
                </div>
              )}
              {activeTool === 'hammer' && (
                <div className="px-3 py-1 rounded-xl bg-[#F97316] text-black text-xs font-black inline-flex items-center gap-1">
                  <Hammer className="w-3.5 h-3.5" />
                  <span>اضغط على أي حلوى لتحطيمها!</span>
                </div>
              )}
            </div>

            {/* 8x8 Board — persistent DOM node (zero remounts on shake!) */}
            <div
              ref={boardContainerRef}
              dir="ltr"
              onAnimationEnd={(e) => {
                if (e.animationName === 'cbBoardShake') {
                  e.currentTarget.classList.remove('cb-board-shake');
                }
              }}
              className={`cb-board-contain relative w-[min(94vw,calc(100dvh-192px),520px)] aspect-square rounded-[24px] p-1.5 sm:p-2.5 bg-[#190F26]/95 border-2 ${
                activeTool === 'hammer'
                  ? 'border-[#FB923C] cursor-crosshair'
                  : feverTurns > 0
                  ? 'border-[#FDE047]'
                  : 'border-[#F5B82E]/35'
              } shadow-[0_18px_42px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.14)]`}
              style={{ touchAction: 'none' }}
              onPointerMove={(e) => {
                const start = pointerStartRef.current;
                if (!start || start.swiped || isBusyRef.current || phaseRef.current !== 'PLAYING' || activeTool !== 'none') return;
                const dx = e.clientX - start.x;
                const dy = e.clientY - start.y;
                if (dx * dx + dy * dy < 256) return;
                start.swiped = true;
                let tr = start.r;
                let tc = start.c;
                if (Math.abs(dx) > Math.abs(dy)) {
                  tc += dx > 0 ? 1 : -1;
                } else {
                  tr += dy > 0 ? 1 : -1;
                }
                if (tr >= 0 && tr < BOARD_SIZE && tc >= 0 && tc < BOARD_SIZE) {
                  attemptSwap({ r: start.r, c: start.c }, { r: tr, c: tc });
                }
              }}
            >
              {flashAlpha > 0 && (
                <div
                  className="pointer-events-none absolute inset-0 rounded-[22px] bg-white z-20"
                  style={{ opacity: flashAlpha }}
                />
              )}

              <div className="grid grid-cols-8 grid-rows-8 gap-1 sm:gap-1.5 w-full h-full">
                {board.map((row, r) =>
                  row.map((tile, c) => {
                    const key = `${r},${c}`;
                    return (
                      <CandyCell
                        key={key}
                        r={r}
                        c={c}
                        uid={tile.uid}
                        kind={tile.kind}
                        special={tile.special}
                        dropRows={tile.dropRows}
                        justForged={Boolean(tile.justForged)}
                        frostDepth={frostGrid[r]?.[c] ?? 0}
                        hasNet={Boolean(netGrid[r]?.[c])}
                        isSelected={selected?.r === r && selected?.c === c}
                        isFocused={focusedCoord.r === r && focusedCoord.c === c}
                        isClearing={clearingKeys.has(key)}
                        isHinted={
                          hintPair !== null &&
                          ((hintPair.a.r === r && hintPair.a.c === c) ||
                            (hintPair.b.r === r && hintPair.b.c === c))
                        }
                        isInvalid={
                          invalidPair !== null &&
                          ((invalidPair.a.r === r && invalidPair.a.c === c) ||
                            (invalidPair.b.r === r && invalidPair.b.c === c))
                        }
                        onCellPointerDown={handleCellPointerDown}
                        onCellClick={handleTileTapOrHammer}
                      />
                    );
                  })
                )}
              </div>

              {/* Capped 60fps VFX Overlay Layer */}
              <div className="pointer-events-none absolute inset-1.5 sm:inset-2.5 z-30 overflow-hidden rounded-[18px]">
                {prismBeams.length > 0 && (
                  <svg viewBox="0 0 800 800" className="absolute inset-0 w-full h-full">
                    {prismBeams.map((bm, i) => (
                      <line
                        key={`beam-${i}`}
                        x1={(bm.from.c + 0.5) * 100}
                        y1={(bm.from.r + 0.5) * 100}
                        x2={(bm.to.c + 0.5) * 100}
                        y2={(bm.to.r + 0.5) * 100}
                        stroke={bm.color}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeOpacity="0.88"
                      />
                    ))}
                  </svg>
                )}

                {lasers.map((ls, i) =>
                  ls.axis === 'h' ? (
                    <div
                      key={`lh-${i}`}
                      className="cb-laser-h absolute left-0 right-0 h-3 rounded-full"
                      style={{
                        top: `${((ls.index + 0.5) / BOARD_SIZE) * 100}%`,
                        background: `linear-gradient(90deg, transparent, ${ls.color}, #FFFFFF, ${ls.color}, transparent)`,
                      }}
                    />
                  ) : (
                    <div
                      key={`lv-${i}`}
                      className="cb-laser-v absolute top-0 bottom-0 w-3 rounded-full"
                      style={{
                        left: `${((ls.index + 0.5) / BOARD_SIZE) * 100}%`,
                        background: `linear-gradient(180deg, transparent, ${ls.color}, #FFFFFF, ${ls.color}, transparent)`,
                      }}
                    />
                  )
                )}

                {shockwaves.map((sw, i) => (
                  <div
                    key={`sw-${i}`}
                    className={`cb-shockwave absolute rounded-full border-4 ${
                      sw.size === 'lg' ? 'w-32 h-32' : 'w-20 h-20'
                    }`}
                    style={{
                      left: `${((sw.c + 0.5) / BOARD_SIZE) * 100}%`,
                      top: `${((sw.r + 0.5) / BOARD_SIZE) * 100}%`,
                      borderColor: sw.color,
                    }}
                  />
                ))}

                {particles.map((pt) => (
                  <span
                    key={pt.id}
                    className="cb-particle absolute w-2.5 h-2.5 rounded-full"
                    style={
                      {
                        left: `${((pt.c + 0.5) / BOARD_SIZE) * 100}%`,
                        top: `${((pt.r + 0.5) / BOARD_SIZE) * 100}%`,
                        backgroundColor: pt.color,
                        '--cb-px': `${pt.dx}px`,
                        '--cb-py': `${pt.dy}px`,
                      } as React.CSSProperties
                    }
                  />
                ))}

                {callouts.map((co) => (
                  <div
                    key={co.id}
                    className="cb-float-score absolute text-center whitespace-nowrap"
                    style={{
                      left: `${((co.c + 0.5) / BOARD_SIZE) * 100}%`,
                      top: `${((co.r + 0.35) / BOARD_SIZE) * 100}%`,
                    }}
                  >
                    {co.subtext && (
                      <div className="font-display text-xs sm:text-sm font-black text-[#FEF08A]">
                        {co.subtext}
                      </div>
                    )}
                    <div
                      className="font-display text-sm sm:text-base font-black tabular-nums"
                      style={{ color: co.accent }}
                    >
                      {co.text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Compact Tactical Boosters Dock */}
          <footer className="w-full max-w-[520px] flex items-center justify-center gap-2 sm:gap-3 pt-1">
            <button
              type="button"
              disabled={isBusy || save.boosters.hammer <= 0}
              onClick={() => setActiveTool((t) => (t === 'hammer' ? 'none' : 'hammer'))}
              className={`min-h-[44px] flex-1 rounded-2xl border px-3 flex items-center justify-center gap-2 text-xs font-black transition-transform active:scale-95 disabled:opacity-40 cursor-pointer ${
                activeTool === 'hammer'
                  ? 'bg-[#FB923C] text-black border-[#FED7AA]'
                  : 'bg-black/60 text-white border-white/15 hover:border-[#FB923C]/55'
              }`}
            >
              <Hammer className={`w-4 h-4 ${activeTool === 'hammer' ? 'text-black' : 'text-[#FB923C]'}`} />
              <span>مطرقة</span>
              <span className="px-1.5 py-0.5 rounded-lg bg-white/15 text-[11px] tabular-nums">
                {save.boosters.hammer}
              </span>
            </button>

            <button
              type="button"
              disabled={isBusy || save.boosters.shuffle <= 0}
              onClick={handleUseShuffleBooster}
              className="min-h-[44px] flex-1 rounded-2xl bg-black/60 border border-white/15 hover:border-[#38BDF8]/55 px-3 flex items-center justify-center gap-2 text-xs font-black text-white transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-[#38BDF8]" />
              <span>خلط</span>
              <span className="px-1.5 py-0.5 rounded-lg bg-white/15 text-[11px] tabular-nums">
                {save.boosters.shuffle}
              </span>
            </button>

            <button
              type="button"
              disabled={isBusy || save.boosters.extraMoves <= 0}
              onClick={handleUseExtraMovesBooster}
              className="min-h-[44px] flex-1 rounded-2xl bg-black/60 border border-white/15 hover:border-[#4ADE80]/55 px-3 flex items-center justify-center gap-2 text-xs font-black text-white transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#4ADE80]" />
              <span>5 نقلات</span>
              <span className="px-1.5 py-0.5 rounded-lg bg-white/15 text-[11px] tabular-nums">
                {save.boosters.extraMoves}
              </span>
            </button>
          </footer>

          {/* ==================== PAUSED MODAL ==================== */}
          {phase === 'PAUSED' && (
            <div className="absolute inset-0 z-40 bg-black/78 flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-3xl bg-[#160E22] border border-[#F5B82E]/35 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)] space-y-4">
                <h2 className="font-display text-2xl font-black text-[#FDE68A]">اللعبة متوقفة</h2>
                <p className="text-xs text-[#D6D2E0]">
                  المرحلة {levelConfig.level} — {levelConfig.name}
                </p>

                <button
                  type="button"
                  onClick={() => persistUpdate((p) => ({ ...p, autoHint: !p.autoHint }))}
                  className="w-full min-h-[42px] rounded-xl bg-black/45 border border-white/10 px-3 flex items-center justify-between text-xs font-bold text-[#E9D5FF] cursor-pointer"
                >
                  <span>التلميح التلقائي عند التوقف</span>
                  <span className={save.autoHint ? 'text-[#4ADE80]' : 'text-[#9A9AA6]'}>
                    {save.autoHint ? 'مفعّل' : 'متوقف'}
                  </span>
                </button>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setPhase('PLAYING')}
                    className="w-full min-h-[48px] rounded-2xl lux-gold-gradient text-black font-black text-sm cursor-pointer active:scale-95 transition-transform flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-black" />
                    <span>استكمال اللعب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startLevel(activeLevel)}
                    className="w-full min-h-[46px] rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm cursor-pointer active:scale-95 transition-transform flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>إعادة المرحلة</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="min-h-[44px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-[#99F6E4] cursor-pointer"
                    >
                      دليل القنابل
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('TITLE_MENU')}
                      className="min-h-[44px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-[#D6D2E0] cursor-pointer"
                    >
                      القائمة الرئيسية
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== VICTORY MODAL ==================== */}
          {phase === 'VICTORY' && (
            <div className="absolute inset-0 z-40 bg-black/78 flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#231436] to-[#130A1E] border border-[#F5B82E]/50 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)] space-y-4">
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3].map((idx) => (
                    <Star
                      key={idx}
                      className={`w-10 h-10 transition-transform ${
                        idx <= earnedStars
                          ? 'text-[#FDE047] fill-[#FBBF24] scale-105'
                          : 'text-white/20'
                      }`}
                    />
                  ))}
                </div>
                <div>
                  <h2 className="font-display text-2xl font-black text-[#FDE68A]">انفجار مذهل!</h2>
                  <p className="text-xs text-[#D6D2E0] mt-1">
                    أكملت المرحلة {levelConfig.level} بنجاح
                  </p>
                </div>

                {boosterRewardNote && (
                  <div className="rounded-xl bg-[#4ADE80]/15 border border-[#4ADE80]/40 px-3 py-2 text-xs font-black text-[#86EFAC]">
                    {boosterRewardNote}
                  </div>
                )}

                <div className="rounded-2xl bg-black/45 border border-white/10 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#D6D2E0]">
                    <span>النتيجة النهائية</span>
                    <span className="font-black text-base text-[#FDE68A] tabular-nums">
                      {score.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#9A9AA6]">
                    <span>أعلى رقم مسجل</span>
                    <span className="font-bold text-white/85 tabular-nums">
                      {save.bestScore.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => startLevel(activeLevel + 1)}
                    className="w-full min-h-[50px] rounded-2xl lux-gold-gradient text-black font-black text-base cursor-pointer active:scale-95 transition-transform flex items-center justify-center gap-2"
                  >
                    <Play className="w-5 h-5 fill-black" />
                    <span>المرحلة التالية ({activeLevel + 1})</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => startLevel(activeLevel)}
                      className="min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      إعادة المرحلة
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('TITLE_MENU')}
                      className="min-h-[44px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-[#D6D2E0] cursor-pointer"
                    >
                      القائمة الرئيسية
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== GAME OVER MODAL ==================== */}
          {phase === 'GAME_OVER' && (
            <div className="absolute inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-3xl bg-[#1A0D1D] border border-[#EF4444]/40 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)] space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#FCA5A5]">نفدت النقلات!</h2>
                  <p className="text-xs text-[#D6D2E0] mt-1">
                    بقيت خطوة بسيطة لإكمال المرحلة {levelConfig.level}
                  </p>
                </div>

                <div className="rounded-2xl bg-black/45 border border-white/10 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#D6D2E0]">
                    <span>نقاطك</span>
                    <span className="font-black text-base text-white tabular-nums">
                      {score.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#9A9AA6]">
                    <span>هدف المرحلة</span>
                    <span className="font-bold text-[#FDE68A] tabular-nums">
                      {levelConfig.targetScore.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  {save.boosters.extraMoves > 0 && (
                    <button
                      type="button"
                      onClick={handleUseExtraMovesBooster}
                      className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#22C55E] to-[#14B8A6] text-black font-black text-sm cursor-pointer active:scale-95 transition-transform flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>متابعة بـ +5 نقلات ({save.boosters.extraMoves} متاحة)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startLevel(activeLevel)}
                    className="w-full min-h-[50px] rounded-2xl lux-gold-gradient text-black font-black text-base cursor-pointer active:scale-95 transition-transform flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-5 h-5" />
                    <span>حاول مجدداً</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPhase('TITLE_MENU')}
                      className="min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      القائمة الرئيسية
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[44px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-[#D6D2E0] cursor-pointer"
                    >
                      خروج للتطبيق
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== PRO GUIDE & CAREER STATS MODAL ==================== */}
      {guideOpen && (
        <div className="absolute inset-0 z-50 bg-black/82 flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl bg-[#160E22] border border-[#F5B82E]/35 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-[#FDE68A]">دليل القنابل والإحصائيات</h3>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-black/45 border border-white/10 p-2.5">
                <div className="text-[11px] text-[#9A9AA6]">الحلوى المفجرة</div>
                <div className="font-display text-lg font-black text-[#FF85B3] tabular-nums">
                  {save.stats.totalCrushed.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-2xl bg-black/45 border border-white/10 p-2.5">
                <div className="text-[11px] text-[#9A9AA6]">أقصى سلسلة كومبو</div>
                <div className="font-display text-lg font-black text-[#FDE68A] tabular-nums">
                  ×{save.stats.maxCombo}
                </div>
              </div>
              <div className="rounded-2xl bg-black/45 border border-white/10 p-2.5">
                <div className="text-[11px] text-[#9A9AA6]">القنابل المنطلقة</div>
                <div className="font-display text-lg font-black text-[#38BDF8] tabular-nums">
                  {save.stats.bombsDetonated.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-2xl bg-black/45 border border-white/10 p-2.5">
                <div className="text-[11px] text-[#9A9AA6]">المراحل المنجزة</div>
                <div className="font-display text-lg font-black text-[#4ADE80] tabular-nums">
                  {save.stats.levelsCleared}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3 rounded-2xl bg-black/40 border border-white/10 p-2.5">
                <div className="w-11 h-11 shrink-0">
                  <CandyGlyphSvg kind="strawberry" special="striped_h" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-white">حلوى الشعاع (4 في صف)</div>
                  <div className="text-[#D6D2E0]/80">تمسح صفاً كاملاً أو عموداً كاملاً بضربة ليزر واحدة.</div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-black/40 border border-white/10 p-2.5">
                <div className="w-11 h-11 shrink-0">
                  <CandyGlyphSvg kind="lemon" special="bomb" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-white">قنبلة كاندي (تقاطع L أو T)</div>
                  <div className="text-[#D6D2E0]/80">تفجر مساحة 3×3، ودمجها مع شعاع يفجر 3 صفوف و 3 أعمدة!</div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-black/40 border border-white/10 p-2.5">
                <div className="w-11 h-11 shrink-0">
                  <CandyGlyphSvg kind="plum" special="prism" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-white">جوهرة الطيف (5 في صف)</div>
                  <div className="text-[#D6D2E0]/80">بدّلها مع أي حلوى لإطلاق صواعق تدمر كل لونها، أو ادمج جوهرتين لمسح اللوح كله!</div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full min-h-[46px] rounded-2xl lux-gold-gradient text-black font-black text-sm cursor-pointer"
            >
              فهمت، لنلعب!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
