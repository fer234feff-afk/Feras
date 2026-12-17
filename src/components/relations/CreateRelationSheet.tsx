import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Heart, Search, ShoppingBag, Sparkles, UserCheck } from 'lucide-react';
import { db } from '../../firebase';
import { sendRelationRequest } from '../../services/firestoreService';
import {
  InventoryItem,
  KEEPSAKE_CATALOG,
  RELATION_TYPE_SPECS,
  RelationType,
  Relationship,
  STARTER_KEEPSAKE_ID,
  UserProfile,
  formatPublicId,
  getKeepsakeById,
  matchesPublicIdQuery,
  relationTypeSpec,
  vipLevelFor,
} from '../../types/app';
import { BottomSheetModal, GoldAvatar, GoldButton, SecondaryButton, VipBadge, useToast } from '../ui/LuxUI';
import { SeatRelationBeam } from '../rooms/SeatRelationBeam';
import { KeepsakeArtwork } from './KeepsakeArtwork';

const CREATE_SHEET_THEMES: Record<RelationType, { ringTint: string; cardBg: string }> = {
  partner: { ringTint: 'rgba(244, 114, 182, 0.32)', cardBg: 'rgba(244, 114, 182, 0.08)' },
  bestie: { ringTint: 'rgba(167, 139, 250, 0.32)', cardBg: 'rgba(167, 139, 250, 0.08)' },
  brother: { ringTint: 'rgba(96, 165, 250, 0.32)', cardBg: 'rgba(96, 165, 250, 0.08)' },
  sister: { ringTint: 'rgba(251, 113, 133, 0.32)', cardBg: 'rgba(251, 113, 133, 0.08)' },
  close_friend: { ringTint: 'rgba(45, 212, 191, 0.32)', cardBg: 'rgba(45, 212, 191, 0.08)' },
  loyal_friend: { ringTint: 'rgba(250, 204, 21, 0.32)', cardBg: 'rgba(250, 204, 21, 0.08)' },
};

const CandidateUserRow = React.memo<{
  user: UserProfile;
  existing?: Relationship;
  onSelect: (user: UserProfile) => void;
}>(({ user, existing, onSelect }) => {
  const lvl = vipLevelFor(user.vipPoints);
  return (
    <button
      type="button"
      disabled={Boolean(existing)}
      onClick={() => onSelect(user)}
      className="w-full min-h-[48px] rounded-xl bg-[#16161B] hover:bg-[#1E1E26] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2 text-right cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <GoldAvatar url={user.avatarUrl} name={user.displayName} size="xs" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-extrabold text-white truncate">{user.displayName}</span>
            {lvl > 0 && <VipBadge level={lvl} size="xs" />}
          </div>
          <span className="text-[10px] text-[#8E8E9B] tabular-nums">ID {formatPublicId(user.publicId)}</span>
        </div>
      </div>
      <span className="text-[11px] font-bold text-[#2DD4BF] shrink-0">
        {existing ? (existing.status === 'active' ? 'مرتبط' : 'معلّق') : <UserCheck className="w-4 h-4" />}
      </span>
    </button>
  );
});

