import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowDownToLine,
  AtSign,
  CheckCircle2,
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
import { GoldAvatar, PublicIdBadge, VipBadge, VipUsername, useToast } from '../ui/LuxUI';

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

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
      {/* Blurred Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
      />

      {/* Main Bottom Sheet / Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`الملف الشخصي: ${member.displayName}`}
        className="relative w-full sm:max-w-md bg-[#13121A]/95 backdrop-blur-xl border-t sm:border border-white/10 rounded-t-[32px] sm:rounded-3xl shadow-[0_-12px_40px_rgba(0,0,0,0.7)] text-white z-10 overflow-hidden flex flex-col max-h-[85vh] sm:max-h-[90vh] animate-in slide-in-from-bottom-8 sm:zoom-in-95 duration-200 motion-reduce:animate-none"
      >
        {/* Top Header Bar with Close Button */}
        <div className="relative pt-3 pb-1 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Quick full profile arrow */}
          <button
            type="button"
            onClick={() => onOpenFullProfile(member.userId)}
            className="flex items-center gap-1 text-xs font-semibold text-white/60 hover:text-[#2DD4BF] transition-colors cursor-pointer px-2 py-1 rounded-full hover:bg-white/[0.06]"
          >
            <span>الملف الكامل</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 pt-1 pb-4 space-y-4 no-scrollbar">
          {/* Avatar Section */}
          <div className="flex flex-col items-center text-center">
            <GoldAvatar
              url={member.avatarUrl}
              name={member.displayName}
              size="lg"
              vipLevel={effectiveVipLevel}
              isSpeaking={member.isSpeaking}
            />

            {/* Display Name with Verified Badge + Styled PublicIdBadge */}
            <div className="flex items-center justify-center gap-2 flex-wrap mt-2.5">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#38BDF8] fill-[#38BDF8] shrink-0" />
                <VipUsername
                  name={member.displayName}
                  vipLevel={effectiveVipLevel}
                  className="text-lg sm:text-xl font-extrabold text-white"
                />
              </div>
              <PublicIdBadge
                publicId={displayPublicId}
                styleId={targetProfile?.publicIdStyle}
                size="sm"
                showCopy
                onClick={handleCopyId}
              />
            </div>

            {/* Badges Row (Role, VIP, Level) */}
            <div className="flex items-center justify-center gap-1.5 mt-2.5 flex-wrap">
              {/* Level Badge */}
              <span
                style={
                  effectiveVipLevel > 0
                    ? (() => {
                        const [c1, c2] = vipColors(effectiveVipLevel);
                        return {
                          background: `linear-gradient(135deg, ${c1}22, ${c2}22)`,
                          borderColor: `${c1}60`,
                          color: c1,
                        };
                      })()
                    : undefined
                }
                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black ${
                  effectiveVipLevel > 0
                    ? ''
                    : 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/30'
                }`}
              >
                مستوى {effectiveVipLevel || 1}
              </span>

              {/* VIP Badge */}
              {effectiveVipLevel > 0 && <VipBadge level={effectiveVipLevel} size="xs" />}

              {/* Room Role Badge */}
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                  member.role === 'host'
                    ? 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30'
                    : member.role === 'moderator'
                      ? 'bg-[#0F766E]/30 text-[#2DD4BF] border-[#2DD4BF]/30'
                      : 'bg-white/[0.08] text-white/80 border-white/10'
                }`}
              >
                {roleTitle}
              </span>
            </div>

            {/* Bio if available */}
            {targetProfile?.bio && (
              <p className="text-xs text-[#9A9AA6] mt-2 max-w-xs line-clamp-2 text-center leading-relaxed">
                {targetProfile.bio}
              </p>
            )}
          </div>

          {/* Relationships Carousel (Matching Image 1) */}
          <div className="pt-2">
            <div className="flex items-center justify-between px-1 mb-2">
              <span className="text-xs font-extrabold text-[#D4AF37] flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 fill-[#D4AF37]" />
                <span>العلاقات والتذكارات</span>
              </span>
              <span className="text-[11px] font-medium text-white/50">
                {publicRels.length} معلنة
              </span>
            </div>

            {loadingRels ? (
              <div className="flex gap-2.5 overflow-x-auto py-2 no-scrollbar">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="w-[105px] min-w-[105px] h-[148px] rounded-2xl bg-white/[0.03] border border-white/5 animate-pulse"
                  />
                ))}
              </div>
            ) : publicRels.length > 0 ? (
              <div className="flex gap-2.5 overflow-x-auto py-1 px-0.5 no-scrollbar">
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
                      className="w-[105px] min-w-[105px] h-[148px] rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex flex-col items-center justify-between p-2.5 transition-all active:scale-95 cursor-pointer group shadow-sm text-center relative overflow-hidden"
                      title={`علاقة ${spec.label} · اضغط لعرض التفاصيل`}
                    >
                      {/* Top Pill with Level */}
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-black text-white shadow-sm"
                        style={{ background: spec.pillGradient }}
                      >
                        المستوى {prog.level}
                      </span>

                      {/* Center Keepsake Artwork */}
                      <div className="flex-1 flex items-center justify-center py-1">
                        <KeepsakeArtwork
                          keepsake={getKeepsakeById(rel.keepsakeId)}
                          level={prog.level}
                          size="xs"
                          sparkleBackdrop={false}
                        />
                      </div>

                      {/* Bottom Partner Mini-Avatar & Name */}
                      <div className="flex items-center gap-1.5 w-full min-w-0 justify-center">
                        <div className="w-5 h-5 rounded-full overflow-hidden border border-white/30 shrink-0 bg-[#252432]">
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
                        <span className="text-[10px] font-bold text-white/90 truncate max-w-[55px]">
                          {partnerName}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-4 px-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-center text-xs text-white/40 flex flex-col items-center justify-center gap-1">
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

        {/* Bottom Actions Bar (Matching Image 1) */}
        <div className="p-4 pt-2 border-t border-white/[0.08] bg-[#111017]/90 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {isSelf ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleSelfMic}
                className="flex-1 h-12 rounded-2xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/30 text-[#2DD4BF] font-black text-sm flex items-center justify-center gap-2 hover:bg-[#2DD4BF]/25 active:scale-95 transition-all cursor-pointer"
              >
                {member.isMuted ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                <span>{member.isMuted ? 'فتح المايك' : 'كتم المايك'}</span>
              </button>

              {member.seatNumber !== null && (
                <button
                  type="button"
                  onClick={onLeaveSeat}
                  className="flex-1 h-12 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                >
                  <ArrowDownToLine className="w-5 h-5 text-white/80" />
                  <span>النزول من المقعد</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {/* Prominent Gold Gift Button (Matching Image 1) */}
              <button
                type="button"
                onClick={() => onSendGift(member)}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5B82E] to-[#E5A91E] text-[#15141B] font-black text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(212,175,55,0.3)] hover:brightness-105 active:scale-95 transition-all cursor-pointer"
              >
                <Gift className="w-5 h-5 text-[#15141B]" />
                <span>هدية</span>
              </button>

              {/* Private Message Button */}
              <button
                type="button"
                onClick={() => onOpenConversation(member)}
                className="w-12 h-12 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
                title="مراسلة"
                aria-label="مراسلة"
              >
                <MessageCircle className="w-5 h-5 text-white/90" />
              </button>

              {/* Mention in Chat Button */}
              <button
                type="button"
                onClick={() => onMention(member)}
                className="w-12 h-12 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
                title="منشن في الدردشة"
                aria-label="منشن في الدردشة"
              >
                <AtSign className="w-5 h-5 text-[#F6E3A1]" />
              </button>

              {/* Moderator Tools Trigger Button */}
              {isModerator && member.role !== 'host' && (
                <button
                  type="button"
                  onClick={() => setShowModTools((prev) => !prev)}
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 ${
                    showModTools
                      ? 'bg-[#2DD4BF]/20 border-[#2DD4BF] text-[#2DD4BF]'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/10 text-[#2DD4BF]'
                  }`}
                  title="أدوات الإشراف"
                  aria-label="أدوات الإشراف"
                >
                  <Shield className="w-5 h-5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
