import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Calendar,
  Check,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Flame,
  Gift,
  Heart,
  HeartOff,
  Lock,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { db } from '../../firebase';
import {
  claimRelationMilestone,
  getOrCreateConversation,
  sendDailyRelationPulse,
  terminateRelation,
  toggleRelationPrivacy,
  updateRelationAppearance,
} from '../../services/firestoreService';
import {
  InventoryItem,
  KEEPSAKE_CATALOG,
  RELATION_MILESTONES,
  RELATION_TYPE_SPECS,
  RelationType,
  Relationship,
  STARTER_KEEPSAKE_ID,
  UserProfile,
  formatNum,
  getKeepsakeById,
  relationDaysCount,
  relationLevelProgress,
  relationTypeSpec,
} from '../../types/app';
import { SeatRelationBeam } from '../rooms/SeatRelationBeam';
import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  GoldButton,
  SecondaryButton,
  useToast,
} from '../ui/LuxUI';
import { KeepsakeArtwork } from './KeepsakeArtwork';

type RelationCategoryKey = 'partner' | 'friend' | 'sibling';

interface RelationLevelTheme {
  minLevel: number;
  tier: 1 | 2 | 3 | 4 | 5;
  tierName: string;
  glowRadius: number;
  ringGradient: string;
  animatedFrame: boolean;
  ambientParticles: boolean;
}

interface RelationCategoryPalette {
  key: RelationCategoryKey;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  heroGlow: string;
  pillGradient: string;
  particleHex: string;
}

/**
 * كائن الثيم الموحد — سهل التعديل حسب نوع العلاقة ومستواها
 */
const RELATION_DETAIL_THEMES: {
  categories: Record<RelationCategoryKey, RelationCategoryPalette>;
  typeToCategory: Record<RelationType, RelationCategoryKey>;
  levelTiers: RelationLevelTheme[];
} = {
  categories: {
    partner: {
      key: 'partner',
      label: 'شريك',
      primaryHex: '#F472B6',
      secondaryHex: '#DB2777',
      heroGlow: 'rgba(244, 114, 182, 0.28)',
      pillGradient: 'linear-gradient(135deg, #F472B6 0%, #DB2777 100%)',
      particleHex: '#FBCFE8',
    },
    friend: {
      key: 'friend',
      label: 'صديق',
      primaryHex: '#2DD4BF',
      secondaryHex: '#0F766E',
      heroGlow: 'rgba(45, 212, 191, 0.26)',
      pillGradient: 'linear-gradient(135deg, #2DD4BF 0%, #0F766E 100%)',
      particleHex: '#CCFBF1',
    },
    sibling: {
      key: 'sibling',
      label: 'أخوة',
      primaryHex: '#60A5FA',
      secondaryHex: '#1D4ED8',
      heroGlow: 'rgba(96, 165, 250, 0.26)',
      pillGradient: 'linear-gradient(135deg, #60A5FA 0%, #1D4ED8 100%)',
      particleHex: '#DBEAFE',
    },
  },
  typeToCategory: {
    partner: 'partner',
    bestie: 'friend',
    close_friend: 'friend',
    loyal_friend: 'friend',
    brother: 'sibling',
    sister: 'sibling',
  },
  levelTiers: [
    {
      minLevel: 60,
      tier: 5,
      tierName: 'الخلود الأسطوري',
      glowRadius: 34,
      ringGradient: 'conic-gradient(from 0deg, #FDE047, #F472B6, #C084FC, #2DD4BF, #FDE047)',
      animatedFrame: true,
      ambientParticles: true,
    },
    {
      minLevel: 30,
      tier: 4,
      tierName: 'الإشعاع الملكي',
      glowRadius: 28,
      ringGradient: 'conic-gradient(from 0deg, #C084FC, #F5B82E, #EC4899, #C084FC)',
      animatedFrame: true,
      ambientParticles: true,
    },
    {
      minLevel: 15,
      tier: 3,
      tierName: 'الهالة الذهبية',
      glowRadius: 22,
      ringGradient: 'conic-gradient(from 0deg, #F5B82E, #FDE68A, #2DD4BF, #F5B82E)',
      animatedFrame: true,
      ambientParticles: true,
    },
    {
      minLevel: 5,
      tier: 2,
      tierName: 'طور التلألؤ',
      glowRadius: 16,
      ringGradient: 'linear-gradient(135deg, #2DD4BF, #5EEAD4)',
      animatedFrame: false,
      ambientParticles: false,
    },
    {
      minLevel: 1,
      tier: 1,
      tierName: 'طور البداية',
      glowRadius: 10,
      ringGradient: 'linear-gradient(135deg, #6E6E7C, #9A9AA6)',
      animatedFrame: false,
      ambientParticles: false,
    },
  ],
};

