import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Check,
  Coins,
  Crown,
  Edit3,
  Gift,
  Plus,
  Search,
  Shield,
  Trash2,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  STARTER_ROOM_IDS,
  claimDailyCheckIn,
  createClub,
  deleteClub,
  joinClub,
  kickClubMember,
  leaveClub,
  updateClub,
} from '../../services/firestoreService';
import {
  Club,
  ClubMember,
  DAILY_CHECKIN_REWARDS,
  DailyCheckIn,
  UserProfile,
  VoiceRoom,
  formatNum,
  formatPublicId,
  vipLevelFor,
} from '../../types/app';
import {
  BottomSheetModal,
  ConfirmDialogModal,
  GoldAvatar,
  GoldButton,
  SecondaryButton,
  SegmentedTabs,
  VipBadge,
  VipUsername,
  useToast,
} from '../ui/LuxUI';

/* =========================================================
   1. Daily Check-In Rewards Modal (المكافآت اليومية 7 أيام)
========================================================= */
export const DailyCheckInModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
}> = ({ open, onClose, profile }) => {
  const [checkIn, setCheckIn] = useState<DailyCheckIn | null>(null);
  const [claiming, setClaiming] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (!open) return;
    const unsub = onSnapshot(
      doc(db, 'dailyCheckIns', profile.id),
      (snap) => {
        if (snap.exists()) {
          setCheckIn(snap.data() as DailyCheckIn);
        } else {
          setCheckIn(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `dailyCheckIns/${profile.id}`)
    );
    return unsub;
  }, [open, profile.id]);

  const today = new Date().toISOString().slice(0, 10);
  const claimedToday = checkIn?.lastClaimDate === today;
  const currentStreak = checkIn?.streak ?? 0;

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const res = await claimDailyCheckIn(profile.id);
      if (res.claimed) {
        showToast(`حصلت على ${formatNum(res.coins)} عملة لمكافأة اليوم ${res.streak}!`, 'success');
      } else {
        showToast('تم استلام مكافأة اليوم مسبقاً، عد غداً!', 'gold');
      }
    } catch {
      showToast('تعذر استلام المكافأة اليومية.', 'error');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="المكافآت اليومية"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-5">
        <div className="bg-gradient-to-l from-[#2A2212] via-[#1B1824] to-[#15141C] border border-[#D4AF37]/35 rounded-3xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl lux-gold-gradient flex items-center justify-center shrink-0">
              <Gift className="w-6 h-6 text-black" />
            </div>
            <div>
              <p className="font-extrabold text-base text-[#F5DE9A]">سلسلة الحضور الأسبوعية</p>
              <p className="text-xs text-[#9A96A6] mt-0.5">
                سجل حضورك يومياً واضمن جوائز تتضاعف حتى 2,500 عملة في اليوم السابع
              </p>
            </div>
          </div>
          <div className="text-center shrink-0 bg-black/30 border border-[#D4AF37]/25 rounded-2xl px-3 py-2">
            <span className="block text-lg font-black text-[#D4AF37] tabular-nums">
              {currentStreak}/7
            </span>
            <span className="text-[10px] text-[#9A96A6] font-bold">أيام</span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2.5">
          {DAILY_CHECKIN_REWARDS.map((reward, idx) => {
            const dayNum = idx + 1;
            const isCompleted = claimedToday
              ? dayNum <= currentStreak
              : dayNum <= currentStreak;
            const isNext = !claimedToday && dayNum === (currentStreak >= 7 ? 1 : currentStreak + 1);

            return (
              <div
                key={dayNum}
                className={`rounded-2xl p-3 border text-center flex flex-col items-center justify-between gap-1.5 ${
                  dayNum === 7 ? 'col-span-2' : ''
                } ${
                  isNext
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_18px_rgba(212,175,55,0.22)]'
                    : isCompleted
                      ? 'bg-[#3DD68C]/10 border-[#3DD68C]/40'
                      : 'bg-[#1E1C27] border-white/10'
                }`}
              >
                <span className="text-[11px] font-bold text-[#9A96A6]">اليوم {dayNum}</span>
                <div className="w-8 h-8 rounded-full bg-black/30 flex items-center justify-center">
                  {isCompleted ? (
                    <Check className="w-4 h-4 text-[#3DD68C]" />
                  ) : (
                    <Coins className="w-4 h-4 text-[#D4AF37]" />
                  )}
                </div>
                <span className="text-xs font-black text-[#F5DE9A] tabular-nums">
                  +{formatNum(reward)}
                </span>
              </div>
            );
          })}
        </div>

        <GoldButton
          size="lg"
          className="w-full"
          disabled={claiming || claimedToday}
          onClick={() => void handleClaim()}
        >
          {claiming
            ? 'جاري الاستلام...'
            : claimedToday
              ? 'تم استلام مكافأة اليوم ✓'
              : 'استلام مكافأة اليوم الآن'}
        </GoldButton>
      </div>
    </BottomSheetModal>
  );
};

