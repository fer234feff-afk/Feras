import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import {
  WARNING_SEVERITY_LABELS,
  adminIssueUserWarning,
} from '../../services/firestoreService';
import {
  UserProfile,
  WarningCategory,
  WarningSeverity,
  formatPublicId,
} from '../../types/app';
import { BottomSheetModal, GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';

const SEVERITY_OPTIONS: Array<{
  id: WarningSeverity;
  label: string;
  desc: string;
  cls: string;
}> = [
  {
    id: 'notice',
    label: 'تنبيه ودي',
    desc: 'تذكير لطيف دون تصعيد',
    cls: 'border-sky-400/35 bg-sky-500/12 text-sky-200',
  },
  {
    id: 'warning',
    label: 'إنذار رسمي',
    desc: 'يُسجل في ملف العضو ويصله إشعار',
    cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  {
    id: 'strike',
    label: 'مخالفة مسجلة',
    desc: 'تُحسب نحو حد الإيقاف التلقائي',
    cls: 'border-orange-500/45 bg-orange-500/15 text-orange-200',
  },
  {
    id: 'temp_ban',
    label: 'إيقاف مؤقت',
    desc: 'يوقف الحساب فوراً مع إشعار أمني',
    cls: 'border-rose-500/50 bg-rose-500/18 text-rose-200',
  },
];

const CATEGORY_OPTIONS: Array<{ id: WarningCategory; label: string }> = [
  { id: 'spam', label: 'إزعاج / سبام' },
  { id: 'harassment', label: 'تحرش أو إساءة' },
  { id: 'hate', label: 'خطاب كراهية' },
  { id: 'sexual', label: 'محتوى غير لائق' },
  { id: 'violence', label: 'عنف أو تهديد' },
  { id: 'other', label: 'مخالفة عامة' },
];

export const IssueWarningSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  actor: UserProfile;
  target: UserProfile | null;
  autoBanStrikeLimit: number;
  initialCategory?: WarningCategory;
  initialReason?: string;
  onIssued?: (result: { strikeNumber: number; autoBanned: boolean }) => void;
}> = ({
  open,
  onClose,
  actor,
  target,
  autoBanStrikeLimit,
  initialCategory = 'spam',
  initialReason = '',
  onIssued,
}) => {
  const [severity, setSeverity] = useState<WarningSeverity>('warning');
  const [category, setCategory] = useState<WarningCategory>(initialCategory);
  const [reason, setReason] = useState(initialReason);
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (!open) return;
    setSeverity('warning');
    setCategory(initialCategory);
    setReason(initialReason);
  }, [open, initialCategory, initialReason, target?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || submitting) return;
    const cleanReason = reason.trim();
    if (!cleanReason) {
      showToast('يرجى كتابة سبب واضح للإنذار.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const result = await adminIssueUserWarning({
        actor,
        target,
        severity,
        category,
        reason: cleanReason,
        autoBanStrikeLimit,
      });
      if (result.autoBanned) {
        showToast(
          `تم تسجيل المخالفة #${result.strikeNumber} وإيقاف حساب ${target.displayName} تلقائياً.`,
          'gold'
        );
      } else {
        showToast(
          `تم إصدار ${WARNING_SEVERITY_LABELS[severity]} (#${result.strikeNumber}) بنجاح.`,
          'success'
        );
      }
      onIssued?.(result);
      onClose();
    } catch {
      showToast('تعذر إصدار الإنذار حالياً، حاول مرة أخرى.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      open={open && Boolean(target)}
      backdropBlur={false}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={target ? `إصدار إنذار لـ ${target.displayName}` : 'إصدار إنذار'}
      subtitle={
        target
          ? `ID ${formatPublicId(target.publicId)} · حد الإيقاف التلقائي: ${autoBanStrikeLimit} مخالفات`
          : undefined
      }
    >
      {target && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-white">
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-white/75">
              مستوى الإجراء
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SEVERITY_OPTIONS.map((opt) => {
                const active = severity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSeverity(opt.id)}
                    className={`rounded-2xl border p-3 text-right transition cursor-pointer ${
                      active
                        ? `${opt.cls} ring-1 ring-white/25`
                        : 'border-white/[0.08] bg-white/[0.03] text-white/70 hover:border-white/20'
                    }`}
                  >
                    <p className="text-xs font-extrabold flex items-center gap-1.5">
                      {opt.id === 'temp_ban' ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{opt.label}</span>
                    </p>
                    <p className="text-[11px] opacity-75 mt-1">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-white/75">
              تصنيف المخالفة
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[34px] px-3 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-white/[0.08] bg-white/[0.03] text-white/60 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="warning-reason-input"
              className="block text-xs font-extrabold text-white/75"
            >
              سبب الإنذار (يصل للعضو في الإشعارات)
            </label>
            <textarea
              id="warning-reason-input"
              rows={3}
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: تكرار رسائل السبام داخل الغرفة الصوتية..."
              className="w-full rounded-2xl bg-white/[0.04] border border-white/10 focus:border-amber-400/60 p-3 text-xs text-white placeholder:text-white/30 outline-none resize-none"
            />
            <p className="text-[11px] text-white/40 text-left tabular-nums">
              {reason.trim().length}/240
            </p>
          </div>

          {(severity === 'strike' || severity === 'temp_ban') && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] text-rose-200 leading-relaxed">
              {severity === 'temp_ban'
                ? 'سيتم إيقاف هذا الحساب فوراً وإرسال إشعار أمني له وتوثيق العملية في سجل الإدارة.'
                : `إذا وصل عدد المخالفات النشطة لهذا العضو إلى ${autoBanStrikeLimit} سيتم إيقاف حسابه تلقائياً (باستثناء حسابات الأدمن).`}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <SecondaryButton
              variant="neutral"
              size="lg"
              disabled={submitting}
              onClick={onClose}
            >
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg" disabled={submitting}>
              {submitting ? 'جاري الإرسال...' : 'إصدار الإنذار'}
            </GoldButton>
          </div>
        </form>
      )}
    </BottomSheetModal>
  );
};
