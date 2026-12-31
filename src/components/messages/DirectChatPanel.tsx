import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowDown,
  ChevronRight,
  CornerUpLeft,
  Flag,
  Gift,
  Image as ImageIcon,
  Loader2,
  MoreHorizontal,
  Plus,
  Send,
  ShieldBan,
  Smile,
  SmilePlus,
  Sticker,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import { processChatImageFile, processChatStickerFile } from '../../services/avatarImageService';
import {
  CustomSticker,
  loadLocalStickers,
  removeLocalSticker,
  saveLocalSticker,
} from '../../services/localStickerStore';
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
  getDmStickerById,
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
  const [pickerTab, setPickerTab] = useState<'stickers' | 'emoji'>('stickers');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [addingSticker, setAddingSticker] = useState(false);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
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
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [unseenNewCount, setUnseenNewCount] = useState(0);

  const threadRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const stickerInputRef = useRef<HTMLInputElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const lastTailMsgIdRef = useRef<string | null>(null);
  const isNearBottomRef = useRef(true);
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    void loadLocalStickers(profile.id).then((list) => {
      if (active) setCustomStickers(list);
    });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    setEmojiOpen(false);
    setPickerTab('stickers');
    setPreviewImageUrl(null);
    setDmInput('');
    setReplyingTo(null);
    setReactionBarMsgId(null);
    setHighlightedMsgId(null);
    setIsScrolledUp(false);
    setUnseenNewCount(0);
    isNearBottomRef.current = true;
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

  const latestMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  const latestMsgId = latestMsg ? latestMsg.id : null;
  const latestSenderId = latestMsg ? latestMsg.senderId : null;
  useEffect(() => {
    if (!latestMsgId || latestMsgId === lastTailMsgIdRef.current) return;
    const isInitialLoad = lastTailMsgIdRef.current === null;
    const sentByMe = latestSenderId === profile.id;
    lastTailMsgIdRef.current = latestMsgId;

    if (isInitialLoad || sentByMe || isNearBottomRef.current) {
      endRef.current?.scrollIntoView({
        behavior: isInitialLoad ? 'auto' : 'smooth',
      });
      isNearBottomRef.current = true;
      setIsScrolledUp(false);
      setUnseenNewCount(0);
    } else {
      setUnseenNewCount((prev) => prev + 1);
    }
  }, [latestMsgId, latestSenderId, profile.id, conversationId]);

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

  const handleAddCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || addingSticker) return;
    setAddingSticker(true);
    try {
      const processed = await processChatStickerFile(file);
      const saved = await saveLocalSticker({
        ownerUid: profile.id,
        dataUrl: processed.dataUrl,
        isGif: processed.isGif,
      });
      setCustomStickers((prev) => [saved, ...prev]);
      showToast('تمت إضافة الملصق من جوالك.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر إضافة الملصق.',
        'error'
      );
    } finally {
      setAddingSticker(false);
    }
  };

  const handleRemoveCustomSticker = async (stickerId: string) => {
    setCustomStickers((prev) => prev.filter((s) => s.id !== stickerId));
    await removeLocalSticker(stickerId);
  };

  const handleSendCustomSticker = async (sticker: CustomSticker) => {
    if (sending) return;
    setSending(true);
    const replySnapshot = replyingTo;
    try {
      await sendDirectMessage(
        conversationId,
        profile.id,
        '✨ ملصق',
        replySnapshot,
        {
          mediaType: 'image',
          mediaUrl: sticker.dataUrl,
          previewLabel: '✨ ملصق',
        }
      );
      setReplyingTo(null);
      setEmojiOpen(false);
    } catch {
      showToast('تعذر إرسال الملصق.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingImage || sending) return;
    setUploadingImage(true);
    const replySnapshot = replyingTo;
    try {
      const processed = await processChatImageFile(file);
      const caption = dmInput.trim();
      await sendDirectMessage(
        conversationId,
        profile.id,
        caption || (processed.isGif ? 'GIF متحركة' : '📷 صورة'),
        replySnapshot,
        {
          mediaType: 'image',
          mediaUrl: processed.dataUrl,
          previewLabel: processed.isGif ? 'GIF متحركة' : '📷 صورة',
        }
      );
      setDmInput('');
      setReplyingTo(null);
      setEmojiOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر معالجة الصورة أو إرسالها.',
        'error'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleStartReply = (m: DirectMessage) => {
    const senderName = m.senderId === profile.id ? profile.displayName || 'أنت' : resolvedName;
    const replySnippet =
      m.mediaType === 'image' && m.text === '📷 صورة'
        ? '📷 صورة'
        : m.text.slice(0, 140);
    setReplyingTo({
      id: m.id,
      senderName: senderName.slice(0, 40),
      text: replySnippet,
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
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[#F5F3EE] dark:bg-[#121217]">
      {/* Sticky iOS-grade Chat Header */}
      <header className="shrink-0 h-16 px-3 sm:px-5 bg-white/90 dark:bg-[#16161C]/95 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 pt-[env(safe-area-inset-top)] shadow-[0_1px_0_rgba(15,23,42,0.03)] dark:shadow-none">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع إلى المحادثات"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#15161D] dark:text-white flex items-center justify-center shrink-0 lux-press cursor-pointer"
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
              <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] truncate tabular-nums">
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
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#B47709] dark:text-[#F5B82E] flex items-center justify-center transition-colors lux-press cursor-pointer"
          >
            <Gift className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            aria-label="خيارات المحادثة"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[#4B5060] dark:text-[#D4D4DC] flex items-center justify-center transition-colors lux-press cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Message Thread */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={threadRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 90;
            isNearBottomRef.current = nearBottom;
            setIsScrolledUp(!nearBottom);
            if (nearBottom) {
              setUnseenNewCount(0);
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-4 space-y-1"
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
            <p className="mt-1 text-xs text-[#5C6070] dark:text-[#8E8E9B] max-w-xs leading-relaxed">
              لا توجد رسائل بعد في هذه المحادثة. ابدأ التحية أو أرسل هدية ترحيبية.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDmInput('السلام عليكم 👋');
                  inputRef.current?.focus();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#1E1E26] border border-black/[0.09] dark:border-white/[0.08] hover:border-[#0D9488]/50 dark:hover:border-[#2DD4BF]/50 text-xs font-bold text-[#15161D] dark:text-white shadow-sm dark:shadow-none lux-press cursor-pointer"
              >
                👋 السلام عليكم
              </button>
              <button
                type="button"
                onClick={() => setGiftSheetOpen(true)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5B82E]/15 border border-[#B47709]/30 dark:border-[#F5B82E]/35 text-xs font-bold text-[#92580A] dark:text-[#F5B82E] lux-press cursor-pointer"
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
                  className="min-h-[36px] px-4 rounded-full bg-white dark:bg-[#1C1C23] border border-black/[0.08] dark:border-white/[0.08] hover:border-[#0D9488]/40 dark:hover:border-[#2DD4BF]/40 text-xs font-bold text-[#0D9488] dark:text-[#2DD4BF] shadow-sm dark:shadow-none disabled:opacity-50 lux-press cursor-pointer"
                >
                  {loadingOlder ? 'جاري التحميل...' : 'تحميل رسائل أقدم'}
                </button>
              </div>
            )}
            {messageRows.map(({ m, showDayDivider, closeToPrev, closeToNext }) => {
            const mine = m.senderId === profile.id;
            const isGiftMsg = m.text.includes('أرسلت لك هدية:');
            const stickerSpec = m.mediaType === 'sticker' ? getDmStickerById(m.stickerId) : null;
            const isImageMsg = m.mediaType === 'image' && Boolean(m.mediaUrl);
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
                    <span className="text-[11px] font-bold text-[#5C6070] dark:text-[#8E8E9B]">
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
                      className={`mb-1.5 z-20 flex items-center gap-0.5 sm:gap-1 px-2 py-1.5 rounded-full bg-white/95 dark:bg-[#1F1F28]/95 backdrop-blur-md border border-black/[0.09] dark:border-white/15 shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.55)] max-w-full overflow-x-auto ${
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
                                ? 'bg-[#0D9488]/20 dark:bg-[#2DD4BF]/25 ring-1 ring-[#0D9488] dark:ring-[#2DD4BF] scale-110'
                                : 'hover:bg-black/[0.06] dark:hover:bg-white/10'
                            }`}
                          >
                            {em}
                          </button>
                        );
                      })}
                      <span className="w-px h-5 bg-black/[0.08] dark:bg-white/10 mx-1 shrink-0" />
                      <button
                        type="button"
                        onClick={() => handleStartReply(m)}
                        aria-label="رد على الرسالة"
                        className="h-8 px-2.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] hover:bg-[#0D9488]/15 dark:hover:bg-[#2DD4BF]/20 text-[11px] font-bold text-[#15161D] dark:text-[#E4E4EA] hover:text-[#0D9488] dark:hover:text-[#2DD4BF] inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
                      style={
                        !isGiftMsg && !stickerSpec && !(isImageMsg && m.text === '✨ ملصق')
                          ? vipChatBubbleStyle(mine ? myVip : partnerVip)
                          : stickerSpec
                            ? {
                                background: stickerSpec.gradient,
                                border: `1px solid ${stickerSpec.borderHex}`,
                              }
                            : undefined
                      }
                      className={`relative min-w-0 text-sm leading-relaxed transition-all duration-300 ${
                        isHighlighted
                          ? 'ring-2 ring-[#0D9488] dark:ring-[#2DD4BF] shadow-[0_0_20px_rgba(45,212,191,0.38)]'
                          : ''
                      } ${
                        stickerSpec
                          ? 'px-4 py-3 rounded-3xl shadow-[0_8px_22px_rgba(0,0,0,0.32)]'
                          : isImageMsg && m.text === '✨ ملصق'
                            ? 'p-1 rounded-2xl bg-transparent'
                            : isImageMsg
                              ? `p-1.5 rounded-2xl ${
                                  mine
                                    ? 'bg-[#DDF5F0] dark:bg-[#123B36] border border-[#0D9488]/25 dark:border-[#2DD4BF]/25 text-[#0F2A27] dark:text-[#F4F4F7]'
                                    : 'bg-white dark:bg-[#1E1E26] border border-black/[0.07] dark:border-white/[0.08] text-[#15161D] dark:text-[#F4F4F7] shadow-sm dark:shadow-none'
                                }`
                              : isGiftMsg
                                ? 'px-3.5 py-2.5 bg-[#FFF7E3] dark:bg-[#2A2212] border border-[#B47709]/35 dark:border-[#F5B82E]/40 text-[#7A4904] dark:text-[#FDE68A] rounded-2xl'
                                : mine
                                  ? `px-3.5 py-2.5 bg-[#DDF5F0] dark:bg-[#123B36] border border-[#0D9488]/25 dark:border-[#2DD4BF]/25 text-[#0F2A27] dark:text-[#F4F4F7] rounded-2xl ${
                                      closeToPrev ? 'rounded-tr-md' : ''
                                    } ${closeToNext ? 'rounded-br-md' : 'rounded-br-sm'}`
                                  : `px-3.5 py-2.5 bg-white dark:bg-[#1E1E26] border border-black/[0.07] dark:border-white/[0.06] text-[#15161D] dark:text-[#F4F4F7] shadow-[0_2px_8px_rgba(15,23,42,0.04)] dark:shadow-none rounded-2xl ${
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
                              ? 'bg-[#0D9488]/10 hover:bg-[#0D9488]/15 dark:bg-black/25 dark:hover:bg-black/35 border-[#0D9488] dark:border-[#5EEAD4]'
                              : 'bg-black/[0.04] hover:bg-black/[0.07] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border-[#B47709] dark:border-[#F5B82E]'
                          }`}
                        >
                          <p
                            className={`text-[10.5px] font-extrabold truncate ${
                              mine ? 'text-[#0F766E] dark:text-[#5EEAD4]' : 'text-[#92580A] dark:text-[#F5B82E]'
                            }`}
                          >
                            {m.replyToSenderName || 'رسالة'}
                          </p>
                          <p className="text-[11.5px] text-[#3F4352] dark:text-white/75 truncate mt-0.5">
                            {m.replyToText}
                          </p>
                        </button>
                      )}

                      {stickerSpec ? (
                        <div className="flex flex-col items-center justify-center min-w-[96px] gap-1 select-none">
                          <span className="text-5xl leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)]">
                            {stickerSpec.emoji}
                          </span>
                          <span
                            className="text-xs font-black tracking-tight"
                            style={{ color: stickerSpec.textHex }}
                          >
                            {stickerSpec.label}
                          </span>
                        </div>
                      ) : isImageMsg && m.text === '✨ ملصق' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewImageUrl(m.mediaUrl || null);
                          }}
                          className="block cursor-pointer active:scale-95 transition-transform"
                        >
                          <img
                            src={m.mediaUrl}
                            alt="ملصق"
                            loading="lazy"
                            decoding="async"
                            className="w-[132px] h-[132px] sm:w-[148px] sm:h-[148px] object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)] block"
                          />
                        </button>
                      ) : isImageMsg ? (
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewImageUrl(m.mediaUrl || null);
                            }}
                            className="block rounded-xl overflow-hidden bg-black/30 max-w-[240px] sm:max-w-[280px] cursor-pointer active:opacity-90"
                          >
                            <img
                              src={m.mediaUrl}
                              alt={m.text || 'صورة'}
                              loading="lazy"
                              decoding="async"
                              className="w-full max-h-[280px] object-cover block"
                            />
                          </button>
                          {m.text && m.text !== '📷 صورة' && m.text !== 'GIF متحركة' && (
                            <p className="px-2 pt-0.5 break-words whitespace-pre-wrap text-[13px]">
                              {m.text}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="break-words whitespace-pre-wrap">{m.text}</p>
                      )}

                      <div
                        className={`mt-1 flex items-center gap-2 text-[10px] tabular-nums ${
                          isImageMsg ? 'px-2 pb-0.5' : ''
                        } ${
                          isGiftMsg
                            ? 'text-[#92580A]/85 dark:text-[#F5B82E]/80'
                            : stickerSpec
                              ? 'justify-center text-white/70'
                              : mine
                                ? 'text-[#0F766E]/75 dark:text-[#99DFD4]/75'
                                : 'text-[#5C6070] dark:text-[#8E8E9B]'
                        }`}
                      >
                        <span>{formatMessageTime(m.createdAt)}</span>
                        {mine && (
                          <button
                            type="button"
                            disabled={deletingId === m.id}
                            onClick={() => void handleDeleteMessage(m.id)}
                            aria-label="حذف الرسالة"
                            className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 hover:text-[#DC2626] dark:hover:text-[#FB7185] transition-opacity cursor-pointer"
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
                            ? 'bg-[#0D9488]/15 text-[#0D9488] dark:bg-[#2DD4BF]/20 dark:text-[#2DD4BF]'
                            : 'text-[#6B7080] hover:text-[#15161D] hover:bg-black/[0.06] dark:text-[#8E8E9B] dark:hover:text-white dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <SmilePlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartReply(m)}
                        aria-label="اقتباس والرد"
                        title="رد على الرسالة"
                        className="w-7 h-7 rounded-full text-[#6B7080] hover:text-[#0D9488] hover:bg-black/[0.06] dark:text-[#8E8E9B] dark:hover:text-[#2DD4BF] dark:hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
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
                              ? 'bg-[#0D9488]/14 border-[#0D9488]/50 text-[#0F766E] dark:bg-[#2DD4BF]/18 dark:border-[#2DD4BF]/60 dark:text-white shadow-[0_2px_8px_rgba(45,212,191,0.18)]'
                              : 'bg-white border-black/[0.09] text-[#15161D] hover:border-black/20 dark:bg-[#1C1C24] dark:border-white/10 dark:text-[#E4E4EA] dark:hover:border-white/25'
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

        {(isScrolledUp || unseenNewCount > 0) && messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              endRef.current?.scrollIntoView({ behavior: 'smooth' });
              isNearBottomRef.current = true;
              setIsScrolledUp(false);
              setUnseenNewCount(0);
            }}
            aria-label="الانتقال إلى أحدث الرسائل"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 min-h-[34px] px-3.5 rounded-full bg-white/95 dark:bg-[#1E1E28]/95 backdrop-blur-md border border-[#0D9488]/35 dark:border-[#2DD4BF]/40 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.16)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.5)] active:scale-95 transition-transform cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>
              {unseenNewCount > 0
                ? unseenNewCount === 1
                  ? 'رسالة جديدة'
                  : `${unseenNewCount} رسائل جديدة`
                : 'أحدث الرسائل'}
            </span>
          </button>
        )}
      </div>

      {/* Personal Phone Stickers & Emoji Drawer */}
      {emojiOpen && (
        <div className="shrink-0 mx-3.5 sm:mx-6 mb-2 bg-white dark:bg-[#1A1A22] border border-black/[0.09] dark:border-white/[0.09] rounded-2xl p-2.5 space-y-2.5 shadow-[0_8px_24px_rgba(15,23,42,0.1)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
          <input
            ref={stickerInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleAddCustomSticker}
            className="hidden"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPickerTab('stickers')}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  pickerTab === 'stickers'
                    ? 'bg-[#0D9488]/15 text-[#0F766E] border border-[#0D9488]/35 dark:bg-[#2DD4BF]/20 dark:text-[#2DD4BF] dark:border-[#2DD4BF]/40'
                    : 'bg-black/[0.04] text-[#5C6070] hover:text-[#15161D] dark:bg-white/[0.04] dark:text-[#9A9AA6] dark:hover:text-white border border-transparent'
                }`}
              >
                <Sticker className="w-3.5 h-3.5" />
                <span>ملصقاتي</span>
              </button>
              <button
                type="button"
                onClick={() => setPickerTab('emoji')}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  pickerTab === 'emoji'
                    ? 'bg-[#0D9488]/15 text-[#0F766E] border border-[#0D9488]/35 dark:bg-[#2DD4BF]/20 dark:text-[#2DD4BF] dark:border-[#2DD4BF]/40'
                    : 'bg-black/[0.04] text-[#5C6070] hover:text-[#15161D] dark:bg-white/[0.04] dark:text-[#9A9AA6] dark:hover:text-white border border-transparent'
                }`}
              >
                <Smile className="w-3.5 h-3.5" />
                <span>إيموجي</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setEmojiOpen(false)}
              aria-label="إغلاق لوحة الملصقات"
              className="min-w-[32px] min-h-[32px] rounded-full text-[#6B7080] hover:text-[#15161D] dark:text-[#8E8E9B] dark:hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {pickerTab === 'stickers' ? (
            customStickers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.02] px-4 py-5 flex flex-col items-center justify-center text-center gap-2.5">
                <p className="text-xs font-bold text-[#15161D] dark:text-[#C6C6D0]">
                  لا توجد ملصقات مضافة بعد
                </p>
                <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B] max-w-[240px]">
                  أضف صوراً أو GIF من جوالك لاستخدامها كملصقات خاصة بك في المحادثات.
                </p>
                <button
                  type="button"
                  disabled={addingSticker}
                  onClick={() => stickerInputRef.current?.click()}
                  className="min-h-[40px] px-4 rounded-xl lux-teal-gradient text-black text-xs font-black inline-flex items-center gap-1.5 active:scale-95 transition-transform disabled:opacity-50 cursor-pointer"
                >
                  {addingSticker ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{addingSticker ? 'جاري الإضافة...' : 'إضافة ملصق من الجوال'}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-[200px] overflow-y-auto pl-0.5">
                <button
                  type="button"
                  disabled={addingSticker}
                  onClick={() => stickerInputRef.current?.click()}
                  aria-label="إضافة ملصق من الجوال"
                  title="إضافة ملصق من الجوال"
                  className="aspect-square rounded-2xl border border-dashed border-[#0D9488]/45 dark:border-[#2DD4BF]/50 bg-[#0D9488]/[0.06] hover:bg-[#0D9488]/[0.12] dark:bg-[#2DD4BF]/[0.06] dark:hover:bg-[#2DD4BF]/[0.12] text-[#0D9488] dark:text-[#2DD4BF] flex flex-col items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {addingSticker ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Plus className="w-5 h-5" />
                  )}
                  <span className="text-[10px] font-black">إضافة</span>
                </button>

                {customStickers.map((stk) => (
                  <div
                    key={stk.id}
                    className="relative group aspect-square rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] p-1.5 flex items-center justify-center"
                  >
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendCustomSticker(stk)}
                      aria-label="إرسال الملصق"
                      className="w-full h-full flex items-center justify-center active:scale-90 transition-transform disabled:opacity-50 cursor-pointer"
                    >
                      <img
                        src={stk.dataUrl}
                        alt="ملصق"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-contain"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleRemoveCustomSticker(stk.id);
                      }}
                      aria-label="حذف الملصق"
                      title="حذف الملصق"
                      className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-white dark:bg-[#1C1C23] border border-black/15 dark:border-white/20 text-[#5C6070] dark:text-[#9A9AA6] hover:text-[#DC2626] dark:hover:text-[#FB7185] hover:border-[#DC2626]/50 dark:hover:border-[#FB7185]/50 flex items-center justify-center shadow-md cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    setDmInput((prev) => `${prev}${em}`);
                    inputRef.current?.focus();
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-xl flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quoted Reply Banner */}
      {replyingTo && (
        <div className="shrink-0 mx-3.5 sm:mx-5 mb-1.5 px-3 py-2 rounded-2xl bg-white dark:bg-[#1A1B22] border border-[#0D9488]/30 dark:border-[#2DD4BF]/35 flex items-center justify-between gap-2.5 shadow-sm dark:shadow-none">
          <div className="min-w-0 flex-1 border-r-2 border-[#0D9488] dark:border-[#2DD4BF] pr-2.5">
            <p className="text-[11px] font-extrabold text-[#0F766E] dark:text-[#2DD4BF] truncate">
              رد على {replyingTo.senderName}
            </p>
            <p className="text-xs text-[#4B5060] dark:text-[#C6C6D0] truncate mt-0.5">{replyingTo.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            aria-label="إلغاء الرد"
            className="min-w-[34px] min-h-[34px] rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#5C6070] dark:text-[#9A9AA6] hover:text-[#15161D] dark:hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sticky Bottom Composer */}
      <footer className="relative z-10 shrink-0 px-3 sm:px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white/92 dark:bg-[#16161C]/95 backdrop-blur-md border-t border-black/[0.06] dark:border-white/[0.06]">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handlePickImage}
          className="hidden"
        />
        <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setEmojiOpen((v) => !v)}
            aria-label="ملصقات وإيموجي"
            className={`min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center transition-colors shrink-0 lux-press cursor-pointer ${
              emojiOpen
                ? 'bg-[#0D9488]/12 text-[#0D9488] dark:bg-white/[0.1] dark:text-[#2DD4BF]'
                : 'text-[#5C6070] hover:text-[#15161D] hover:bg-black/[0.05] dark:text-[#9A9AA6] dark:hover:text-white dark:hover:bg-white/[0.05]'
            }`}
          >
            <Smile className="w-5 h-5" />
          </button>

          <button
            type="button"
            disabled={uploadingImage || sending}
            onClick={() => imageInputRef.current?.click()}
            aria-label="إرسال صورة أو GIF"
            title="إرسال صورة أو GIF"
            className="min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center text-[#5C6070] hover:text-[#0D9488] hover:bg-black/[0.05] dark:text-[#9A9AA6] dark:hover:text-[#2DD4BF] dark:hover:bg-white/[0.05] disabled:opacity-50 transition-colors shrink-0 lux-press cursor-pointer"
          >
            {uploadingImage ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#0D9488] dark:text-[#2DD4BF]" />
            ) : (
              <ImageIcon className="w-5 h-5" />
            )}
          </button>

          <input
            ref={inputRef}
            type="text"
            maxLength={1000}
            enterKeyHint="send"
            autoComplete="off"
            value={dmInput}
            onChange={(e) => setDmInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && replyingTo) {
                setReplyingTo(null);
              }
            }}
            placeholder={
              uploadingImage
                ? 'جاري تجهيز الصورة...'
                : replyingTo
                  ? `اكتب ردك على ${replyingTo.senderName}...`
                  : 'اكتب رسالة...'
            }
            className="flex-1 min-w-0 min-h-[44px] bg-black/[0.04] dark:bg-[#1E1E26] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#0D9488]/60 dark:focus:border-[#2DD4BF]/70 rounded-full px-4 text-[16px] sm:text-sm text-[#15161D] dark:text-white placeholder:text-[#7A7F90] dark:placeholder:text-[#7C7C88] outline-none transition-colors"
          />

          <button
            type="submit"
            disabled={sending || uploadingImage || !dmInput.trim()}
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
              className="bg-white dark:bg-[#1C1C23] border border-black/[0.08] dark:border-white/[0.08] hover:border-[#B47709]/60 dark:hover:border-[#F5B82E] rounded-2xl p-3 flex flex-col items-center gap-1.5 active:scale-[0.96] transition-all shadow-sm dark:shadow-none cursor-pointer disabled:opacity-50"
            >
              <span className="text-3xl">{g.emoji}</span>
              <span className="font-bold text-xs text-[#15161D] dark:text-white truncate max-w-full">{g.name}</span>
              <span className="text-[11px] font-extrabold text-[#B47709] dark:text-[#F5B82E] tabular-nums">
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
                className={`min-h-[42px] rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  reportReason === r.id
                    ? 'bg-[#E5484D]/15 dark:bg-[#E5484D]/20 border-[#E5484D] text-[#DC2626] dark:text-[#FF8C90]'
                    : 'bg-white dark:bg-[#1C1C23] border-black/[0.09] dark:border-white/10 text-[#15161D] dark:text-white'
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
            className="w-full bg-black/[0.03] dark:bg-[#1C1C23] border border-black/[0.09] dark:border-white/10 rounded-2xl p-3 text-sm text-[#15161D] dark:text-white placeholder:text-[#7A7F90] dark:placeholder:text-[#7C7C88] outline-none resize-none"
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

      {/* Fullscreen Image Lightbox */}
      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          className="fixed inset-0 z-[120] bg-black/92 backdrop-blur-md flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewImageUrl(null)}
            aria-label="إغلاق معاينة الصورة"
            className="absolute top-4 left-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewImageUrl}
            alt="معاينة الصورة"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