/* =========================================================
   2. TopTop Leaderboard Modal (المتصدرين)
========================================================= */
export const LeaderboardModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSelectUser?: (uid: string) => void;
  onSelectRoom?: (room: VoiceRoom) => void;
}> = ({ open, onClose, onSelectUser, onSelectRoom }) => {
  const [tab, setTab] = useState<'players' | 'rooms' | 'clubs'>('players');
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [rooms, setRooms] = useState<VoiceRoom[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);

  useEffect(() => {
    if (!open) return;

    if (tab === 'players') {
      return onSnapshot(
        query(
          collection(db, 'profiles'),
          where('isBanned', '==', false),
          orderBy('vipPoints', 'desc'),
          limit(20)
        ),
        (snap) => {
          setPlayers(snap.docs.map((d) => d.data() as UserProfile));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
      );
    }

    if (tab === 'rooms') {
      return onSnapshot(
        query(
          collection(db, 'voiceRooms'),
          where('isActive', '==', true),
          orderBy('memberCount', 'desc'),
          limit(25)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ ...(d.data() as VoiceRoom), id: d.id }))
            .filter((r) => !STARTER_ROOM_IDS.includes(r.id))
            .slice(0, 20);
          setRooms(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'voiceRooms')
      );
    }

    return onSnapshot(
      query(collection(db, 'clubs'), orderBy('totalScore', 'desc'), limit(20)),
      (snap) => {
        setClubs(snap.docs.map((d) => ({ ...(d.data() as Club), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'clubs')
    );
  }, [open, tab]);

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="لوحة المتصدرين"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      <div className="space-y-4">
        <SegmentedTabs
          fullWidth
          accent="gold"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'players', label: 'نجوم VIP' },
            { id: 'rooms', label: 'أقوى الغرف' },
            { id: 'clubs', label: 'الأندية' },
          ]}
        />

        {tab === 'players' && (
          <div className="space-y-2">
            {players.length === 0 ? (
              <p className="text-center text-sm text-[#9A96A6] py-10">لا يوجد متصدرون بعد</p>
            ) : (
              players.map((p, idx) => {
                const lvl = vipLevelFor(p.vipPoints);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (onSelectUser) {
                        onClose();
                        onSelectUser(p.id);
                      }
                    }}
                    className="w-full bg-[#1E1C27] border border-white/5 hover:border-[#D4AF37]/40 rounded-2xl p-3 flex items-center justify-between gap-3 text-right cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0 tabular-nums ${
                          idx === 0
                            ? 'lux-gold-gradient text-black'
                            : idx === 1
                              ? 'bg-[#C4C9D4] text-black'
                              : idx === 2
                                ? 'bg-[#C97B4B] text-black'
                                : 'bg-white/5 text-[#9A96A6]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <GoldAvatar url={p.avatarUrl} name={p.displayName} size="sm" frameId={p.activeFrameId} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <VipUsername
                            name={p.displayName}
                            vipLevel={lvl}
                            className="font-bold text-sm"
                          />
                          <VipBadge level={lvl} size="sm" />
                        </div>
                        <span className="text-[11px] text-[#9A96A6] tabular-nums">ID: {formatPublicId(p.publicId)}</span>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <span className="text-xs font-black text-[#D4AF37] tabular-nums block">
                        {formatNum(p.vipPoints)}
                      </span>
                      <span className="text-[10px] text-[#9A96A6]">نقطة VIP</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {tab === 'rooms' && (
          <div className="space-y-2">
            {rooms.length === 0 ? (
              <p className="text-center text-sm text-[#9A9AA6] py-10">لا توجد غرف نشطة بعد</p>
            ) : (
              rooms.map((r, idx) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    if (onSelectRoom) {
                      onClose();
                      onSelectRoom(r);
                    }
                  }}
                  className="w-full bg-[#1E1C27] border border-white/5 hover:border-[#D4AF37]/40 rounded-2xl p-3 flex items-center justify-between gap-3 text-right cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-[#D4AF37]/20 text-[#F5DE9A] flex items-center justify-center text-xs font-black shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#F7F3E8] truncate">{r.title}</p>
                      <p className="text-xs text-[#9A9AA6] truncate">المضيف: {r.ownerName}</p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-[#3DD68C] tabular-nums shrink-0">
                    {formatNum(r.memberCount)} متواجد
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'clubs' && (
          <div className="space-y-2">
            {clubs.length === 0 ? (
              <p className="text-center text-sm text-[#9A96A6] py-10">
                لا توجد أندية بعد — أنشئ أول نادٍ من قائمة الأندية!
              </p>
            ) : (
              clubs.map((c, idx) => (
                <div
                  key={c.id}
                  className="bg-[#1E1C27] border border-white/5 rounded-2xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-[#D4AF37]/20 text-[#F5DE9A] flex items-center justify-center text-xs font-black shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-black font-black text-xs shrink-0"
                      style={{ backgroundColor: c.accentHex || '#D4AF37' }}
                    >
                      {c.tag}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#F7F3E8] truncate">{c.name}</p>
                      <p className="text-xs text-[#9A96A6] truncate">
                        {formatNum(c.memberCount)} عضو • القائد {c.ownerName}
                      </p>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="text-xs font-black text-[#D4AF37] tabular-nums block">
                      {formatNum(c.totalScore)}
                    </span>
                    <span className="text-[10px] text-[#9A96A6]">نقطة</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
};

/* =========================================================
   3. TopTop Clubs & Families Modal (الأندية والعائلات)
========================================================= */
const CLUB_COLORS = ['#D4AF37', '#3DD68C', '#4FC3FF', '#B57BFF', '#FF4FA3'];

export const ClubsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
}> = ({ open, onClose, profile }) => {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [createMode, setCreateMode] = useState(false);

  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [desc, setDesc] = useState('');
  const [accentHex, setAccentHex] = useState(CLUB_COLORS[0]);
  const [busy, setBusy] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    if (!open) return;
    const unsub = onSnapshot(
      query(collection(db, 'clubs'), orderBy('totalScore', 'desc'), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Club), id: d.id }));
        setClubs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'clubs')
    );
    return unsub;
  }, [open]);

  useEffect(() => {
    if (!selectedClub) {
      setMembers([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'clubs', selectedClub.id, 'members'), limit(50)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as ClubMember));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `clubs/${selectedClub.id}/members`)
    );
    return unsub;
  }, [selectedClub]);

  const amMember = useMemo(
    () => members.some((m) => m.userId === profile.id),
    [members, profile.id]
  );

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !tag.trim()) {
      showToast('أدخل اسم النادي والوسم المختصر.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createClub({
        owner: profile,
        name,
        tag: tag.toUpperCase(),
        description: desc,
        accentHex,
      });
      setCreateMode(false);
      setName('');
      setTag('');
      setDesc('');
      showToast('تم تأسيس النادي بنجاح!', 'success');
    } catch {
      showToast('تعذر تأسيس النادي.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="الأندية والعائلات"
      footer={
        <SecondaryButton variant="neutral" className="w-full" onClick={onClose}>
          إغلاق
        </SecondaryButton>
      }
    >
      {selectedClub ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedClub(null)}
            className="text-xs font-bold text-[#D4AF37] cursor-pointer"
          >
            ← العودة لقائمة الأندية
          </button>

          <div className="bg-[#1E1C27] border border-[#D4AF37]/30 rounded-3xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-black font-black text-sm shrink-0"
                style={{ backgroundColor: selectedClub.accentHex || '#D4AF37' }}
              >
                {selectedClub.tag}
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-base text-[#F7F3E8] truncate">
                  {selectedClub.name}
                </h3>
                <p className="text-xs text-[#9A96A6] line-clamp-2">{selectedClub.description}</p>
              </div>
            </div>

            {amMember ? (
              selectedClub.ownerId !== profile.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await leaveClub(selectedClub.id, profile.id);
                    showToast('غادرت النادي.', 'gold');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#E5484D]/15 text-[#FF8C90] text-xs font-bold shrink-0 cursor-pointer"
                >
                  مغادرة
                </button>
              )
            ) : (
              <GoldButton
                size="sm"
                onClick={async () => {
                  await joinClub(selectedClub.id, profile);
                  showToast(`انضممت إلى ${selectedClub.name}!`, 'success');
                }}
              >
                <UserPlus className="w-4 h-4" />
                <span>انضمام</span>
              </GoldButton>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#9A96A6]">أعضاء النادي ({members.length})</p>
            {members.map((m) => (
              <div
                key={m.userId}
                className="bg-[#1E1C27] border border-white/5 rounded-2xl p-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <GoldAvatar url={m.avatarUrl} name={m.displayName} vipLevel={m.vipLevel} size="sm" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <VipUsername name={m.displayName} vipLevel={m.vipLevel} className="font-bold text-sm" />
                      <VipBadge level={m.vipLevel} size="sm" />
                    </div>
                    <span className="text-[11px] text-[#9A96A6]">
                      {m.role === 'leader' ? 'قائد النادي' : 'عضو'}
                    </span>
                  </div>
                </div>
                {m.role === 'leader' && <Crown className="w-4 h-4 text-[#D4AF37]" />}
              </div>
            ))}
          </div>
        </div>
      ) : createMode ? (
        <form onSubmit={handleCreateClub} className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[#F5DE9A]">تأسيس نادٍ جديد</p>
            <button
              type="button"
              onClick={() => setCreateMode(false)}
              className="text-xs font-bold text-[#9A96A6] cursor-pointer"
            >
              إلغاء
            </button>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#9A96A6] mb-1">اسم النادي</label>
            <input
              type="text"
              maxLength={40}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: صقور الرياض"
              className="w-full min-h-[44px] bg-[#1E1C27] border border-white/10 rounded-2xl px-4 text-sm text-[#F7F3E8] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#9A96A6] mb-1">الوسم (حتى 8 أحرف)</label>
            <input
              type="text"
              maxLength={8}
              required
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="KSA"
              className="w-full min-h-[44px] bg-[#1E1C27] border border-white/10 rounded-2xl px-4 text-sm text-[#F7F3E8] outline-none uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#9A96A6] mb-1">وصف النادي</label>
            <textarea
              rows={2}
              maxLength={200}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="نادي تحديات اللودو والدومينو والغرف الصوتية..."
              className="w-full bg-[#1E1C27] border border-white/10 rounded-2xl p-3 text-sm text-[#F7F3E8] outline-none resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#9A96A6] mb-1.5">لون الشعار</label>
            <div className="flex items-center gap-2.5">
              {CLUB_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentHex(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-9 h-9 rounded-full cursor-pointer transition-transform ${
                    accentHex === hex ? 'ring-2 ring-white scale-110' : 'opacity-70'
                  }`}
                />
              ))}
            </div>
          </div>
          <GoldButton type="submit" size="lg" disabled={busy} className="w-full">
            {busy ? 'جاري التأسيس...' : 'تأسيس النادي الآن'}
          </GoldButton>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#1E1C27] border border-[#D4AF37]/25 rounded-2xl p-3.5">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-[#D4AF37]" />
              <span className="text-xs font-bold text-[#F7F3E8]">
                انضم إلى عائلة أو أنشئ ناديك الخاص
              </span>
            </div>
            <GoldButton size="sm" onClick={() => setCreateMode(true)}>
              <Plus className="w-4 h-4" />
              <span>إنشاء نادٍ</span>
            </GoldButton>
          </div>

          {clubs.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="w-12 h-12 text-[#D4AF37]/60 mx-auto mb-2" />
              <p className="text-sm font-bold text-[#F7F3E8]">لا توجد أندية منشأة بعد</p>
              <p className="text-xs text-[#9A96A6] mt-1">كن أول من يؤسس نادياً في المنصة!</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {clubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClub(c)}
                  className="w-full bg-[#1E1C27] border border-white/10 hover:border-[#D4AF37]/45 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-right cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center text-black font-black text-xs shrink-0"
                      style={{ backgroundColor: c.accentHex || '#D4AF37' }}
                    >
                      {c.tag}
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-[#F7F3E8] truncate">{c.name}</p>
                      <p className="text-xs text-[#9A96A6] truncate">
                        القائد: {c.ownerName} • {formatNum(c.memberCount)} عضو
                      </p>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="text-xs font-black text-[#D4AF37] tabular-nums block">
                      {formatNum(c.totalScore)}
                    </span>
                    <span className="text-[10px] text-[#9A96A6]">نقطة</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </BottomSheetModal>
  );
};
