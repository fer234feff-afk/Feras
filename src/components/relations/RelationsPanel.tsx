import React, { useEffect, useMemo, useState } from 'react';
import { Check, EyeOff, Heart, Plus, ShoppingBag, Sparkles, Star, X } from 'lucide-react';
import { acceptRelationRequest, terminateRelation } from '../../services/firestoreService';
import {
  Relationship,
  UserProfile,
  getKeepsakeById,
  relationDaysCount,
  relationLevelProgress,
  relationTypeSpec,
} from '../../types/app';
import { GoldAvatar, GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';
import { SeatRelationBeam } from '../rooms/SeatRelationBeam';
import { KeepsakeArtwork } from './KeepsakeArtwork';

interface PanelLevelTheme {
  minLevel: number;
  ringGradient: string;
  animatedFrame: boolean;
  glowIntensity: string;
}

const PANEL_LEVEL_THEMES: PanelLevelTheme[] = [
  {
    minLevel: 60,
    ringGradient: 'conic-gradient(from 0deg, #FDE047, #F472B6, #C084FC, #2DD4BF, #FDE047)',
    animatedFrame: true,
    glowIntensity: '26',
  },
  {
    minLevel: 30,
    ringGradient: 'conic-gradient(from 0deg, #C084FC, #F5B82E, #EC4899, #C084FC)',
    animatedFrame: true,
    glowIntensity: '20',
  },
  {
    minLevel: 15,
    ringGradient: 'conic-gradient(from 0deg, #F5B82E, #FDE68A, #2DD4BF, #F5B82E)',
    animatedFrame: true,
    glowIntensity: '1A',
  },
  {
    minLevel: 5,
    ringGradient: 'linear-gradient(135deg, #2DD4BF, #5EEAD4)',
    animatedFrame: false,
    glowIntensity: '14',
  },
  {
    minLevel: 1,
    ringGradient: 'linear-gradient(135deg, #52525E, #7C7C8A)',
    animatedFrame: false,
    glowIntensity: '10',
  },
];

function resolvePanelTheme(level: number): PanelLevelTheme {
  return PANEL_LEVEL_THEMES.find((t) => level >= t.minLevel) || PANEL_LEVEL_THEMES[4];
}

const RelationGridCard = React.memo<{
  rel: Relationship;
  partnerName: string;
  partnerAvatar: string;
  partnerFrameId?: string;
  onSelect: (rel: Relationship) => void;
}>(({ rel, partnerName, partnerAvatar, partnerFrameId, onSelect }) => {
  const spec = relationTypeSpec(rel.relationType);
  const ks = getKeepsakeById(rel.keepsakeId);
  const prog = relationLevelProgress(rel.interactionPoints);
  const levelTheme = resolvePanelTheme(prog.level);
  const isHidden = (rel.hiddenBy || []).length > 0;
  const days = relationDaysCount(rel.startedAtMs);

  return (
    <button
      type="button"
      onClick={() => onSelect(rel)}
      className="group relative overflow-hidden rounded-2xl bg-[#13141B] border border-white/[0.08] hover:border-white/30 pt-3 pb-2.5 px-2 flex flex-col items-center text-center transition-all active:scale-[0.97] cursor-pointer min-h-[44px]"
      style={{
        boxShadow: `inset 0 0 24px ${spec.accentHex}${levelTheme.glowIntensity}`,
      }}
    >
      {/* Starlight speckle */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 22% 30%, rgba(255,255,255,0.45) 0.7px, transparent 1px), radial-gradient(circle at 78% 24%, rgba(255,255,255,0.4) 0.8px, transparent 1px), radial-gradient(circle at 65% 58%, rgba(255,255,255,0.3) 0.7px, transparent 1px)',
          backgroundSize: '100% 100%',
        }}
      />

      {isHidden && (
        <span className="absolute top-2 left-2 z-20 text-[#9A9AA6]" title="علاقة مخفية عن العموم">
          <EyeOff className="w-3.5 h-3.5" />
        </span>
      )}

      {/* Top Level + Grade Pill */}
      <div className="relative z-10 flex items-center gap-1">
        <span
          className="px-2 py-0.5 rounded-full text-[10px] font-black text-white shadow-sm whitespace-nowrap tabular-nums"
          style={{ background: spec.pillGradient }}
        >
          L{prog.level}
        </span>
        <span className="px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[9px] font-black text-[#F5DE9A]">
          {ks.grade}
        </span>
      </div>

      {/* Glowing Keepsake Illustration */}
      <div className="relative z-10 mt-1.5 mb-1">
        <KeepsakeArtwork keepsake={ks} level={prog.level} size="sm" />
      </div>

      {/* Partner Avatar with animated theme frame on high levels */}
      <div className="relative z-10 -mt-1 p-0.5 rounded-full">
        {levelTheme.animatedFrame && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full p-[1.5px] animate-[vipOrbitSpin_12s_linear_infinite] motion-reduce:animate-none"
            style={{
              background: levelTheme.ringGradient,
              WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />
        )}
        <GoldAvatar url={partnerAvatar} name={partnerName} size="sm" frameId={partnerFrameId} />
      </div>

      {/* Partner Name & Bottom Relation Emblem */}
      <div className="relative z-10 w-full min-w-0 mt-1.5 flex flex-col items-center gap-0.5">
        <p className="font-extrabold text-[11px] sm:text-xs text-white truncate px-0.5 w-full">
          {partnerName}
        </p>
        <SeatRelationBeam relationType={rel.relationType} compact />
        <p className="text-[11px] font-black truncate" style={{ color: spec.accentHex }}>
          {spec.label}
        </p>
        <p className="text-[9px] text-[#7E7E8C] tabular-nums">{days} يوم</p>
      </div>
    </button>
  );
});

