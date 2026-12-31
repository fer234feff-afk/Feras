import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowDownToLine,
  AtSign,
  Check,
  ChevronLeft,
  Gift,
  Heart,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Shield,
  ShieldOff,
  UserMinus,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import { pairId } from '../../services/firestoreService';
import {
  Relationship,
  RoomMember,
  UserProfile,
  VoiceRoom,
  formatPublicId,
  formatShortRoomId,
  getKeepsakeById,
  relationLevelProgress,
  relationTypeSpec,
  vipColors,
  vipLevelFor,
} from '../../types/app';
import { KeepsakeArtwork } from '../relations/KeepsakeArtwork';
import { GoldAvatar, PublicIdBadge, StaffProfileBanner, VipUsername, useToast } from '../ui/LuxUI';
import { RoomVipTag } from './RoomSeatTile';

interface RoomMemberProfileSheetProps {
  member: RoomMember | null;
  currentUser: UserProfile;
  room: VoiceRoom;
  isModerator: boolean;
  isOwner: boolean;
  canMuteMembers: boolean;
  canKickBan: boolean;
  onClose: () => void;
  onSendGift: (member: RoomMember) => void;
  onMention: (member: RoomMember) => void;
  onOpenConversation: (member: RoomMember) => void;
  onOpenFullProfile: (userId: string) => void;
  onSelectRelation: (rel: Relationship) => void;
  onToggleSelfMic: () => Promise<void> | void;
  onLeaveSeat: () => Promise<void> | void;
  onModerate: (action: 'mute' | 'unmute' | 'remove_from_seat' | 'make_moderator' | 'remove_moderator' | 'kick' | 'ban') => Promise<void> | void;
}

