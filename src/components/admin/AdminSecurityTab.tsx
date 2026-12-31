import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Lock,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import {
  WARNING_SEVERITY_LABELS,
  adminRevokeUserWarning,
  adminUpdateSecurityConfig,
  adminUpdateStaffPermissions,
  subscribeRecentWarnings,
  subscribeStaffPermissions,
} from '../../services/firestoreService';
import {
  APP_PERMISSION_META,
  AppPermissionFlags,
  AppPermissionKey,
  ROLE_DEFAULT_PERMISSIONS,
  SecurityConfig,
  UserProfile,
  UserWarning,
  formatPublicId,
  formatTimeAgo,
} from '../../types/app';
import { GoldButton, useToast } from '../ui/LuxUI';

const WARNING_BADGE_CLS: Record<UserWarning['severity'], string> = {
  notice: 'border-sky-400/35 bg-sky-500/12 text-sky-300',
  warning: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  strike: 'border-orange-500/45 bg-orange-500/15 text-orange-300',
  temp_ban: 'border-rose-500/45 bg-rose-500/18 text-rose-300',
};

const CATEGORY_LABELS: Record<UserWarning['category'], string> = {
  spam: 'سبام',
  harassment: 'إساءة',
  hate: 'كراهية',
  sexual: 'محتوى غير لائق',
  violence: 'عنف أو تهديد',
  other: 'أخرى',
};

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className={`relative w-11 h-6 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 shrink-0 cursor-pointer ${
      checked ? 'bg-teal-400' : 'bg-white/15'
    }`}
  >
    <span
      className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked ? 'left-0.5' : 'left-[22px]'
      }`}
    />
  </button>
);

export const AdminSecurityTab: React.FC<{
  actor: UserProfile;
  securityConfig: SecurityConfig;
  usersById: Record<string, UserProfile>;
}> = ({ actor, securityConfig, usersById }) => {
  const { showToast } = useToast();

  const [draftConfig, setDraftConfig] = useState<Omit<SecurityConfig, 'updatedBy' | 'updatedAt'>>({
    antiSpamEnabled: securityConfig.antiSpamEnabled,
    maxMessagesPer10s: securityConfig.maxMessagesPer10s,
    autoMuteSeconds: securityConfig.autoMuteSeconds,
    blockDuplicateMessages: securityConfig.blockDuplicateMessages,
    blockExternalLinks: securityConfig.blockExternalLinks,
    autoBanStrikeLimit: securityConfig.autoBanStrikeLimit,
  });
  const [savingConfig, setSavingConfig] = useState(false);

  const [selectedRole, setSelectedRole] = useState<'moderator' | 'member'>('moderator');
  const [rolePerms, setRolePerms] = useState<AppPermissionFlags>(
    ROLE_DEFAULT_PERMISSIONS.moderator
  );
  const [savingPerms, setSavingPerms] = useState(false);

  const [recentWarnings, setRecentWarnings] = useState<UserWarning[]>([]);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  useEffect(() => {
    setDraftConfig({
      antiSpamEnabled: securityConfig.antiSpamEnabled,
      maxMessagesPer10s: securityConfig.maxMessagesPer10s,
      autoMuteSeconds: securityConfig.autoMuteSeconds,
      blockDuplicateMessages: securityConfig.blockDuplicateMessages,
      blockExternalLinks: securityConfig.blockExternalLinks,
      autoBanStrikeLimit: securityConfig.autoBanStrikeLimit,
    });
  }, [securityConfig]);

  useEffect(() => {
    const unsub = subscribeStaffPermissions(selectedRole, (perms) => {
      setRolePerms(perms);
    });
    return () => unsub();
  }, [selectedRole]);

  useEffect(() => {
    const unsub = subscribeRecentWarnings((list) => {
      setRecentWarnings(list);
    });
    return () => unsub();
  }, []);

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      await adminUpdateSecurityConfig({ actor, config: draftConfig });
      showToast('تم حفظ سياسة الحماية التلقائية وتفعيلها فوراً.', 'success');
    } catch {
      showToast('تعذر حفظ إعدادات الحماية.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTogglePerm = (key: AppPermissionKey) => {
    setRolePerms((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSavePerms = async () => {
    setSavingPerms(true);
    try {
      await adminUpdateStaffPermissions({
        actor,
        targetId: selectedRole,
        permissions: rolePerms,
      });
      showToast(
        `تم تحديث صلاحيات ${selectedRole === 'moderator' ? 'المشرفين' : 'الأعضاء'} بنجاح.`,
        'success'
      );
    } catch {
      showToast('تعذر تحديث الصلاحيات.', 'error');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleRevoke = async (w: UserWarning) => {
    const targetName = usersById[w.userId]?.displayName || 'عضو';
    setRevokingId(w.id);
    try {
      await adminRevokeUserWarning({ actor, warning: w, targetName });
      showToast('تم إلغاء الإنذار وإشعار العضو.', 'success');
    } catch {
      showToast('تعذر إلغاء الإنذار حالياً.', 'error');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <section className="space-y-5">
      {/* 1. Anti-Spam Shield Policy */}
      <div className="rounded-2xl border border-white/[0.10] bg-gradient-to-br from-white/[0.045] to-white/[0.015] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-teal-400" />
              <span>درع الحماية التلقائية ضد السبام</span>
            </h3>
            <p className="text-[11px] text-white/50">
              يُطبَّق تلقائياً داخل دردشة جميع الغرف الصوتية فور الحفظ.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-white/65">
              {draftConfig.antiSpamEnabled ? 'مفعّل' : 'متوقف'}
            </span>
            <ToggleSwitch
              checked={draftConfig.antiSpamEnabled}
              ariaLabel="تفعيل درع الحماية ضد السبام"
              onChange={(next) => setDraftConfig((p) => ({ ...p, antiSpamEnabled: next }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-1.5">
            <span className="text-[11px] font-bold text-white/65 block">
              حد الرسائل خلال 10 ثوانٍ
            </span>
            <input
              type="number"
              min={2}
              max={20}
              value={draftConfig.maxMessagesPer10s}
              onChange={(e) =>
                setDraftConfig((p) => ({
                  ...p,
                  maxMessagesPer10s: Math.max(2, Math.min(20, Number(e.target.value) || 2)),
                }))
              }
              className="w-full h-10 rounded-xl bg-[#0B0B0F] border border-white/10 px-3 text-sm font-extrabold text-white tabular-nums outline-none focus:border-teal-400"
            />
          </label>

          <label className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-1.5">
            <span className="text-[11px] font-bold text-white/65 block">
              مدة الكتم المؤقت (ثانية)
            </span>
            <input
              type="number"
              min={10}
              max={600}
              value={draftConfig.autoMuteSeconds}
              onChange={(e) =>
                setDraftConfig((p) => ({
                  ...p,
                  autoMuteSeconds: Math.max(10, Math.min(600, Number(e.target.value) || 10)),
                }))
              }
              className="w-full h-10 rounded-xl bg-[#0B0B0F] border border-white/10 px-3 text-sm font-extrabold text-white tabular-nums outline-none focus:border-teal-400"
            />
          </label>

          <label className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-1.5">
            <span className="text-[11px] font-bold text-white/65 block">
              حد المخالفات للإيقاف التلقائي
            </span>
            <input
              type="number"
              min={2}
              max={10}
              value={draftConfig.autoBanStrikeLimit}
              onChange={(e) =>
                setDraftConfig((p) => ({
                  ...p,
                  autoBanStrikeLimit: Math.max(2, Math.min(10, Number(e.target.value) || 2)),
                }))
              }
              className="w-full h-10 rounded-xl bg-[#0B0B0F] border border-white/10 px-3 text-sm font-extrabold text-white tabular-nums outline-none focus:border-teal-400"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">حظر الرسائل المكررة</p>
              <p className="text-[11px] text-white/45">يمنع تكرار نفس النص خلال 20 ثانية</p>
            </div>
            <ToggleSwitch
              checked={draftConfig.blockDuplicateMessages}
              ariaLabel="حظر الرسائل المكررة"
              onChange={(next) =>
                setDraftConfig((p) => ({ ...p, blockDuplicateMessages: next }))
              }
            />
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">منع الروابط الخارجية</p>
              <p className="text-[11px] text-white/45">يحمي الغرف من الروابط المشبوهة والإعلانات</p>
            </div>
            <ToggleSwitch
              checked={draftConfig.blockExternalLinks}
              ariaLabel="منع الروابط الخارجية"
              onChange={(next) =>
                setDraftConfig((p) => ({ ...p, blockExternalLinks: next }))
              }
            />
          </div>
        </div>

        <div className="flex justify-end">
          <GoldButton
            size="sm"
            disabled={savingConfig}
            onClick={() => void handleSaveConfig()}
          >
            <span className="inline-flex items-center gap-1.5">
              <Save className="w-3.5 h-3.5" />
              <span>{savingConfig ? 'جاري الحفظ...' : 'حفظ سياسة الحماية'}</span>
            </span>
          </GoldButton>
        </div>
      </div>

      {/* 2. Granular Rank Permissions Matrix */}
      <div className="rounded-2xl border border-white/[0.10] bg-gradient-to-br from-white/[0.045] to-white/[0.015] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <UserCog className="w-4 h-4 text-amber-400" />
              <span>مصفوفة صلاحيات الرتب الإدارية</span>
            </h3>
            <p className="text-[11px] text-white/50">
              يمتلك الأدمن كافة الصلاحيات دائماً؛ خصص ما يُسمح للمشرفين والأعضاء هنا.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-white/10 bg-[#0B0B0F] p-1">
            {([
              { id: 'moderator', label: 'المشرفون' },
              { id: 'member', label: 'الأعضاء' },
            ] as const).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRole(r.id)}
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  selectedRole === r.id
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-400/35'
                    : 'text-white/50 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {APP_PERMISSION_META.map((meta) => {
            const enabled = Boolean(rolePerms[meta.key]);
            return (
              <div
                key={meta.key}
                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition ${
                  enabled
                    ? 'border-teal-400/25 bg-teal-500/[0.06]'
                    : 'border-white/[0.07] bg-white/[0.02]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    {enabled ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-white/35 shrink-0" />
                    )}
                    <span className="truncate">{meta.label}</span>
                  </p>
                  <p className="text-[11px] text-white/45 mt-0.5 leading-snug">
                    {meta.description}
                  </p>
                </div>
                <ToggleSwitch
                  checked={enabled}
                  ariaLabel={meta.label}
                  onChange={() => handleTogglePerm(meta.key)}
                />
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setRolePerms(ROLE_DEFAULT_PERMISSIONS[selectedRole])}
            className="min-h-[36px] px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-bold text-white/70 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>

          <GoldButton
            size="sm"
            disabled={savingPerms}
            onClick={() => void handleSavePerms()}
          >
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>{savingPerms ? 'جاري التحديث...' : 'حفظ صلاحيات الرتبة'}</span>
            </span>
          </GoldButton>
        </div>
      </div>

      {/* 3. Recent Graduated Warnings Feed */}
      <div className="rounded-2xl border border-white/[0.10] bg-gradient-to-br from-white/[0.045] to-white/[0.015] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>سجل الإنذارات والمخالفات الأخيرة</span>
          </h3>
          <span className="text-[11px] text-white/45 tabular-nums">
            {recentWarnings.filter((w) => w.isActive).length} نشط من أصل {recentWarnings.length}
          </span>
        </div>

        {recentWarnings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 py-10 text-center">
            <ShieldCheck className="w-7 h-7 text-teal-400/70 mx-auto mb-2" />
            <p className="text-xs font-bold text-white/70">لا توجد إنذارات مسجلة حالياً</p>
            <p className="text-[11px] text-white/40 mt-1">
              يمكنك إصدار إنذار متدرج من تبويب البلاغات أو نافذة إدارة العضو.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pl-0.5">
            {recentWarnings.map((w) => {
              const targetUser = usersById[w.userId];
              return (
                <article
                  key={w.id}
                  className={`rounded-xl border p-3 flex flex-wrap items-start justify-between gap-3 ${
                    w.isActive
                      ? 'border-white/[0.10] bg-white/[0.03]'
                      : 'border-white/[0.05] bg-white/[0.01] opacity-60'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${WARNING_BADGE_CLS[w.severity]}`}
                      >
                        {WARNING_SEVERITY_LABELS[w.severity]} #{w.strikeNumber}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/[0.06] text-white/70">
                        {CATEGORY_LABELS[w.category] || w.category}
                      </span>
                      {!w.isActive && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
                          ملغى
                        </span>
                      )}
                      <span className="text-[11px] text-white/40 tabular-nums">
                        {formatTimeAgo(w.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-white">
                      {targetUser
                        ? `${targetUser.displayName} (ID ${formatPublicId(targetUser.publicId)})`
                        : `مستخدم: ${w.userId.slice(0, 12)}...`}
                    </p>
                    <p className="text-xs text-white/70 leading-relaxed">{w.reason}</p>
                    <p className="text-[11px] text-white/40">بواسطة: {w.issuerName}</p>
                  </div>

                  {w.isActive && (
                    <button
                      type="button"
                      disabled={revokingId === w.id}
                      onClick={() => void handleRevoke(w)}
                      className="min-h-[34px] px-3 rounded-xl border border-teal-500/35 bg-teal-500/12 hover:bg-teal-500/20 text-teal-200 text-[11px] font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {revokingId === w.id ? 'جاري الإلغاء...' : 'إلغاء الإنذار'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