const ActivationCelebrationOverlay = React.memo<{
  partnerName: string;
  label: string;
  accentHex: string;
  onDismiss: () => void;
}>(({ partnerName, label, accentHex, onDismiss }) => {
  const particles = useMemo(
    () =>
      Array.from({ length: 16 }).map((_, i) => ({
        id: i,
        leftPct: 8 + ((i * 47) % 84),
        delayMs: (i % 5) * 140,
        durationMs: 2000 + (i % 4) * 260,
        isStar: i % 2 === 1,
      })),
    []
  );

  return (
    <div
      role="dialog"
      aria-label="تهنئة تفعيل العلاقة"
      onClick={onDismiss}
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm cursor-pointer animate-[fffTabEnter_220ms_ease-out_both] motion-reduce:animate-none"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden" aria-hidden="true">
        {particles.map((p) => (
          <span
            key={p.id}
            className="absolute bottom-4 inline-flex"
            style={{
              left: `${p.leftPct}%`,
              animation: `floatUpFade ${p.durationMs}ms ease-out ${p.delayMs}ms both`,
            }}
          >
            {p.isStar ? (
              <Star className="w-5 h-5 fill-current text-[#FDE68A]" />
            ) : (
              <Heart className="w-5 h-5 fill-current" style={{ color: accentHex }} />
            )}
          </span>
        ))}
      </div>

      <div
        className="relative max-w-xs w-full rounded-3xl bg-[#12131B]/95 border border-white/20 p-6 text-center space-y-2"
        style={{ boxShadow: `0 0 42px ${accentHex}55, 0 20px 60px rgba(0,0,0,0.75)` }}
      >
        <div
          className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border border-white/20"
          style={{ background: `${accentHex}28` }}
        >
          <Heart className="w-7 h-7 fill-current" style={{ color: accentHex }} />
        </div>
        <p className="text-lg font-black text-white">بدأت علاقتكما!</p>
        <p className="text-sm font-bold text-[#D4D4E0]">
          {label} مع <span className="text-white font-black">{partnerName}</span>
        </p>
        <p className="text-[11px] text-[#8E8E9B] pt-1">اضغط في أي مكان للإغلاق</p>
      </div>
    </div>
  );
});