export const RoomMemberProfileSheet: React.FC<RoomMemberProfileSheetProps> = ({
  member,
  currentUser,
  room,
  isModerator,
  isOwner,
  canMuteMembers,
  canKickBan,
  onClose,
  onSendGift,
  onMention,
  onOpenConversation,
  onOpenFullProfile,
  onSelectRelation,
  onToggleSelfMic,
  onLeaveSeat,
  onModerate,
}) => {
  const [targetProfile, setTargetProfile] = useState<UserProfile | null>(null);
  const [publicRels, setPublicRels] = useState<Relationship[]>([]);
  const [loadingRels, setLoadingRels] = useState(false);
  const [showModTools, setShowModTools] = useState(false);
  const [busyModAction, setBusyModAction] = useState<string | null>(null);
  const [confirmBan, setConfirmBan] = useState(false);
  const { showToast } = useToast();

  const runModAction = async (
    action: 'mute' | 'unmute' | 'remove_from_seat' | 'make_moderator' | 'remove_moderator' | 'kick' | 'ban'
  ) => {
    if (busyModAction) return;
    setBusyModAction(action);
    try {
      await onModerate(action);
      setConfirmBan(false);
    } finally {
      setBusyModAction(null);
    }
  };

  useEffect(() => {
    if (!member) {
      setTargetProfile(null);
      setPublicRels([]);
      setShowModTools(false);
      setConfirmBan(false);
      setBusyModAction(null);
      return;
    }

    let isMounted = true;
    setShowModTools(false);
    setConfirmBan(false);
    setLoadingRels(true);

    // 1. Fetch user profile for publicId, frames, bio, points
    getDoc(doc(db, 'profiles', member.userId))
      .then((snap) => {
        if (!isMounted) return;
        if (snap.exists()) {
          setTargetProfile({ ...(snap.data() as UserProfile), id: snap.id });
        }
      })
      .catch(() => {});

    // 2. Fetch public relations & direct mutual relation
    const fetchRelations = async () => {
      try {
        const promises: [Promise<any>, Promise<any>] = [
          getDocs(
            query(
              collection(db, 'relationships'),
              where('users', 'array-contains', member.userId),
              where('isPublic', '==', true),
              orderBy('interactionPoints', 'desc'),
              limit(15)
            )
          ),
          currentUser.id !== member.userId
            ? getDoc(doc(db, 'relationships', pairId(currentUser.id, member.userId)))
            : Promise.resolve(null),
        ];

        const [pubSnap, directSnap] = await Promise.all(promises);
        if (!isMounted) return;

        const relMap = new Map<string, Relationship>();

        if (directSnap && directSnap.exists()) {
          const direct = { ...(directSnap.data() as Relationship), id: directSnap.id };
          if (direct.status === 'active') {
            relMap.set(direct.id, direct);
          }
        }

        pubSnap.docs.forEach((d: any) => {
          const r = { ...(d.data() as Relationship), id: d.id };
          if (r.users && r.users.includes(member.userId) && r.status === 'active') {
            relMap.set(r.id, r);
          }
        });

        const sorted = Array.from(relMap.values()).sort(
          (a, b) => (b.interactionPoints || 0) - (a.interactionPoints || 0)
        );
        setPublicRels(sorted);
      } catch {
        // Non-blocking fallback
      } finally {
        if (isMounted) setLoadingRels(false);
      }
    };

    void fetchRelations();

    return () => {
      isMounted = false;
    };
  }, [member?.userId, currentUser.id]);

  if (!member) return null;

  const isSelf = member.userId === currentUser.id;
  const effectiveVipLevel = targetProfile ? vipLevelFor(targetProfile.vipPoints) : member.vipLevel;
  const displayPublicId = targetProfile?.publicId
    ? formatPublicId(targetProfile.publicId)
    : formatShortRoomId(member.userId);

  const handleCopyId = () => {
    try {
      void navigator.clipboard.writeText(displayPublicId);
      showToast(`تم نسخ المعرّف: ${displayPublicId}`, 'success');
    } catch {
      showToast(`المعرّف: ${displayPublicId}`, 'gold');
    }
  };

  const roleTitle =
    member.role === 'host'
      ? 'مضيف الغرفة'
      : member.role === 'moderator'
        ? 'مشرف'
        : member.seatNumber !== null
          ? `متحدث · مقعد ${member.seatNumber + 1}`
          : 'مستمع';

  const [vipAccentA, vipAccentB] =
    effectiveVipLevel > 0 ? vipColors(effectiveVipLevel) : ['#2DD4BF', '#D4AF37'];
  const isCompactRelGrid = publicRels.length > 0 && publicRels.length <= 2;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
      {/* Blurred Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/68 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
      />

      {/* Main Bottom Sheet / Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`الملف الشخصي: ${member.displayName}`}
        className="relative w-full sm:max-w-md bg-[#111018]/98 backdrop-blur-2xl border-t sm:border border-white/[0.11] rounded-t-[30px] sm:rounded-3xl shadow-[0_-16px_48px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.1)] text-white z-10 overflow-hidden flex flex-col max-h-[88vh] sm:max-h-[90vh] animate-in slide-in-from-bottom-8 sm:zoom-in-95 duration-200 motion-reduce:animate-none"
      >
        {/* Subtle Ambient VIP-Tinted Hero Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-90"
          style={{
            background: `radial-gradient(ellipse 75% 85% at 50% -8%, ${vipAccentA}2E 0%, ${vipAccentB}14 42%, transparent 78%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-75"
          style={{
            background: `linear-gradient(90deg, transparent 10%, ${vipAccentA}80 50%, transparent 90%)`,
          }}
        />

        {/* Mobile Grab Handle */}
        <div className="relative z-10 sm:hidden flex justify-center pt-2.5 pb-0.5">
          <span className="w-10 h-1 rounded-full bg-white/22" />
        </div>

        {/* Top Header Bar with Close Button */}
        <div className="relative z-10 pt-2 sm:pt-3 pb-1 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.08] text-white/80 hover:text-white flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Quick full profile arrow */}
          <button
            type="button"
            onClick={() => onOpenFullProfile(member.userId)}
            className="h-8 flex items-center gap-1 text-xs font-bold text-white/75 hover:text-[#2DD4BF] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] transition-colors cursor-pointer px-3 rounded-full active:scale-95"
          >
            <span>الملف الكامل</span>
            <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="relative z-10 overflow-y-auto px-5 pt-1 pb-5 space-y-4 no-scrollbar">
          {/* Hero Profile Identity Section */}
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full blur-xl opacity-35"
                style={{
                  background: `radial-gradient(circle, ${vipAccentA} 0%, transparent 72%)`,
                }}
              />
              <div className="relative">
                <GoldAvatar
                  url={member.avatarUrl}
                  name={member.displayName}
                  size="lg"
                  vipLevel={effectiveVipLevel}
                  isSpeaking={member.isSpeaking}
                />
                {member.seatNumber !== null && (
                  <span
                    className={`absolute -bottom-0.5 left-1/2 -translate-x-1/2 h-[18px] px-2 rounded-full border text-[9.5px] font-black inline-flex items-center gap-1 whitespace-nowrap shadow-[0_3px_10px_rgba(0,0,0,0.55)] ${
                      member.isSpeaking
                        ? 'bg-[#10B981] border-[#6EE7B7]/80 text-[#052E16]'
                        : member.isMuted
                          ? 'bg-[#181722] border-white/20 text-white/80'
                          : 'bg-[#0F2A28] border-[#2DD4BF]/55 text-[#5EEAD4]'
                    }`}
                  >
                    {member.isMuted ? (
                      <MicOff className="w-2.5 h-2.5 shrink-0" />
                    ) : (
                      <Mic className="w-2.5 h-2.5 shrink-0" />
                    )}
                    <span className="tabular-nums">مقعد {member.seatNumber + 1}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Display Name + Crisp Verified Checkmark */}
            <div className="flex items-center justify-center gap-1.5 mt-3.5 max-w-full">
              <span
                aria-label="حساب موثق"
                title="حساب موثق"
                className="w-[18px] h-[18px] rounded-full bg-[#38BDF8] shadow-[0_0_10px_rgba(56,189,248,0.45)] flex items-center justify-center shrink-0"
              >
                <Check className="w-3 h-3 text-white stroke-[3]" />
              </span>
              <VipUsername
                name={member.displayName}
                vipLevel={effectiveVipLevel}
                className="text-lg sm:text-xl font-black text-white leading-tight"
              />
            </div>

            {/* Clean PublicIdBadge centered directly below name */}
            <div className="mt-2 flex items-center justify-center">
              <PublicIdBadge
                publicId={displayPublicId}
                styleId={targetProfile?.publicIdStyle}
                size="sm"
                showCopy
                onClick={handleCopyId}
              />
            </div>

            {/* Unified Badges Row (Level, Hexagon VIP, Role) */}
            <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
              {/* Level Badge */}
              <span
                style={
                  effectiveVipLevel > 0
                    ? {
                        background: `linear-gradient(135deg, ${vipAccentA}24, ${vipAccentB}1E)`,
                        borderColor: `${vipAccentA}55`,
                        color: vipAccentA,
                      }
                    : undefined
                }
                className={`h-[24px] px-2.5 rounded-full border text-[10.5px] font-black inline-flex items-center tabular-nums ${
                  effectiveVipLevel > 0
                    ? ''
                    : 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/30'
                }`}
              >
                مستوى {effectiveVipLevel || 1}
              </span>

              {/* Crisp Hexagon VIP Tag matching mic seats */}
              {effectiveVipLevel > 0 && <RoomVipTag level={effectiveVipLevel} size="md" />}

              {/* Room Role Badge */}
              <span
                className={`h-[24px] px-2.5 rounded-full text-[10.5px] font-black border inline-flex items-center ${
                  member.role === 'host'
                    ? 'bg-[#F59E0B]/16 text-[#FCD34D] border-[#F59E0B]/38'
                    : member.role === 'moderator'
                      ? 'bg-[#0F766E]/32 text-[#5EEAD4] border-[#2DD4BF]/38'
                      : 'bg-white/[0.07] text-white/85 border-white/12'
                }`}
              >
                {roleTitle}
              </span>
            </div>

            {/* Official Admin-Granted Staff Banner */}
            {targetProfile?.staffBadgeId && targetProfile.staffBadgeId !== 'none' && (
              <div className="w-full mt-2.5 flex justify-center">
                <StaffProfileBanner
                  badgeId={targetProfile.staffBadgeId}
                  customTitle={targetProfile.staffBadgeTitle}
                  variant="compact"
                />
              </div>
            )}

            {/* Bio if available */}
            {targetProfile?.bio && (
              <p className="text-xs text-[#A6A6B2] mt-2.5 max-w-xs line-clamp-2 text-center leading-relaxed">
                {targetProfile.bio}
              </p>
            )}
          </div>

          {/* Subtle Section Divider */}
          <div className="h-px bg-gradient-to-l from-transparent via-white/[0.1] to-transparent" />

          {/* Relationships & Keepsakes Section */}
          <div>
            <div className="flex items-center justify-between px-0.5 mb-2.5">
              <span className="text-xs font-extrabold text-[#F6E3A1] flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-md bg-[#D4AF37]/16 border border-[#D4AF37]/30 flex items-center justify-center">
                  <Heart className="w-3 h-3 text-[#F5B82E] fill-[#F5B82E]" />
                </span>
                <span>العلاقات والتذكارات</span>
              </span>
              <span className="text-[10.5px] font-bold text-white/55 bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 rounded-full tabular-nums">
                {publicRels.length} معلنة
              </span>
            </div>

            {loadingRels ? (
              <div className="grid grid-cols-2 gap-2.5">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-[132px] rounded-2xl bg-white/[0.03] border border-white/[0.06] animate-pulse"
                  />
                ))}
              </div>
            ) : publicRels.length > 0 ? (
              <div
                className={
                  isCompactRelGrid
                    ? publicRels.length === 1
                      ? 'grid grid-cols-1 gap-2.5'
                      : 'grid grid-cols-2 gap-2.5'
                    : 'flex gap-2.5 overflow-x-auto pb-1 px-0.5 no-scrollbar'
                }
              >
                {publicRels.map((rel) => {
                  const spec = relationTypeSpec(rel.relationType);
                  const prog = relationLevelProgress(rel.interactionPoints || 0);
                  const isReq = rel.requesterId === member.userId;
                  const partnerName = isReq ? rel.addresseeName : rel.requesterName;
                  const partnerAvatar = isReq ? rel.addresseeAvatar : rel.requesterAvatar;

                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => onSelectRelation(rel)}
                      style={{
                        borderColor: `${spec.accentHex}33`,
                        background: `linear-gradient(165deg, ${spec.accentHex}14 0%, rgba(255,255,255,0.03) 56%, rgba(12,11,18,0.85) 100%)`,
                      }}
                      className={`${
                        isCompactRelGrid ? 'w-full' : 'w-[126px] min-w-[126px]'
                      } min-h-[134px] rounded-2xl border p-2.5 flex flex-col items-center justify-between gap-1.5 transition-all hover:brightness-115 active:scale-[0.97] cursor-pointer group text-center relative overflow-hidden`}
                      title={`علاقة ${spec.label} · اضغط لعرض التفاصيل`}
                    >
                      {/* Soft colored radial halo behind keepsake */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full blur-2xl opacity-22 group-hover:opacity-35 transition-opacity"
                        style={{ backgroundColor: spec.accentHex }}
                      />

                      {/* Top row: Level pill + relation type label */}
                      <div className="relative z-10 w-full flex items-center justify-between gap-1">
                        <span
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-black text-white shadow-sm tabular-nums shrink-0"
                          style={{ background: spec.pillGradient }}
                        >
                          Lv.{prog.level}
                        </span>
                        <span
                          className="text-[10px] font-extrabold truncate"
                          style={{ color: spec.accentHex }}
                        >
                          {spec.label}
                        </span>
                      </div>

                      {/* Center Keepsake Artwork */}
                      <div className="relative z-10 flex-1 flex items-center justify-center py-0.5">
                        <KeepsakeArtwork
                          keepsake={getKeepsakeById(rel.keepsakeId)}
                          level={prog.level}
                          size="xs"
                          sparkleBackdrop={false}
                        />
                      </div>

                      {/* Partner mini-avatar & name + subtle level progress bar */}
                      <div className="relative z-10 w-full space-y-1.5">
                        <div className="flex items-center gap-1.5 w-full min-w-0 justify-center">
                          <div
                            className="w-5 h-5 rounded-full overflow-hidden border shrink-0 bg-[#252432]"
                            style={{ borderColor: `${spec.accentHex}70` }}
                          >
                            {partnerAvatar ? (
                              <img
                                src={partnerAvatar}
                                alt={partnerName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[9px] font-bold text-white flex items-center justify-center h-full">
                                {partnerName.charAt(0)}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-bold text-white/92 truncate max-w-[90px]">
                            {partnerName}
                          </span>
                        </div>

                        <div className="w-full h-[3px] rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${prog.progressPct}%`,
                              background: spec.pillGradient,
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-5 px-4 rounded-2xl bg-white/[0.025] border border-white/[0.06] text-center text-xs text-white/45 flex flex-col items-center justify-center gap-1.5">
                <Heart className="w-4 h-4 text-white/30" />
                <span>لا توجد علاقات معلنة بعد</span>
              </div>
            )}
          </div>

          {/* Fast 1-Tap Moderation Strip for Hosts & Moderators */}
          {isModerator && !isSelf && member.role !== 'host' && (canMuteMembers || canKickBan) && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-black text-[#F5B82E] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  إشراف سريع
                </span>
                {isOwner && (
                  <button
                    type="button"
                    disabled={Boolean(busyModAction)}
                    onClick={() =>
                      void runModAction(member.role === 'moderator' ? 'remove_moderator' : 'make_moderator')
                    }
                    className="text-[11px] font-extrabold text-[#2DD4BF] hover:underline flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                  >
                    {member.role === 'moderator' ? (
                      <>
                        <ShieldOff className="w-3 h-3" />
                        <span>إزالة مشرف</span>
                      </>
                    ) : (
                      <>
                        <Shield className="w-3 h-3" />
                        <span>تعيين مشرف</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {canMuteMembers && (
                  <button
                    type="button"
                    disabled={Boolean(busyModAction)}
                    onClick={() => void runModAction(member.mutedByModerator ? 'unmute' : 'mute')}
                    className={`h-10 px-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${
                      member.mutedByModerator
                        ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#5EEAD4]'
                        : 'bg-[#F5B82E]/12 border-[#F5B82E]/35 text-[#FDE68A]'
                    }`}
                  >
                    {member.mutedByModerator ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5" />
                    )}
                    <span>{member.mutedByModerator ? 'فك الكتم' : 'كتم'}</span>
                  </button>
                )}

                {canMuteMembers && member.seatNumber !== null && (
                  <button
                    type="button"
                    disabled={Boolean(busyModAction)}
                    onClick={() => void runModAction('remove_from_seat')}
                    className="h-10 px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5 text-[#F5B82E]" />
                    <span>إنزال</span>
                  </button>
                )}

                {canKickBan && (
                  <>
                    <button
                      type="button"
                      disabled={Boolean(busyModAction)}
                      onClick={() => void runModAction('kick')}
                      className="h-10 px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-extrabold text-rose-300 flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>طرد</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyModAction)}
                      onClick={() => {
                        if (confirmBan) {
                          void runModAction('ban');
                        } else {
                          setConfirmBan(true);
                        }
                      }}
                      className={`h-10 px-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${
                        confirmBan
                          ? 'bg-rose-600 border-rose-400 text-white'
                          : 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-500/45 text-rose-200'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{confirmBan ? 'تأكيد الحظر' : 'حظر'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Extra Owner Mod Tools Toggle (if opened via Shield icon) */}
          {showModTools && isModerator && !isSelf && member.role !== 'host' && isOwner && (
            <div className="pt-2 border-t border-white/[0.06] flex justify-end">
              <button
                type="button"
                disabled={Boolean(busyModAction)}
                onClick={() =>
                  void runModAction(member.role === 'moderator' ? 'remove_moderator' : 'make_moderator')
                }
                className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-[#2DD4BF] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {member.role === 'moderator' ? (
                  <ShieldOff className="w-3.5 h-3.5" />
                ) : (
                  <Shield className="w-3.5 h-3.5" />
                )}
                <span>{member.role === 'moderator' ? 'إزالة صلاحية الإشراف' : 'ترقية إلى مشرف'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Actions Bar */}
        <div className="relative z-10 px-4 pt-3 border-t border-white/[0.08] bg-[#0D0C13]/94 backdrop-blur-xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {isSelf ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleSelfMic}
                className={`flex-1 h-12 rounded-2xl border font-black text-sm flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer ${
                  member.isMuted
                    ? 'bg-[#35D39A]/16 hover:bg-[#35D39A]/24 border-[#35D39A]/40 text-[#6EE7B7] shadow-[0_4px_16px_rgba(53,211,154,0.16)]'
                    : 'bg-[#2DD4BF]/14 hover:bg-[#2DD4BF]/22 border-[#2DD4BF]/38 text-[#5EEAD4]'
                }`}
              >
                {member.isMuted ? <Mic className="w-[18px] h-[18px]" /> : <MicOff className="w-[18px] h-[18px]" />}
                <span>{member.isMuted ? 'فتح المايك' : 'كتم المايك'}</span>
              </button>

              {member.seatNumber !== null && (
                <button
                  type="button"
                  onClick={onLeaveSeat}
                  className="flex-1 h-12 rounded-2xl bg-white/[0.055] hover:bg-white/[0.11] border border-white/[0.1] text-white/88 font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                >
                  <ArrowDownToLine className="w-[18px] h-[18px] text-white/65" />
                  <span>النزول من المقعد</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {/* Prominent Gold Gift Button */}
              <button
                type="button"
                onClick={() => onSendGift(member)}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5B82E] to-[#E5A91E] text-[#15141B] font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(212,175,55,0.32)] hover:brightness-105 active:scale-95 transition-all cursor-pointer"
              >
                <Gift className="w-[18px] h-[18px] text-[#15141B]" />
                <span>هدية</span>
              </button>

              {/* Private Message Button */}
              <button
                type="button"
                onClick={() => onOpenConversation(member)}
                className="w-12 h-12 rounded-2xl bg-white/[0.065] hover:bg-white/[0.12] border border-white/[0.1] text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
                title="مراسلة"
                aria-label="مراسلة"
              >
                <MessageCircle className="w-[18px] h-[18px] text-white/90" />
              </button>

              {/* Mention in Chat Button */}
              <button
                type="button"
                onClick={() => onMention(member)}
                className="w-12 h-12 rounded-2xl bg-white/[0.065] hover:bg-white/[0.12] border border-white/[0.1] text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
                title="منشن في الدردشة"
                aria-label="منشن في الدردشة"
              >
                <AtSign className="w-[18px] h-[18px] text-[#F6E3A1]" />
              </button>

              {/* Moderator Tools Trigger Button */}
              {isModerator && member.role !== 'host' && (
                <button
                  type="button"
                  onClick={() => setShowModTools((prev) => !prev)}
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 ${
                    showModTools
                      ? 'bg-[#2DD4BF]/20 border-[#2DD4BF] text-[#2DD4BF]'
                      : 'bg-white/[0.065] hover:bg-white/[0.12] border-white/[0.1] text-[#2DD4BF]'
                  }`}
                  title="أدوات الإشراف"
                  aria-label="أدوات الإشراف"
                >
                  <Shield className="w-[18px] h-[18px]" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
