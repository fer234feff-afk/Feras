import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Image as ImageIcon, ImagePlus, Lock, Radio, RotateCcw, Type, X } from 'lucide-react';
import dominoImg from '../../assets/images/toptop_domino_game_1796691410078.jpg';
import ludoImg from '../../assets/images/toptop_ludo_game_1796691409070.jpg';
import partyImg from '../../assets/images/toptop_party_stage_1796691410908.jpg';
import unoImg from '../../assets/images/toptop_uno_cards_1796691410598.jpg';
import { VoiceRoom } from '../../types/app';
import { GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';

export const ROOM_LOGO_PRESETS = [
  { id: 'default', label: 'افتراضي', url: '' },
  { id: 'ludo', label: 'لودو', url: ludoImg },
  { id: 'domino', label: 'دومينو', url: dominoImg },
  { id: 'uno', label: 'أونو', url: unoImg },
];

export const ROOM_COVER_BANNERS = [
  { id: 'none', label: 'بدون غلاف', url: '' },
  { id: 'party', label: 'حفلة', url: partyImg },
  { id: 'ludo', label: 'لودو', url: ludoImg },
  { id: 'domino', label: 'دومينو', url: dominoImg },
];

export async function compressRoomImageFile(
  file: File,
  aspect: 'square' | 'wide' = 'square'
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('objectUrl failed'));
      el.src = objectUrl;
    });
  } catch {
    URL.revokeObjectURL(objectUrl);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
      reader.readAsDataURL(file);
    });
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('صيغة الصورة غير مدعومة.'));
      el.src = dataUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;

  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;

  if (aspect === 'square') {
    const minSide = Math.min(natW, natH);
    sx = (natW - minSide) / 2;
    sy = (natH - minSide) / 2;
    sw = minSide;
    sh = minSide;
  } else {
    const targetRatio = 16 / 9;
    const sourceRatio = natW / natH;
    if (sourceRatio > targetRatio) {
      sw = natH * targetRatio;
      sx = (natW - sw) / 2;
    } else {
      sh = natW / targetRatio;
      sy = (natH - sh) / 2;
    }
  }

  const attempts: Array<{ width: number; height: number; quality: number }> =
    aspect === 'square'
      ? [
          { width: 256, height: 256, quality: 0.82 },
          { width: 256, height: 256, quality: 0.66 },
          { width: 256, height: 256, quality: 0.5 },
          { width: 192, height: 192, quality: 0.66 },
          { width: 192, height: 192, quality: 0.5 },
          { width: 144, height: 144, quality: 0.55 },
        ]
      : [
          { width: 640, height: 360, quality: 0.8 },
          { width: 640, height: 360, quality: 0.64 },
          { width: 512, height: 288, quality: 0.64 },
          { width: 512, height: 288, quality: 0.48 },
          { width: 416, height: 234, quality: 0.52 },
          { width: 320, height: 180, quality: 0.5 },
        ];

  const canvas = document.createElement('canvas');
  for (const { width, height, quality } of attempts) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر معالجة الصورة.');
    ctx.fillStyle = '#18181F';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length <= 75000) {
      return out;
    }
  }

  throw new Error('تعذر ضغط الصورة بما يكفي، جرّب صورة أخرى.');
}

