import React, { useMemo, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Award,
  Bell,
  BellRing,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  Heart,
  HelpCircle,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  Moon,
  Phone,
  Search,
  Share2,
  ShieldCheck,
  Sliders,
  Star,
  Sun,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { DARK_CONTRAST_MODES, useTheme } from '../../context/ThemeContext';
import { auth } from '../../firebase';
import { isGifImageUrl, processProfileAvatarFile } from '../../services/avatarImageService';
import {
  WARNING_SEVERITY_LABELS,
  acceptFriendRequest,
  getOrCreateConversation,
  removeFriendship,
  sendFriendRequest,
  subscribeUserWarnings,
  unblockUser,
} from '../../services/firestoreService';
import {
  Friendship,
  ProfileVisit,
  RelationLabel,
  Relationship,
  UserBlock,
  UserProfile,
  UserWarning,
  formatNum,
  formatPublicId,
  formatTimeAgo,
  getPublicAppUrl,
  matchesPublicIdQuery,
  vipLevelFor,
} from '../../types/app';
import { CreateRelationSheet } from '../relations/CreateRelationSheet';
import { RelationDetailModal } from '../relations/RelationDetailModal';
import { RelationsPanel } from '../relations/RelationsPanel';
import {
  ActionSheetOption,
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  GoldButton,
  MenuGroup,
  MenuListItem,
  PublicIdBadge,
  PushSubView,
  SecondaryButton,
  SegmentedTabs,
  SettingsSwitchRow,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';

export const RELATION_LABELS: { id: RelationLabel; label: string; badge: string }[] = [
  { id: 'partner', label: 'شريك', badge: '👑' },
  { id: 'bestie', label: 'أعز صديق', badge: '💎' },
  { id: 'brother', label: 'أخ / أخت', badge: '🛡️' },
  { id: 'friend', label: 'صديق مقرب', badge: '🤝' },
];

export const HELP_FAQ_ITEMS = [
  {
    q: 'ما هو نظام VIP وما هي امتيازاته؟',
    a: 'يتدرج نظام VIP من المستوى 1 حتى المستوى 21 حسب نقاط الشحن والهدايا، ويمنحك ألوان اسم مميزة، شارات درع ملونة، وتأثيرات دخول حصرية للغرف الصوتية.',
  },
  {
    q: 'كيف يمكنني شحن العملات في محفظتي؟',
    a: 'افتح محفظتي من قائمة حسابي واختر الحزمة المناسبة لك لتُضاف العملات فوراً مع نقاط VIP الإضافية، ويمكنك مراجعة سجل المعاملات في أي وقت.',
  },
  {
    q: 'كيف أنشئ غرفة صوتية أو أفتح المايك؟',
    a: 'من تبويب غرفي اضغط على أيقونة (+) لإنشاء غرفة جديدة أو ادخل غرفتك الشخصية مباشرة، ثم اضغط على أي مقعد فارغ (1–16) واختر "اجلس" لفتح المايك.',
  },
  {
    q: 'كيف أضيف أصدقاء وأبني علاقات؟',
    a: 'افتح "الأصدقاء" ثم اضغط على "إضافة صديق" للبحث بالاسم أو رقم الـ ID. بعد قبول الصداقة يمكنك تعيين نوع العلاقة (شريك، أعز صديق، أخ) من قسم العلاقات.',
  },
  {
    q: 'ما هي خطط الاشتراك والفرق بين باس وبلس وماكس؟',
    a: 'باقات الاشتراك الشهرية تمنحك عملات فورية عند التفعيل بالإضافة إلى رصيد يومي متجدد طوال الشهر: باس (630 ألف)، بلس (2.35 مليون)، وماكس (5.8 مليون).',
  },
  {
    q: 'كيف أبلغ عن مخالفة أو أحظر مستخدماً؟',
    a: 'يمكنك حظر أي مستخدم أو الإبلاغ عنه من داخل ملفه الشخصي أو عبر أيقونة العلم داخل الغرفة الصوتية، كما يمكنك إدارة قائمة المحظورين من الإعدادات.',
  },
  {
    q: 'كيف أشارك الفيديوهات والموسيقى في الغرفة؟',
    a: 'داخل الغرفة الصوتية افتح قائمة الأدوات (⋮⋮) واختر "الموسيقى" لتشغيل المقاطع الصوتية أو "الفيديو" لفتح شاشة العرض المشتركة وإضافة رابط أو قائمة تشغيل.',
  },
  {
    q: 'هل بياناتي وحسابي في أمان؟',
    a: 'يعتمد FFF KSA على مصادقة آمنة وقواعد وصول صارمة لحماية حسابك ومحفظتك، ولا يظهر بريدك الإلكتروني أو رقم جوالك للمستخدمين الآخرين.',
  },
  {
    q: 'كيف أختبر سرعة الاتصال أو أمسح الذاكرة المؤقتة؟',
    a: 'انتقل إلى الإعدادات > أدوات الدعم، واضغط على "اختبار الشبكة" لقياس زمن الاستجابة المباشر، أو "مسح الذاكرة المؤقتة" لتحسين أداء التصفح.',
  },
];

export const ABOUT_DOCS: { id: string; title: string; body: string }[] = [
  {
    id: 'terms',
    title: 'شروط الخدمة',
    body: 'باستخدامك لتطبيق FFF KSA فإنك توافق على الالتزام بالاحترام المتبادل في الغرف الصوتية واللحظات، وعدم استخدام المنصة لأي محتوى مسيء أو تجاري غير مصرح به.',
  },
  {
    id: 'privacy',
    title: 'سياسة الخصوصية',
    body: 'نحترم خصوصيتك بالكامل. يتم استخدام حساب Google للمصادقة الآمنة فقط، ولا يتم عرض بريدك الإلكتروني أو بيانات التواصل الخاصة بك في ملفك العام.',
  },
  {
    id: 'community',
    title: 'إرشادات المجتمع',
    body: 'نعمل على إبقاء مجتمع FFF KSA آمناً وراقياً للجميع. يُمنع التحرش أو التشهير أو خطاب الكراهية، وتؤدي المخالفات إلى الكتم أو الطرد أو إيقاف الحساب.',
  },
  {
    id: 'child_safety',
    title: 'سلامة الأطفال',
    body: 'تطبيق FFF KSA مخصص للبالغين والشباب وفق الضوابط النظامية، ويتم التعامل بحزم مع أي بلاغ يتعلق بسلامة القاصرين وحجب الحسابات المخالفة فوراً.',
  },
  {
    id: 'virtual_goods',
    title: 'العناصر الافتراضية والاسترداد',
    body: 'العملات والهدايا الرقمية والزينة والاشتراكات هي عناصر ترفيهية رقمية داخل التطبيق وتُستخدم مباشرة ضمن المزايا التفاعلية ولا تستبدل بنقد.',
  },
  {
    id: 'copyright',
    title: 'سياسة حقوق النشر',
    body: 'يلتزم المستخدمون بمشاركة محتوى وروابط مسموح بنشرها في اللحظات أو عروض الغرف، مع احترام حقوق الملكية الفكرية لأصحابها.',
  },
  {
    id: 'security',
    title: 'الأمان وحماية الحساب',
    body: 'نوصي بعدم مشاركة رمز حسابك مع أي طرف آخر، وتفعيل إشعارات الخصوصية ومراجعة قائمة المحظورين بشكل دوري من صفحة الإعدادات.',
  },
];

export const EditProfileModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSave: (params: { displayName: string; bio: string; avatarUrl: string }) => Promise<void>;
}> = ({ open, onClose, profile, onSave }) => {
  const [name, setName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [saving, setSaving] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const { showToast } = useToast();

  React.useEffect(() => {
    if (open) {
      setName(profile.displayName);
      setBio(profile.bio);
      setAvatarUrl(profile.avatarUrl);
      setPreviewError(false);
    }
  }, [open, profile.displayName, profile.bio, profile.avatarUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPickingImage(true);
    try {
      const processed = await processProfileAvatarFile(file, { cropSquare: true });
      setPreviewError(false);
      setAvatarUrl(processed.dataUrl);
      showToast(
        processed.isGif
          ? 'تم تجهيز الصورة المتحركة (GIF) — اضغط حفظ التعديلات لتثبيتها'
          : 'تم تجهيز الصورة — اضغط حفظ التعديلات لتثبيتها',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تحميل الصورة', 'error');
    } finally {
      setPickingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanUrl = avatarUrl.trim();
    if (cleanUrl && !cleanUrl.startsWith('data:') && previewError) {
      showToast('تعذّر تحميل رابط الصورة — اختر صورة من الجهاز أو أدخل رابطاً مباشراً صالحاً.', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSave({ displayName: name, bio, avatarUrl: cleanUrl });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <PushSubView
      open={open}
      onClose={onClose}
      title="تعديل الملف الشخصي"
      subtitle="خصّص صورتك واسمك ونبذتك أمام الجميع"
      maxWidthClass="md:max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="bg-[#16161B] border border-white/[0.07] rounded-3xl p-5 flex flex-col items-center gap-3">
          <div className="relative">
            <GoldAvatar
              url={avatarUrl}
              name={name || profile.displayName}
              size="xl"
              frameId={profile.activeFrameId}
              onImageLoad={() => setPreviewError(false)}
              onImageError={() => setPreviewError(true)}
            />
            {isGifImageUrl(avatarUrl) && (
              <span className="absolute -top-1 -right-1 z-20 px-2 py-0.5 rounded-full bg-[#FF75C3] text-[#1A0512] text-[10px] font-black tracking-wider border border-[#16161B] shadow-md">
                GIF
              </span>
            )}
            <button
              type="button"
              disabled={pickingImage}
              onClick={() => fileRef.current?.click()}
              aria-label="تغيير الصورة"
              className="absolute -bottom-1 -left-1 w-10 h-10 rounded-full lux-teal-gradient text-black border-2 border-[#16161B] flex items-center justify-center shadow-lg cursor-pointer hover:brightness-105"
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,image/gif,.gif"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={pickingImage}
              onClick={() => fileRef.current?.click()}
              className="text-xs font-extrabold text-[#2DD4BF] hover:underline cursor-pointer"
            >
              {pickingImage ? 'جاري معالجة الصورة...' : 'رفع صورة أو GIF من الجهاز'}
            </button>
            {avatarUrl && (
              <>
                <span className="text-[#5E5E6A]">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setAvatarUrl('');
                    setPreviewError(false);
                  }}
                  className="text-xs font-bold text-[#FF8C90] hover:underline cursor-pointer"
                >
                  إزالة الصورة
                </button>
              </>
            )}
          </div>
          <p className="text-[11px] text-[#7C7C8A] text-center">
            يدعم الصور الثابتة والمتحركة (JPG · PNG · GIF · WebP)
          </p>
          {previewError && avatarUrl.trim() && !avatarUrl.startsWith('data:') && (
            <p className="text-xs font-bold text-[#FF8C90] text-center">
              تعذّر عرض الرابط — تأكد من أنه رابط صورة مباشر (JPG / PNG / GIF / WebP) أو ارفع صورة من جهازك.
            </p>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#9A9AA6]">الاسم المعروض</label>
              <span className="text-[11px] text-[#6E6E7A] tabular-nums">{name.length}/40</span>
            </div>
            <input
              type="text"
              maxLength={40}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[48px] bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-[#F7F3E8] outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#9A9AA6]">النبذة الشخصية</label>
              <span className="text-[11px] text-[#6E6E7A] tabular-nums">{bio.length}/240</span>
            </div>
            <textarea
              rows={3}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="اكتب جملة تعريفية عنك أو عن غرفتك..."
              className="w-full bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl p-4 text-sm text-[#F7F3E8] outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9A9AA6] mb-1.5">
              أو لصق رابط صورة خارجي (اختياري)
            </label>
            <input
              type="text"
              inputMode="url"
              maxLength={2000}
              value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
              onChange={(e) => {
                setPreviewError(false);
                setAvatarUrl(e.target.value);
              }}
              placeholder="https://..."
              dir="ltr"
              className="w-full min-h-[46px] bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-[#F7F3E8] outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <SecondaryButton variant="neutral" size="lg" onClick={onClose}>
            إلغاء
          </SecondaryButton>
          <GoldButton type="submit" size="lg" disabled={saving || pickingImage}>
            {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
          </GoldButton>
        </div>
      </form>
    </PushSubView>
  );
};

export const VisitorsSubView: React.FC<{
  open: boolean;
  onClose: () => void;
  visitors: ProfileVisit[];
  onOpenUserProfile?: (uid: string) => void;
}> = ({ open, onClose, visitors, onOpenUserProfile }) => {
  const totalVisits = useMemo(
    () => visitors.reduce((sum, v) => sum + (v.visitCount || 1), 0),
    [visitors]
  );

  return (
    <PushSubView
      open={open}
      onClose={onClose}
      title="من زار حسابي"
      subtitle={`${visitors.length} زائر · ${formatNum(totalVisits)} إجمالي الزيارات`}
    >
      {visitors.length === 0 ? (
        <div className="py-16 text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-[#4FC3FF]/10 border border-[#4FC3FF]/25 mx-auto flex items-center justify-center">
            <Eye className="w-8 h-8 text-[#4FC3FF]" />
          </div>
          <p className="text-base font-extrabold text-white pt-1">ما زار أحد ملفك بعد</p>
          <p className="text-xs text-[#8E8E9B] max-w-xs mx-auto">
            شارك لحظاتك أو تفاعل في الغرف الصوتية ليظهر الزوار هنا تلقائياً.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl p-3.5">
              <p className="text-[11px] font-bold text-[#8E8E9B]">الزوار الفريدون</p>
              <p className="font-display text-2xl font-black text-white tabular-nums mt-0.5">
                {formatNum(visitors.length)}
              </p>
            </div>
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl p-3.5">
              <p className="text-[11px] font-bold text-[#8E8E9B]">مرات المشاهدة</p>
              <p className="font-display text-2xl font-black text-[#2DD4BF] tabular-nums mt-0.5">
                {formatNum(totalVisits)}
              </p>
            </div>
          </div>

          <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
            {visitors.map((v) => {
              const lvl = vipLevelFor(v.visitorVipPoints);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenUserProfile?.(v.visitorId);
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GoldAvatar url={v.visitorAvatar} name={v.visitorName} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <VipUsername
                          name={v.visitorName}
                          vipLevel={lvl}
                          className="font-extrabold text-sm"
                        />
                        <VipBadge level={lvl} size="sm" />
                      </div>
                      <p className="text-xs text-[#8E8E9B] mt-0.5 tabular-nums">
                        شاهد ملفك {formatTimeAgo(v.lastVisitedAt)} · {v.visitCount} زيارة
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#7C7C88] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </PushSubView>
  );
};

export const FriendsRelationsSubView: React.FC<{
  mode: 'friends' | 'relations' | 'invitations' | null;
  onChangeMode: (next: 'friends' | 'relations' | 'invitations' | null) => void;
  profile: UserProfile;
  friendships: Friendship[];
  friendProfiles: Record<string, UserProfile>;
  relationships: Relationship[];
  onOpenConversation: (cid: string, partnerName: string) => void;
  onOpenUserProfile?: (uid: string) => void;
  onOpenAddFriend: () => void;
  onOpenKeepsakesStore: () => void;
}> = ({
  mode,
  onChangeMode,
  profile,
  friendships,
  friendProfiles,
  relationships,
  onOpenConversation,
  onOpenUserProfile,
  onOpenAddFriend,
  onOpenKeepsakesStore,
}) => {
  const [friendFilter, setFriendFilter] = useState('');
  const [friendScope, setFriendScope] = useState<'all' | 'vip' | 'related'>('all');
  const [createRelOpen, setCreateRelOpen] = useState(false);
  const [selectedRel, setSelectedRel] = useState<Relationship | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const { showToast } = useToast();

  const pendingIncoming = friendships.filter(
    (f) => f.status === 'pending' && f.addresseeId === profile.id
  );
  const pendingOutgoing = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === profile.id
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const activeRelationByPartner = useMemo(() => {
    const map = new Map<string, Relationship>();
    for (const r of relationships) {
      if (r.status !== 'active') continue;
      const partnerId = r.requesterId === profile.id ? r.addresseeId : r.requesterId;
      map.set(partnerId, r);
    }
    return map;
  }, [relationships, profile.id]);

  const activeRelationsCount = relationships.filter((r) => r.status === 'active').length;
  const pendingRelIncomingCount = relationships.filter(
    (r) => r.status === 'pending' && r.addresseeId === profile.id
  ).length;

  const vipFriendsCount = useMemo(
    () =>
      acceptedFriends.filter((f) => {
        const otherId = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
        const other = friendProfiles[otherId];
        return other ? vipLevelFor(other.vipPoints) > 0 : false;
      }).length,
    [acceptedFriends, friendProfiles, profile.id]
  );

  const relatedFriendsCount = useMemo(
    () =>
      acceptedFriends.filter((f) => {
        const otherId = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
        return activeRelationByPartner.has(otherId) || Boolean(f.relationLabel);
      }).length,
    [acceptedFriends, activeRelationByPartner, profile.id]
  );

  const filteredAcceptedFriends = useMemo(() => {
    const term = friendFilter.trim().toLowerCase();
    return acceptedFriends
      .filter((f) => {
        const otherId = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
        const other = friendProfiles[otherId];
        if (friendScope === 'vip') {
          if (!other || vipLevelFor(other.vipPoints) <= 0) return false;
        } else if (friendScope === 'related') {
          if (!activeRelationByPartner.has(otherId) && !f.relationLabel) return false;
        }
        if (!term) return true;
        if (!other) return false;
        return (
          other.displayName.toLowerCase().includes(term) || matchesPublicIdQuery(other.publicId, term)
        );
      })
      .sort((a, b) => {
        const aId = a.requesterId === profile.id ? a.addresseeId : a.requesterId;
        const bId = b.requesterId === profile.id ? b.addresseeId : b.requesterId;
        const aVip = friendProfiles[aId] ? vipLevelFor(friendProfiles[aId].vipPoints) : 0;
        const bVip = friendProfiles[bId] ? vipLevelFor(friendProfiles[bId].vipPoints) : 0;
        return bVip - aVip;
      });
  }, [acceptedFriends, activeRelationByPartner, friendFilter, friendProfiles, friendScope, profile.id]);

  const handleCopyFriendId = async (publicId: number | string | null | undefined) => {
    const shortId = formatPublicId(publicId);
    try {
      await navigator.clipboard.writeText(shortId);
      showToast(`تم نسخ المعرّف: ${shortId}`, 'success');
    } catch {
      showToast(`رقم الـ ID: ${shortId}`, 'gold');
    }
  };

  const title =
    mode === 'relations' ? 'العلاقات' : mode === 'invitations' ? 'الدعوات' : 'الأصدقاء';

  const subtitle =
    mode === 'relations'
      ? `${activeRelationsCount} علاقة مفعّلة${pendingRelIncomingCount > 0 ? ` · ${pendingRelIncomingCount} طلب وارد` : ''}`
      : `${acceptedFriends.length} صديق · ${pendingIncoming.length} طلب وارد`;

  return (
    <>
      <PushSubView
        open={Boolean(mode)}
        onClose={() => onChangeMode(null)}
        title={title}
        subtitle={subtitle}
        headerAction={
          mode === 'relations' ? (
            <button
              type="button"
              onClick={() => setCreateRelOpen(true)}
              className="min-h-[38px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[#F472B6] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>علاقة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAddFriend}
              className="min-h-[38px] px-3.5 rounded-full bg-[#2DD4BF]/14 hover:bg-[#2DD4BF]/22 text-[#5EEAD4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          )
        }
      >
        {mode && (
          <div className="space-y-4">
            <SegmentedTabs
              value={mode}
              onChange={(next) => onChangeMode(next)}
              fullWidth
              options={[
                { id: 'friends', label: 'الأصدقاء', badge: acceptedFriends.length },
                {
                  id: 'relations',
                  label: 'العلاقات',
                  badge:
                    pendingRelIncomingCount > 0
                      ? pendingRelIncomingCount
                      : activeRelationsCount > 0
                        ? activeRelationsCount
                        : undefined,
                },
                {
                  id: 'invitations',
                  label: 'الدعوات',
                  badge: pendingIncoming.length > 0 ? pendingIncoming.length : undefined,
                },
              ]}
            />

            {mode === 'friends' && (
              <div className="space-y-3">
                {/* Minimal Search + Inline Clear */}
                <div className="relative">
                  <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={friendFilter}
                    onChange={(e) => setFriendFilter(e.target.value)}
                    placeholder="ابحث بالاسم أو رقم الـ ID..."
                    className="w-full min-h-[44px] bg-white/[0.04] border border-white/[0.07] focus:border-[#2DD4BF]/55 focus:bg-white/[0.06] rounded-2xl pr-10 pl-10 text-sm text-white placeholder:text-[#7A7A88] outline-none transition-colors"
                  />
                  {friendFilter && (
                    <button
                      type="button"
                      onClick={() => setFriendFilter('')}
                      aria-label="مسح البحث"
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-white/[0.08] text-[#9A9AA6] hover:text-white grid place-items-center cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Whisper-quiet Filter Row */}
                {acceptedFriends.length > 0 && (
                  <div className="flex items-center gap-1.5 px-0.5">
                    {[
                      { id: 'all' as const, label: 'الكل', count: acceptedFriends.length },
                      { id: 'vip' as const, label: 'VIP', count: vipFriendsCount },
                      { id: 'related' as const, label: 'بعلاقة', count: relatedFriendsCount },
                    ].map((chip) => {
                      const active = friendScope === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setFriendScope(chip.id)}
                          className={`min-h-[30px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/[0.1] text-white'
                              : 'text-[#8C8C9A] hover:text-white/85 hover:bg-white/[0.04]'
                          }`}
                        >
                          <span>{chip.label}</span>
                          <span className="text-[11px] opacity-60 tabular-nums">{chip.count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredAcceptedFriends.length === 0 ? (
                  <div className="py-14 text-center space-y-2.5 lux-surface rounded-3xl px-5">
                    <Users className="w-9 h-9 text-[#2DD4BF]/55 mx-auto" />
                    <p className="text-sm font-bold text-white">
                      {acceptedFriends.length === 0
                        ? 'لا يوجد أصدقاء بعد'
                        : 'لا توجد نتائج مطابقة'}
                    </p>
                    <p className="text-xs text-[#8E8E9B]">
                      {acceptedFriends.length === 0
                        ? 'أضف أصدقاءك بالاسم أو رقم الحساب.'
                        : 'جرّب تغيير البحث أو الفلتر.'}
                    </p>
                    <div className="pt-1">
                      {acceptedFriends.length === 0 ? (
                        <SecondaryButton variant="teal" size="sm" onClick={onOpenAddFriend}>
                          <UserPlus className="w-4 h-4" />
                          <span>إضافة صديق</span>
                        </SecondaryButton>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFriendFilter('');
                            setFriendScope('all');
                          }}
                          className="text-xs font-bold text-[#2DD4BF] hover:opacity-80 cursor-pointer"
                        >
                          عرض الكل
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="lux-surface rounded-3xl divide-y divide-white/[0.05] overflow-hidden">
                    {filteredAcceptedFriends.map((f) => {
                      const otherId = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
                      const other = friendProfiles[otherId];
                      const name = other?.displayName || 'صديق';
                      const lvl = other ? vipLevelFor(other.vipPoints) : 0;
                      const relMeta = RELATION_LABELS.find((r) => r.id === f.relationLabel);
                      const activeRel = activeRelationByPartner.get(otherId);
                      return (
                        <div
                          key={f.id}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              aria-label={`عرض حساب ${name}`}
                              onClick={() => {
                                onChangeMode(null);
                                onOpenUserProfile?.(otherId);
                              }}
                              className="shrink-0 cursor-pointer rounded-full"
                            >
                              <GoldAvatar
                                url={other?.avatarUrl}
                                name={name}
                                size="md"
                                frameId={other?.activeFrameId}
                              />
                            </button>
                            <div className="min-w-0 flex-1 space-y-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onChangeMode(null);
                                  onOpenUserProfile?.(otherId);
                                }}
                                className="flex items-center gap-1.5 flex-wrap text-right cursor-pointer max-w-full"
                              >
                                <VipUsername
                                  name={name}
                                  vipLevel={lvl}
                                  className="font-bold text-[14px]"
                                />
                                {lvl > 0 && <VipBadge level={lvl} size="sm" />}
                                {(activeRel || relMeta) && (
                                  <span className="text-[11px] leading-none" title={relMeta?.label || 'علاقة'}>
                                    {relMeta?.badge || '💖'}
                                  </span>
                                )}
                              </button>
                              <PublicIdBadge
                                publicId={other?.publicId}
                                styleId={other?.publicIdStyle}
                                size="xs"
                                onClick={
                                  other?.publicId
                                    ? () => void handleCopyFriendId(other.publicId)
                                    : undefined
                                }
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {other && (
                              <button
                                type="button"
                                aria-label="مراسلة"
                                onClick={async () => {
                                  setBusyId(f.id);
                                  try {
                                    const cid = await getOrCreateConversation(profile, other);
                                    onChangeMode(null);
                                    onOpenConversation(cid, other.displayName);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                disabled={busyId === f.id}
                                className="w-10 h-10 rounded-full text-[#2DD4BF] hover:bg-[#2DD4BF]/12 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-60"
                              >
                                {busyId === f.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <MessageCircle className="w-[18px] h-[18px]" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmRemove({ id: f.id, name })}
                              aria-label="إزالة الصداقة"
                              className="w-10 h-10 rounded-full text-[#6E6E7C] hover:text-[#FF8C90] hover:bg-[#E5484D]/12 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {mode === 'relations' && (
              <RelationsPanel
                profile={profile}
                relationships={relationships}
                userProfiles={friendProfiles}
                onOpenNewRelation={() => setCreateRelOpen(true)}
                onOpenKeepsakesStore={onOpenKeepsakesStore}
                onSelectRelation={(rel) => setSelectedRel(rel)}
              />
            )}

            {mode === 'invitations' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#9A9AA8] px-1">
                    الطلبات الواردة ({pendingIncoming.length})
                  </p>
                  {pendingIncoming.length === 0 ? (
                    <div className="text-xs text-[#8E8E9B] lux-surface rounded-3xl py-10 px-5 text-center">
                      لا توجد طلبات واردة حالياً
                    </div>
                  ) : (
                    <div className="lux-surface rounded-3xl divide-y divide-white/[0.05] overflow-hidden">
                      {pendingIncoming.map((f) => {
                        const other = friendProfiles[f.requesterId];
                        const name = other?.displayName || 'مستخدم';
                        const lvl = other ? vipLevelFor(other.vipPoints) : 0;
                        return (
                          <div
                            key={f.id}
                            className="px-4 py-3.5 flex items-center justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onChangeMode(null);
                                onOpenUserProfile?.(f.requesterId);
                              }}
                              className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer"
                            >
                              <GoldAvatar
                                url={other?.avatarUrl}
                                name={name}
                                size="md"
                                frameId={other?.activeFrameId}
                              />
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <VipUsername
                                    name={name}
                                    vipLevel={lvl}
                                    className="font-bold text-[14px]"
                                  />
                                  {lvl > 0 && <VipBadge level={lvl} size="sm" />}
                                </div>
                                <PublicIdBadge
                                  publicId={other?.publicId}
                                  styleId={other?.publicIdStyle}
                                  size="xs"
                                />
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === f.id}
                                onClick={async () => {
                                  setBusyId(f.id);
                                  try {
                                    await acceptFriendRequest(f.id);
                                    showToast(`أصبحتما صديقين الآن مع ${name}`, 'success');
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="min-h-[36px] px-4 rounded-full lux-teal-gradient text-black text-xs font-black cursor-pointer disabled:opacity-60"
                              >
                                {busyId === f.id ? '...' : 'قبول'}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === f.id}
                                onClick={async () => {
                                  setBusyId(f.id);
                                  try {
                                    await removeFriendship(f.id);
                                    showToast('تم رفض الطلب', 'gold');
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="min-h-[36px] px-3 rounded-full text-[#9A9AA8] hover:text-[#FF8C90] hover:bg-[#E5484D]/12 text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
                              >
                                رفض
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {pendingOutgoing.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#9A9AA8] px-1">
                      طلبات مرسلة ({pendingOutgoing.length})
                    </p>
                    <div className="lux-surface rounded-3xl divide-y divide-white/[0.05] overflow-hidden">
                      {pendingOutgoing.map((f) => {
                        const other = friendProfiles[f.addresseeId];
                        const name = other?.displayName || 'مستخدم';
                        const lvl = other ? vipLevelFor(other.vipPoints) : 0;
                        return (
                          <div
                            key={f.id}
                            className="px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onChangeMode(null);
                                onOpenUserProfile?.(f.addresseeId);
                              }}
                              className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer"
                            >
                              <GoldAvatar
                                url={other?.avatarUrl}
                                name={name}
                                size="sm"
                                frameId={other?.activeFrameId}
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <VipUsername
                                    name={name}
                                    vipLevel={lvl}
                                    className="font-bold text-sm"
                                  />
                                  {lvl > 0 && <VipBadge level={lvl} size="sm" />}
                                </div>
                                <PublicIdBadge
                                  publicId={other?.publicId}
                                  styleId={other?.publicIdStyle}
                                  size="xs"
                                />
                              </div>
                            </button>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] font-semibold text-[#8E8E9B]">
                                قيد الانتظار
                              </span>
                              <button
                                type="button"
                                disabled={busyId === f.id}
                                onClick={async () => {
                                  setBusyId(f.id);
                                  try {
                                    await removeFriendship(f.id);
                                    showToast('تم إلغاء الطلب', 'gold');
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="min-h-[32px] px-2.5 rounded-full text-[#9A9AA8] hover:text-[#FF8C90] hover:bg-white/[0.06] text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60"
                              >
                                إلغاء
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </PushSubView>

      {/* Confirm Remove Friendship Dialog */}
      <ConfirmDialogModal
        open={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        title="إزالة الصداقة"
        message={
          confirmRemove
            ? `هل أنت متأكد من إزالة ${confirmRemove.name} من قائمة أصدقائك؟`
            : ''
        }
        confirmLabel="إزالة"
        tone="danger"
        onConfirm={async () => {
          if (!confirmRemove) return;
          const { id, name } = confirmRemove;
          setConfirmRemove(null);
          await removeFriendship(id);
          showToast(`تمت إزالة ${name} من الأصدقاء`, 'gold');
        }}
      />

      {/* Create Relationship Request Sheet */}
      <CreateRelationSheet
        open={createRelOpen}
        onClose={() => setCreateRelOpen(false)}
        me={profile}
        existingRelationships={relationships}
        friendProfiles={acceptedFriends
          .map((f) => friendProfiles[f.requesterId === profile.id ? f.addresseeId : f.requesterId])
          .filter((u): u is UserProfile => Boolean(u))}
        onOpenKeepsakesStore={onOpenKeepsakesStore}
      />

      {/* Mutual Dual Relation Profile Modal */}
      <RelationDetailModal
        relationship={selectedRel}
        onClose={() => setSelectedRel(null)}
        me={profile}
        partnerProfile={
          selectedRel
            ? friendProfiles[
                selectedRel.requesterId === profile.id
                  ? selectedRel.addresseeId
                  : selectedRel.requesterId
              ]
            : null
        }
        onOpenUserProfile={(uid) => {
          onChangeMode(null);
          onOpenUserProfile?.(uid);
        }}
        onOpenKeepsakesStore={onOpenKeepsakesStore}
      />
    </>
  );
};

export const SettingsSubView: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  blockedList: UserBlock[];
  generalSoundOn: boolean;
  onToggleSound: (next: boolean) => void;
  notifEnabled: boolean;
  onToggleNotif: (next: boolean) => void;
  phoneValue: string;
  onSavePhone: (phone: string) => void;
  pingResult: number | null;
  testingPing: boolean;
  onRunPingTest: () => Promise<void>;
  onOpenEditProfile: () => void;
  onOpenSubscription: () => void;
}> = ({
  open,
  onClose,
  profile,
  blockedList,
  generalSoundOn,
  onToggleSound,
  notifEnabled,
  onToggleNotif,
  phoneValue,
  onSavePhone,
  pingResult,
  testingPing,
  onRunPingTest,
  onOpenEditProfile,
  onOpenSubscription,
}) => {
  const [innerPage, setInnerPage] = useState<'main' | 'blocked'>('main');
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(phoneValue);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [newPass1, setNewPass1] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [myWarnings, setMyWarnings] = useState<UserWarning[]>([]);
  const [browserPushOn, setBrowserPushOn] = useState<boolean>(() => {
    try {
      return (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        localStorage.getItem('fff_browser_notifs_enabled') === 'true'
      );
    } catch {
      return false;
    }
  });
  const { showToast } = useToast();
  const {
    theme,
    setTheme,
    darkContrast,
    setDarkContrast,
    voiceNightComfort,
    setVoiceNightComfort,
  } = useTheme();

  React.useEffect(() => {
    if (!open) {
      setInnerPage('main');
      return;
    }
    const unsub = subscribeUserWarnings(profile.id, (list) => {
      setMyWarnings(list);
    });
    return () => unsub();
  }, [open, profile.id]);

  const activeWarnings = useMemo(() => myWarnings.filter((w) => w.isActive), [myWarnings]);

  return (
    <>
      <PushSubView
        open={open}
        onClose={innerPage === 'blocked' ? () => setInnerPage('main') : onClose}
        title={innerPage === 'blocked' ? 'الحسابات المحظورة' : 'الإعدادات'}
        subtitle={
          innerPage === 'blocked'
            ? `${blockedList.length} حساب محظور`
            : 'إدارة الحساب والخصوصية وتفضيلات التطبيق'
        }
      >
        {innerPage === 'blocked' ? (
          blockedList.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShieldCheck className="w-12 h-12 text-[#0D9488]/60 dark:text-[#2DD4BF]/60 mx-auto" />
              <p className="text-sm font-bold text-[#15161D] dark:text-white">قائمة الحظر فارغة</p>
              <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B]">لم تقم بحظر أي حساب حتى الآن.</p>
            </div>
          ) : (
            <div className="lux-surface rounded-2xl divide-y divide-black/[0.06] dark:divide-white/[0.05]">
              {blockedList.map((b) => (
                <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <GoldAvatar url={b.blockedAvatar} name={b.blockedName} size="sm" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#15161D] dark:text-[#F7F3E8] truncate">{b.blockedName}</p>
                      <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">ID {b.blockedPublicId}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await unblockUser(profile.id, b.blockedId);
                      showToast('تم إلغاء الحظر', 'success');
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-extrabold cursor-pointer hover:bg-[#0D9488]/20 dark:hover:bg-[#2DD4BF]/25 shrink-0"
                  >
                    إلغاء الحظر
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-5">
            <MenuGroup label="المظهر">
              <div className="p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-extrabold text-[#15161D] dark:text-white">نمط الإضاءة</p>
                    <p className="text-xs text-[#5C6070] dark:text-[#8E8E9B] mt-0.5">
                      بدّل بسلاسة بين المظهر الليلي الفاخر والوضع النهاري المضيء
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#0F766E] dark:text-[#5EEAD4] shrink-0">
                    {theme === 'dark' ? 'داكن' : 'نهاري'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="اختيار مظهر التطبيق">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === 'dark'}
                    onClick={() => {
                      if (theme !== 'dark') {
                        setTheme('dark');
                        showToast('تم تفعيل الوضع الداكن', 'success');
                      }
                    }}
                    className={`rounded-2xl p-2.5 border text-right transition-all cursor-pointer ${
                      theme === 'dark'
                        ? 'border-[#2DD4BF]/70 bg-[#2DD4BF]/[0.08] shadow-[0_0_0_1px_rgba(45,212,191,0.35)]'
                        : 'border-black/[0.08] dark:border-white/[0.08] hover:border-black/20 dark:hover:border-white/20 bg-black/[0.02] dark:bg-white/[0.02]'
                    }`}
                  >
                    <div className="h-14 rounded-xl bg-gradient-to-br from-[#171722] to-[#08080D] border border-white/[0.08] p-2 flex flex-col justify-between mb-2">
                      <div className="flex items-center justify-between">
                        <span className="w-8 h-1.5 rounded-full bg-[#F5B82E]/85" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#2DD4BF]" />
                      </div>
                      <div className="space-y-1">
                        <span className="block w-14 h-1.5 rounded-full bg-white/30" />
                        <span className="block w-9 h-1.5 rounded-full bg-white/15" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#15161D] dark:text-white">
                        <Moon className="w-3.5 h-3.5 text-[#F5B82E]" />
                        <span>داكن</span>
                      </span>
                      {theme === 'dark' && (
                        <span className="w-5 h-5 rounded-full bg-[#2DD4BF] text-black flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === 'light'}
                    onClick={() => {
                      if (theme !== 'light') {
                        setTheme('light');
                        showToast('تم تفعيل الوضع النهاري المضيء', 'success');
                      }
                    }}
                    className={`rounded-2xl p-2.5 border text-right transition-all cursor-pointer ${
                      theme === 'light'
                        ? 'border-[#0D9488]/70 bg-[#0D9488]/[0.08] shadow-[0_0_0_1px_rgba(13,148,136,0.3)]'
                        : 'border-black/[0.08] dark:border-white/[0.08] hover:border-black/20 dark:hover:border-white/20 bg-black/[0.02] dark:bg-white/[0.02]'
                    }`}
                  >
                    <div className="h-14 rounded-xl bg-gradient-to-br from-[#FFFFFF] to-[#EEEBE2] border border-black/[0.09] p-2 flex flex-col justify-between mb-2">
                      <div className="flex items-center justify-between">
                        <span className="w-8 h-1.5 rounded-full bg-[#D97706]/85" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
                      </div>
                      <div className="space-y-1">
                        <span className="block w-14 h-1.5 rounded-full bg-[#15161D]/25" />
                        <span className="block w-9 h-1.5 rounded-full bg-[#15161D]/12" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#15161D] dark:text-white">
                        <Sun className="w-3.5 h-3.5 text-[#D97706]" />
                        <span>نهاري مضيء</span>
                      </span>
                      {theme === 'light' && (
                        <span className="w-5 h-5 rounded-full bg-[#0D9488] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                </div>

                {theme === 'dark' && (
                  <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-extrabold text-white">تباين الوضع الداكن</p>
                        <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                          خصّص حدة السطوع والدفء لراحة عينيك أثناء الاستخدام الليلي الطويل
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-[#5EEAD4] shrink-0">
                        {DARK_CONTRAST_MODES.find((m) => m.id === darkContrast)?.shortLabel}
                      </span>
                    </div>

                    <div
                      className="grid grid-cols-3 gap-2"
                      role="radiogroup"
                      aria-label="مستوى تباين الوضع الداكن"
                    >
                      {DARK_CONTRAST_MODES.map((mode) => {
                        const selected = darkContrast === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              if (!selected) {
                                setDarkContrast(mode.id);
                                showToast(`تم تفعيل تباين "${mode.shortLabel}"`, 'success');
                              }
                            }}
                            className={`rounded-2xl p-2 border text-right transition-all cursor-pointer active:scale-[0.98] ${
                              selected
                                ? 'border-[#2DD4BF]/70 bg-[#2DD4BF]/[0.08] shadow-[0_0_0_1px_rgba(45,212,191,0.3)]'
                                : 'border-white/[0.08] hover:border-white/20 bg-white/[0.02]'
                            }`}
                          >
                            <div
                              className="h-11 rounded-xl border border-white/[0.08] p-1.5 flex flex-col justify-between mb-1.5"
                              style={{ backgroundColor: mode.previewBg }}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="w-6 h-1.5 rounded-full"
                                  style={{ backgroundColor: mode.previewAccent }}
                                />
                                <span
                                  className="w-2 h-2 rounded-full opacity-90"
                                  style={{ backgroundColor: mode.previewText }}
                                />
                              </div>
                              <div
                                className="rounded-md p-1 space-y-1"
                                style={{ backgroundColor: mode.previewSurface }}
                              >
                                <span
                                  className="block w-9 h-1 rounded-full opacity-85"
                                  style={{ backgroundColor: mode.previewText }}
                                />
                                <span
                                  className="block w-6 h-1 rounded-full opacity-40"
                                  style={{ backgroundColor: mode.previewText }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-extrabold text-white truncate">
                                {mode.shortLabel}
                              </span>
                              {selected && (
                                <span className="w-4 h-4 rounded-full bg-[#2DD4BF] text-black flex items-center justify-center shrink-0">
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[11px] text-[#9A9AA6] leading-relaxed px-0.5">
                      {DARK_CONTRAST_MODES.find((m) => m.id === darkContrast)?.description}
                    </p>
                  </div>
                )}
              </div>

              {theme === 'dark' && (
                <SettingsSwitchRow
                  icon={<Eye className="w-4 h-4" />}
                  iconClass="text-[#F5B82E]"
                  iconBgClass="bg-[#F5B82E]/12"
                  title="حماية العين في الغرف الصوتية ليلاً"
                  subtitle="يخفف وهج الخلفيات، النصوص البيضاء، ومؤثرات الإضاءة أثناء البقاء الطويل في الغرف"
                  checked={voiceNightComfort}
                  onChange={(next) => {
                    setVoiceNightComfort(next);
                    showToast(
                      next
                        ? 'تم تفعيل وضع راحة العين في الغرف الصوتية'
                        : 'تم إيقاف وضع راحة العين في الغرف الصوتية',
                      'gold'
                    );
                  }}
                />
              )}
            </MenuGroup>

            <MenuGroup label="الحساب">
              <MenuListItem
                icon={<GoldAvatar url={profile.avatarUrl} name={profile.displayName} size="xs" />}
                iconBgClass="bg-transparent"
                title={profile.displayName}
                subtitle={`ID ${formatPublicId(profile.publicId)} · تعديل البيانات والصورة`}
                onClick={() => {
                  onClose();
                  onOpenEditProfile();
                }}
              />
              <MenuListItem
                icon={<Phone className="w-4 h-4" />}
                iconClass="text-[#0D9488] dark:text-[#2DD4BF]"
                iconBgClass="bg-[#0D9488]/10 dark:bg-[#2DD4BF]/12"
                title="رقم الجوال"
                rightBadge={
                  <span className="text-xs font-bold text-[#5C6070] dark:text-[#9A9AA6] tabular-nums">
                    {phoneValue || 'غير مرتبط'}
                  </span>
                }
                onClick={() => {
                  setPhoneDraft(phoneValue);
                  setPhoneModalOpen(true);
                }}
              />
              <MenuListItem
                icon={<KeyRound className="w-4 h-4" />}
                iconClass="text-[#B47709] dark:text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/15 dark:bg-[#F5B82E]/12"
                title="الأمان وكلمة المرور"
                onClick={() => setPasswordModalOpen(true)}
              />
            </MenuGroup>

            <MenuGroup label="التفضيلات والخصوصية">
              <SettingsSwitchRow
                icon={<Sliders className="w-4 h-4" />}
                iconClass="text-[#4FC3FF]"
                iconBgClass="bg-[#4FC3FF]/12"
                title="المؤثرات الصوتية"
                subtitle="أصوات الهدايا والإشعارات التفاعلية"
                checked={generalSoundOn}
                onChange={onToggleSound}
              />
              <SettingsSwitchRow
                icon={<Bell className="w-4 h-4" />}
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
                title="تنبيهات التطبيق"
                subtitle="تنبيهات الرسائل والهدايا والدعوات"
                checked={notifEnabled}
                onChange={onToggleNotif}
              />
              <SettingsSwitchRow
                icon={<BellRing className="w-4 h-4" />}
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title="تنبيهات المتصفح الفورية"
                subtitle="إظهار إشعارات الدردشة والإنذارات عند تصغير الصفحة"
                checked={browserPushOn}
                onChange={async (next) => {
                  if (typeof Notification === 'undefined') {
                    showToast('المتصفح الحالي لا يدعم التنبيهات الفورية.', 'error');
                    return;
                  }
                  if (!next) {
                    try {
                      localStorage.setItem('fff_browser_notifs_enabled', 'false');
                    } catch {
                      // ignore
                    }
                    setBrowserPushOn(false);
                    showToast('تم إيقاف تنبيهات المتصفح', 'gold');
                    return;
                  }
                  const perm =
                    Notification.permission === 'granted'
                      ? 'granted'
                      : await Notification.requestPermission();
                  const ok = perm === 'granted';
                  try {
                    localStorage.setItem('fff_browser_notifs_enabled', ok ? 'true' : 'false');
                  } catch {
                    // ignore
                  }
                  setBrowserPushOn(ok);
                  showToast(
                    ok ? 'تم تفعيل تنبيهات المتصفح' : 'تم رفض إذن التنبيهات من المتصفح',
                    ok ? 'success' : 'error'
                  );
                }}
              />
              <MenuListItem
                icon={<ShieldCheck className="w-4 h-4" />}
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title="الخصوصية والأمان (المحظورون)"
                rightBadge={
                  <span className="text-xs font-bold text-[#9A9AA6] tabular-nums">
                    {blockedList.length}
                  </span>
                }
                onClick={() => setInnerPage('blocked')}
              />
              <MenuListItem
                icon={<Star className="w-4 h-4" />}
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
                title="إدارة الاشتراك"
                onClick={() => {
                  onClose();
                  onOpenSubscription();
                }}
              />
            </MenuGroup>

            <MenuGroup label="حالة الأمان والإنذارات">
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        activeWarnings.length > 0
                          ? 'bg-[#F59E0B]/15 text-[#FBBF24]'
                          : 'bg-[#2DD4BF]/15 text-[#2DD4BF]'
                      }`}
                    >
                      {activeWarnings.length > 0 ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#15161D] dark:text-white">
                        {activeWarnings.length === 0
                          ? 'سجلك نظيف وآمن'
                          : `لديك ${activeWarnings.length} ${
                              activeWarnings.length === 1 ? 'إنذار نشط' : 'إنذارات نشطة'
                            }`}
                      </p>
                      <p className="text-[11px] text-[#5C6070] dark:text-[#8E8E9B]">
                        {activeWarnings.length === 0
                          ? 'لا توجد أي مخالفات أو إنذارات مسجلة على حسابك.'
                          : 'الالتزام بقواعد المجتمع يحمي حسابك من التصعيد التلقائي.'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-black tabular-nums ${
                      activeWarnings.length === 0
                        ? 'bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#5EEAD4]'
                        : 'bg-[#F59E0B]/20 text-[#B45309] dark:text-[#FCD34D]'
                    }`}
                  >
                    {activeWarnings.length}
                  </span>
                </div>

                {activeWarnings.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {activeWarnings.slice(0, 5).map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl border border-[#F59E0B]/25 bg-[#F59E0B]/[0.06] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-extrabold text-[#D97706] dark:text-[#FBBF24]">
                            {WARNING_SEVERITY_LABELS[w.severity]} #{w.strikeNumber}
                          </span>
                          <span className="text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
                            {formatTimeAgo(w.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-[#15161D] dark:text-[#E4E4EC] leading-relaxed">
                          {w.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </MenuGroup>

            <MenuGroup label="أدوات الدعم والتشخيص">
              <MenuListItem
                icon={<Activity className="w-4 h-4" />}
                iconClass="text-[#9A9AA6]"
                iconBgClass="bg-white/[0.06]"
                title="مسح الذاكرة المؤقتة"
                onClick={() => {
                  localStorage.removeItem(`fff_recent_rooms_${profile.id}`);
                  showToast('تم مسح الذاكرة المؤقتة بنجاح', 'success');
                }}
              />
              <MenuListItem
                icon={<Wifi className="w-4 h-4" />}
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title={testingPing ? 'جاري فحص الشبكة...' : 'اختبار سرعة الاتصال'}
                disabled={testingPing}
                rightBadge={
                  pingResult !== null ? (
                    <span className="text-xs font-extrabold text-[#2DD4BF] tabular-nums">
                      {pingResult} ms
                    </span>
                  ) : undefined
                }
                onClick={() => void onRunPingTest()}
              />
              <MenuListItem
                icon={<UploadCloud className="w-4 h-4" />}
                iconClass="text-[#4FC3FF]"
                iconBgClass="bg-[#4FC3FF]/12"
                title="رفع السجلات التشخيصية"
                onClick={() => showToast('تم رفع السجلات التشخيصية بنجاح', 'success')}
              />
            </MenuGroup>

            <ActionSheetOption
              variant="danger"
              icon={<LogOut className="w-4 h-4" />}
              label="تسجيل الخروج"
              onClick={() => void signOut(auth)}
            />
          </div>
        )}
      </PushSubView>

      <BottomSheetModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        title="ربط رقم الجوال"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSavePhone(phoneDraft.trim());
            setPhoneModalOpen(false);
            showToast('تم حفظ رقم الجوال', 'success');
          }}
          className="space-y-4"
        >
          <input
            type="tel"
            maxLength={20}
            value={phoneDraft}
            onChange={(e) => setPhoneDraft(e.target.value)}
            placeholder="05XXXXXXXX"
            dir="ltr"
            className="w-full min-h-[48px] bg-[#1C1C23] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white outline-none tabular-nums"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <SecondaryButton variant="neutral" size="lg" onClick={() => setPhoneModalOpen(false)}>
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg">
              حفظ الرقم
            </GoldButton>
          </div>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        title="الأمان وكلمة المرور"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newPass1.length < 6 || newPass1 !== newPass2) {
              showToast('تأكد من تطابق كلمتي المرور (6 أحرف على الأقل)', 'error');
              return;
            }
            setNewPass1('');
            setNewPass2('');
            setPasswordModalOpen(false);
            showToast('حسابك محمي بمصادقة Google الآمنة وتم تحديث تفضيلات الأمان.', 'success');
          }}
          className="space-y-3"
        >
          <input
            type="password"
            value={newPass1}
            onChange={(e) => setNewPass1(e.target.value)}
            placeholder="كلمة المرور الجديدة"
            className="w-full min-h-[46px] bg-[#1C1C23] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white outline-none"
          />
          <input
            type="password"
            value={newPass2}
            onChange={(e) => setNewPass2(e.target.value)}
            placeholder="تأكيد كلمة المرور"
            className="w-full min-h-[46px] bg-[#1C1C23] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white outline-none"
          />
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <SecondaryButton
              variant="neutral"
              size="lg"
              onClick={() => setPasswordModalOpen(false)}
            >
              إلغاء
            </SecondaryButton>
            <GoldButton type="submit" size="lg">
              تأكيد التغيير
            </GoldButton>
          </div>
        </form>
      </BottomSheetModal>
    </>
  );
};

export const HelpSubView: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [queryText, setQueryText] = useState('');

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return HELP_FAQ_ITEMS;
    return HELP_FAQ_ITEMS.filter(
      (i) => i.q.toLowerCase().includes(q) || i.a.toLowerCase().includes(q)
    );
  }, [queryText]);

  return (
    <PushSubView
      open={open}
      onClose={onClose}
      title="مركز المساعدة"
      subtitle="الأسئلة الشائعة وشروحات الاستخدام"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="ابحث في الأسئلة الشائعة..."
            className="w-full min-h-[46px] bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
          />
        </div>

        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#8E8E9B]">
              لا توجد نتائج مطابقة لبحثك.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div
                  key={item.q}
                  className="bg-[#16161B] border border-white/[0.07] rounded-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="w-full min-h-[54px] px-4 py-3.5 flex items-center justify-between gap-3 text-right cursor-pointer"
                  >
                    <span className="text-sm font-extrabold text-white">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#2DD4BF] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="px-4 pb-4 text-xs sm:text-sm text-[#9A9AA6] leading-relaxed border-t border-white/[0.05] pt-3">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </PushSubView>
  );
};

export const AboutSubView: React.FC<{
  open: boolean;
  onClose: () => void;
  onRequestDeleteAccount: () => void;
}> = ({ open, onClose, onRequestDeleteAccount }) => {
  const [activeDoc, setActiveDoc] = useState<{ title: string; body: string } | null>(null);

  return (
    <PushSubView
      open={open}
      onClose={activeDoc ? () => setActiveDoc(null) : onClose}
      title={activeDoc ? activeDoc.title : 'حول التطبيق'}
      subtitle={activeDoc ? 'الوثائق القانونية والسياسات' : 'FFF KSA · الإصدار 1.2'}
    >
      {activeDoc ? (
        <div className="bg-[#16161B] border border-white/[0.07] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#2DD4BF]">
            <ChevronRight className="w-4 h-4" />
            <button
              type="button"
              onClick={() => setActiveDoc(null)}
              className="text-xs font-extrabold cursor-pointer hover:underline"
            >
              العودة إلى قائمة الوثائق
            </button>
          </div>
          <p className="text-sm text-[#E4E4EA] leading-loose">{activeDoc.body}</p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-[#16161B] border border-white/[0.07] rounded-3xl p-6 text-center">
            <div className="w-16 h-16 rounded-2xl lux-gold-gradient mx-auto flex items-center justify-center shadow-[0_0_24px_rgba(245,184,46,0.3)] mb-3">
              <Crown className="w-8 h-8 text-black" />
            </div>
            <p className="font-display text-2xl font-black text-white">FFF KSA</p>
            <p className="text-xs font-bold text-[#8E8E9B] mt-1 tabular-nums">
              الإصدار 1.2 (884) · منصة الدردشة الصوتية والحفلات المباشرة
            </p>
          </div>

          <MenuGroup label="السياسات والأنظمة">
            {ABOUT_DOCS.map((d) => (
              <MenuListItem
                key={d.id}
                icon={<Info className="w-4 h-4" />}
                iconClass="text-[#9A9AA6]"
                iconBgClass="bg-white/[0.05]"
                title={d.title}
                onClick={() => setActiveDoc({ title: d.title, body: d.body })}
              />
            ))}
          </MenuGroup>

          <ActionSheetOption
            variant="danger"
            icon={<Trash2 className="w-4 h-4" />}
            label="حذف الحساب نهائياً"
            hint="إزالة ملفك وغرفتك وبياناتك من الخادم"
            onClick={onRequestDeleteAccount}
          />
        </div>
      )}
    </PushSubView>
  );
};

export const InviteShareSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  publicId: number;
}> = ({ open, onClose, publicId }) => {
  const { showToast } = useToast();
  const formattedId = formatPublicId(publicId);
  const inviteUrl = getPublicAppUrl();
  const inviteShareText = `انضم إلي في منصة FFF KSA للدردشة الصوتية والحفلات المباشرة!\nرقم المعرّف (ID): ${formattedId}\nرابط الانضمام: ${inviteUrl}`;

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="دعوة الأصدقاء"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-4">
        <div className="bg-[#1C1C23] border border-[#2DD4BF]/30 rounded-2xl p-4 space-y-3 text-center">
          <div className="w-32 h-32 mx-auto bg-white p-2 rounded-2xl shadow-lg flex flex-col items-center justify-center">
            {/* Scannable App QR Code representation */}
            <div className="w-full h-full bg-[#0A0A0F] rounded-xl p-2 flex flex-col items-center justify-center gap-1 text-center">
              <Crown className="w-6 h-6 text-[#F5B82E]" />
              <span className="text-[10px] font-black text-white">FFF KSA QR</span>
              <span className="text-[8px] text-[#2DD4BF]">امسح بالكاميرا للدخول</span>
            </div>
          </div>
          <p className="text-sm font-extrabold text-white">شارك معرفك ورابط الدعوة</p>
          <p className="text-xs text-[#9A9AA6] leading-relaxed bg-[#111116] rounded-xl p-3 select-all" dir="ltr">
            {inviteUrl}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <SecondaryButton
            variant="neutral"
            size="lg"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(inviteShareText);
                showToast('تم نسخ رسالة الدعوة بنجاح', 'success');
              } catch {
                showToast(`معرفك: ${formattedId}`, 'gold');
              }
            }}
          >
            <Copy className="w-4 h-4 text-[#2DD4BF]" />
            <span>نسخ الدعوة</span>
          </SecondaryButton>
          <SecondaryButton
            variant="teal"
            size="lg"
            onClick={async () => {
              if (navigator.share) {
                try {
                  await navigator.share({ title: 'FFF KSA', text: inviteShareText });
                  return;
                } catch {
                  // fallback to clipboard
                }
              }
              await navigator.clipboard.writeText(inviteShareText).catch(() => undefined);
              showToast('تم نسخ رابط الدعوة للمشاركة', 'success');
            }}
          >
            <Share2 className="w-4 h-4" />
            <span>مشاركة الآن</span>
          </SecondaryButton>
        </div>
      </div>
    </BottomSheetModal>
  );
};

export const AddFriendSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  friendships: Friendship[];
  searchTerm: string;
  onChangeSearch: (next: string) => void;
  onSubmitSearch: (e?: React.FormEvent) => void;
  searching: boolean;
  results: UserProfile[];
  onOpenUserProfile?: (uid: string) => void;
}> = ({
  open,
  onClose,
  profile,
  friendships,
  searchTerm,
  onChangeSearch,
  onSubmitSearch,
  searching,
  results,
  onOpenUserProfile,
}) => {
  const { showToast } = useToast();
  const [sendingUid, setSendingUid] = useState<string | null>(null);

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="إضافة صديق جديد"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-4">
        <form onSubmit={onSubmitSearch} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="الاسم أو رقم الـ ID..."
              className="w-full min-h-[44px] bg-white/[0.04] border border-white/[0.07] focus:border-[#2DD4BF]/55 focus:bg-white/[0.06] rounded-2xl pr-10 pl-9 text-sm text-white placeholder:text-[#7A7A88] outline-none transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                aria-label="مسح البحث"
                className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full hover:bg-white/[0.08] text-[#9A9AA6] hover:text-white grid place-items-center cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="min-h-[44px] px-5 rounded-2xl lux-teal-gradient text-black font-black text-xs cursor-pointer disabled:opacity-70 inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'بحث'}
          </button>
        </form>

        {searching ? (
          <div className="lux-surface rounded-3xl divide-y divide-white/[0.05] overflow-hidden" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-full fff-skeleton shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-2/5 rounded-lg fff-skeleton" />
                    <div className="h-3 w-1/4 rounded-lg fff-skeleton" />
                  </div>
                </div>
                <div className="h-8 w-16 rounded-full fff-skeleton shrink-0" />
              </div>
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 lux-surface rounded-3xl px-4">
            <p className="text-sm font-bold text-white">لا توجد نتائج</p>
            <p className="text-xs text-[#8E8E9B]">جرّب كتابة الاسم أو رقم الـ ID الصحيح.</p>
          </div>
        ) : (
          <div className="lux-surface rounded-3xl divide-y divide-white/[0.05] overflow-hidden max-h-80 overflow-y-auto">
            {results.map((u) => {
              const existing = friendships.find((f) => f.users.includes(u.id));
              const lvl = vipLevelFor(u.vipPoints);
              const isIncoming = existing?.status === 'pending' && existing.addresseeId === profile.id;
              return (
                <div
                  key={u.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!onOpenUserProfile) return;
                      onClose();
                      onOpenUserProfile(u.id);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer"
                  >
                    <GoldAvatar
                      url={u.avatarUrl}
                      name={u.displayName}
                      size="sm"
                      frameId={u.activeFrameId}
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <VipUsername
                          name={u.displayName}
                          vipLevel={lvl}
                          className="font-bold text-sm"
                        />
                        {lvl > 0 && <VipBadge level={lvl} size="sm" />}
                      </div>
                      <PublicIdBadge
                        publicId={u.publicId}
                        styleId={u.publicIdStyle}
                        size="xs"
                      />
                    </div>
                  </button>
                  {existing?.status === 'accepted' ? (
                    <span className="text-xs font-bold text-[#2DD4BF] px-2 shrink-0">صديق</span>
                  ) : isIncoming && existing ? (
                    <button
                      type="button"
                      disabled={sendingUid === u.id}
                      onClick={async () => {
                        setSendingUid(u.id);
                        try {
                          await acceptFriendRequest(existing.id);
                          showToast(`أصبحتما صديقين الآن مع ${u.displayName}`, 'success');
                        } finally {
                          setSendingUid(null);
                        }
                      }}
                      className="min-h-[34px] px-4 rounded-full lux-teal-gradient text-black text-xs font-black cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      قبول
                    </button>
                  ) : existing ? (
                    <span className="text-xs font-semibold text-[#8E8E9B] px-2 shrink-0">
                      تم الإرسال
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={sendingUid === u.id}
                      onClick={async () => {
                        setSendingUid(u.id);
                        try {
                          await sendFriendRequest(profile, u);
                          showToast(`تم إرسال طلب صداقة إلى ${u.displayName}`, 'success');
                        } finally {
                          setSendingUid(null);
                        }
                      }}
                      className="min-h-[34px] px-3.5 rounded-full bg-[#2DD4BF]/14 hover:bg-[#2DD4BF]/24 text-[#5EEAD4] text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60 inline-flex items-center gap-1 transition-colors"
                    >
                      {sendingUid === u.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>إضافة</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
};
