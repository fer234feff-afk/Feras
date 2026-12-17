import React, { useEffect, useMemo, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { appleProvider, auth, googleProvider } from '../../firebase';
import { getPublicAppUrl } from '../../types/app';
import { GoldButton, SecondaryButton, useToast } from '../ui/LuxUI';
import { PWAInstallButton } from '../ui/PWAInstallButton';

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /(WhatsApp|Snapchat|Instagram|FBAN|FBAV|FB_IAB|TikTok|BytedanceWebview|Twitter|Line\/|MicroMessenger)/i.test(
    ua
  );
}

function mapAuthError(err: unknown): string {
  const code = (err && typeof err === 'object' && 'code' in err ? String(err.code) : '') || '';
  const msg = err instanceof Error ? err.message : '';
  if (
    code.includes('popup-closed-by-user') ||
    code.includes('cancelled-popup-request') ||
    msg.includes('popup-closed-by-user')
  ) {
    return '';
  }
  if (code.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `النطاق (${host}) غير مضاف في Authorized Domains داخل Firebase Authentication. استخدم البريد الإلكتروني أدناه أو أضف النطاق في إعدادات Firebase.`;
  }
  if (code.includes('popup-blocked')) {
    return 'المتصفح منع نافذة تسجيل الدخول. افتح الرابط في Safari أو Chrome أو سجّل عبر البريد الإلكتروني أعلاه.';
  }
  if (code.includes('operation-not-supported-in-this-environment')) {
    return 'متصفح التطبيق الداخلي لا يدعم النوافذ المنبثقة. افتح الرابط في Safari أو Chrome أو سجّل بالبريد الإلكتروني.';
  }
  if (code.includes('network-request-failed')) {
    return 'تعذّر الاتصال بخادم الحسابات، تأكد من الإنترنت وحاول مرة أخرى.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'هذه الطريقة غير مفعّلة بعد في Firebase Console لهذا المشروع.';
  }
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (code.includes('invalid-email')) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (code.includes('email-already-in-use')) {
    return 'هذا البريد مسجّل مسبقاً، جرّب تسجيل الدخول.';
  }
  if (code.includes('weak-password')) {
    return 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.';
  }
  if (code.includes('too-many-requests')) {
    return 'محاولات كثيرة متتالية، انتظر قليلاً ثم حاول مرة أخرى.';
  }
  if (code.includes('account-exists-with-different-credential')) {
    return 'هذا البريد مرتبط بطريقة دخول أخرى (مثل Google)، سجّل دخولك بها.';
  }
  return 'تعذّر إتمام العملية، تأكد من البيانات وحاول مرة أخرى.';
}