function resolveRelationTheme(type: RelationType, level: number) {
  const catKey = RELATION_DETAIL_THEMES.typeToCategory[type] || 'partner';
  const category = RELATION_DETAIL_THEMES.categories[catKey];
  const levelTier =
    RELATION_DETAIL_THEMES.levelTiers.find((t) => level >= t.minLevel) ||
    RELATION_DETAIL_THEMES.levelTiers[4];
  const spec = relationTypeSpec(type);

  // Merge exact relation accent color with level tier elevation
  return {
    category,
    levelTier,
    accentHex: spec.accentHex || category.primaryHex,
    secondaryHex: spec.beamDeep || category.secondaryHex,
    highlightHex: spec.beamHighlight || category.particleHex,
    pillGradient: spec.pillGradient || category.pillGradient,
  };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function getNextAnniversaryCountdown(startedAtMs: number): { daysLeft: number; title: string } | null {
  if (!startedAtMs || startedAtMs <= 0) return null;
  const now = Date.now();
  if (startedAtMs > now) return null;

  const dayMs = 24 * 60 * 60 * 1000;
  const elapsedDays = Math.floor((now - startedAtMs) / dayMs);
  if (elapsedDays < 30) {
    const daysLeft = Math.max(1, 30 - elapsedDays);
    return { daysLeft, title: 'الذكرى الشهرية الأولى' };
  }

  const startDate = new Date(startedAtMs);
  const nowDate = new Date(now);
  let targetYear = nowDate.getFullYear();
  const candidate = new Date(
    targetYear,
    startDate.getMonth(),
    startDate.getDate(),
    startDate.getHours(),
    startDate.getMinutes()
  );
  if (candidate.getTime() <= now) {
    targetYear += 1;
    candidate.setFullYear(targetYear);
  }
  const yearsCount = Math.max(1, targetYear - startDate.getFullYear());
  const daysLeft = Math.max(1, Math.ceil((candidate.getTime() - now) / dayMs));
  return {
    daysLeft,
    title: yearsCount === 1 ? 'الذكرى السنوية الأولى' : `الذكرى السنوية رقم ${yearsCount}`,
  };
}

/**
 * شارة الهوية البصرية للعلاقة بـ SVG مضمن تتطور مع المستوى
 */
const RelationCrestBadge = React.memo<{
  level: number;
  grade: string;
  accentHex: string;
  highlightHex: string;
  secondaryHex: string;
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  reducedMotion: boolean;
}>(({ level, grade, accentHex, highlightHex, secondaryHex, tier, label, reducedMotion }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradMain = `crest_main_${uid}`;
  const gradSheen = `crest_sheen_${uid}`;

  return (
    <div className="relative inline-flex items-center gap-2 rounded-2xl bg-white/95 dark:bg-[#161722]/90 border border-black/[0.1] dark:border-white/[0.12] px-3 py-1.5 shadow-[0_6px_20px_rgba(15,23,42,0.08)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
      {/* Ambient particles for high tiers */}
      {tier >= 3 && !reducedMotion && (
        <span className="pointer-events-none absolute -inset-1.5" aria-hidden="true">
          <span
            className="absolute top-0 right-2 w-1.5 h-1.5 rounded-full animate-ping"
            style={{ backgroundColor: highlightHex }}
          />
          <span
            className="absolute bottom-0.5 left-3 w-1 h-1 rounded-full animate-pulse"
            style={{ backgroundColor: accentHex }}
          />
        </span>
      )}

      <div className={`relative w-8 h-8 shrink-0 ${!reducedMotion ? 'relation-icon-float' : ''}`}>
        <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" fill="none">
          <defs>
            <linearGradient id={gradMain} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={highlightHex} />
              <stop offset="50%" stopColor={accentHex} />
              <stop offset="100%" stopColor={secondaryHex} />
            </linearGradient>
            <linearGradient id={gradSheen} x1="0" y1="0" x2="48" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.6" />
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              {!reducedMotion && (
                <animateTransform
                  attributeName="gradientTransform"
                  type="translate"
                  from="-48 0"
                  to="48 0"
                  dur="4s"
                  repeatCount="indefinite"
                />
              )}
            </linearGradient>
          </defs>

          {/* Outer evolved halo for tier >= 4 */}
          {tier >= 4 && (
            <circle
              cx="24"
              cy="24"
              r="21"
              stroke={accentHex}
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeDasharray="3 3"
            />
          )}

          {/* Side wings for tier >= 2 */}
          {tier >= 2 && (
            <g opacity="0.9">
              <path d="M9 22 C4 19, 4 27, 10 28" stroke={highlightHex} strokeWidth="2" strokeLinecap="round" />
              <path d="M39 22 C44 19, 44 27, 38 28" stroke={highlightHex} strokeWidth="2" strokeLinecap="round" />
            </g>
          )}

          {/* Shield / Crest body */}
          <path
            d="M24 6 L37 11.5 V22.5 C37 31.2 31.3 38.2 24 41.5 C16.7 38.2 11 31.2 11 22.5 V11.5 L24 6 Z"
            fill={`url(#${gradMain})`}
            stroke="#FFFFFF"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />

          {/* Metallic sheen sweep */}
          <path
            d="M24 6 L37 11.5 V22.5 C37 31.2 31.3 38.2 24 41.5 C16.7 38.2 11 31.2 11 22.5 V11.5 L24 6 Z"
            fill={`url(#${gradSheen})`}
          />

          {/* Crown top ornament for tier >= 3 */}
          {tier >= 3 && (
            <path
              d="M17.5 10 L20 6 L24 8.5 L28 6 L30.5 10 Z"
              fill="#FDE047"
            />
          )}

          {/* Center star/heart emblem */}
          <path
            d="M24 16 L26.2 21.3 L31.8 22 L27.5 25.8 L28.8 31.4 L24 28.4 L19.2 31.4 L20.5 25.8 L16.2 22 L21.8 21.3 Z"
            fill="#FFFFFF"
            opacity="0.92"
          />
        </svg>
      </div>

      <div className="flex items-center gap-1.5 text-xs font-black text-[#15161D] dark:text-white">
        <span>{label}</span>
        <span className="text-black/25 dark:text-white/30">·</span>
        <span className="tabular-nums text-[#B47709] dark:text-[#FDE68A]">L{level}</span>
      </div>

      {/* Rank/Grade mini pill (e.g. B+) */}
      <span
        className="px-2 py-0.5 rounded-full text-[10px] font-black text-white border border-white/20 shadow-sm tabular-nums"
        style={{ background: `linear-gradient(135deg, ${accentHex}, ${secondaryHex})` }}
      >
        {grade}
      </span>
    </div>
  );
});

/**
 * تأثير احتفال الترقية لمدة 3 ثوانٍ — يغلق بالضغط ولا يعطّل التفاعل بعد انتهائه
 */
const RelationCelebrationOverlay = React.memo<{
  level: number;
  accentHex: string;
  highlightHex: string;
  reducedMotion: boolean;
  onDismiss: () => void;
}>(({ level, accentHex, highlightHex, reducedMotion, onDismiss }) => {
  const particles = useMemo(
    () =>
      Array.from({ length: 18 }).map((_, i) => ({
        id: i,
        leftPct: 6 + ((i * 53) % 88),
        delayMs: (i % 6) * 140,
        durationMs: 2100 + (i % 5) * 240,
        isStar: i % 2 === 0,
      })),
    []
  );

  return (
    <div
      role="dialog"
      aria-label="تهنئة ترقية العلاقة"
      onClick={onDismiss}
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm cursor-pointer animate-[fffTabEnter_220ms_ease-out_both] motion-reduce:animate-none"
    >
      {/* Falling hearts/stars */}
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {particles.map((p) => (
            <span
              key={p.id}
              className="absolute bottom-4 inline-flex items-center justify-center"
              style={{
                left: `${p.leftPct}%`,
                animation: `floatUpFade ${p.durationMs}ms ease-out ${p.delayMs}ms both`,
              }}
            >
              {p.isStar ? (
                <Star className="w-5 h-5 fill-current" style={{ color: highlightHex }} />
              ) : (
                <Heart className="w-5 h-5 fill-current" style={{ color: accentHex }} />
              )}
            </span>
          ))}
        </div>
      )}

      <div
        className="relative max-w-xs w-full rounded-3xl bg-[#12131B]/95 border border-white/20 p-6 text-center space-y-2 shadow-[0_20px_60px_rgba(0,0,0,0.75)]"
        style={{
          boxShadow: `0 0 42px ${accentHex}55, 0 20px 60px rgba(0,0,0,0.75)`,
        }}
      >
        <div
          className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border border-white/20"
          style={{ background: `${accentHex}26` }}
        >
          <Sparkles className="w-7 h-7" style={{ color: highlightHex }} />
        </div>
        <p className="text-lg font-black text-white">مبروك الترقية!</p>
        <p className="text-sm font-bold text-[#D4D4E0]">
          ارتقت علاقتكما إلى{' '}
          <span className="font-black" style={{ color: highlightHex }}>
            المستوى {level}
          </span>
        </p>
        <p className="text-[11px] text-[#8E8E9B] pt-1">اضغط في أي مكان للإغلاق</p>
      </div>
    </div>
  );
});

