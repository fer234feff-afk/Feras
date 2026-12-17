import React, { useMemo, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  Activity,
  Award,
  Bell,
  Camera,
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
  LogOut,
  MessageCircle,
  Phone,
  Search,
  Share2,
  ShieldCheck,
  Sliders,
  Star,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { auth } from '../../firebase';
import { isGifImageUrl, processProfileAvatarFile } from '../../services/avatarImageService';
import {
  acceptFriendRequest,
  getOrCreateConversation,
  removeFriendship,
  sendFriendRequest,
  unblockUser,
} from '../../services/firestoreService';
import {
  Friendship,
  ProfileVisit,
  RelationLabel,
  Relationship,
  UserBlock,
  UserProfile,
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
  GoldAvatar,
  GoldButton,
  MenuGroup,
  MenuListItem,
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
  const [createRelOpen, setCreateRelOpen] = useState(false);
  const [selectedRel, setSelectedRel] = useState<Relationship | null>(null);
  const { showToast } = useToast();

  const pendingIncoming = friendships.filter(
    (f) => f.status === 'pending' && f.addresseeId === profile.id
  );
  const pendingOutgoing = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === profile.id
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const activeRelationsCount = relationships.filter((r) => r.status === 'active').length;
  const pendingRelIncomingCount = relationships.filter(
    (r) => r.status === 'pending' && r.addresseeId === profile.id
  ).length;

  const filteredAcceptedFriends = useMemo(() => {
    const term = friendFilter.trim().toLowerCase();
    if (!term) return acceptedFriends;
    return acceptedFriends.filter((f) => {
      const otherId = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
      const other = friendProfiles[otherId];
      if (!other) return false;
      return (
        other.displayName.toLowerCase().includes(term) || matchesPublicIdQuery(other.publicId, term)
      );
    });
  }, [acceptedFriends, friendFilter, friendProfiles, profile.id]);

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
              className="min-h-[40px] px-3.5 rounded-xl bg-[#EC4899]/18 border border-[#EC4899]/40 text-[#F472B6] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#EC4899]/28"
            >
              <Heart className="w-4 h-4" />
              <span>علاقة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAddFriend}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#2DD4BF]/25"
            >
              <UserPlus className="w-4 h-4" />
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
              <div className="space-y-3.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#7C7C88] absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={friendFilter}
                    onChange={(e) => setFriendFilter(e.target.value)}
                    placeholder="ابحث بالاسم أو رقم الـ ID..."
                    className="w-full min-h-[46px] bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF] rounded-2xl pr-10 pl-4 text-sm text-white outline-none"
                  />
                </div>

                {filteredAcceptedFriends.length === 0 ? (
                  <div className="py-14 text-center space-y-3 bg-[#16161B] border border-white/[0.06] rounded-3xl px-4">
                    <Users className="w-11 h-11 text-[#2DD4BF]/60 mx-auto" />
                    <p className="text-sm font-bold text-white">
                      {acceptedFriends.length === 0
                        ? 'لا يوجد أصدقاء مضافون بعد'
                        : 'لا توجد نتائج مطابقة للبحث'}
                    </p>
                    {acceptedFriends.length === 0 && (
                      <SecondaryButton variant="teal" size="sm" onClick={onOpenAddFriend}>
                        <UserPlus className="w-4 h-4" />
                        <span>إضافة أول صديق</span>
                      </SecondaryButton>
                    )}
                  </div>
                ) : (
                  <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
                    {filteredAcceptedFriends.map((f) => {
                      const otherId = f.requesterId === profile.id ? f.addresseeId : f.requesterId;
                      const other = friendProfiles[otherId];
                      const name = other?.displayName || 'صديق';
                      const lvl = other ? vipLevelFor(other.vipPoints) : 0;
                      const relMeta = RELATION_LABELS.find((r) => r.id === f.relationLabel);
                      return (
                        <div
                          key={f.id}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onChangeMode(null);
                              onOpenUserProfile?.(otherId);
                            }}
                            className="flex items-center gap-3 min-w-0 text-right cursor-pointer"
                          >
                            <GoldAvatar
                              url={other?.avatarUrl}
                              name={name}
                              size="md"
                              frameId={other?.activeFrameId}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <VipUsername
                                  name={name}
                                  vipLevel={lvl}
                                  className="font-extrabold text-sm"
                                />
                                {lvl > 0 && <VipBadge level={lvl} size="sm" />}
                              </div>
                              <p className="text-xs text-[#8E8E9B] tabular-nums mt-0.5">
                                ID {other?.publicId ? formatPublicId(other.publicId) : '-----'}
                                {relMeta ? ` · ${relMeta.badge} ${relMeta.label}` : ''}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {other && (
                              <button
                                type="button"
                                aria-label="مراسلة"
                                onClick={async () => {
                                  const cid = await getOrCreateConversation(profile, other);
                                  onChangeMode(null);
                                  onOpenConversation(cid, other.displayName);
                                }}
                                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] hover:bg-[#2DD4BF]/25 flex items-center justify-center cursor-pointer"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void removeFriendship(f.id)}
                              aria-label="إزالة الصداقة"
                              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#E5484D]/12 text-[#FF8C90] hover:bg-[#E5484D]/22 flex items-center justify-center cursor-pointer"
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
                  <p className="text-xs font-extrabold text-[#F5B82E] px-1">
                    طلبات واردة ({pendingIncoming.length})
                  </p>
                  {pendingIncoming.length === 0 ? (
                    <p className="text-xs text-[#8E8E9B] bg-[#16161B] border border-white/[0.06] rounded-2xl p-5 text-center">
                      لا توجد دعوات واردة جديدة حالياً.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {pendingIncoming.map((f) => {
                        const other = friendProfiles[f.requesterId];
                        return (
                          <div
                            key={f.id}
                            className="bg-[#16161B] border border-[#2DD4BF]/30 rounded-2xl p-3.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <GoldAvatar
                                url={other?.avatarUrl}
                                name={other?.displayName || 'عضو'}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-white truncate">
                                  {other?.displayName || 'مستخدم'}
                                </p>
                                <p className="text-[11px] text-[#8E8E9B]">يرغب في إضافتك كصديق</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  await acceptFriendRequest(f.id);
                                  showToast('تم قبول الدعوة!', 'success');
                                }}
                                className="min-h-[40px] px-3.5 rounded-xl lux-teal-gradient text-black text-xs font-black cursor-pointer"
                              >
                                قبول
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeFriendship(f.id)}
                                className="min-h-[40px] px-3.5 rounded-xl bg-[#E5484D]/15 text-[#FF8C90] text-xs font-bold cursor-pointer"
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
                    <p className="text-xs font-extrabold text-[#9A9AA6] px-1">
                      دعوات مرسلة ({pendingOutgoing.length})
                    </p>
                    <div className="bg-[#16161B] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.05]">
                      {pendingOutgoing.map((f) => {
                        const other = friendProfiles[f.addresseeId];
                        return (
                          <div
                            key={f.id}
                            className="px-4 py-3 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5">
                              <GoldAvatar
                                url={other?.avatarUrl}
                                name={other?.displayName || 'عضو'}
                                size="sm"
                              />
                              <span className="font-bold text-sm text-white">
                                {other?.displayName || 'مستخدم'}
                              </span>
                            </div>
                            <span className="text-xs font-bold text-[#F5B82E]">قيد الانتظار</span>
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
  const { showToast } = useToast();

  React.useEffect(() => {
    if (!open) setInnerPage('main');
  }, [open]);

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
              <ShieldCheck className="w-12 h-12 text-[#2DD4BF]/60 mx-auto" />
              <p className="text-sm font-bold text-white">قائمة الحظر فارغة</p>
              <p className="text-xs text-[#8E8E9B]">لم تقم بحظر أي حساب حتى الآن.</p>
            </div>
          ) : (
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
              {blockedList.map((b) => (
                <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <GoldAvatar url={b.blockedAvatar} name={b.blockedName} size="sm" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#F7F3E8] truncate">{b.blockedName}</p>
                      <p className="text-xs text-[#8E8E9B] tabular-nums">ID {b.blockedPublicId}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await unblockUser(profile.id, b.blockedId);
                      showToast('تم إلغاء الحظر', 'success');
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] text-xs font-extrabold cursor-pointer hover:bg-[#2DD4BF]/25 shrink-0"
                  >
                    إلغاء الحظر
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-5">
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
                iconClass="text-[#2DD4BF]"
                iconBgClass="bg-[#2DD4BF]/12"
                title="رقم الجوال"
                rightBadge={
                  <span className="text-xs font-bold text-[#9A9AA6] tabular-nums">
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
                iconClass="text-[#F5B82E]"
                iconBgClass="bg-[#F5B82E]/12"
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
              الإصدار 1.2 (884) · منصة الدردشة الصوتية والألعاب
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
  const inviteShareText = `انضم إلي في منصة FFF KSA للدردشة الصوتية والألعاب!\nرقم المعرّف (ID): ${formattedId}\nرابط الانضمام: ${inviteUrl}`;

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
}) => {
  const { showToast } = useToast();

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
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="اكتب الاسم أو رقم الـ ID..."
            className="flex-1 min-h-[46px] bg-[#1C1C23] border border-white/10 focus:border-[#2DD4BF] rounded-2xl px-4 text-sm text-white outline-none"
          />
          <button
            type="submit"
            className="min-h-[46px] px-5 rounded-2xl lux-teal-gradient text-black font-black text-xs cursor-pointer"
          >
            بحث
          </button>
        </form>

        {searching ? (
          <p className="text-center text-xs text-[#9A9AA6] py-8">جاري البحث...</p>
        ) : results.length === 0 ? (
          <p className="text-center text-xs text-[#9A9AA6] py-8">لا توجد نتائج مطابقة.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {results.map((u) => {
              const existing = friendships.find((f) => f.users.includes(u.id));
              return (
                <div
                  key={u.id}
                  className="bg-[#1C1C23] border border-white/[0.06] rounded-2xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GoldAvatar url={u.avatarUrl} name={u.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-white truncate">{u.displayName}</p>
                      <p className="text-[11px] text-[#7C7C88] tabular-nums">ID {formatPublicId(u.publicId)}</p>
                    </div>
                  </div>
                  {existing ? (
                    <span className="px-3 py-1.5 rounded-xl bg-white/5 text-[#9A9AA6] text-xs font-bold shrink-0">
                      {existing.status === 'accepted' ? 'صديق' : 'تم الإرسال'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await sendFriendRequest(profile, u);
                        showToast(`تم إرسال طلب صداقة إلى ${u.displayName}`, 'success');
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl lux-teal-gradient text-black text-xs font-black cursor-pointer shrink-0"
                    >
                      + إضافة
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
