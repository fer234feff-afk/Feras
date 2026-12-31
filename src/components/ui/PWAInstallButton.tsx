import React, { useState } from 'react';
import { Check, Copy, Download, PlusSquare, Share, Smartphone } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import { getPublicAppUrl } from '../../types/app';
import { BottomSheetModal, MenuListItem, SecondaryButton, useToast } from './LuxUI';

export const PWAInstallButton: React.FC<{
  variant?: 'inline' | 'sidebar' | 'menuItem';
}> = ({ variant = 'inline' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  if (isInstalled) {
    return null;
  }

  const handleCopyLink = async () => {
    const shareUrl = getPublicAppUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast('تم نسخ رابط التطبيق لإرساله لأصدقائك', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('انسخ رابط الصفحة من شريط المتصفح للمشاركة', 'gold');
    }
  };

  const handleTrigger = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowIOSGuide(true);
  };

  if (variant !== 'menuItem' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'menuItem' ? (
        <MenuListItem
          icon={<Smartphone className="w-5 h-5" />}
          iconClass="text-[#2DD4BF]"
          iconBgClass="bg-[#2DD4BF]/12"
          title="تثبيت التطبيق على iPhone / الجوال"
          subtitle={
            isInstallable
              ? 'ثبّت FFF KSA مباشرة على الشاشة الرئيسية'
              : 'طريقة إضافته لـ iOS ومشاركته مع أصدقائك'
          }
          onClick={handleTrigger}
        />
      ) : variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleTrigger}
          className="w-full min-h-[42px] px-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-extrabold text-[#F5DE9A] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {isInstallable ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          <span>{isInstallable ? 'تثبيت التطبيق' : 'إضافة على iPhone'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleTrigger}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/25 border border-[#2DD4BF]/35 text-[#2DD4BF] text-xs font-extrabold transition-colors cursor-pointer"
        >
          {isInstallable ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          <span>{isInstallable ? 'تثبيت التطبيق' : 'إضافة التطبيق إلى iPhone'}</span>
        </button>
      )}

      <BottomSheetModal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        title="تثبيت FFF KSA على الآيفون (iOS)"
        maxWidthClass="md:max-w-md"
      >
        <div className="space-y-4">
          <div className="bg-[#1C1C23] border border-white/[0.07] rounded-2xl p-4 space-y-3 text-sm text-[#E4E4EA]">
            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#2DD4BF]/20 text-[#2DD4BF] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <p className="leading-relaxed">
                افتح رابط التطبيق المنشور في متصفح <strong className="text-white">Safari</strong> على جهاز iPhone.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#2DD4BF]/20 text-[#2DD4BF] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="leading-relaxed flex items-center gap-1.5 flex-wrap">
                <span>اضغط على أيقونة المشاركة</span>
                <Share className="w-4 h-4 text-[#2DD4BF] inline" />
                <span>في شريط Safari السفلي.</span>
              </p>
            </div>
            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#2DD4BF]/20 text-[#2DD4BF] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <p className="leading-relaxed flex items-center gap-1.5 flex-wrap">
                <span>اختر</span>
                <strong className="text-white inline-flex items-center gap-1">
                  <PlusSquare className="w-4 h-4 text-[#F5B82E]" />
                  <span>إضافة إلى الشاشة الرئيسية</span>
                </strong>
                <span>ثم اضغط <strong className="text-white">إضافة</strong> ليظهر كتطبيق مستقل بأيقونة FFF KSA.</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton variant="neutral" onClick={() => void handleCopyLink()}>
              {copied ? <Check className="w-4 h-4 text-[#34D399]" /> : <Copy className="w-4 h-4 text-[#2DD4BF]" />}
              <span>{copied ? 'تم النسخ' : 'نسخ رابط التطبيق'}</span>
            </SecondaryButton>
            <SecondaryButton variant="neutral" onClick={() => setShowIOSGuide(false)}>
              <span>إغلاق</span>
            </SecondaryButton>
          </div>
        </div>
      </BottomSheetModal>
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const wasOfflineRef = React.useRef(false);
  const [showReconnected, setShowReconnected] = useState(false);

  React.useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setShowReconnected(false);
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowReconnected(true);
      const timer = window.setTimeout(() => setShowReconnected(false), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline]);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[80] flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-lg transition-all ${
        isOnline
          ? 'bg-[#10B981] text-[#052E22]'
          : 'bg-[#F59E0B] text-black'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          isOnline ? 'bg-[#052E22]' : 'bg-black animate-pulse'
        }`}
      />
      <span>
        {isOnline
          ? 'تمت استعادة الاتصال بالإنترنت'
          : 'لا يوجد اتصال بالإنترنت — وضع عدم الاتصال'}
      </span>
    </div>
  );
};