export const RoomEditAppearanceModal: React.FC<{
  open: boolean;
  onClose: () => void;
  room: VoiceRoom;
  roomShortId: string;
  onSave: (params: { title: string; logoUrl: string; coverUrl: string }) => Promise<void>;
}> = ({ open, onClose, room, roomShortId, onSave }) => {
  const { showToast } = useToast();

  const [editTitle, setEditTitle] = useState(room.title);
  const [editLogoUrl, setEditLogoUrl] = useState(room.logoUrl || '');
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [logoPreviewError, setLogoPreviewError] = useState(false);

  const [editCoverUrl, setEditCoverUrl] = useState(room.coverUrl || '');
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [coverPreviewError, setCoverPreviewError] = useState(false);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setEditTitle(room.title);
    setEditLogoUrl(room.logoUrl || '');
    setLogoUrlInput(room.logoUrl && room.logoUrl.startsWith('http') ? room.logoUrl : '');
    setLogoPreviewError(false);
    setEditCoverUrl(room.coverUrl || '');
    setCoverUrlInput(room.coverUrl && room.coverUrl.startsWith('http') ? room.coverUrl : '');
    setCoverPreviewError(false);
  }, [open, room.title, room.logoUrl, room.coverUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isDirty = useMemo(() => {
    return (
      editTitle.trim() !== room.title.trim() ||
      editLogoUrl !== (room.logoUrl || '') ||
      editCoverUrl !== (room.coverUrl || '')
    );
  }, [editTitle, editLogoUrl, editCoverUrl, room.title, room.logoUrl, room.coverUrl]);

  if (!open) return null;

  const handleFilePicked = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('الرجاء اختيار ملف صورة صالح.', 'error');
      return;
    }

    if (target === 'logo') {
      setUploadingLogo(true);
      try {
        const compressed = await compressRoomImageFile(file, 'square');
        setLogoPreviewError(false);
        setEditLogoUrl(compressed);
        setLogoUrlInput('');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر تحميل الشعار.';
        showToast(msg, 'error');
      } finally {
        setUploadingLogo(false);
      }
    } else {
      setUploadingCover(true);
      try {
        const compressed = await compressRoomImageFile(file, 'wide');
        setCoverPreviewError(false);
        setEditCoverUrl(compressed);
        setCoverUrlInput('');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر تحميل صورة الغلاف.';
        showToast(msg, 'error');
      } finally {
        setUploadingCover(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      showToast('اسم الغرفة لا يمكن أن يكون فارغاً.', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        title: cleanTitle,
        logoUrl: editLogoUrl.trim(),
        coverUrl: editCoverUrl.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const effectiveLogoSrc =
    !logoPreviewError && editLogoUrl
      ? editLogoUrl
      : !coverPreviewError && editCoverUrl
        ? editCoverUrl
        : partyImg;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تعديل إعدادات الغرفة"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-[fadeIn_0.18s_ease-out]"
        onClick={onClose}
      />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative z-10 w-full md:max-w-lg max-h-[92dvh] flex flex-col bg-[#14141A] border-t md:border border-white/[0.08] rounded-t-[26px] md:rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden animate-[sheetSlideUp_0.22s_cubic-bezier(0.16,1,0.3,1)] md:animate-[modalScaleIn_0.2s_cubic-bezier(0.16,1,0.3,1)]"
      >
        {/* Header */}
        <header className="shrink-0 px-4 pt-2.5 pb-3 border-b border-white/[0.06] bg-[#181820]/95">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5 md:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white truncate">
                تعديل إعدادات الغرفة
              </h3>
              <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                تغيير العنوان وشعار الغرفة وصورة الغلاف مباشرة
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-11 h-11 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          {/* Live Room Header & Cover Preview */}
          <div className="relative h-32 rounded-2xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#1C2A2E] via-[#171722] to-[#111116]">
            {editCoverUrl && !coverPreviewError && (
              <img
                src={editCoverUrl}
                alt="معاينة غلاف الغرفة"
                referrerPolicy="no-referrer"
                onLoad={() => setCoverPreviewError(false)}
                onError={() => setCoverPreviewError(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />

            <div className="relative z-10 h-full p-3.5 flex items-end justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 rounded-2xl overflow-hidden border border-white/20 bg-[#22222B] shadow-lg shrink-0">
                  <img
                    src={effectiveLogoSrc}
                    alt="معاينة شعار الغرفة"
                    referrerPolicy="no-referrer"
                    onLoad={() => setLogoPreviewError(false)}
                    onError={() => {
                      if (editLogoUrl) setLogoPreviewError(true);
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 text-right">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-extrabold text-white truncate max-w-[210px]">
                      {editTitle.trim() || 'اسم الغرفة'}
                    </p>
                    {room.isPrivate && <Lock className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />}
                  </div>
                  <p className="text-[11px] font-bold text-[#C8C8D4] flex items-center gap-1.5 mt-0.5 tabular-nums">
                    <Radio className="w-3 h-3 text-[#34D399]" />
                    <span>ID {roomShortId}</span>
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#9A9AA6] shrink-0">معاينة</span>
            </div>
          </div>

          {/* 1. Title Input */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="room-direct-title"
                className="text-xs font-extrabold text-[#D4D4DC] flex items-center gap-1.5"
              >
                <Type className="w-3.5 h-3.5 text-[#2DD4BF]" />
                <span>عنوان الغرفة</span>
              </label>
              <span className="text-[11px] font-semibold text-[#7C7C88] tabular-nums">
                {editTitle.trim().length} / 60
              </span>
            </div>
            <input
              id="room-direct-title"
              type="text"
              maxLength={60}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="اكتب عنوان الغرفة..."
              className="w-full min-h-[46px] bg-[#1C1C24] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm font-bold text-white placeholder:text-[#6E6E7C] outline-none transition-colors"
            />
          </section>

          <div className="h-px bg-white/[0.06]" />

          {/* 2. Room Logo Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#D4D4DC] flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[#2DD4BF]" />
                <span>شعار الغرفة</span>
              </span>
              {editLogoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setEditLogoUrl('');
                    setLogoUrlInput('');
                    setLogoPreviewError(false);
                  }}
                  className="text-[11px] font-bold text-[#9A9AA6] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>استعادة الافتراضي</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3.5">
              <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-[#1C1C24] border border-white/10 shrink-0">
                <img
                  src={!logoPreviewError && editLogoUrl ? editLogoUrl : partyImg}
                  alt="شعار الغرفة"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFilePicked(e, 'logo')}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/25 border border-[#2DD4BF]/35 text-[#2DD4BF] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{uploadingLogo ? 'جاري التحميل...' : 'اختيار شعار من الجهاز'}</span>
                </button>
              </div>
            </div>

            {logoPreviewError && editLogoUrl && (
              <p className="text-xs font-bold text-[#FF8C90]">
                تعذّر عرض رابط الشعار — تأكد من أنه رابط صورة مباشر (JPG / PNG) أو ارفع صورة.
              </p>
            )}

            <input
              type="text"
              inputMode="url"
              maxLength={2000}
              dir="ltr"
              value={logoUrlInput}
              onChange={(e) => {
                const val = e.target.value;
                setLogoPreviewError(false);
                setLogoUrlInput(val);
                setEditLogoUrl(val.trim());
              }}
              placeholder="أو الصق رابط الشعار https://..."
              className="w-full min-h-[42px] bg-[#1C1C24] border border-white/10 focus:border-[#2DD4BF] rounded-xl px-3.5 text-xs text-white placeholder:text-[#6E6E7C] outline-none"
            />

            <div className="grid grid-cols-4 gap-2">
              {ROOM_LOGO_PRESETS.map((preset) => {
                const active = editLogoUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setLogoPreviewError(false);
                      setEditLogoUrl(preset.url);
                      setLogoUrlInput('');
                    }}
                    className={`relative h-14 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                      active
                        ? 'border-[#2DD4BF] ring-2 ring-[#2DD4BF]/40'
                        : 'border-white/10 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={preset.url || partyImg}
                      alt={preset.label}
                      className="w-full h-full object-cover"
                    />
                    {active && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#2DD4BF] text-black flex items-center justify-center">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[10px] font-bold text-white py-0.5 text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-px bg-white/[0.06]" />

          {/* 3. Cover Image Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#D4D4DC] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#F5B82E]" />
                <span>صورة الغلاف</span>
              </span>
              {editCoverUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setEditCoverUrl('');
                    setCoverUrlInput('');
                    setCoverPreviewError(false);
                  }}
                  className="text-[11px] font-bold text-[#9A9AA6] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إزالة الغلاف</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3.5">
              <div className="relative w-28 h-16 rounded-xl overflow-hidden bg-[#1C1C24] border border-white/10 shrink-0 flex items-center justify-center">
                {editCoverUrl && !coverPreviewError ? (
                  <img
                    src={editCoverUrl}
                    alt="صورة الغلاف"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] font-bold text-[#7C7C88]">بدون غلاف</span>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFilePicked(e, 'cover')}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#F5B82E]/15 hover:bg-[#F5B82E]/25 border border-[#F5B82E]/35 text-[#F5B82E] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{uploadingCover ? 'جاري التحميل...' : 'اختيار غلاف من الجهاز'}</span>
                </button>
              </div>
            </div>

            {coverPreviewError && editCoverUrl && (
              <p className="text-xs font-bold text-[#FF8C90]">
                تعذّر عرض رابط الغلاف — تأكد من أنه رابط صورة مباشر أو ارفع صورة من جهازك.
              </p>
            )}

            <input
              type="text"
              inputMode="url"
              maxLength={2000}
              dir="ltr"
              value={coverUrlInput}
              onChange={(e) => {
                const val = e.target.value;
                setCoverPreviewError(false);
                setCoverUrlInput(val);
                setEditCoverUrl(val.trim());
              }}
              placeholder="أو الصق رابط الغلاف https://..."
              className="w-full min-h-[42px] bg-[#1C1C24] border border-white/10 focus:border-[#F5B82E] rounded-xl px-3.5 text-xs text-white placeholder:text-[#6E6E7C] outline-none"
            />

            <div className="grid grid-cols-4 gap-2">
              {ROOM_COVER_BANNERS.map((preset) => {
                const active = editCoverUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCoverPreviewError(false);
                      setEditCoverUrl(preset.url);
                      setCoverUrlInput('');
                    }}
                    className={`relative h-14 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                      active
                        ? 'border-[#F5B82E] ring-2 ring-[#F5B82E]/40'
                        : 'border-white/10 opacity-80 hover:opacity-100'
                    }`}
                  >
                    {preset.url ? (
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#1C2A2E] to-[#141418]" />
                    )}
                    {active && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#F5B82E] text-black flex items-center justify-center">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[10px] font-bold text-white py-0.5 text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Bottom CTA */}
        <footer className="shrink-0 px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] border-t border-white/[0.06] bg-[#16161C]/95 flex items-center gap-2.5">
          <SecondaryButton
            type="button"
            variant="neutral"
            onClick={onClose}
            className="min-w-[96px]"
          >
            إلغاء
          </SecondaryButton>
          <GoldButton
            type="submit"
            size="lg"
            disabled={!isDirty || !editTitle.trim() || saving || uploadingLogo || uploadingCover}
            className="flex-1"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </GoldButton>
        </footer>
      </form>
    </div>
  );
};
