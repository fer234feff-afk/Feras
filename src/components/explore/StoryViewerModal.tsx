import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { isGifFile, processChatImageFile } from '../../services/avatarImageService';
import {
  STORY_BG_STYLES,
  StoryBgStyle,
  StoryItem,
  UserProfile,
  formatTimeAgo,
  isAppAdmin,
} from '../../types/app';
import { auth } from '../../firebase';
import {
  BottomSheetModal,
  GoldAvatar,
  GoldButton,
  SecondaryButton,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';

const STORY_DURATION_MS = 5500;

export const StoryComposeModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onPublish: (payload: { text: string; imageUrl: string; bgStyle: StoryBgStyle }) => Promise<void>;
}> = ({ open, onClose, onPublish }) => {
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [bgStyle, setBgStyle] = useState<StoryBgStyle>('teal');
  const [imageUrl, setImageUrl] = useState('');
  const [processingImg, setProcessingImg] = useState(false);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!open) {
      setMode('text');
      setText('');
      setImageUrl('');
      setBgStyle('teal');
    }
  }, [open]);

  const activeBg = useMemo(
    () => STORY_BG_STYLES.find((s) => s.id === bgStyle) || STORY_BG_STYLES[0],
    [bgStyle]
  );

  const handlePickImage = async (file: File | undefined) => {
    if (!file) return;
    if (isGifFile(file)) {
      showToast('الصور الثابتة فقط (JPG / PNG / WEBP) مدعومة في القصص حالياً.', 'error');
      return;
    }
    setProcessingImg(true);
    try {
      const processed = await processChatImageFile(file);
      if (processed.isGif) {
        showToast('يرجى اختيار صورة ثابتة للقصص.', 'error');
        return;
      }
      setImageUrl(processed.dataUrl);
      setMode('image');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تجهيز الصورة.', 'error');
    } finally {
      setProcessingImg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = text.trim();
    const cleanImg = mode === 'image' ? imageUrl : '';
    if (!cleanText && !cleanImg) {
      showToast('اكتب رسالة قصيرة أو اختر صورة من جوالك.', 'error');
      return;
    }
    setPosting(true);
    try {
      await onPublish({ text: cleanText, imageUrl: cleanImg, bgStyle });
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر نشر القصة.', 'error');
    } finally {
      setPosting(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="إضافة قصة (24 ساعة)"
      subtitle="تظهر قصتك لجميع الأعضاء في أعلى لحظاتي وتختفي تلقائياً بعد يوم"
      maxWidthClass="md:max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            void handlePickImage(f);
          }}
        />

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#121218] border border-white/[0.08] p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`min-h-[40px] rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'text' ? 'bg-[#2DD4BF] text-black' : 'text-[#9A9AA6] hover:text-white'
            }`}
          >
            <Type className="w-4 h-4" />
            <span>قصة نصية</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!imageUrl) fileRef.current?.click();
              else setMode('image');
            }}
            className={`min-h-[40px] rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'image' ? 'bg-[#F5B82E] text-black' : 'text-[#9A9AA6] hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>صورة من الجوال</span>
          </button>
        </div>

        {/* Live Story Preview Canvas */}
        <div
          className={`relative aspect-[4/5] max-h-[300px] w-full mx-auto rounded-3xl overflow-hidden border border-white/10 shadow-[0_14px_34px_rgba(0,0,0,0.5)] flex items-center justify-center p-5 ${activeBg.className}`}
        >
          {mode === 'image' && imageUrl ? (
            <>
              <img
                src={imageUrl}
                alt="معاينة القصة"
                className="absolute inset-0 w-full h-full object-cover"
              />
              {text.trim() && (
                <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/65 backdrop-blur-md border border-white/15 px-3.5 py-2.5 text-center">
                  <p className="text-xs font-extrabold text-white leading-relaxed whitespace-pre-wrap">
                    {text}
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute top-3 left-3 min-h-[32px] px-3 rounded-full bg-black/70 border border-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>تغيير</span>
              </button>
            </>
          ) : mode === 'image' ? (
            <button
              type="button"
              disabled={processingImg}
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center gap-2.5 text-center text-[#D4D4DC] cursor-pointer"
            >
              <span className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                <Plus className="w-6 h-6 text-[#F5B82E]" />
              </span>
              <span className="text-sm font-extrabold">
                {processingImg ? 'جاري تجهيز الصورة...' : 'اضغط لاختيار صورة من جوالك'}
              </span>
              <span className="text-[11px] text-[#9A9AA6]">JPG / PNG / WEBP</span>
            </button>
          ) : (
            <p
              className={`text-center text-lg sm:text-xl font-black leading-relaxed whitespace-pre-wrap break-words ${activeBg.textClass}`}
            >
              {text.trim() || 'اكتب لحظتك السريعة هنا...'}
            </p>
          )}
        </div>

        {/* Color Theme Picker (for text mode) */}
        {mode === 'text' && (
          <div className="flex items-center justify-center gap-2.5">
            {STORY_BG_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={s.label}
                onClick={() => setBgStyle(s.id)}
                className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                  bgStyle === s.id
                    ? 'scale-110 border-white shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                    : 'border-white/15 hover:scale-105'
                }`}
                style={{ backgroundColor: s.swatchHex }}
              />
            ))}
          </div>
        )}

        <textarea
          rows={2}
          maxLength={240}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            mode === 'image' ? 'إضافة تعليق اختياري على الصورة...' : 'اكتب نص القصة (حتى 240 حرفاً)...'
          }
          className="w-full bg-[#1B1B24] border border-white/10 focus:border-[#2DD4BF] rounded-2xl p-3 text-sm text-white outline-none resize-none"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <SecondaryButton variant="neutral" size="lg" onClick={onClose}>
            إلغاء
          </SecondaryButton>
          <GoldButton
            type="submit"
            size="lg"
            disabled={posting || processingImg || (!text.trim() && !(mode === 'image' && imageUrl))}
          >
            <Send className="w-4 h-4" />
            <span>{posting ? 'جاري النشر...' : 'نشر القصة'}</span>
          </GoldButton>
        </div>
      </form>
    </BottomSheetModal>
  );
};

export interface StoryAuthorGroup {
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorVipLevel: number;
  authorFrameId: string;
  stories: StoryItem[];
}

export const StoryViewerModal: React.FC<{
  open: boolean;
  groups: StoryAuthorGroup[];
  initialAuthorId: string | null;
  currentProfile: UserProfile;
  onClose: () => void;
  onSeen: (storyId: string) => void;
  onDelete: (storyId: string) => Promise<void>;
  onReplyToAuthor: (authorId: string, authorName: string) => void;
  onOpenProfile: (authorId: string) => void;
}> = ({
  open,
  groups,
  initialAuthorId,
  currentProfile,
  onClose,
  onSeen,
  onDelete,
  onReplyToAuthor,
  onOpenProfile,
}) => {
  const [groupIdx, setGroupIdx] = useState(0);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open || !initialAuthorId) return;
    const found = groups.findIndex((g) => g.authorId === initialAuthorId);
    setGroupIdx(found >= 0 ? found : 0);
    setStoryIdx(0);
    setProgress(0);
    setPaused(false);
  }, [open, initialAuthorId, groups.length]);

  const activeGroup = groups[groupIdx] || null;
  const activeStory = activeGroup?.stories[storyIdx] || null;

  useEffect(() => {
    if (!open || !activeStory) return;
    onSeen(activeStory.id);
  }, [open, activeStory?.id]);

  const goNext = () => {
    if (!activeGroup) {
      onClose();
      return;
    }
    if (storyIdx + 1 < activeGroup.stories.length) {
      setStoryIdx((i) => i + 1);
      setProgress(0);
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  useEffect(() => {
    if (!open || !activeStory || paused || deleting) return;
    const stepMs = 80;
    const inc = (stepMs / STORY_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + inc >= 100) {
          goNext();
          return 0;
        }
        return prev + inc;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [open, activeStory?.id, paused, deleting, groupIdx, storyIdx, groups.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') goNext();
      if (e.key === 'ArrowRight') goPrev();
      if (e.key === ' ') setPaused((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, groupIdx, storyIdx, groups.length]);

  if (!open || !activeGroup || !activeStory) return null;

  const bgSpec = STORY_BG_STYLES.find((s) => s.id === activeStory.bgStyle) || STORY_BG_STYLES[0];
  const canDelete =
    activeStory.authorId === currentProfile.id ||
    isAppAdmin(currentProfile, auth.currentUser?.email);
  const isOwn = activeStory.authorId === currentProfile.id;

  const handleDeleteCurrent = async () => {
    setDeleting(true);
    try {
      await onDelete(activeStory.id);
      if (activeGroup.stories.length <= 1 && groups.length <= 1) {
        onClose();
      } else {
        setStoryIdx(0);
        setProgress(0);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="عرض القصة"
      className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center p-0 sm:p-4"
    >
      <div
        className={`relative w-full h-dvh sm:h-[86dvh] sm:max-w-[430px] sm:rounded-[30px] overflow-hidden border-0 sm:border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col ${bgSpec.className}`}
      >
        {/* Background Photo */}
        {activeStory.imageUrl && (
          <img
            src={activeStory.imageUrl}
            alt={activeStory.text || activeStory.authorName}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Top gradient scrim for readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 to-transparent z-10"
        />

        {/* Progress Bars + Header */}
        <header className="relative z-20 pt-[max(0.85rem,env(safe-area-inset-top))] px-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5">
            {activeGroup.stories.map((st, idx) => (
              <div
                key={st.id}
                className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  className="h-full bg-white rounded-full transition-[width] duration-75 ease-linear"
                  style={{
                    width:
                      idx < storyIdx
                        ? '100%'
                        : idx === storyIdx
                          ? `${Math.min(100, progress)}%`
                          : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(activeStory.authorId);
              }}
              className="flex items-center gap-2.5 text-right min-w-0 cursor-pointer"
            >
              <GoldAvatar
                url={activeStory.authorAvatar}
                name={activeStory.authorName}
                size="xs"
                frameId={activeStory.authorFrameId}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <VipUsername
                    name={activeStory.authorName}
                    vipLevel={activeStory.authorVipLevel}
                    className="font-extrabold text-xs"
                  />
                  <VipBadge level={activeStory.authorVipLevel} size="xs" />
                </div>
                <p className="text-[10px] text-white/75">{formatTimeAgo(activeStory.createdAt)}</p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'متابعة' : 'إيقاف مؤقت'}
                className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              {canDelete && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeleteCurrent()}
                  aria-label="حذف القصة"
                  className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md text-[#FF8C90] hover:bg-[#EF4444]/30 flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Center Content + Tap Zones */}
        <div className="relative z-10 flex-1 flex items-center justify-center px-6">
          {!activeStory.imageUrl && activeStory.text && (
            <p
              className={`text-center text-2xl font-black leading-relaxed whitespace-pre-wrap break-words drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] ${bgSpec.textClass}`}
            >
              {activeStory.text}
            </p>
          )}

          {activeStory.imageUrl && activeStory.text && (
            <div className="self-end mb-4 w-full rounded-2xl bg-black/60 backdrop-blur-md border border-white/15 px-4 py-3 text-center">
              <p className="text-sm font-extrabold text-white leading-relaxed whitespace-pre-wrap">
                {activeStory.text}
              </p>
            </div>
          )}

          {/* RTL-aware Prev / Next Tap Targets */}
          <button
            type="button"
            aria-label="القصة السابقة"
            onClick={goPrev}
            className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 text-white items-center justify-center cursor-pointer z-20"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="القصة التالية"
            onClick={goNext}
            className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 text-white items-center justify-center cursor-pointer z-20"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Invisible tap zones for mobile */}
          <button
            type="button"
            aria-label="السابقة"
            onClick={goPrev}
            className="sm:hidden absolute inset-y-0 right-0 w-1/3 z-10 cursor-pointer"
          />
          <button
            type="button"
            aria-label="التالية"
            onClick={goNext}
            className="sm:hidden absolute inset-y-0 left-0 w-2/3 z-10 cursor-pointer"
          />
        </div>

        {/* Footer */}
        <footer className="relative z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-xs font-bold text-white/90 tabular-nums">
            <Eye className="w-3.5 h-3.5 text-[#2DD4BF]" />
            <span>{activeStory.viewsCount || 0} مشاهدة</span>
          </div>

          {!isOwn && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplyToAuthor(activeStory.authorId, activeStory.authorName);
              }}
              className="min-h-[40px] px-4 rounded-full bg-[#2DD4BF] text-black text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_18px_rgba(45,212,191,0.3)] active:scale-95 transition-transform cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>رد في الخاص</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