export const RelationsPanel: React.FC<{
  profile: UserProfile;
  relationships: Relationship[];
  userProfiles: Record<string, UserProfile>;
  onOpenNewRelation: () => void;
  onOpenKeepsakesStore: () => void;
  onSelectRelation: (rel: Relationship) => void;
}> = ({
  profile,
  relationships,
  userProfiles,
  onOpenNewRelation,
  onOpenKeepsakesStore,
  onSelectRelation,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<{
    partnerName: string;
    label: string;
    accentHex: string;
  } | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!celebration) return;
    const t = window.setTimeout(() => setCelebration(null), 3000);
    return () => window.clearTimeout(t);
  }, [celebration]);

  const activeRelations = useMemo(
    () =>
      relationships
        .filter((r) => r.status === 'active')
        .sort((a, b) => (b.interactionPoints || 0) - (a.interactionPoints || 0)),
    [relationships]
  );

  const incomingRequests = useMemo(
    () => relationships.filter((r) => r.status === 'pending' && r.addresseeId === profile.id),
    [relationships, profile.id]
  );

  const outgoingRequests = useMemo(
    () => relationships.filter((r) => r.status === 'pending' && r.requesterId === profile.id),
    [relationships, profile.id]
  );

  const resolvePartner = (rel: Relationship) => {
    const isReq = rel.requesterId === profile.id;
    const partnerId = isReq ? rel.addresseeId : rel.requesterId;
    const p = userProfiles[partnerId];
    return {
      id: partnerId,
      name: p?.displayName || (isReq ? rel.addresseeName : rel.requesterName),
      avatar: p?.avatarUrl ?? (isReq ? rel.addresseeAvatar : rel.requesterAvatar),
      frameId: p?.activeFrameId,
    };
  };

  return (
    <div className="space-y-4 pb-[env(safe-area-inset-bottom)]">
      {celebration && (
        <ActivationCelebrationOverlay
          partnerName={celebration.partnerName}
          label={celebration.label}
          accentHex={celebration.accentHex}
          onDismiss={() => setCelebration(null)}
        />
      )}

      {/* Top Quick Controls */}
      <div className="flex items-center gap-2">
        <GoldButton size="sm" className="flex-1 min-h-[44px]" onClick={onOpenNewRelation}>
          <Plus className="w-4 h-4" />
          <span>إنشاء علاقة جديدة</span>
        </GoldButton>
        <SecondaryButton
          size="sm"
          variant="teal"
          className="min-h-[44px]"
          onClick={onOpenKeepsakesStore}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>متجر التذكارات</span>
        </SecondaryButton>
      </div>

      {/* Pending Incoming Relation Requests */}
      {incomingRequests.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-[#F472B6] px-1">
            طلبات علاقات واردة ({incomingRequests.length})
          </p>
          <div className="space-y-2">
            {incomingRequests.map((rel) => {
              const partner = resolvePartner(rel);
              const spec = relationTypeSpec(rel.relationType);
              const ks = getKeepsakeById(rel.keepsakeId);
              const busy = busyId === rel.id;
              return (
                <div
                  key={rel.id}
                  className="rounded-2xl bg-white dark:bg-[#16161C] border border-[#EC4899]/35 p-3 flex items-center justify-between gap-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <KeepsakeArtwork keepsake={ks} level={1} size="sm" sparkleBackdrop={false} />
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-[#15161D] dark:text-white truncate">{partner.name}</p>
                      <span
                        className="inline-flex mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-black text-white"
                        style={{ background: spec.pillGradient }}
                      >
                        طلب {spec.label}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusyId(rel.id);
                        try {
                          await acceptRelationRequest(rel, profile);
                          setCelebration({
                            partnerName: partner.name,
                            label: spec.label,
                            accentHex: spec.accentHex,
                          });
                          if (
                            typeof window !== 'undefined' &&
                            !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
                            typeof navigator !== 'undefined' &&
                            navigator.vibrate
                          ) {
                            try {
                              navigator.vibrate([30, 40, 30]);
                            } catch {
                              // ignore
                            }
                          }
                          showToast(`تم تفعيل علاقتك مع ${partner.name}!`, 'success');
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'تعذر قبول الطلب.',
                            'error'
                          );
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl lux-teal-gradient text-black text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>موافقة</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusyId(rel.id);
                        try {
                          await terminateRelation(rel, profile);
                          showToast('تم رفض طلب العلاقة.', 'gold');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      aria-label="رفض الطلب"
                      className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#E5484D]/15 text-[#FF8C90] text-xs font-bold flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Relations 3-Column Grid */}
      {activeRelations.length === 0 ? (
        <div className="py-14 text-center space-y-3 bg-[#141419] border border-white/[0.06] rounded-3xl px-4">
          <div className="w-16 h-16 rounded-2xl bg-[#EC4899]/10 border border-[#EC4899]/25 mx-auto flex items-center justify-center">
            <Heart className="w-8 h-8 text-[#FF5C9E]" />
          </div>
          <p className="text-sm font-extrabold text-white">لا توجد علاقات مفعّلة بعد</p>
          <p className="text-xs text-[#8E8E9B] max-w-xs mx-auto leading-relaxed">
            أرسل طلب علاقة لأحد أصدقائك لاختيار تذكار خاص بكما وبناء المستوى والمكافآت المشتركة.
          </p>
          <GoldButton size="sm" className="min-h-[44px]" onClick={onOpenNewRelation}>
            <Sparkles className="w-4 h-4" />
            <span>ابدأ أول علاقة</span>
          </GoldButton>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {activeRelations.map((rel) => {
            const partner = resolvePartner(rel);
            return (
              <RelationGridCard
                key={rel.id}
                rel={rel}
                partnerName={partner.name}
                partnerAvatar={partner.avatar}
                partnerFrameId={partner.frameId}
                onSelect={onSelectRelation}
              />
            );
          })}
        </div>
      )}

      {/* Outgoing Pending Relation Requests */}
      {outgoingRequests.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-xs font-extrabold text-[#9A9AA6] px-1">
            طلبات أرسلتها ({outgoingRequests.length})
          </p>
          <div className="bg-[#16161B] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.05]">
            {outgoingRequests.map((rel) => {
              const partner = resolvePartner(rel);
              const spec = relationTypeSpec(rel.relationType);
              return (
                <div key={rel.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GoldAvatar url={partner.avatar} name={partner.name} size="xs" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">{partner.name}</p>
                      <p className="text-[10px] font-bold" style={{ color: spec.accentHex }}>
                        طلب {spec.label} · بانتظار الموافقة
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === rel.id}
                    onClick={async () => {
                      setBusyId(rel.id);
                      try {
                        await terminateRelation(rel, profile);
                        showToast('تم إلغاء الطلب.', 'gold');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-white/[0.06] hover:bg-[#E5484D]/20 text-[#9A9AA6] hover:text-[#FF8C90] text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    إلغاء
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