export const CreateRelationSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  me: UserProfile;
  initialTarget?: UserProfile | null;
  existingRelationships: Relationship[];
  friendProfiles?: UserProfile[];
  onOpenKeepsakesStore?: () => void;
  onSent?: () => void;
}> = ({
  open,
  onClose,
  me,
  initialTarget = null,
  existingRelationships,
  friendProfiles = [],
  onOpenKeepsakesStore,
  onSent,
}) => {
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(initialTarget);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const [relationType, setRelationType] = useState<RelationType>('partner');
  const [keepsakeId, setKeepsakeId] = useState<string>(STARTER_KEEPSAKE_ID);
  const [ownedKeepsakes, setOwnedKeepsakes] = useState<InventoryItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    if (!open) return;
    setSelectedUser(initialTarget);
    setRelationType('partner');
    setKeepsakeId(STARTER_KEEPSAKE_ID);
    setSearchTerm('');
  }, [open, initialTarget]);

  // Listen to owned keepsakes in inventory
  useEffect(() => {
    if (!open) return;
    const q = query(
      collection(db, 'userInventory'),
      where('userId', '==', me.id),
      limit(60)
    );
    const unsub = onSnapshot(q, (snap) => {
      setOwnedKeepsakes(
        snap.docs
          .map((d) => ({ ...(d.data() as Omit<InventoryItem, 'id'>), id: d.id }))
          .filter((i) => i.category === 'keepsake')
      );
    });
    return unsub;
  }, [open, me.id]);

  // Load candidate users when sheet opens without an initial target
  useEffect(() => {
    if (!open || initialTarget) return;
    let cancelled = false;
    setSearching(true);
    getDocs(query(collection(db, 'profiles'), where('isBanned', '==', false), limit(40)))
      .then((snap) => {
        if (cancelled) return;
        setSearchResults(
          snap.docs.map((d) => d.data() as UserProfile).filter((u) => u.id !== me.id)
        );
      })
      .catch(() => {
        // non-blocking
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, initialTarget, me.id]);

  const linkedUserMap = useMemo(() => {
    const map = new Map<string, Relationship>();
    existingRelationships.forEach((rel) => {
      const other = rel.requesterId === me.id ? rel.addresseeId : rel.requesterId;
      map.set(other, rel);
    });
    return map;
  }, [existingRelationships, me.id]);

  const candidateUsers = useMemo(() => {
    const merged = new Map<string, UserProfile>();
    friendProfiles.forEach((u) => {
      if (u.id !== me.id) merged.set(u.id, u);
    });
    searchResults.forEach((u) => {
      if (u.id !== me.id) merged.set(u.id, u);
    });
    const list = Array.from(merged.values());
    const term = searchTerm.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (u) => u.displayName.toLowerCase().includes(term) || matchesPublicIdQuery(u.publicId, term)
    );
  }, [friendProfiles, searchResults, searchTerm, me.id]);

  const availableKeepsakes = useMemo(() => {
    const ownedIds = new Set([STARTER_KEEPSAKE_ID, ...ownedKeepsakes.map((k) => k.itemId)]);
    return KEEPSAKE_CATALOG.filter((k) => ownedIds.has(k.id));
  }, [ownedKeepsakes]);

  const activeSpec = relationTypeSpec(relationType);
  const activeTheme = CREATE_SHEET_THEMES[relationType] || CREATE_SHEET_THEMES.partner;

  const handleSubmit = async () => {
    if (!selectedUser) {
      showToast('اختر العضو الذي ترغب في إنشاء علاقة معه أولاً.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await sendRelationRequest({
        me,
        target: selectedUser,
        relationType,
        keepsakeId,
      });
      showToast(`تم إرسال طلب علاقة (${activeSpec.label}) إلى ${selectedUser.displayName}`, 'success');
      onSent?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إرسال طلب العلاقة.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="إنشاء علاقة وتذكار"
      subtitle="العلاقة تبدأ رسمياً بعد موافقة الطرف الآخر"
      footer={
        <div className="grid grid-cols-2 gap-2.5 pb-[env(safe-area-inset-bottom)]">
          <SecondaryButton variant="neutral" className="min-h-[46px]" onClick={onClose}>
            إلغاء
          </SecondaryButton>
          <GoldButton
            className="min-h-[46px]"
            disabled={!selectedUser || submitting || Boolean(selectedUser && linkedUserMap.has(selectedUser.id))}
            onClick={() => void handleSubmit()}
          >
            {submitting ? 'جاري الإرسال...' : 'إرسال طلب العلاقة'}
          </GoldButton>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Step 1: Target User Selection */}
        {selectedUser ? (
          <div className="bg-[#1C1C24] border border-white/[0.1] rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <GoldAvatar
                url={selectedUser.avatarUrl}
                name={selectedUser.displayName}
                size="md"
                frameId={selectedUser.activeFrameId}
              />
              <div className="min-w-0">
                <p className="font-extrabold text-sm text-white truncate">{selectedUser.displayName}</p>
                <p className="text-[11px] text-[#9A9AA6] tabular-nums">ID {formatPublicId(selectedUser.publicId)}</p>
                {linkedUserMap.has(selectedUser.id) && (
                  <p className="text-[11px] font-bold text-[#F5B82E] mt-0.5">
                    {linkedUserMap.get(selectedUser.id)?.status === 'active'
                      ? 'تجمعكما علاقة مفعّلة بالفعل'
                      : 'يوجد طلب قيد الانتظار بينكما'}
                  </p>
                )}
              </div>
            </div>
            {!initialTarget && (
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.06] text-xs font-bold text-[#2DD4BF] cursor-pointer shrink-0"
              >
                تغيير
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <label className="text-xs font-extrabold text-[#9A9AA6] block">1. اختر الشخص</label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث بالاسم أو رقم الـ ID..."
                className="w-full min-h-[46px] bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
              />
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
              {searching && candidateUsers.length === 0 ? (
                <div className="space-y-1.5" aria-hidden="true">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="h-12 rounded-xl fff-skeleton" />
                  ))}
                </div>
              ) : candidateUsers.length === 0 ? (
                <p className="text-xs text-center text-[#8E8E9B] py-4">لا توجد حسابات مطابقة.</p>
              ) : (
                candidateUsers.slice(0, 20).map((u) => (
                  <CandidateUserRow
                    key={u.id}
                    user={u}
                    existing={linkedUserMap.get(u.id)}
                    onSelect={setSelectedUser}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {/* Step 2: Choose Relation Type */}
        <div className="space-y-2">
          <label className="text-xs font-extrabold text-[#9A9AA6] block">2. نوع العلاقة</label>
          <div className="grid grid-cols-3 gap-2">
            {RELATION_TYPE_SPECS.map((spec) => {
              const active = relationType === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => setRelationType(spec.id)}
                  className={`min-h-[44px] rounded-2xl p-2.5 text-center border transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                    active
                      ? 'bg-[#1D1D26] border-white/40 shadow-[0_0_16px_rgba(255,255,255,0.08)]'
                      : 'bg-[#14141A] border-white/[0.06] hover:border-white/20'
                  }`}
                >
                  <SeatRelationBeam relationType={spec.id} compact />
                  <span
                    className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[10px] font-black text-white shadow"
                    style={{ background: spec.pillGradient }}
                  >
                    {spec.label}
                  </span>
                </button>
              );
            })}
          </div>
          <p
            className="text-[11px] text-[#D4D4E0] border rounded-xl px-3 py-2 flex items-center gap-2 transition-colors"
            style={{
              backgroundColor: activeTheme.cardBg,
              borderColor: activeTheme.ringTint,
            }}
          >
            <Heart className="w-3.5 h-3.5 shrink-0" style={{ color: activeSpec.accentHex }} />
            <span>{activeSpec.description}</span>
          </p>
        </div>

        {/* Step 3: Choose Starter or Owned Keepsake */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-extrabold text-[#9A9AA6]">3. التذكار المبدئي</label>
            {onOpenKeepsakesStore && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenKeepsakesStore();
                }}
                className="min-h-[44px] px-1 text-[11px] font-extrabold text-[#2DD4BF] inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>متجر التذكارات</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {availableKeepsakes.map((ks) => {
              const selected = keepsakeId === ks.id;
              return (
                <button
                  key={ks.id}
                  type="button"
                  onClick={() => setKeepsakeId(ks.id)}
                  className={`shrink-0 w-24 min-h-[44px] rounded-2xl p-2 flex flex-col items-center gap-1.5 border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#1D1D26] border-[#2DD4BF] shadow-[0_0_16px_rgba(45,212,191,0.2)]'
                      : 'bg-[#14141A] border-white/[0.06]'
                  }`}
                >
                  <KeepsakeArtwork keepsake={ks} level={1} size="sm" sparkleBackdrop={selected} />
                  <span className="text-[10px] font-bold text-white truncate w-full text-center">
                    {ks.name}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-[#7E7E8A] flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#F5B82E]" />
            <span>
              التذكار المحدد ({getKeepsakeById(keepsakeId).name}) قابل للتغيير والترقية في أي وقت بعد القبول.
            </span>
          </p>
        </div>
      </div>
    </BottomSheetModal>
  );
};
