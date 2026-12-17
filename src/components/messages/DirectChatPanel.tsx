import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  ChevronRight,
  CornerUpLeft,
  Flag,
  Gift,
  MoreHorizontal,
  Send,
  ShieldBan,
  Smile,
  SmilePlus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import {
  DM_REACTION_EMOJIS,
  blockUser,
  deleteDirectMessage,
  sendDirectMessage,
  sendGift,
  submitReport,
  toggleDirectMessageReaction,
} from '../../services/firestoreService';
import {
  DirectMessage,
  GIFT_CATALOG,
  GiftDefinition,
  UserProfile,
  WalletData,
  formatNum,
  formatPublicId,
  tsMillis,
  vipChatBubbleStyle,
  vipLevelFor,
} from '../../types/app';
import {
  ActionSheetOption,
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  SecondaryButton,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';

const QUICK_EMOJIS = ['👋', '❤️', '🔥', '😂', '🌹', '👑', '💎', '🙏', '✨', '🎉'];

function formatMessageTime(ts: unknown): string {
  const ms = tsMillis(ts);
  if (!ms) return 'الآن';
  return new Date(ms).toLocaleTimeString('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDayKey(ts: unknown): string {
  const ms = tsMillis(ts);
  if (!ms) return 'today';
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayLabel(ts: unknown): string {
  const ms = tsMillis(ts);
  if (!ms) return 'اليوم';
  const d = new Date(ms);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (key === todayKey) return 'اليوم';
  if (key === yestKey) return 'أمس';
  return d.toLocaleDateString('ar-SA', { day: 'numeric', month: 'long' });
}

export const DirectChatPanel: React.FC<{
  conversationId: string;
  partnerId: string;
  partnerName: string;
  partnerAvatar: string;
  isFriend: boolean;
  profile: UserProfile;
  wallet: WalletData | null;
  messages: DirectMessage[];
  hasMoreOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => void;
  onBack: () => void;
  onOpenUserProfile: (uid: string) => void;
}> = ({
  conversationId,
  partnerId,
  partnerName,
  partnerAvatar,
  isFriend,
  profile,
  wallet,
  messages,
  hasMoreOlder = false,
  loadingOlder = false,
  onLoadOlder,
  onBack,
  onOpenUserProfile,
}) => {
  const [partnerProfile, setPartnerProfile] = useState<UserProfile | null>(null);
  const [dmInput, setDmInput] = useState('');
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [giftSheetOpen, setGiftSheetOpen] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<'spam' | 'harassment' | 'hate' | 'other'>('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const [reactionBarMsgId, setReactionBarMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const lastTailMsgIdRef = useRef<string | null>(null);
  const { showToast } = useToast();

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    setEmojiOpen(false);
    setDmInput('');
    setReplyingTo(null);
    setReactionBarMsgId(null);
    setHighlightedMsgId(null);
    lastTailMsgIdRef.current = null;
    if (!partnerId) {
      setPartnerProfile(null);
      return;
    }
    let cancelled = false;
    void getDoc(doc(db, 'profiles', partnerId))
      .then((snap) => {
        if (!cancelled && snap.exists()) {
          setPartnerProfile(snap.data() as UserProfile);
        }
      })
      .catch(() => {
        // Fallback to conversation header name/avatar
      });
    return () => {
      cancelled = true;
    };
  }, [partnerId, conversationId]);

  const latestMsgId = messages.length > 0 ? messages[messages.length - 1].id : null;
  useEffect(() => {
    if (latestMsgId && latestMsgId !== lastTailMsgIdRef.current) {
      endRef.current?.scrollIntoView({
        behavior: lastTailMsgIdRef.current === null ? 'auto' : 'smooth',
      });
      lastTailMsgIdRef.current = latestMsgId;
    }
  }, [latestMsgId, conversationId]);

  useEffect(() => {
    return () => {
      clearLongPress();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const resolvedName = partnerProfile?.displayName || partnerName;
  const resolvedAvatar = partnerProfile?.avatarUrl ?? partnerAvatar;
  const partnerVip = partnerProfile ? vipLevelFor(partnerProfile.vipPoints) : 0;
  const myVip = vipLevelFor(profile.vipPoints);

  const messageRows = useMemo(() => {
    return messages.map((m, idx) => {
      const prev = idx > 0 ? messages[idx - 1] : null;
      const next = idx < messages.length - 1 ? messages[idx + 1] : null;
      const dayKey = getDayKey(m.createdAt);
      const prevDayKey = prev ? getDayKey(prev.createdAt) : '';
      const showDayDivider = idx === 0 || dayKey !== prevDayKey;

      const closeToPrev =
        !showDayDivider &&
        prev?.senderId === m.senderId &&
        Math.abs(tsMillis(m.createdAt) - tsMillis(prev?.createdAt)) < 3 * 60 * 1000;
      const closeToNext =
        Boolean(next) &&
        getDayKey(next?.createdAt) === dayKey &&
        next?.senderId === m.senderId &&
        Math.abs(tsMillis(next?.createdAt) - tsMillis(m.createdAt)) < 3 * 60 * 1000;

      return { m, showDayDivider, closeToPrev, closeToNext };
    });
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = dmInput.trim();
    if (!text || sending) return;
    setSending(true);
    const replySnapshot = replyingTo;
    try {
      await sendDirectMessage(conversationId, profile.id, text, replySnapshot);
      setDmInput('');
      setReplyingTo(null);
      setEmojiOpen(false);
    } catch {
      showToast('تعذر إرسال الرسالة.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleStartReply = (m: DirectMessage) => {
    const senderName = m.senderId === profile.id ? profile.displayName || 'أنت' : resolvedName;
    setReplyingTo({
      id: m.id,
      senderName: senderName.slice(0, 40),
      text: m.text.slice(0, 140),
    });
    setReactionBarMsgId(null);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (reactingMsgId === messageId) return;
    setReactingMsgId(messageId);
    setReactionBarMsgId(null);
    try {
      await toggleDirectMessageReaction({
        conversationId,
        messageId,
        uid: profile.id,
        emoji,
      });
    } catch {
      showToast('تعذر حفظ التفاعل.', 'error');
    } finally {
      setReactingMsgId(null);
    }
  };

  const handleJumpToMessage = (targetId: string) => {
    const el = msgRefs.current[targetId];
    if (!el) {
      showToast('الرسالة الأصلية غير معروضة أو تم حذفها.', 'gold');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMsgId(null);
    }, 1500);
  };

  const handleSendGiftInDm = async (gift: GiftDefinition) => {
    if (!partnerId || sendingGift) return;
    setSendingGift(true);
    try {
      await sendGift({
        sender: profile,
        recipientId: partnerId,
        recipientName: resolvedName,
        roomId: '',
        gift,
      });
      await sendDirectMessage(
        conversationId,
        profile.id,
        `${gift.emoji} أرسلت لك هدية: ${gift.name} (${formatNum(gift.coins)} عملة)`
      );
      setGiftSheetOpen(false);
      showToast(`تم إرسال ${gift.name} إلى ${resolvedName}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إرسال الهدية.';
      showToast(msg, 'error');
    } finally {
      setSendingGift(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (deletingId) return;
    setDeletingId(msgId);
    try {
      await deleteDirectMessage(conversationId, msgId);
      showToast('تم حذف الرسالة', 'gold');
    } catch {
      showToast('تعذر حذف الرسالة.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleBlockPartner = async () => {
    if (!partnerId) return;
    const targetObj: UserProfile = partnerProfile || {
      id: partnerId,
      publicId: 10000,
      displayName: resolvedName,
      avatarUrl: resolvedAvatar,
      bio: '',
      vipPoints: 0,
      role: 'member',
      isBanned: false,
      activeFrameId: '',
      activeEntryEffectId: '',
    };
    await blockUser(profile.id, targetObj);
    showToast(`تم حظر ${resolvedName}`, 'gold');
    onBack();
  };

  return (
    <div className="flex flex-col h-full bg-[#121217]">
      {/* Sticky iOS-grade Chat Header */}
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-[#16161C]/95 backdrop-blur-md border-b border-white/[0.06] flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع إلى المحادثات"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-white/[0.06] text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => partnerId && onOpenUserProfile(partnerId)}
            className="flex items-center gap-3 min-w-0 text-right hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
          >
            <GoldAvatar
              url={resolvedAvatar}
              name={resolvedName}
              size="sm"
              frameId={partnerProfile?.activeFrameId}
              vipLevel={partnerVip}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <VipUsername
                  name={resolvedName}
                  vipLevel={partnerVip}
                  className="text-sm sm:text-base font-extrabold max-w-[165px] sm:max-w-[260px]"
                />
                {partnerVip > 0 && <VipBadge level={partnerVip} size="sm" />}
              </div>
              <p className="text-[11px] text-[#8E8E9B] truncate tabular-nums">
                {partnerProfile ? `ID ${formatPublicId(partnerProfile.publicId)}` : 'محادثة خاصة'}
                {isFriend ? ' · صديق' : ''}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setGiftSheetOpen(true)}
            aria-label="إرسال هدية"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/[0.06] text-[#F5B82E] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Gift className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            aria-label="خيارات المحادثة"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/[0.06] text-[#D4D4DC] flex items-center justify-center transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Message Thread */}
      <div
        className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-1"
        onClick={() => {
          if (reactionBarMsgId) setReactionBarMsgId(null);
        }}
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
            <GoldAvatar
              url={resolvedAvatar}
              name={resolvedName}
              size="lg"
              frameId={partnerProfile?.activeFrameId}
              vipLevel={partnerVip}
            />
            <div className="mt-4 flex items-center justify-center gap-1.5">
              <VipUsername
                name={resolvedName}
                vipLevel={partnerVip}
                className="text-base font-extrabold"
              />
              {partnerVip > 0 && <VipBadge level={partnerVip} size="sm" />}
            </div>
            <p className="mt-1 text-xs text-[#8E8E9B] max-w-xs leading-relaxed">
              لا توجد رسائل بعد في هذه المحادثة. ابدأ التحية أو أرسل هدية ترحيبية.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDmInput('السلام عليكم 👋');
                  inputRef.current?.focus();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#1E1E26] border border-white/[0.08] hover:border-[#2DD4BF]/50 text-xs font-bold text-white cursor-pointer"
              >
                👋 السلام عليكم
              </button>
              <button
                type="button"
                onClick={() => setGiftSheetOpen(true)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5B82E]/15 border border-[#F5B82E]/35 text-xs font-bold text-[#F5B82E] cursor-pointer"
              >
                🎁 إرسال هدية
              </button>
            </div>
          </div>
        ) : (
          <>
            {hasMoreOlder && onLoadOlder && (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={onLoadOlder}
                  className="min-h-[36px] px-4 rounded-full bg-[#1C1C23] border border-white/[0.08] hover:border-[#2DD4BF]/40 text-xs font-bold text-[#2DD4BF] disabled:opacity-50 cursor-pointer"
                >
                  {loadingOlder ? 'جاري التحميل...' : 'تحميل رسائل أقدم'}
                </button>
              </div>
            )}
            {messageRows.map(({ m, showDayDivider, closeToPrev, closeToNext }) => {
            const mine = m.senderId === profile.id;
            const isGiftMsg = m.text.includes('أرسلت لك هدية:');
            const isBarOpen = reactionBarMsgId === m.id;
            const isHighlighted = highlightedMsgId === m.id;

            const reactionEntries = Object.entries(m.reactions || {});
            const myReaction = m.reactions?.[profile.id] || null;
            const groupedReactions: Array<{
              emoji: string;
              count: number;
              reactedByMe: boolean;
            }> = [];
            reactionEntries.forEach(([uid, em]) => {
              const existing = groupedReactions.find((r) => r.emoji === em);
              if (existing) {
                existing.count += 1;
                if (uid === profile.id) existing.reactedByMe = true;
              } else {
                groupedReactions.push({
                  emoji: em,
                  count: 1,
                  reactedByMe: uid === profile.id,
                });
              }
            });

            return (
              <React.Fragment key={m.id}>
                {showDayDivider && (
                  <div className="py-3 flex items-center justify-center">
                    <span className="text-[11px] font-bold text-[#8E8E9B]">
                      {formatDayLabel(m.createdAt)}
                    </span>
                  </div>
                )}

                <div
                  ref={(el) => {
                    msgRefs.current[m.id] = el;
                  }}
                  className={`group relative flex flex-col ${
                    mine ? 'items-start' : 'items-end'
                  } ${closeToPrev ? 'mt-0.5' : 'mt-2.5'}`}
                >
                  {/* Floating Reaction + Reply Picker */}
                  {isBarOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`mb-1.5 z-20 flex items-center gap-0.5 sm:gap-1 px-2 py-1.5 rounded-full bg-[#1F1F28]/95 backdrop-blur-md border border-white/15 shadow-[0_10px_28px_rgba(0,0,0,0.55)] max-w-full overflow-x-auto ${
                        mine ? 'self-start' : 'self-end'
                      }`}
                    >
                      {DM_REACTION_EMOJIS.map((em) => {
                        const active = myReaction === em;
                        return (
                          <button
                            key={em}
                            type="button"
                            onClick={() => void handleToggleReaction(m.id, em)}
                            aria-label={`تفاعل بـ ${em}`}
                            className={`w-8 h-8 rounded-full text-base flex items-center justify-center shrink-0 transition-transform active:scale-90 cursor-pointer ${
                              active
                                ? 'bg-[#2DD4BF]/25 ring-1 ring-[#2DD4BF] scale-110'
                                : 'hover:bg-white/10'
                            }`}
                          >
                            {em}
                          </button>
                        );
                      })}
                      <span className="w-px h-5 bg-white/10 mx-1 shrink-0" />
                      <button
                        type="button"
                        onClick={() => handleStartReply(m)}
                        aria-label="رد على الرسالة"
                        className="h-8 px-2.5 rounded-full bg-white/[0.06] hover:bg-[#2DD4BF]/20 text-[11px] font-bold text-[#E4E4EA] hover:text-[#2DD4BF] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <CornerUpLeft className="w-3.5 h-3.5" />
                        <span>رد</span>
                      </button>
                    </div>
                  )}

                  <div
                    className={`flex items-end gap-1.5 max-w-[92%] sm:max-w-[78%] ${
                      mine ? 'flex-row' : 'flex-row-reverse'
                    }`}
                  >
                    {/* Message Bubble */}
                    <div
                      onDoubleClick={() => void handleToggleReaction(m.id, '❤️')}
                      onTouchStart={() => {
                        clearLongPress();
                        longPressTimerRef.current = window.setTimeout(() => {
                          setReactionBarMsgId(m.id);
                        }, 420);
                      }}
                      onTouchMove={clearLongPress}
                      onTouchEnd={clearLongPress}
                      style={!isGiftMsg ? vipChatBubbleStyle(mine ? myVip : partnerVip) : undefined}
                      className={`relative min-w-0 px-3.5 py-2.5 text-sm leading-relaxed transition-all duration-300 ${
                        isHighlighted
                          ? 'ring-2 ring-[#2DD4BF] shadow-[0_0_20px_rgba(45,212,191,0.38)]'
                          : ''
                      } ${
                        isGiftMsg
                          ? 'bg-[#2A2212] border border-[#F5B82E]/40 text-[#FDE68A] rounded-2xl'
                          : mine
                            ? `bg-[#123B36] border border-[#2DD4BF]/25 text-[#F4F4F7] rounded-2xl ${
                                closeToPrev ? 'rounded-tr-md' : ''
                              } ${closeToNext ? 'rounded-br-md' : 'rounded-br-sm'}`
                            : `bg-[#1E1E26] border border-white/[0.06] text-[#F4F4F7] rounded-2xl ${
                                closeToPrev ? 'rounded-tl-md' : ''
                              } ${closeToNext ? 'rounded-bl-md' : 'rounded-bl-sm'}`
                      }`}
                    >
                      {/* Quoted Message Snippet */}
                      {m.replyToId && m.replyToText && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (m.replyToId) handleJumpToMessage(m.replyToId);
                          }}
                          className={`w-full mb-2 px-2.5 py-1.5 rounded-xl text-right border-r-2 transition-colors cursor-pointer ${
                            mine
                              ? 'bg-black/25 hover:bg-black/35 border-[#5EEAD4]'
                              : 'bg-white/[0.05] hover:bg-white/[0.09] border-[#F5B82E]'
                          }`}
                        >
                          <p
                            className={`text-[10.5px] font-extrabold truncate ${
                              mine ? 'text-[#5EEAD4]' : 'text-[#F5B82E]'
                            }`}
                          >
                            {m.replyToSenderName || 'رسالة'}
                          </p>
                          <p className="text-[11.5px] text-white/75 truncate mt-0.5">
                            {m.replyToText}
                          </p>
                        </button>
                      )}

                      <p className="break-words whitespace-pre-wrap">{m.text}</p>

                      <div
                        className={`mt-1 flex items-center gap-2 text-[10px] tabular-nums ${
                          isGiftMsg
                            ? 'text-[#F5B82E]/80'
                            : mine
                              ? 'text-[#99DFD4]/75'
                              : 'text-[#8E8E9B]'
                        }`}
                      >
                        <span>{formatMessageTime(m.createdAt)}</span>
                        {mine && (
                          <button
                            type="button"
                            disabled={deletingId === m.id}
                            onClick={() => void handleDeleteMessage(m.id)}
                            aria-label="حذف الرسالة"
                            className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 hover:text-[#FB7185] transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Action Buttons (React & Reply) */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                        isBarOpen
                          ? 'opacity-100'
                          : 'opacity-70 lg:opacity-0 lg:group-hover:opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setReactionBarMsgId((prev) => (prev === m.id ? null : m.id))
                        }
                        aria-label="تفاعل بإيموجي"
                        title="تفاعل بإيموجي"
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isBarOpen
                            ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                            : 'text-[#8E8E9B] hover:text-white hover:bg-white/[0.08]'
                        }`}
                      >
                        <SmilePlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartReply(m)}
                        aria-label="اقتباس والرد"
                        title="رد على الرسالة"
                        className="w-7 h-7 rounded-full text-[#8E8E9B] hover:text-[#2DD4BF] hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <CornerUpLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Reactions Pills */}
                  {groupedReactions.length > 0 && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`mt-1 flex flex-wrap items-center gap-1 ${
                        mine ? 'justify-start' : 'justify-end'
                      }`}
                    >
                      {groupedReactions.map((r) => (
                        <button
                          key={r.emoji}
                          type="button"
                          onClick={() => void handleToggleReaction(m.id, r.emoji)}
                          className={`h-[24px] px-2 rounded-full border text-[12px] inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                            r.reactedByMe
                              ? 'bg-[#2DD4BF]/18 border-[#2DD4BF]/60 text-white shadow-[0_2px_8px_rgba(45,212,191,0.18)]'
                              : 'bg-[#1C1C24] border-white/10 text-[#E4E4EA] hover:border-white/25'
                          }`}
                        >
                          <span className="leading-none">{r.emoji}</span>
                          {r.count > 1 && (
                            <span className="text-[10.5px] font-extrabold tabular-nums">
                              {r.count}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* Emoji Drawer */}
      {emojiOpen && (
        <div className="shrink-0 mx-3.5 sm:mx-6 mb-2 bg-[#1C1C23] border border-white/[0.08] rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setDmInput((prev) => `${prev}${em}`);
                  inputRef.current?.focus();
                }}
                className="min-w-[38px] min-h-[38px] rounded-xl hover:bg-white/[0.08] text-lg flex items-center justify-center shrink-0 cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setEmojiOpen(false)}
            aria-label="إغلاق الإيموجي"
            className="min-w-[34px] min-h-[34px] rounded-full text-[#8E8E9B] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quoted Reply Banner */}
      {replyingTo && (
        <div className="shrink-0 mx-3.5 sm:mx-5 mb-1.5 px-3 py-2 rounded-2xl bg-[#1A1B22] border border-[#2DD4BF]/35 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 border-r-2 border-[#2DD4BF] pr-2.5">
            <p className="text-[11px] font-extrabold text-[#2DD4BF] truncate">
              رد على {replyingTo.senderName}
            </p>
            <p className="text-xs text-[#C6C6D0] truncate mt-0.5">{replyingTo.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            aria-label="إلغاء الرد"
            className="min-w-[34px] min-h-[34px] rounded-full hover:bg-white/[0.08] text-[#9A9AA6] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sticky Bottom Composer */}
      <footer className="shrink-0 px-3 sm:px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#16161C]/95 border-t border-white/[0.06]">
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEmojiOpen((v) => !v)}
            aria-label="إضافة إيموجي"
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              emojiOpen ? 'bg-white/[0.1] text-[#2DD4BF]' : 'text-[#9A9AA6] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Smile className="w-5 h-5" />
          </button>

          <input
            ref={inputRef}
            type="text"
            maxLength={1000}
            value={dmInput}
            onChange={(e) => setDmInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && replyingTo) {
                setReplyingTo(null);
              }
            }}
            placeholder={replyingTo ? `اكتب ردك على ${replyingTo.senderName}...` : 'اكتب رسالة...'}
            className="flex-1 min-w-0 min-h-[44px] bg-[#1E1E26] border border-white/[0.08] focus:border-[#2DD4BF]/70 rounded-full px-4 text-sm text-white placeholder:text-[#7C7C88] outline-none transition-colors"
          />

          <button
            type="submit"
            disabled={sending || !dmInput.trim()}
            aria-label="إرسال الرسالة"
            className="min-w-[44px] min-h-[44px] rounded-full lux-teal-gradient text-black flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(45,212,191,0.28)] disabled:opacity-35 disabled:shadow-none active:scale-95 transition-all cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </footer>

      {/* Chat Options Sheet */}
      <BottomSheetModal
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        title={resolvedName}
        subtitle="إجراءات المحادثة الخاصة"
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setOptionsOpen(false)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="space-y-2.5">
          <ActionSheetOption
            icon={<UserCheck className="w-4 h-4 text-[#2DD4BF]" />}
            label="عرض الملف الشخصي"
            hint="زيارة الحساب، الأصدقاء، ومستوى VIP"
            onClick={() => {
              setOptionsOpen(false);
              if (partnerId) onOpenUserProfile(partnerId);
            }}
          />
          <ActionSheetOption
            variant="gold"
            icon={<Gift className="w-4 h-4" />}
            label="إرسال هدية فاخرة"
            hint="تُضاف إلى صندوق هدايا الطرف الآخر فوراً"
            onClick={() => {
              setOptionsOpen(false);
              setGiftSheetOpen(true);
            }}
          />
          <ActionSheetOption
            icon={<Flag className="w-4 h-4 text-[#F5B82E]" />}
            label="إبلاغ عن إساءة"
            onClick={() => {
              setOptionsOpen(false);
              setReportOpen(true);
            }}
          />
          <ActionSheetOption
            variant="danger"
            icon={<ShieldBan className="w-4 h-4" />}
            label="حظر المستخدم"
            hint="إخفاء محادثاته ومنع تواصله معك"
            onClick={() => {
              setOptionsOpen(false);
              setBlockConfirmOpen(true);
            }}
          />
        </div>
      </BottomSheetModal>

      {/* In-Chat Gift Sheet */}
      <BottomSheetModal
        open={giftSheetOpen}
        onClose={() => setGiftSheetOpen(false)}
        title={`إرسال هدية إلى ${resolvedName}`}
        subtitle={`رصيدك الحالي: ${formatNum(wallet?.balance || 0)} عملة`}
        footer={
          <SecondaryButton variant="neutral" className="w-full" onClick={() => setGiftSheetOpen(false)}>
            إغلاق
          </SecondaryButton>
        }
      >
        <div className="grid grid-cols-3 gap-2.5">
          {GIFT_CATALOG.map((g) => (
            <button
              key={g.id}
              type="button"
              disabled={sendingGift}
              onClick={() => void handleSendGiftInDm(g)}
              className="bg-[#1C1C23] border border-white/[0.08] hover:border-[#F5B82E] rounded-2xl p-3 flex flex-col items-center gap-1.5 active:scale-[0.96] transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="text-3xl">{g.emoji}</span>
              <span className="font-bold text-xs text-white truncate max-w-full">{g.name}</span>
              <span className="text-[11px] font-extrabold text-[#F5B82E] tabular-nums">
                {formatNum(g.coins)}
              </span>
            </button>
          ))}
        </div>
      </BottomSheetModal>

      {/* Block Confirmation */}
      <ConfirmDialogModal
        open={blockConfirmOpen}
        onClose={() => setBlockConfirmOpen(false)}
        title={`حظر ${resolvedName}؟`}
        message="سيتم إخفاء هذه المحادثة من قائمتك ولن تتلقى رسائل منه بعد الحظر."
        confirmLabel="تأكيد الحظر"
        cancelLabel="إلغاء"
        tone="danger"
        onConfirm={handleBlockPartner}
      />

      {/* Report User Modal */}
      <BottomSheetModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={`الإبلاغ عن ${resolvedName}`}
        subtitle="اختر السبب لإرساله لفريق المراجعة"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'harassment', label: 'تحرش أو إساءة' },
                { id: 'spam', label: 'إزعاج أو احتيال' },
                { id: 'hate', label: 'خطاب كراهية' },
                { id: 'other', label: 'سبب آخر' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setReportReason(r.id)}
                className={`min-h-[42px] rounded-xl text-xs font-extrabold border cursor-pointer ${
                  reportReason === r.id
                    ? 'bg-[#E5484D]/20 border-[#E5484D] text-[#FF8C90]'
                    : 'bg-[#1C1C23] border-white/10 text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            maxLength={400}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="تفاصيل إضافية (اختياري)..."
            className="w-full bg-[#1C1C23] border border-white/10 rounded-2xl p-3 text-sm text-white outline-none resize-none"
          />
          <SecondaryButton
            variant="danger"
            className="w-full"
            onClick={async () => {
              await submitReport({
                reporterId: profile.id,
                targetUserId: partnerId,
                reason: reportReason,
                details: reportDetails,
              });
              setReportDetails('');
              setReportOpen(false);
              showToast('تم إرسال البلاغ للمراجعة بنجاح.', 'success');
            }}
          >
            إرسال البلاغ
          </SecondaryButton>
        </div>
      </BottomSheetModal>
    </div>
  );
};