export const AuthGate: React.FC<{
  unverifiedUser?: User | null;
  onCheckVerified?: () => Promise<boolean>;
}> = ({ unverifiedUser = null, onCheckVerified }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const { showToast } = useToast();
  const isInAppBrowser = useMemo(() => detectInAppBrowser(), []);

  useEffect(() => {
    void getRedirectResult(auth).catch((err) => {
      const text = mapAuthError(err);
      if (text) showToast(text, 'error');
    });
  }, [showToast]);

  const handleSocialLogin = async (providerKind: 'google' | 'apple') => {
    if (isInAppBrowser) {
      showToast('متصفح واتساب يمنع تسجيل الدخول بـ Google. يرجى استخدام البريد الإلكتروني وكلمة المرور أدناه أو فتح الرابط في Safari.', 'error');
      return;
    }
    const provider = providerKind === 'google' ? googleProvider : appleProvider;
    setLoadingKey(providerKind);
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err && typeof err === 'object' && 'code' in err ? String(err.code) : '') || '';
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (
        isTopWindow &&
        (code.includes('popup-blocked') || code.includes('operation-not-supported-in-this-environment'))
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          const redirectText = mapAuthError(redirectErr);
          if (redirectText) showToast(redirectText, 'error');
        }
      } else {
        const text = mapAuthError(err);
        if (text) showToast(text, 'error');
      }
    } finally {
      setLoadingKey(null);
    }
  };

  const handleInstantGuestLogin = () => {
    setLoadingKey('guest');
    try {
      const guestId = `guest_${Math.random().toString(36).slice(2, 10)}`;
      const guestProfile = {
        id: guestId,
        publicId: Math.floor(Math.random() * 900000 + 100000),
        displayName: `زائر_${Math.floor(Math.random() * 9000 + 1000)}`,
        avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
        bio: 'عضو ضيف في FFF KSA',
        vipPoints: 0,
        activeFrameId: 'frame_gold',
        activeEntryEffectId: '',
        role: 'member',
        isBanned: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const guestWallet = {
        userId: guestId,
        balance: 1000,
        subscriptionTier: 'none',
        subscriptionExpiresAtMs: 0,
        lastDailyClaimDate: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem('fff_guest_profile', JSON.stringify(guestProfile));
      localStorage.setItem('fff_guest_wallet', JSON.stringify(guestWallet));
      showToast('تم الدخول كضيف بنجاح!', 'success');
      window.setTimeout(() => {
        window.location.reload();
      }, 400);
    } catch {
      showToast('تعذر تسجيل الدخول كضيف.', 'error');
      setLoadingKey(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      showToast('أدخل البريد الإلكتروني وكلمة المرور.', 'error');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      showToast('كلمة المرور يجب أن تكون 6 أحرف على الأقل.', 'error');
      return;
    }

    setLoadingKey('email');
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const cleanName = displayName.trim().slice(0, 40);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        await sendEmailVerification(cred.user);
        showToast('تم إنشاء الحساب! أرسلنا رابط التفعيل إلى بريدك الإلكتروني.', 'success');
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      const text = mapAuthError(err);
      if (text) showToast(text, 'error');
    } finally {
      setLoadingKey(null);
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      showToast('اكتب بريدك الإلكتروني أولاً لإرسال رابط استعادة كلمة المرور.', 'error');
      return;
    }
    setLoadingKey('reset');
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      showToast('تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني.', 'success');
    } catch (err) {
      const text = mapAuthError(err);
      if (text) showToast(text, 'error');
    } finally {
      setLoadingKey(null);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-[#0A0A0F] relative overflow-hidden flex items-center justify-center p-5">
        <div className="pointer-events-none absolute -top-36 right-1/2 translate-x-1/2 w-[540px] h-[540px] rounded-full bg-[#D4AF37]/15 blur-[130px]" />
        <div className="relative z-10 w-full max-w-md bg-[#15141C]/90 border border-[#D4AF37]/30 rounded-3xl p-7 md:p-9 shadow-[0_24px_80px_rgba(0,0,0,0.7)] backdrop-blur-xl text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 flex items-center justify-center">
            <Mail className="w-8 h-8 text-[#2DD4BF]" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-white">تأكيد البريد الإلكتروني</h1>
            <p className="text-sm text-[#9A96A6] leading-relaxed">
              أرسلنا رابط التفعيل إلى{' '}
              <strong className="text-[#F5DE9A]" dir="ltr">
                {unverifiedUser.email || 'بريدك الإلكتروني'}
              </strong>
              . افتح الرسالة واضغط على رابط التفعيل (تحقق أيضاً من مجلد الرسائل غير المرغوب فيها).
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <GoldButton
              size="lg"
              className="w-full"
              disabled={loadingKey !== null}
              onClick={async () => {
                if (!onCheckVerified) return;
                setLoadingKey('verify');
                try {
                  const ok = await onCheckVerified();
                  if (!ok) {
                    showToast('لم يتم تأكيد البريد بعد، اضغط رابط التفعيل في بريدك أولاً.', 'error');
                  }
                } finally {
                  setLoadingKey(null);
                }
              }}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loadingKey === 'verify' ? 'جاري التحقق...' : 'تم التفعيل — دخول الآن'}</span>
            </GoldButton>

            <SecondaryButton
              variant="neutral"
              className="w-full"
              disabled={loadingKey !== null}
              onClick={async () => {
                setLoadingKey('resend');
                try {
                  await sendEmailVerification(unverifiedUser);
                  showToast('تمت إعادة إرسال رابط التفعيل.', 'success');
                } catch (err) {
                  const text = mapAuthError(err);
                  if (text) showToast(text, 'error');
                } finally {
                  setLoadingKey(null);
                }
              }}
            >
              <RefreshCw className="w-4 h-4 text-[#2DD4BF]" />
              <span>{loadingKey === 'resend' ? 'جاري الإرسال...' : 'إعادة إرسال رابط التفعيل'}</span>
            </SecondaryButton>

            <SecondaryButton
              variant="danger"
              className="w-full"
              disabled={loadingKey !== null}
              onClick={() => void signOut(auth)}
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج / استخدام حساب آخر</span>
            </SecondaryButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0F] relative overflow-hidden flex items-center justify-center p-4 sm:p-5">
      <div className="pointer-events-none absolute -top-36 right-1/2 translate-x-1/2 w-[540px] h-[540px] rounded-full bg-[#D4AF37]/15 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-40 left-10 w-[360px] h-[360px] rounded-full bg-[#9C7A1E]/10 blur-[110px]" />

      <div className="relative z-10 w-full max-w-md bg-[#15141C]/90 border border-[#D4AF37]/30 rounded-3xl p-6 md:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.7)] backdrop-blur-xl text-center">
        <div className="w-16 h-16 mx-auto mb-3.5 rounded-full p-[3px] lux-gold-gradient shadow-[0_0_28px_rgba(212,175,55,0.4)]">
          <div className="w-full h-full rounded-full bg-[#0A0A0F] flex items-center justify-center">
            <Crown className="w-8 h-8 text-[#D4AF37]" />
          </div>
        </div>

        <h1 className="font-display text-3xl font-extrabold tracking-widest lux-gold-text mb-1.5">
          FFF KSA
        </h1>
        <p className="text-xs sm:text-sm text-[#9A96A6] leading-relaxed mb-5">
          مجتمع الغرف الصوتية الفاخرة، اللحظات، الهدايا الملكية، ومستويات VIP من 1 إلى 21.
        </p>

        <div className="grid grid-cols-3 gap-2 mb-5 text-[11px]">
          <div className="bg-[#1E1C27]/80 border border-white/5 rounded-2xl p-2.5 flex flex-col items-center gap-1">
            <Mic className="w-4 h-4 text-[#D4AF37]" />
            <span className="font-bold text-[#F7F3E8]">16 مقعد مايك</span>
          </div>
          <div className="bg-[#1E1C27]/80 border border-white/5 rounded-2xl p-2.5 flex flex-col items-center gap-1">
            <Sparkles className="w-4 h-4 text-[#F5DE9A]" />
            <span className="font-bold text-[#F7F3E8]">VIP 1 – 21</span>
          </div>
          <div className="bg-[#1E1C27]/80 border border-white/5 rounded-2xl p-2.5 flex flex-col items-center gap-1">
            <Users className="w-4 h-4 text-[#3DD68C]" />
            <span className="font-bold text-[#F7F3E8]">دردشة ولحظات</span>
          </div>
        </div>

        {isInAppBrowser && (
          <div className="mb-4 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-right space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#F5DE9A]">
              <ExternalLink className="w-4 h-4 shrink-0 text-[#F59E0B]" />
              <span>فتحت الرابط من داخل تطبيق محادثة</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#E4E4EA]">
              للدخول بحساب Google واستخدام المايك بحرية، اضغط القائمة <strong className="text-white">•••</strong> واختر{' '}
              <strong className="text-white">فتح في Safari / Chrome</strong>، أو انسخ الرابط وافتحه في المتصفح.
            </p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(getPublicAppUrl());
                  showToast('تم نسخ رابط التطبيق، افتحه في Safari أو Chrome', 'success');
                } catch {
                  showToast('انسخ الرابط من الأعلى وافتحه في Safari أو Chrome', 'gold');
                }
              }}
              className="w-full min-h-[34px] rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>نسخ رابط التطبيق لفتحه في المتصفح</span>
            </button>
          </div>
        )}

        {/* Instant Guest One-Tap Login for Friends */}
        <div className="mb-4">
          <GoldButton
            size="lg"
            disabled={loadingKey !== null}
            onClick={() => void handleInstantGuestLogin()}
            className="w-full shadow-[0_0_24px_rgba(212,175,55,0.35)]"
          >
            <Sparkles className="w-4 h-4 text-black" />
            <span className="font-black">
              {loadingKey === 'guest' ? 'جاري الدخول...' : 'دخول سريع كضيف (انضمام فوري)'}
            </span>
          </GoldButton>
        </div>

        {/* Mode Switcher: Login vs Register */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#0E0E14] border border-white/[0.06] rounded-2xl p-1 mb-4">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[#2DD4BF]/15 text-[#2DD4BF] border border-[#2DD4BF]/35'
                : 'text-[#9A9AA6] hover:text-white'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`min-h-[38px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[#2DD4BF]/15 text-[#2DD4BF] border border-[#2DD4BF]/35'
                : 'text-[#9A9AA6] hover:text-white'
            }`}
          >
            إنشاء حساب جديد
          </button>
        </div>

        {/* Email & Password Form */}
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5 text-right">
          {mode === 'register' && (
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="الاسم المستعار"
                className="w-full min-h-[44px] bg-[#101016] border border-white/[0.08] focus:border-[#D4AF37] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              dir="ltr"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[44px] bg-[#101016] border border-white/[0.08] focus:border-[#D4AF37] rounded-2xl pr-10 pl-4 text-sm text-white text-left outline-none"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              required
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة المرور"
              className="w-full min-h-[44px] bg-[#101016] border border-white/[0.08] focus:border-[#D4AF37] rounded-2xl pr-10 pl-10 text-sm text-white text-left outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7C7C88] hover:text-white cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {mode === 'login' && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={loadingKey !== null}
                onClick={() => void handleResetPassword()}
                className="text-[11px] font-bold text-[#2DD4BF] hover:underline cursor-pointer"
              >
                نسيت كلمة المرور؟
              </button>
            </div>
          )}

          <GoldButton
            type="submit"
            size="lg"
            disabled={loadingKey !== null}
            className="w-full"
          >
            {loadingKey === 'email'
              ? 'جاري المعالجة...'
              : mode === 'register'
              ? 'إنشاء الحساب'
              : 'دخول بالبريد الإلكتروني'}
          </GoldButton>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-white/[0.08]" />
          <span className="text-[11px] font-bold text-[#7C7C88]">أو الدخول السريع عبر</span>
          <div className="h-px flex-1 bg-white/[0.08]" />
        </div>

        {/* Social Providers: Google & Apple */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={loadingKey !== null}
            onClick={() => void handleSocialLogin('google')}
            className="min-h-[44px] px-4 rounded-2xl bg-white text-[#111116] hover:bg-white/90 font-extrabold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{loadingKey === 'google' ? 'جاري الدخول...' : 'حساب Google'}</span>
          </button>

          <button
            type="button"
            disabled={loadingKey !== null}
            onClick={() => void handleSocialLogin('apple')}
            className="min-h-[44px] px-4 rounded-2xl bg-[#1F1F26] hover:bg-[#2A2A34] border border-white/15 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
            </svg>
            <span>{loadingKey === 'apple' ? 'جاري الدخول...' : 'حساب Apple'}</span>
          </button>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#9A96A6]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>حساب سحابي موثّق مع محفظة ترحيبية 1,000 عملة</span>
        </div>

        <div className="mt-3 flex justify-center">
          <PWAInstallButton variant="inline" />
        </div>
      </div>
    </div>
  );
};