/**
 * الخط الزمني العمودي للمحطات
 */
const MilestoneTimeline = React.memo<{
  startDateText: string;
  hasStarted: boolean;
  currentLevel: number;
  claimedSet: Set<string>;
  meId: string;
  accentHex: string;
  busyClaimLevel: number | null;
  onClaim: (m: (typeof RELATION_MILESTONES)[number]) => void;
}>(({ startDateText, hasStarted, currentLevel, claimedSet, meId, accentHex, busyClaimLevel, onClaim }) => {
  return (
    <div className="relative pr-5 space-y-3">
      {/* Vertical timeline spine */}
      <div
        className="pointer-events-none absolute right-2 top-3 bottom-3 w-px bg-gradient-to-b from-black/20 via-black/10 to-black/5 dark:from-white/25 dark:via-white/15 dark:to-white/5"
        aria-hidden="true"
      />

      {/* Start Date Node */}
      <div className="relative flex items-start gap-3">
        <span
          className="absolute -right-[17px] top-2.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#16161B]"
          style={{
            backgroundColor: hasStarted ? accentHex : '#52525E',
            boxShadow: hasStarted ? `0 0 10px ${accentHex}` : undefined,
          }}
          aria-hidden="true"
        />
        <div className="flex-1 rounded-2xl px-3.5 py-2.5 bg-white dark:bg-[#1D1D26] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-2 shadow-sm dark:shadow-none">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#15161D] dark:text-white">بداية العلاقة</p>
            <p className="text-[11px] text-[#5C6070] dark:text-[#9A9AA6] mt-0.5">{startDateText}</p>
          </div>
          <Calendar className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
        </div>
      </div>

      {/* Milestone Nodes */}
      {RELATION_MILESTONES.map((m) => {
        const unlocked = currentLevel >= m.level;
        const claimed = claimedSet.has(`${meId}_L${m.level}`);
        return (
          <div
            key={m.level}
            className={`relative flex items-start gap-3 transition-opacity ${
              unlocked ? 'opacity-100' : 'opacity-60'
            }`}
          >
            <span
              className="absolute -right-[17px] top-3 w-3 h-3 rounded-full border-2 border-white dark:border-[#16161B] flex items-center justify-center"
              style={{
                backgroundColor: unlocked ? (claimed ? '#2DD4BF' : '#F5B82E') : '#7A7F90',
                boxShadow: unlocked ? `0 0 10px ${claimed ? '#2DD4BF' : '#F5B82E'}80` : undefined,
              }}
              aria-hidden="true"
            />
            <div
              className={`flex-1 rounded-2xl px-3.5 py-2.5 border flex items-center justify-between gap-2 ${
                unlocked
                  ? 'bg-[#FFF9EB] dark:bg-[#1D1D25] border-[#B47709]/30 dark:border-[#F5B82E]/30'
                  : 'bg-[#F3F1EC] dark:bg-[#121217] border-black/[0.06] dark:border-white/[0.05]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#15161D] dark:text-white flex items-center gap-1.5">
                  <span className="text-[#B47709] dark:text-[#F5B82E] tabular-nums">L{m.level}</span>
                  <span>· {m.title}</span>
                </p>
                <p className="text-[11px] text-[#5C6070] dark:text-[#9A9AA6] truncate">{m.perk}</p>
              </div>
              {claimed ? (
                <span className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] text-[11px] font-black inline-flex items-center gap-1 shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  <span>مستلمة</span>
                </span>
              ) : unlocked ? (
                <button
                  type="button"
                  disabled={busyClaimLevel === m.level}
                  onClick={() => onClaim(m)}
                  className="min-h-[44px] px-3 rounded-xl lux-gold-gradient text-black text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50 active:scale-[0.97] transition-transform"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>
                    {busyClaimLevel === m.level ? '...' : `استلام +${formatNum(m.coins)}`}
                  </span>
                </button>
              ) : (
                <span className="px-2.5 py-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.05] text-[#6B7080] dark:text-[#7C7C88] text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
                  <Lock className="w-3 h-3" />
                  <span>مغلق</span>
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});

async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const RelationDetailModal: React.FC<{
  relationship: Relationship | null;
  onClose: () => void;
  me: UserProfile;
  partnerProfile?: UserProfile | null;
  onOpenUserProfile?: (uid: string) => void;
  onOpenKeepsakesStore?: () => void;
  onOpenConversation?: (conversationId: string, partnerName: string) => void;
}> = ({
  relationship,
  onClose,
  me,
  partnerProfile,
  onOpenUserProfile,
  onOpenKeepsakesStore,
  onOpenConversation,
}) => {
  const [liveRel, setLiveRel] = useState<Relationship | null>(relationship);
  const [loadingSync, setLoadingSync] = useState(false);
  const [ownedKeepsakes, setOwnedKeepsakes] = useState<InventoryItem[]>([]);
  const [busyPulse, setBusyPulse] = useState(false);
  const [busyClaimLevel, setBusyClaimLevel] = useState<number | null>(null);
  const [busyPrivacy, setBusyPrivacy] = useState(false);
  const [busyAppearance, setBusyAppearance] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [endingRel, setEndingRel] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [draftType, setDraftType] = useState<RelationType>(relationship?.relationType || 'partner');
  const [draftKeepsakeId, setDraftKeepsakeId] = useState<string>(
    relationship?.keepsakeId || STARTER_KEEPSAKE_ID
  );
  const [celebrationLevel, setCelebrationLevel] = useState<number | null>(null);

  const prevLevelRef = useRef<number | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const { showToast } = useToast();

  // Real-time relationship sync while viewing dual profile
  useEffect(() => {
    if (!relationship) {
      setLiveRel(null);
      setLoadingSync(false);
      prevLevelRef.current = null;
      return;
    }
    setLiveRel(relationship);
    setLoadingSync(true);
    setDraftType(relationship.relationType);
    setDraftKeepsakeId(relationship.keepsakeId || STARTER_KEEPSAKE_ID);
    prevLevelRef.current = relationLevelProgress(relationship.interactionPoints).level;

    const unsub = onSnapshot(
      doc(db, 'relationships', relationship.id),
      (snap) => {
        setLoadingSync(false);
        if (!snap.exists()) {
          onClose();
          return;
        }
        const next = { ...(snap.data() as Omit<Relationship, 'id'>), id: snap.id };
        const nextLvl = relationLevelProgress(next.interactionPoints).level;
        if (prevLevelRef.current !== null && nextLvl > prevLevelRef.current) {
          setCelebrationLevel(nextLvl);
          if (!reducedMotion && typeof navigator !== 'undefined' && navigator.vibrate) {
            try {
              navigator.vibrate([30, 40, 30]);
            } catch {
              // ignore unsupported vibration
            }
          }
        }
        prevLevelRef.current = nextLvl;
        setLiveRel(next);
      },
      () => {
        setLoadingSync(false);
        showToast('تعذر تحميل تفاصيل العلاقة.', 'error');
      }
    );
    return unsub;
  }, [relationship?.id]);

  // Auto-dismiss celebration overlay after 3 seconds
  useEffect(() => {
    if (celebrationLevel === null) return;
    const t = window.setTimeout(() => setCelebrationLevel(null), 3000);
    return () => window.clearTimeout(t);
  }, [celebrationLevel]);

  // Listen to user's owned keepsakes for upgrading/switching (participants only)
  useEffect(() => {
    if (!relationship || !Array.isArray(relationship.users) || !relationship.users.includes(me.id)) {
      setOwnedKeepsakes([]);
      return;
    }
    const q = query(collection(db, 'userInventory'), where('userId', '==', me.id), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setOwnedKeepsakes(
          snap.docs
            .map((d) => ({ ...(d.data() as Omit<InventoryItem, 'id'>), id: d.id }))
            .filter((i) => i.category === 'keepsake')
        );
      },
      () => {
        setOwnedKeepsakes([]);
      }
    );
    return unsub;
  }, [relationship?.id, me.id]);

  const availableKeepsakes = useMemo(() => {
    const ownedIds = new Set([STARTER_KEEPSAKE_ID, ...ownedKeepsakes.map((k) => k.itemId)]);
    if (liveRel?.keepsakeId) ownedIds.add(liveRel.keepsakeId);
    return KEEPSAKE_CATALOG.filter((k) => ownedIds.has(k.id));
  }, [ownedKeepsakes, liveRel?.keepsakeId]);

  const handleClaim = useCallback(
    async (m: (typeof RELATION_MILESTONES)[number]) => {
      if (!liveRel) return;
      setBusyClaimLevel(m.level);
      try {
        const coins = await claimRelationMilestone(liveRel, me.id, m);
        showToast(`تمت إضافة ${formatNum(coins)} عملة إلى محفظتك!`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'تعذر استلام المكافأة.', 'error');
      } finally {
        setBusyClaimLevel(null);
      }
    },
    [liveRel, me.id, showToast]
  );

  if (!liveRel) return null;

  const isParticipant =
    Array.isArray(liveRel.users) && liveRel.users.includes(me.id);
  const isRequester = liveRel.requesterId === me.id;
  const partnerId = isRequester ? liveRel.addresseeId : liveRel.requesterId;
  const partnerName =
    (partnerProfile && partnerProfile.id === partnerId ? partnerProfile.displayName : '') ||
    (isRequester ? liveRel.addresseeName : liveRel.requesterName) ||
    'عضو';
  const partnerAvatar =
    (partnerProfile && partnerProfile.id === partnerId ? partnerProfile.avatarUrl : undefined) ??
    (isRequester ? liveRel.addresseeAvatar : liveRel.requesterAvatar) ??
    '';

  const leftUser = isParticipant
    ? { id: me.id, name: me.displayName, avatar: me.avatarUrl, frameId: me.activeFrameId }
    : {
        id: liveRel.requesterId,
        name:
          (partnerProfile && partnerProfile.id === liveRel.requesterId
            ? partnerProfile.displayName
            : '') ||
          liveRel.requesterName ||
          'عضو',
        avatar:
          (partnerProfile && partnerProfile.id === liveRel.requesterId
            ? partnerProfile.avatarUrl
            : undefined) ??
          liveRel.requesterAvatar ??
          '',
        frameId:
          partnerProfile && partnerProfile.id === liveRel.requesterId
            ? partnerProfile.activeFrameId
            : undefined,
      };
  const rightUser = isParticipant
    ? {
        id: partnerId,
        name: partnerName,
        avatar: partnerAvatar,
        frameId:
          partnerProfile && partnerProfile.id === partnerId
            ? partnerProfile.activeFrameId
            : undefined,
      }
    : {
        id: liveRel.addresseeId,
        name:
          (partnerProfile && partnerProfile.id === liveRel.addresseeId
            ? partnerProfile.displayName
            : '') ||
          liveRel.addresseeName ||
          'عضو',
        avatar:
          (partnerProfile && partnerProfile.id === liveRel.addresseeId
            ? partnerProfile.avatarUrl
            : undefined) ??
          liveRel.addresseeAvatar ??
          '',
        frameId:
          partnerProfile && partnerProfile.id === liveRel.addresseeId
            ? partnerProfile.activeFrameId
            : undefined,
      };

  const spec = relationTypeSpec(liveRel.relationType);
  const ks = getKeepsakeById(liveRel.keepsakeId);
  const prog = relationLevelProgress(liveRel.interactionPoints);
  const theme = resolveRelationTheme(liveRel.relationType, prog.level);
  const daysCount = relationDaysCount(liveRel.startedAtMs);
  const startDateText = liveRel.startedAtMs
    ? new Date(liveRel.startedAtMs).toLocaleDateString('ar-SA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'لم تبدأ بعد';
  const countdown =
    liveRel.status === 'active' ? getNextAnniversaryCountdown(liveRel.startedAtMs) : null;

  const today = new Date().toISOString().slice(0, 10);
  const isUserA = liveRel.users[0] === me.id;
  const pulsedToday = (isUserA ? liveRel.lastPulseA : liveRel.lastPulseB) === today;
  const partnerPulsedToday = (isUserA ? liveRel.lastPulseB : liveRel.lastPulseA) === today;
  const dailyPulseCount = (pulsedToday ? 1 : 0) + (partnerPulsedToday ? 1 : 0);

  const hiddenBy = Array.isArray(liveRel.hiddenBy) ? liveRel.hiddenBy : [];
  const hiddenByMe = hiddenBy.includes(me.id);
  const hiddenByPartner = hiddenBy.includes(partnerId);
  const claimedSet = new Set(Array.isArray(liveRel.claimedRewards) ? liveRel.claimedRewards : []);

  const handleDailyPulse = async () => {
    setBusyPulse(true);
    try {
      const res = await sendDailyRelationPulse(liveRel, me);
      const newProg = relationLevelProgress(res.newTotal);
      if (newProg.level > prog.level) {
        setCelebrationLevel(newProg.level);
        if (!reducedMotion && typeof navigator !== 'undefined' && navigator.vibrate) {
          try {
            navigator.vibrate([30, 40, 30]);
          } catch {
            // ignore
          }
        }
      }
      showToast(
        newProg.level > prog.level
          ? `تمت إضافة +${res.xpAdded} XP وارتقت علاقتكما للمستوى ${newProg.level}!`
          : `تمت إضافة +${res.xpAdded} نقطة تفاعل لعلاقتكما!`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تسجيل النبضة.', 'error');
    } finally {
      setBusyPulse(false);
    }
  };

  const handleTogglePrivacy = async () => {
    setBusyPrivacy(true);
    try {
      const hiddenNow = await toggleRelationPrivacy(liveRel, me.id);
      showToast(
        hiddenNow
          ? 'تم إخفاء العلاقة من ملفك العام بنجاح.'
          : 'أصبحت العلاقة ظاهرة للجميع وفق رغبة الطرفين.',
        'gold'
      );
    } catch {
      showToast('تعذر تحديث إعداد الخصوصية.', 'error');
    } finally {
      setBusyPrivacy(false);
    }
  };

  const handleSaveAppearance = async () => {
    setBusyAppearance(true);
    try {
      await updateRelationAppearance({
        relId: liveRel.id,
        keepsakeId: draftKeepsakeId,
        relationType: draftType,
      });
      setCustomizeOpen(false);
      showToast('تم تحديث نوع العلاقة والتذكار المشترك!', 'success');
    } catch {
      showToast('تعذر حفظ التغييرات.', 'error');
    } finally {
      setBusyAppearance(false);
    }
  };

  const handleTerminate = async () => {
    setEndingRel(true);
    try {
      await terminateRelation(liveRel, me);
      setConfirmEndOpen(false);
      onClose();
      showToast('تم إنهاء العلاقة المشتركة.', 'gold');
    } catch {
      showToast('تعذر إنهاء العلاقة.', 'error');
      setEndingRel(false);
    }
  };

  const handleShareCard = async () => {
    setSharingCard(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1120;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas_unavailable');

      // Background
      ctx.fillStyle = '#09090D';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const radial = ctx.createRadialGradient(450, 290, 20, 450, 290, 460);
      radial.addColorStop(0, `${theme.accentHex}44`);
      radial.addColorStop(0.55, `${theme.secondaryHex}22`);
      radial.addColorStop(1, 'rgba(9,9,13,0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer card frame
      drawRoundedRect(ctx, 44, 44, 812, 1032, 42);
      ctx.strokeStyle = `${theme.accentHex}66`;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Header text
      ctx.fillStyle = '#9A9AA6';
      ctx.font = 'bold 26px Alexandria, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FFF KSA · بطاقة العلاقة', 450, 120);

      // Relation pill
      drawRoundedRect(ctx, 290, 155, 320, 56, 28);
      ctx.fillStyle = theme.accentHex;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px Alexandria, sans-serif';
      ctx.fillText(`${spec.label} · ${ks.grade}`, 450, 193);

      // Partner avatars
      const [imgLeft, imgRight] = await Promise.all([
        loadImageSafe(leftUser.avatar),
        loadImageSafe(rightUser.avatar),
      ]);

      const drawAvatarCircle = (
        img: HTMLImageElement | null,
        name: string,
        cx: number,
        cy: number,
        radius: number
      ) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
        ctx.strokeStyle = theme.accentHex;
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();
        if (img) {
          ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
        } else {
          ctx.fillStyle = '#1D1E2A';
          ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 54px Alexandria, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(name.charAt(0) || '★', cx, cy + 18);
        }
        ctx.restore();
      };

      drawAvatarCircle(imgLeft, leftUser.name, 265, 370, 88);
      drawAvatarCircle(imgRight, rightUser.name, 635, 370, 88);

      // Connecting beam line between avatars
      const lineGrad = ctx.createLinearGradient(365, 370, 535, 370);
      lineGrad.addColorStop(0, theme.accentHex);
      lineGrad.addColorStop(0.5, '#FFFFFF');
      lineGrad.addColorStop(1, theme.accentHex);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(368, 370);
      ctx.lineTo(532, 370);
      ctx.stroke();

      // Names
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px Alexandria, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(leftUser.name.slice(0, 16), 265, 515);
      ctx.fillText(rightUser.name.slice(0, 16), 635, 515);

      // Level & Keepsake Info Box
      drawRoundedRect(ctx, 94, 585, 712, 260, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = theme.highlightHex;
      ctx.font = 'bold 46px Alexandria, sans-serif';
      ctx.fillText(`المستوى ${prog.level}`, 450, 665);

      ctx.fillStyle = '#F5DE9A';
      ctx.font = 'bold 28px Alexandria, sans-serif';
      ctx.fillText(`${ks.name} · ${theme.levelTier.tierName}`, 450, 725);

      ctx.fillStyle = '#B0B0BE';
      ctx.font = '24px Alexandria, sans-serif';
      ctx.fillText(`المدة: منذ ${formatNum(daysCount)} يوم · البداية: ${startDateText}`, 450, 790);

      // Footer
      ctx.fillStyle = '#7C7C8A';
      ctx.font = '22px Alexandria, sans-serif';
      ctx.fillText('تم إنشاء البطاقة من ملف العلاقة المشترك · FFF KSA', 450, 995);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('blob_failed');

      const file = new File([blob], `fff-relation-L${prog.level}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({
          files: [file],
          title: isParticipant
            ? `علاقتي مع ${partnerName} · المستوى ${prog.level}`
            : `علاقة ${leftUser.name} و${rightUser.name} · المستوى ${prog.level}`,
          text: `${spec.label} (${ks.name}) — منذ ${daysCount} يوم`,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `fff-relation-L${prog.level}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast('تم تنزيل بطاقة العلاقة كصورة بنجاح!', 'success');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      showToast('تعذر مشاركة البطاقة حالياً.', 'error');
    } finally {
      setSharingCard(false);
    }
  };

  return (
    <>
      {celebrationLevel !== null && (
        <RelationCelebrationOverlay
          level={celebrationLevel}
          accentHex={theme.accentHex}
          highlightHex={theme.highlightHex}
          reducedMotion={reducedMotion}
          onDismiss={() => setCelebrationLevel(null)}
        />
      )}

      <BottomSheetModal
        open={Boolean(relationship)}
        onClose={onClose}
        title="ملف العلاقة المشترك"
        subtitle={`${spec.label} · ${theme.levelTier.tierName}`}
        footer={
          <div className="pb-[env(safe-area-inset-bottom)]">
            <SecondaryButton variant="neutral" className="w-full min-h-[46px]" onClick={onClose}>
              إغلاق
            </SecondaryButton>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Skeleton strip when initially synchronizing */}
          {loadingSync && (
            <div className="h-1.5 w-full rounded-full fff-skeleton" aria-hidden="true" />
          )}

          {/* 1 & 2. Dual Partner Hero + Level Theme + Crest SVG + Keepsake Showcase */}
          <div
            className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#111218] border p-4 sm:p-5 text-center space-y-3"
            style={{
              borderColor: `${theme.accentHex}38`,
              boxShadow: `0 10px ${theme.levelTier.glowRadius}px ${theme.accentHex}1A`,
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                background: `radial-gradient(circle at 50% 22%, ${theme.accentHex} 0%, transparent 64%)`,
              }}
            />

            {/* Top Crest Badge SVG + Grade Pill */}
            <div className="relative z-10 flex items-center justify-center gap-2 flex-wrap">
              <RelationCrestBadge
                level={prog.level}
                grade={ks.grade}
                accentHex={theme.accentHex}
                highlightHex={theme.highlightHex}
                secondaryHex={theme.secondaryHex}
                tier={theme.levelTier.tier}
                label={spec.label}
                reducedMotion={reducedMotion}
              />
              {!liveRel.isPublic && (
                <span className="px-2.5 py-1 rounded-full bg-white/[0.08] text-[#D4D4DC] text-[11px] font-bold inline-flex items-center gap-1">
                  <EyeOff className="w-3 h-3" />
                  <span>مخفية</span>
                </span>
              )}
            </div>

            {/* Dual Avatars linked with live beam + animated rings for high levels */}
            <div className="relative z-10 flex items-center justify-center gap-1 sm:gap-2 pt-1">
              {!isParticipant && onOpenUserProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    if (leftUser.id) {
                      onClose();
                      onOpenUserProfile(leftUser.id);
                    }
                  }}
                  className="flex flex-col items-center gap-1.5 w-24 min-w-0 min-h-[44px] cursor-pointer group"
                >
                  <div className="relative p-1 rounded-full">
                    {theme.levelTier.animatedFrame && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 rounded-full p-[2px] ${
                          !reducedMotion ? 'animate-[vipOrbitSpin_12s_linear_infinite]' : ''
                        }`}
                        style={{
                          background: theme.levelTier.ringGradient,
                          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                          WebkitMaskComposite: 'xor',
                          maskComposite: 'exclude',
                        }}
                      />
                    )}
                    <GoldAvatar
                      url={leftUser.avatar}
                      name={leftUser.name}
                      size="lg"
                      frameId={leftUser.frameId}
                    />
                  </div>
                  <span className="text-xs font-extrabold text-[#15161D] dark:text-white group-hover:text-[#0D9488] dark:group-hover:text-[#2DD4BF] truncate max-w-full transition-colors">
                    {leftUser.name}
                  </span>
                </button>
              ) : (
                <div className="flex flex-col items-center gap-1.5 w-24 min-w-0">
                  <div className="relative p-1 rounded-full">
                    {theme.levelTier.animatedFrame && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 rounded-full p-[2px] ${
                          !reducedMotion ? 'animate-[vipOrbitSpin_12s_linear_infinite]' : ''
                        }`}
                        style={{
                          background: theme.levelTier.ringGradient,
                          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                          WebkitMaskComposite: 'xor',
                          maskComposite: 'exclude',
                        }}
                      />
                    )}
                    <GoldAvatar
                      url={leftUser.avatar}
                      name={leftUser.name}
                      size="lg"
                      frameId={leftUser.frameId}
                    />
                  </div>
                  <span className="text-xs font-extrabold text-[#15161D] dark:text-white truncate max-w-full">
                    {leftUser.name}
                  </span>
                </div>
              )}

              <div className="flex flex-col items-center justify-center -mt-4">
                <SeatRelationBeam relationType={liveRel.relationType} />
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onOpenUserProfile && rightUser.id) {
                    onClose();
                    onOpenUserProfile(rightUser.id);
                  }
                }}
                className="flex flex-col items-center gap-1.5 w-24 min-w-0 min-h-[44px] cursor-pointer group"
              >
                <div className="relative p-1 rounded-full">
                  {theme.levelTier.animatedFrame && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-full p-[2px] ${
                        !reducedMotion ? 'animate-[vipOrbitSpin_12s_linear_infinite]' : ''
                      }`}
                      style={{
                        background: theme.levelTier.ringGradient,
                        WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                        WebkitMaskComposite: 'xor',
                        maskComposite: 'exclude',
                      }}
                    />
                  )}
                  <GoldAvatar
                    url={rightUser.avatar}
                    name={rightUser.name}
                    size="lg"
                    frameId={rightUser.frameId}
                  />
                </div>
                <span className="text-xs font-extrabold text-[#15161D] dark:text-white group-hover:text-[#0D9488] dark:group-hover:text-[#2DD4BF] truncate max-w-full transition-colors">
                  {rightUser.name}
                </span>
              </button>
            </div>

            {/* Active Keepsake Centerpiece */}
            <div className="relative z-10 pt-1 flex flex-col items-center gap-1.5">
              <KeepsakeArtwork keepsake={ks} level={prog.level} size="lg" />
              <p className="text-xs font-extrabold text-[#92580A] dark:text-[#F5DE9A]">
                {ks.name} · <span className="text-[#5C6070] dark:text-[#9A9AA6]">{ks.grade}</span>
              </p>
              <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B]">{theme.levelTier.tierName}</p>
            </div>

            {/* 5. Anniversary Countdown Strip (Only if startedAtMs is valid) */}
            {countdown && (
              <div
                className="relative z-10 rounded-2xl px-3.5 py-2 border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center gap-2 text-xs font-bold text-[#374151] dark:text-[#E5E7EB]"
                style={{ backgroundColor: `${theme.accentHex}14` }}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
                <span className="tabular-nums">
                  باقي <strong className="text-[#15161D] dark:text-white">{formatNum(countdown.daysLeft)} يوم</strong> على{' '}
                  {countdown.title}
                </span>
              </div>
            )}

            {/* Duration Strip */}
            <div className="relative z-10 grid grid-cols-2 gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.06] text-right">
              <div className="bg-black/[0.03] dark:bg-white/[0.04] rounded-2xl px-3 py-2 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-[#5C6070] dark:text-[#8E8E9B]">تاريخ البداية</p>
                  <p className="text-xs font-extrabold text-[#15161D] dark:text-white truncate">{startDateText}</p>
                </div>
              </div>
              <div className="bg-black/[0.03] dark:bg-white/[0.04] rounded-2xl px-3 py-2 flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#B47709] dark:text-[#F5B82E] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-[#5C6070] dark:text-[#8E8E9B]">مدة العلاقة</p>
                  <p className="text-xs font-extrabold text-[#15161D] dark:text-white tabular-nums">
                    منذ {formatNum(daysCount)} يوم
                  </p>
                </div>
              </div>
            </div>

            {/* 6. Quick Actions: Message + Share Card */}
            <div className="relative z-10 flex items-center gap-2 pt-1">
              {isParticipant && onOpenConversation && (
                <SecondaryButton
                  size="sm"
                  variant="teal"
                  className="flex-1 min-h-[44px]"
                  onClick={async () => {
                    const targetObj: UserProfile =
                      partnerProfile && partnerProfile.id === partnerId
                        ? partnerProfile
                        : {
                            id: partnerId,
                            publicId: 10000,
                            displayName: partnerName,
                            avatarUrl: partnerAvatar,
                            bio: '',
                            vipPoints: 0,
                            role: 'member',
                            isBanned: false,
                            activeFrameId: '',
                            activeEntryEffectId: '',
                          };
                    const cid = await getOrCreateConversation(me, targetObj);
                    onClose();
                    onOpenConversation(cid, partnerName);
                  }}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>مراسلة</span>
                </SecondaryButton>
              )}
              <SecondaryButton
                size="sm"
                variant="neutral"
                className={`${isParticipant && onOpenConversation ? 'flex-1' : 'w-full'} min-h-[44px]`}
                disabled={sharingCard}
                onClick={() => void handleShareCard()}
              >
                <Share2 className="w-4 h-4 text-[#2DD4BF]" />
                <span>{sharingCard ? 'جاري التجهيز...' : 'مشاركة البطاقة'}</span>
              </SecondaryButton>
            </div>
          </div>

          {/* Progression & Real Daily Pulse Activity */}
          <div className="rounded-3xl bg-white dark:bg-[#16161B] border border-black/[0.08] dark:border-white/[0.08] p-4 space-y-3 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-black text-[#15161D] dark:text-white">تطور العلاقة والتفاعل</p>
                <p className="text-[11px] text-[#5C6070] dark:text-[#9A9AA6] tabular-nums">
                  الرصيد المشترك: {formatNum(prog.points)} نقطة تفاعل (XP)
                </p>
              </div>
              <span className="text-xs font-black text-[#0D9488] dark:text-[#2DD4BF] tabular-nums">
                {prog.progressPct}%
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-black/[0.07] dark:bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${prog.progressPct}%`,
                  background: theme.pillGradient,
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
              <span>المستوى {prog.level}</span>
              <span>
                {prog.level >= 180
                  ? 'اكتملت المستويات العليا'
                  : `متبقي ${formatNum(Math.max(0, prog.nextLevelPts - prog.points))} نقطة للمستوى ${prog.level + 1}`}
              </span>
            </div>

            {isParticipant && (
              <>
                <GoldButton
                  size="md"
                  className="w-full min-h-[48px]"
                  disabled={pulsedToday || busyPulse}
                  onClick={() => void handleDailyPulse()}
                >
                  <Zap className="w-4 h-4" />
                  <span>
                    {pulsedToday
                      ? 'تم تسجيل نبضة التفاعل اليوم ✓'
                      : busyPulse
                        ? 'جاري التسجيل...'
                        : 'نبضة تفاعل يومية (+35 XP)'}
                  </span>
                </GoldButton>

                <div className="flex items-center justify-between text-[11px] text-[#5C6070] dark:text-[#8E8E9B] pt-0.5">
                  <span>
                    حالة الشريك اليوم:{' '}
                    <strong className={partnerPulsedToday ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-[#6B7080] dark:text-[#9A9AA6]'}>
                      {partnerPulsedToday ? 'تفاعل اليوم ✓' : 'بانتظار تفاعله اليوم'}
                    </strong>
                  </span>
                  <span className="tabular-nums font-bold text-[#15161D] dark:text-[#D4D4DC]">
                    نبضة اليوم ({dailyPulseCount}/2)
                  </span>
                </div>
              </>
            )}
          </div>

          {/* 3. Vertical Timeline of Milestones (participant view) */}
          {isParticipant && (
            <div className="rounded-3xl bg-white dark:bg-[#16161B] border border-black/[0.08] dark:border-white/[0.08] p-4 space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-[#15161D] dark:text-white flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-[#B47709] dark:text-[#F5B82E]" />
                  <span>الخط الزمني للمحطات والمكافآت</span>
                </p>
                <span className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B]">متاحة لكلا الطرفين</span>
              </div>

              <MilestoneTimeline
                startDateText={startDateText}
                hasStarted={Boolean(liveRel.startedAtMs && liveRel.startedAtMs > 0)}
                currentLevel={prog.level}
                claimedSet={claimedSet}
                meId={me.id}
                accentHex={theme.accentHex}
                busyClaimLevel={busyClaimLevel}
                onClaim={(m) => void handleClaim(m)}
              />
            </div>
          )}

          {/* Keepsake & Type Switcher (participants only) */}
          {isParticipant && (
            <div className="rounded-3xl bg-white dark:bg-[#16161B] border border-black/[0.08] dark:border-white/[0.08] p-4 space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-black text-[#15161D] dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                  <span>تطوير وتغيير التذكار</span>
                </p>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen((v) => !v)}
                  className="min-h-[44px] px-2 text-xs font-extrabold text-[#0D9488] dark:text-[#2DD4BF] cursor-pointer"
                >
                  {customizeOpen ? 'إغلاق التعديل' : 'تخصيص العلاقة'}
                </button>
              </div>

              {customizeOpen ? (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {RELATION_TYPE_SPECS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDraftType(s.id)}
                        className={`min-h-[44px] py-2 px-1.5 rounded-xl border text-[11px] font-black cursor-pointer transition-all flex flex-col items-center gap-1 ${
                          draftType === s.id
                            ? 'border-[#0D9488]/60 bg-[#E6F7F4] text-[#0F766E] dark:border-white/50 dark:bg-[#23232E] dark:text-white'
                            : 'border-black/[0.07] bg-[#F3F1EC] text-[#5C6070] dark:border-white/[0.06] dark:bg-[#121217] dark:text-[#9A9AA6]'
                        }`}
                      >
                        <SeatRelationBeam relationType={s.id} compact />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {availableKeepsakes.map((item) => {
                      const active = draftKeepsakeId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setDraftKeepsakeId(item.id)}
                          className={`shrink-0 w-24 min-h-[44px] rounded-2xl p-2 flex flex-col items-center gap-1 border cursor-pointer ${
                            active
                              ? 'bg-[#E6F7F4] border-[#0D9488] dark:bg-[#1D1D26] dark:border-[#2DD4BF]'
                              : 'bg-[#F3F1EC] border-black/[0.07] dark:bg-[#121217] dark:border-white/[0.06]'
                          }`}
                        >
                          <KeepsakeArtwork keepsake={item} level={prog.level} size="sm" />
                          <span className="text-[10px] font-bold text-[#15161D] dark:text-white truncate w-full text-center">
                            {item.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <GoldButton
                      size="sm"
                      className="flex-1 min-h-[44px]"
                      disabled={busyAppearance}
                      onClick={() => void handleSaveAppearance()}
                    >
                      {busyAppearance ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                    </GoldButton>
                    {onOpenKeepsakesStore && (
                      <SecondaryButton
                        size="sm"
                        variant="teal"
                        className="min-h-[44px]"
                        onClick={() => {
                          onClose();
                          onOpenKeepsakesStore();
                        }}
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>شراء تذكار</span>
                      </SecondaryButton>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#5C6070] dark:text-[#9A9AA6]">
                  التذكار الحالي: <strong className="text-[#15161D] dark:text-white">{ks.name}</strong> · يتطور مظهر الهالة
                  تلقائياً عند الوصول إلى المستويات 5 و 15 و 30 و 60.
                </p>
              )}
            </div>
          )}

          {/* Privacy & Termination Rules (participants only) */}
          {isParticipant && (
            <div className="rounded-3xl bg-white dark:bg-[#16161B] border border-black/[0.08] dark:border-white/[0.08] p-4 space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center shrink-0">
                    {hiddenByMe ? (
                      <EyeOff className="w-4 h-4 text-[#B47709] dark:text-[#F5B82E]" />
                    ) : (
                      <Eye className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#15161D] dark:text-white">
                      {hiddenByMe ? 'العلاقة مخفية من طرفك' : 'إظهار العلاقة في الملف العام'}
                    </p>
                    <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B]">
                      {hiddenByPartner
                        ? 'الطرف الآخر اختار إخفاء هذه العلاقة عن العموم.'
                        : hiddenByMe
                          ? 'لا يظهر التذكار في ملفك العام للآخرين حالياً.'
                          : 'تظهر العلاقة والتذكار للزوار في ملفكما العام.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyPrivacy}
                  onClick={() => void handleTogglePrivacy()}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-black cursor-pointer shrink-0 ${
                    hiddenByMe
                      ? 'bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#92580A] dark:text-[#F5B82E]'
                  }`}
                >
                  {busyPrivacy ? '...' : hiddenByMe ? 'إظهار' : 'إخفاء'}
                </button>
              </div>

              <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setConfirmEndOpen(true)}
                  className="w-full min-h-[44px] rounded-xl bg-[#E5484D]/12 hover:bg-[#E5484D]/22 border border-[#E5484D]/30 text-[#FF8C90] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HeartOff className="w-4 h-4" />
                  <span>إنهاء العلاقة المشتركة</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheetModal>

      <ConfirmDialogModal
        open={confirmEndOpen}
        onClose={() => setConfirmEndOpen(false)}
        title="تأكيد إنهاء العلاقة"
        message={`هل تريد إنهاء علاقتك مع ${partnerName}؟ سيتم إزالة سجل العلاقة والمستوى المشترك وإشعار الطرف الآخر.`}
        confirmLabel="إنهاء العلاقة"
        cancelLabel="تراجع"
        tone="danger"
        loading={endingRel}
        onConfirm={() => void handleTerminate()}
      />
    </>
  );
};
