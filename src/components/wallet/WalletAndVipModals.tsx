import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DocumentData,
  QueryDocumentSnapshot,
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  Clock,
  Coins,
  Copy,
  Crown,
  Diamond,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Gift,
  HelpCircle,
  LayoutGrid,
  Lock,
  MessageSquare,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import {
  buyCoinPack,
  buyKeepsakeItem,
  buyStoreItem,
  claimAllGiftsToWallet,
  claimDailySubBonus,
  claimGiftToWallet,
  ensureStoreCatalogSeeded,
  equipStoreItem,
  subscribePlan,
} from '../../services/firestoreService';
import {
  COIN_PACKS,
  CoinPack,
  DEFAULT_STORE_ITEMS,
  GiftRecord,
  InventoryItem,
  KEEPSAKE_CATALOG,
  KEEPSAKE_CATEGORY_TABS,
  KeepsakeCategory,
  KeepsakeDefinition,
  SUBSCRIPTION_PLANS,
  StoreItem,
  UserProfile,
  VIP_BADGE_CATALOG,
  VIP_LEVELS,
  WalletData,
  WalletTransaction,
  formatNum,
  formatPublicId,
  formatTimeAgo,
  tsMillis,
  vipChatBubbleStyle,
  vipColors,
  vipLevelFor,
  vipTierPerksFor,
} from '../../types/app';
import { KeepsakeArtwork } from '../relations/KeepsakeArtwork';
import {
  GoldAvatar,
  GoldButton,
  PushSubView,
  SecondaryButton,
  SegmentedTabs,
  VipBadge,
  VipUsername,
  useToast,
  vipWaveMeta,
} from '../ui/LuxUI';

type TxFilter = 'all' | 'topup' | 'gifts' | 'other';
type TxDirection = 'all' | 'in' | 'out';
type GiftFilter = 'all' | 'unclaimed';

function txVisualMeta(type: WalletTransaction['type']): {
  icon: React.ReactNode;
  bgClass: string;
  label: string;
} {
  if (type === 'gift_received') {
    return {
      icon: <Gift className="w-4 h-4 text-[#F5B82E]" />,
      bgClass: 'bg-[#F5B82E]/12 border-[#F5B82E]/20',
      label: 'هدية مستلمة',
    };
  }
  if (type === 'gift_sent') {
    return {
      icon: <Gift className="w-4 h-4 text-[#FF8C90]" />,
      bgClass: 'bg-[#FF8C90]/12 border-[#FF8C90]/20',
      label: 'هدية مرسلة',
    };
  }
  if (type === 'topup') {
    return {
      icon: <Coins className="w-4 h-4 text-[#2DD4BF]" />,
      bgClass: 'bg-[#2DD4BF]/12 border-[#2DD4BF]/20',
      label: 'شحن عملات',
    };
  }
  if (type === 'subscription') {
    return {
      icon: <Diamond className="w-4 h-4 text-[#2DD4BF]" />,
      bgClass: 'bg-[#2DD4BF]/12 border-[#2DD4BF]/20',
      label: 'اشتراك شهري',
    };
  }
  if (type === 'daily_bonus') {
    return {
      icon: <Zap className="w-4 h-4 text-[#60A5FA]" />,
      bgClass: 'bg-[#3B82F6]/12 border-[#3B82F6]/20',
      label: 'مكافأة الاشتراك',
    };
  }
  if (type === 'daily_checkin') {
    return {
      icon: <Calendar className="w-4 h-4 text-[#60A5FA]" />,
      bgClass: 'bg-[#3B82F6]/12 border-[#3B82F6]/20',
      label: 'حضور يومي',
    };
  }
  if (type === 'store_purchase') {
    return {
      icon: <ShoppingBag className="w-4 h-4 text-[#C084FC]" />,
      bgClass: 'bg-[#A855F7]/12 border-[#A855F7]/20',
      label: 'مشتريات المتجر',
    };
  }
  if (type === 'relation_reward') {
    return {
      icon: <Sparkles className="w-4 h-4 text-[#F5B82E]" />,
      bgClass: 'bg-[#F5B82E]/12 border-[#F5B82E]/20',
      label: 'مكافأة علاقة',
    };
  }
  return {
    icon: <Flame className="w-4 h-4 text-[#FB923C]" />,
    bgClass: 'bg-[#FB923C]/12 border-[#FB923C]/20',
    label: type === 'game_win' ? 'ربح لعبة' : 'مشاركة لعبة',
  };
}

function formatFullDateTime(ts: unknown): string {
  const ms = tsMillis(ts);
  if (!ms) return 'قيد التحديث';
  try {
    return new Date(ms).toLocaleString('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return formatTimeAgo(ts);
  }
}

function packUsdAmount(price: string): number {
  const n = Number.parseFloat(price.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function approxSarLabel(price: string): string {
  const usd = packUsdAmount(price);
  const sar = Math.round(usd * 3.75);
  return `≈ ${formatNum(sar)} ر.س`;
}

function csvCell(val: string | number): string {
  const raw = String(val ?? '');
  const escaped = raw.replace(/"/g, '""');
  return `"${escaped}"`;
}

export const WalletModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  wallet: WalletData | null;
  onOpenSubscription: () => void;
  onOpenLegal: (kind: 'privacy' | 'terms') => void;
  onOpenVip?: () => void;
  onOpenStore?: () => void;
}> = ({
  open,
  onClose,
  profile,
  wallet,
  onOpenSubscription,
  onOpenLegal,
  onOpenVip,
  onOpenStore,
}) => {
  const [page, setPage] = useState<'main' | 'transactions' | 'gifts' | 'faq' | 'pack'>('main');
  const [txFilter, setTxFilter] = useState<TxFilter>('all');
  const [txDirection, setTxDirection] = useState<TxDirection>('all');
  const [txSearch, setTxSearch] = useState('');
  const [giftFilter, setGiftFilter] = useState<GiftFilter>('all');
  const [giftSearch, setGiftSearch] = useState('');
  const [liveTransactions, setLiveTransactions] = useState<WalletTransaction[]>([]);
  const [olderTransactions, setOlderTransactions] = useState<WalletTransaction[]>([]);
  const [txLoading, setTxLoading] = useState(true);
  const [hasMoreTx, setHasMoreTx] = useState(false);
  const [loadingMoreTx, setLoadingMoreTx] = useState(false);
  const txCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [liveGifts, setLiveGifts] = useState<GiftRecord[]>([]);
  const [olderGifts, setOlderGifts] = useState<GiftRecord[]>([]);
  const [giftsLoading, setGiftsLoading] = useState(true);
  const [hasMoreGifts, setHasMoreGifts] = useState(false);
  const [loadingMoreGifts, setLoadingMoreGifts] = useState(false);
  const giftsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [hoveredPackId, setHoveredPackId] = useState<string | null>(null);
  const [selectedPack, setSelectedPack] = useState<CoinPack | null>(null);
  const [packServerNotice, setPackServerNotice] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<WalletTransaction | null>(null);

  const [claimingGiftId, setClaimingGiftId] = useState<string | null>(null);
  const [claimingDailySub, setClaimingDailySub] = useState(false);
  const [hideBalance, setHideBalance] = useState<boolean>(() => {
    try {
      return localStorage.getItem('fff_wallet_hide_balance') === '1';
    } catch {
      return false;
    }
  });
  const { showToast } = useToast();

  const toggleHideBalance = () => {
    setHideBalance((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fff_wallet_hide_balance', next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) {
      setPage('main');
      setTxSearch('');
      setTxFilter('all');
      setTxDirection('all');
      setGiftFilter('all');
      setGiftSearch('');
      setSelectedPack(null);
      setPackServerNotice(null);
      setSelectedTx(null);
      setOlderTransactions([]);
      setOlderGifts([]);
      setHasMoreTx(false);
      setHasMoreGifts(false);
      setTxLoading(true);
      setGiftsLoading(true);
      txCursorRef.current = null;
      giftsCursorRef.current = null;
      return;
    }

    setGiftsLoading(true);
    setTxLoading(true);

    const giftsQ = query(
      collection(db, 'gifts'),
      where('recipientId', '==', profile.id),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubGifts = onSnapshot(
      giftsQ,
      (snap) => {
        setLiveGifts(
          snap.docs.map((d) => ({ ...(d.data() as Omit<GiftRecord, 'id'>), id: d.id }))
        );
        setGiftsLoading(false);
        if (!giftsCursorRef.current && snap.docs.length > 0) {
          giftsCursorRef.current = snap.docs[snap.docs.length - 1];
          setHasMoreGifts(snap.docs.length === 25);
        } else if (snap.docs.length < 25) {
          setHasMoreGifts(false);
        }
      },
      (err) => {
        setGiftsLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'gifts');
      }
    );

    const txQ = query(
      collection(db, 'transactions'),
      where('userId', '==', profile.id),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubTx = onSnapshot(
      txQ,
      (snap) => {
        setLiveTransactions(
          snap.docs.map((d) => ({ ...(d.data() as Omit<WalletTransaction, 'id'>), id: d.id }))
        );
        setTxLoading(false);
        if (!txCursorRef.current && snap.docs.length > 0) {
          txCursorRef.current = snap.docs[snap.docs.length - 1];
          setHasMoreTx(snap.docs.length === 25);
        } else if (snap.docs.length < 25) {
          setHasMoreTx(false);
        }
      },
      (err) => {
        setTxLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'transactions');
      }
    );

    return () => {
      unsubGifts();
      unsubTx();
    };
  }, [open, profile.id]);

  const receivedGifts = useMemo(() => {
    const seen = new Set(liveGifts.map((g) => g.id));
    return [...liveGifts, ...olderGifts.filter((g) => !seen.has(g.id))];
  }, [liveGifts, olderGifts]);

  const transactions = useMemo(() => {
    const seen = new Set(liveTransactions.map((t) => t.id));
    return [...liveTransactions, ...olderTransactions.filter((t) => !seen.has(t.id))];
  }, [liveTransactions, olderTransactions]);

  const handleLoadMoreTx = async () => {
    if (!txCursorRef.current || loadingMoreTx) return;
    setLoadingMoreTx(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'transactions'),
          where('userId', '==', profile.id),
          orderBy('createdAt', 'desc'),
          startAfter(txCursorRef.current),
          limit(25)
        )
      );
      const nextPage = snap.docs.map((d) => ({ ...(d.data() as Omit<WalletTransaction, 'id'>), id: d.id }));
      setOlderTransactions((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        return [...prev, ...nextPage.filter((t) => !seen.has(t.id))];
      });
      txCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreTx(snap.docs.length === 25);
    } catch {
      showToast('تعذر تحميل المزيد من المعاملات.', 'error');
    } finally {
      setLoadingMoreTx(false);
    }
  };

  const handleLoadMoreGifts = async () => {
    if (!giftsCursorRef.current || loadingMoreGifts) return;
    setLoadingMoreGifts(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'gifts'),
          where('recipientId', '==', profile.id),
          orderBy('createdAt', 'desc'),
          startAfter(giftsCursorRef.current),
          limit(25)
        )
      );
      const nextPage = snap.docs.map((d) => ({ ...(d.data() as Omit<GiftRecord, 'id'>), id: d.id }));
      setOlderGifts((prev) => {
        const seen = new Set(prev.map((g) => g.id));
        return [...prev, ...nextPage.filter((g) => !seen.has(g.id))];
      });
      giftsCursorRef.current = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreGifts(snap.docs.length === 25);
    } catch {
      showToast('تعذر تحميل المزيد من الهدايا.', 'error');
    } finally {
      setLoadingMoreGifts(false);
    }
  };

  const unclaimedGifts = useMemo(
    () => receivedGifts.filter((g) => !g.claimed),
    [receivedGifts]
  );

  const claimedGiftsCoins = useMemo(
    () =>
      receivedGifts
        .filter((g) => g.claimed)
        .reduce((acc, g) => acc + Math.max(1, Math.floor(((g.coinCost || 0) * 70) / 100)), 0),
    [receivedGifts]
  );

  const visibleGifts = useMemo(() => {
    const base = giftFilter === 'unclaimed' ? unclaimedGifts : receivedGifts;
    const q = giftSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (g) =>
        g.giftName.toLowerCase().includes(q) ||
        g.senderName.toLowerCase().includes(q)
    );
  }, [giftFilter, giftSearch, receivedGifts, unclaimedGifts]);

  const unclaimedEstimatedCoins = useMemo(
    () => unclaimedGifts.reduce((acc, g) => acc + Math.max(1, Math.floor(((g.coinCost || 0) * 70) / 100)), 0),
    [unclaimedGifts]
  );

  const filteredTx = useMemo(() => {
    const byCategory =
      txFilter === 'all'
        ? transactions
        : txFilter === 'topup'
          ? transactions.filter(
              (t) => t.type === 'topup' || t.type === 'subscription' || t.type === 'daily_bonus'
            )
          : txFilter === 'gifts'
            ? transactions.filter((t) => t.type === 'gift_sent' || t.type === 'gift_received')
            : transactions.filter(
                (t) =>
                  t.type === 'store_purchase' ||
                  t.type === 'game_win' ||
                  t.type === 'game_bet' ||
                  t.type === 'daily_checkin' ||
                  t.type === 'relation_reward'
              );
    const byDirection =
      txDirection === 'all'
        ? byCategory
        : txDirection === 'in'
          ? byCategory.filter((t) => t.amount >= 0)
          : byCategory.filter((t) => t.amount < 0);
    const q = txSearch.trim().toLowerCase();
    if (!q) return byDirection;
    return byDirection.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.details.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }, [transactions, txFilter, txDirection, txSearch]);

  const txStats = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const t of filteredTx) {
      if (t.amount >= 0) incoming += t.amount;
      else outgoing += Math.abs(t.amount);
    }
    return { incoming, outgoing, net: incoming - outgoing };
  }, [filteredTx]);

  const overallCashflow = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const t of transactions) {
      if (t.amount >= 0) incoming += t.amount;
      else outgoing += Math.abs(t.amount);
    }
    return { incoming, outgoing };
  }, [transactions]);

  const activeSub = useMemo(() => {
    if (!wallet || wallet.subscriptionTier === 'none') return null;
    if ((wallet.subscriptionExpiresAtMs || 0) <= Date.now()) return null;
    return SUBSCRIPTION_PLANS.find((p) => p.tier === wallet.subscriptionTier) || null;
  }, [wallet]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const canClaimDailySub = Boolean(activeSub && wallet && wallet.lastDailyClaimDate !== todayStr);
  const activeSubDaysRemaining =
    activeSub && wallet?.subscriptionExpiresAtMs
      ? Math.max(1, Math.ceil((wallet.subscriptionExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;

  const bestValuePackId = useMemo(() => {
    let bestId = COIN_PACKS[COIN_PACKS.length - 1]?.productId || '';
    let bestRate = 0;
    for (const p of COIN_PACKS) {
      const rate = p.coins / packUsdAmount(p.price);
      if (rate > bestRate) {
        bestRate = rate;
        bestId = p.productId;
      }
    }
    return bestId;
  }, []);

  const vipPoints = profile.vipPoints || 0;
  const currentVipLevel = vipLevelFor(vipPoints);
  const maxVipLevel = VIP_LEVELS[VIP_LEVELS.length - 1]?.level ?? 23;
  const nextVipTier = VIP_LEVELS.find((v) => v.level === currentVipLevel + 1) || null;
  const vipFromPoints = currentVipLevel === 0 ? 0 : VIP_LEVELS[currentVipLevel - 1].totalPoints;
  const vipProgressPct = nextVipTier
    ? Math.max(
        3,
        Math.min(100, Math.round(((vipPoints - vipFromPoints) / (nextVipTier.totalPoints - vipFromPoints)) * 100))
      )
    : 100;

  const previewPack =
    selectedPack ||
    (hoveredPackId ? COIN_PACKS.find((p) => p.productId === hoveredPackId) || null : null);
  const projectedVipPoints = previewPack ? vipPoints + previewPack.vipBonus : vipPoints;
  const projectedVipLevel = vipLevelFor(projectedVipPoints);
  const projectedVipPct = nextVipTier
    ? Math.max(
        vipProgressPct,
        Math.min(
          100,
          Math.round(((projectedVipPoints - vipFromPoints) / (nextVipTier.totalPoints - vipFromPoints)) * 100)
        )
      )
    : 100;

  const handleOpenPackPreview = (pack: CoinPack) => {
    setSelectedPack(pack);
    setHoveredPackId(pack.productId);
    setPackServerNotice(null);
    setPage('pack');
  };

  const handleSubmitPackRequest = async (pack: CoinPack) => {
    setBuyingId(pack.productId);
    setPackServerNotice(null);
    try {
      await buyCoinPack(profile.id, pack);
      showToast('تم إرسال طلب الشحن بنجاح.', 'success');
      setPackServerNotice('تم توثيق الطلب بنجاح عبر الخادم.');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'بوابة الدفع الرسمية قيد الربط حالياً. لم يتم تنفيذ أي خصم مالي أو شحن حقيقي.';
      setPackServerNotice(msg);
      showToast(msg, 'gold');
    } finally {
      setBuyingId(null);
    }
  };

  const handleClaimDailySub = async () => {
    if (!activeSub || claimingDailySub) return;
    setClaimingDailySub(true);
    try {
      const ok = await claimDailySubBonus(profile.id, activeSub.daily);
      if (ok) {
        showToast(`تمت إضافة مكافأة اشتراكك اليومية (+${formatNum(activeSub.daily)} عملة)!`, 'success');
      } else {
        showToast('تم استلام مكافأة اليوم مسبقاً أو الاشتراك غير نشط.', 'gold');
      }
    } catch {
      showToast('تعذر استلام المكافأة اليومية الآن.', 'error');
    } finally {
      setClaimingDailySub(false);
    }
  };

  const handleCopyLedgerSummary = async () => {
    if (filteredTx.length === 0) return;
    const lines = [
      `كشف محفظة FFF KSA — ${profile.displayName} (ID: ${formatPublicId(profile.publicId)})`,
      `الرصيد الحالي: ${formatNum(wallet?.balance ?? 0)} عملة`,
      `العمليات المعروضة: ${filteredTx.length} | الوارد: +${formatNum(txStats.incoming)} | المنصرف: -${formatNum(txStats.outgoing)} | الصافي: ${txStats.net >= 0 ? `+${formatNum(txStats.net)}` : formatNum(txStats.net)}`,
      '---',
      ...filteredTx.slice(0, 40).map(
        (t) => `${t.amount >= 0 ? `+${formatNum(t.amount)}` : formatNum(t.amount)} | ${t.title} (${t.details}) | ${formatFullDateTime(t.createdAt)}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('تم نسخ ملخص المعاملات إلى الحافظة.', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي على هذا المتصفح.', 'error');
    }
  };

  const handleExportCsv = () => {
    if (filteredTx.length === 0) return;
    try {
      const header = ['المرجع', 'التاريخ', 'النوع', 'العنوان', 'التفاصيل', 'المبلغ'].map(csvCell).join(',');
      const rows = filteredTx.map((t) =>
        [
          t.id,
          formatFullDateTime(t.createdAt),
          txVisualMeta(t.type).label,
          t.title,
          t.details,
          t.amount,
        ]
          .map(csvCell)
          .join(',')
      );
      const csvContent = `\uFEFF${[header, ...rows].join('\n')}`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fff-ksa-wallet-${todayStr}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('تم تصدير كشف المعاملات بصيغة CSV.', 'success');
    } catch {
      showToast('تعذر تصدير الملف على هذا المتصفح؛ يمكنك استخدام نسخ الكشف.', 'error');
    }
  };

  const handleCopyTxRef = async (txId: string) => {
    try {
      await navigator.clipboard.writeText(txId);
      showToast('تم نسخ الرقم المرجعي للعملية.', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي.', 'error');
    }
  };

  const handleClaimSingleGift = async (gift: GiftRecord) => {
    setClaimingGiftId(gift.id);
    try {
      const credited = await claimGiftToWallet(gift.id, profile.id);
      if (credited > 0) {
        showToast(`تم تحويل +${formatNum(credited)} عملة من هدية ${gift.giftName} إلى رصيدك!`, 'success');
      }
    } catch {
      showToast('تعذر استلام الهدية الآن.', 'error');
    } finally {
      setClaimingGiftId(null);
    }
  };

  const handleClaimAllGifts = async () => {
    if (unclaimedGifts.length === 0) return;
    setClaimingGiftId('all');
    let totalCredited = 0;
    try {
      const ids = unclaimedGifts.map((g) => g.id);
      for (let i = 0; i < ids.length; i += 25) {
        totalCredited += await claimAllGiftsToWallet(ids.slice(i, i + 25), profile.id);
      }
      if (totalCredited > 0) {
        showToast(`تم تحويل +${formatNum(totalCredited)} عملة من الهدايا المستلمة إلى محفظتك!`, 'success');
      }
    } catch {
      showToast('تعذر استلام بعض الهدايا، أعد المحاولة.', 'error');
    } finally {
      setClaimingGiftId(null);
    }
  };

  const title =
    page === 'transactions'
      ? 'سجل المعاملات'
      : page === 'gifts'
        ? 'صندوق الهدايا الواردة'
        : page === 'faq'
          ? 'معلومات الشحن والمحفظة'
          : page === 'pack'
            ? 'تفاصيل حزمة الشحن'
            : 'محفظتي';
  const subtitle =
    page === 'transactions'
      ? `${transactions.length} عملية موثقة`
      : page === 'gifts'
        ? 'تُضاف 70% من قيمة كل هدية تلقائياً إلى رصيدك'
        : page === 'faq'
          ? 'الأمان والشفافية وآلية عمل المحفظة'
          : page === 'pack' && selectedPack
            ? `${formatNum(selectedPack.coins)} عملة · +${formatNum(selectedPack.vipBonus)} VIP`
            : 'المركز المالي، المكافآت، وسجل المعاملات';

  return (
    <PushSubView
      open={open}
      onClose={
        page === 'main'
          ? onClose
          : () => {
              setSelectedTx(null);
              setPage('main');
            }
      }
      title={title}
      subtitle={subtitle}
      headerAction={
        page === 'main' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage('faq')}
              aria-label="معلومات الشحن والمحفظة"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#1F1F26] border border-white/[0.08] text-[#9A9AA6] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setPage('transactions')}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#1F1F26] border border-white/[0.08] hover:border-[#2DD4BF]/50 text-[#2DD4BF] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              <span>السجل</span>
            </button>
          </div>
        ) : page === 'transactions' && filteredTx.length > 0 ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              aria-label="تصدير CSV"
              className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#1F1F26] border border-white/[0.08] hover:border-[#F5B82E]/50 text-[#F5DE9A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#F5B82E]" />
              <span className="hidden sm:inline">CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLedgerSummary()}
              aria-label="نسخ ملخص المعاملات"
              className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#1F1F26] border border-white/[0.08] hover:border-[#2DD4BF]/50 text-[#E4E4EA] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-4 h-4 text-[#2DD4BF]" />
              <span>نسخ</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {page === 'transactions' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-[#16161B] border border-[#2DD4BF]/22 rounded-2xl p-3">
              <p className="text-[11px] font-bold text-[#8E8E9B]">الوارد</p>
              <p dir="ltr" className="font-display text-base sm:text-lg font-black text-[#2DD4BF] tabular-nums mt-0.5 truncate">
                +{formatNum(txStats.incoming)}
              </p>
            </div>
            <div className="bg-[#16161B] border border-[#FF8C90]/22 rounded-2xl p-3">
              <p className="text-[11px] font-bold text-[#8E8E9B]">المنصرف</p>
              <p dir="ltr" className="font-display text-base sm:text-lg font-black text-[#FF8C90] tabular-nums mt-0.5 truncate">
                -{formatNum(txStats.outgoing)}
              </p>
            </div>
            <div className="bg-[#16161B] border border-white/[0.08] rounded-2xl p-3">
              <p className="text-[11px] font-bold text-[#8E8E9B]">الصافي</p>
              <p
                dir="ltr"
                className={`font-display text-base sm:text-lg font-black tabular-nums mt-0.5 truncate ${
                  txStats.net >= 0 ? 'text-white' : 'text-[#FF8C90]'
                }`}
              >
                {txStats.net >= 0 ? `+${formatNum(txStats.net)}` : formatNum(txStats.net)}
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#8E8E9B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="ابحث بالعنوان، التفاصيل، أو رقم العملية..."
              className="w-full min-h-[44px] pr-10 pl-3 rounded-2xl bg-[#16161B] border border-white/[0.08] focus:border-[#2DD4BF]/60 focus:outline-none text-sm text-white placeholder:text-[#7C7C88]"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1">
              <SegmentedTabs
                value={txFilter}
                onChange={setTxFilter}
                fullWidth
                options={[
                  { id: 'all', label: 'الكل', badge: transactions.length },
                  { id: 'topup', label: 'الشحن' },
                  { id: 'gifts', label: 'الهدايا' },
                  { id: 'other', label: 'المكافآت والمتجر' },
                ]}
              />
            </div>
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#16161B] border border-white/[0.07] shrink-0">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'in', label: 'وارد +' },
                  { id: 'out', label: 'صادر -' },
                ] as { id: TxDirection; label: string }[]
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setTxDirection(d.id)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                    txDirection === d.id
                      ? 'bg-[#252530] text-white'
                      : 'text-[#8E8E9B] hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {selectedTx && (
            <div className="rounded-3xl bg-[#16161B] border border-[#2DD4BF]/35 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Receipt className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                  <p className="text-sm font-black text-white truncate">إيصال العملية</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  aria-label="إغلاق الإيصال"
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-[#CBD5E1] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-t border-b border-white/[0.06] py-3">
                <div>
                  <p className="text-xs font-bold text-[#8E8E9B]">
                    {txVisualMeta(selectedTx.type).label}
                  </p>
                  <p className="text-sm font-extrabold text-white mt-0.5">{selectedTx.title}</p>
                </div>
                <span
                  dir="ltr"
                  className={`font-display text-2xl font-black tabular-nums ${
                    selectedTx.amount >= 0 ? 'text-[#2DD4BF]' : 'text-[#FF8C90]'
                  }`}
                >
                  {selectedTx.amount >= 0
                    ? `+${formatNum(selectedTx.amount)}`
                    : formatNum(selectedTx.amount)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="space-y-0.5">
                  <p className="text-[#8E8E9B]">التفاصيل</p>
                  <p className="text-white font-semibold">{selectedTx.details || '—'}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[#8E8E9B]">التوقيت</p>
                  <p className="text-white font-semibold">{formatFullDateTime(selectedTx.createdAt)}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <span dir="ltr" className="font-mono text-[11px] text-[#9A9AA6] truncate">
                  {selectedTx.id}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyTxRef(selectedTx.id)}
                  className="min-h-[36px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-[#2DD4BF] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ المرجع</span>
                </button>
              </div>
            </div>
          )}

          {txLoading && transactions.length === 0 ? (
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-white/[0.06] shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-36 rounded bg-white/[0.07]" />
                      <div className="h-3 w-24 rounded bg-white/[0.04]" />
                    </div>
                  </div>
                  <div className="h-4 w-16 rounded bg-white/[0.07] shrink-0" />
                </div>
              ))}
            </div>
          ) : filteredTx.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-2.5 bg-[#16161B] border border-white/[0.06] rounded-3xl">
              <Receipt className="w-10 h-10 text-[#7C7C88] mx-auto" />
              <p className="text-sm font-bold text-white">لا توجد معاملات مطابقة حالياً</p>
              {(txFilter !== 'all' || txDirection !== 'all' || txSearch.trim().length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setTxFilter('all');
                    setTxDirection('all');
                    setTxSearch('');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-extrabold text-[#2DD4BF] cursor-pointer"
                >
                  عرض جميع المعاملات
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
              {filteredTx.map((t) => {
                const visual = txVisualMeta(t.type);
                const isSelected = selectedTx?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTx(isSelected ? null : t)}
                    className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer ${
                      isSelected ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${visual.bgClass}`}
                      >
                        {visual.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-white truncate">{t.title}</p>
                        <p className="text-xs text-[#8E8E9B] mt-0.5 truncate">
                          {visual.label} · {t.details} · {formatTimeAgo(t.createdAt)}
                        </p>
                      </div>
                    </div>
                    <span
                      dir="ltr"
                      className={`font-extrabold text-sm tabular-nums shrink-0 ${
                        t.amount >= 0 ? 'text-[#2DD4BF]' : 'text-[#FF8C90]'
                      }`}
                    >
                      {t.amount >= 0 ? `+${formatNum(t.amount)}` : formatNum(t.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {hasMoreTx && (
            <SecondaryButton
              variant="neutral"
              size="sm"
              className="w-full"
              disabled={loadingMoreTx}
              onClick={() => void handleLoadMoreTx()}
            >
              {loadingMoreTx ? 'جاري التحميل...' : 'تحميل معاملات أقدم'}
            </SecondaryButton>
          )}
        </div>
      ) : page === 'gifts' ? (
        <div className="space-y-4">
          {unclaimedGifts.length > 0 && (
            <div className="rounded-3xl p-4 bg-gradient-to-l from-[#1C1726] via-[#16161B] to-[#1D1810] border border-[#F5B82E]/35 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#F5DE9A]">
                  هدايا قيد الإضافة ({unclaimedGifts.length} هدية)
                </p>
                <p className="font-display text-2xl font-black text-white tabular-nums mt-0.5">
                  +{formatNum(unclaimedEstimatedCoins)} عملة
                </p>
              </div>
              <GoldButton
                size="sm"
                disabled={claimingGiftId !== null}
                onClick={() => void handleClaimAllGifts()}
              >
                {claimingGiftId === 'all' ? 'جاري الإضافة...' : 'إضافة فورية'}
              </GoldButton>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl p-3.5">
              <p className="text-[11px] font-bold text-[#8E8E9B]">المُضاف لمحفظتك</p>
              <p className="font-display text-lg font-black text-[#2DD4BF] tabular-nums mt-0.5">
                +{formatNum(claimedGiftsCoins)}
              </p>
            </div>
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl p-3.5">
              <p className="text-[11px] font-bold text-[#8E8E9B]">الهدايا المستلمة</p>
              <p className="font-display text-lg font-black text-[#F5B82E] tabular-nums mt-0.5">
                {formatNum(receivedGifts.length)}
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#8E8E9B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={giftSearch}
              onChange={(e) => setGiftSearch(e.target.value)}
              placeholder="ابحث باسم الهدية أو المرسل..."
              className="w-full min-h-[44px] pr-10 pl-3 rounded-2xl bg-[#16161B] border border-white/[0.08] focus:border-[#F5B82E]/60 focus:outline-none text-sm text-white placeholder:text-[#7C7C88]"
            />
          </div>

          {unclaimedGifts.length > 0 && (
            <SegmentedTabs
              value={giftFilter}
              onChange={setGiftFilter}
              fullWidth
              options={[
                { id: 'all', label: 'كل الهدايا', badge: receivedGifts.length },
                { id: 'unclaimed', label: 'قيد الإضافة', badge: unclaimedGifts.length },
              ]}
            />
          )}

          {giftsLoading && receivedGifts.length === 0 ? (
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 w-32 rounded bg-white/[0.07]" />
                    <div className="h-3 w-44 rounded bg-white/[0.04]" />
                  </div>
                  <div className="h-9 w-20 rounded-xl bg-white/[0.07] shrink-0" />
                </div>
              ))}
            </div>
          ) : visibleGifts.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-2.5 bg-[#16161B] border border-white/[0.06] rounded-3xl">
              <Gift className="w-10 h-10 text-[#7C7C88] mx-auto" />
              <p className="text-sm font-bold text-white">
                {giftSearch.trim()
                  ? 'لا توجد هدايا مطابقة لبحثك'
                  : 'لم تستلم هدايا بعد'}
              </p>
              <p className="text-xs text-[#8E8E9B]">
                الهدايا المرسلة إليك في الغرف أو المحادثات تُضاف 70% من قيمتها تلقائياً إلى محفظتك.
              </p>
              {(giftFilter === 'unclaimed' || giftSearch.trim().length > 0) && receivedGifts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setGiftFilter('all');
                    setGiftSearch('');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-extrabold text-[#F5B82E] cursor-pointer"
                >
                  عرض كل الهدايا المستلمة
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
              {visibleGifts.map((g) => {
                const payout = Math.max(1, Math.floor(((g.coinCost || 0) * 70) / 100));
                return (
                  <div key={g.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-white truncate">
                        {g.giftName}
                      </p>
                      <p className="text-xs text-[#8E8E9B] mt-0.5 truncate">
                        من {g.senderName} · قيمة {formatNum(g.coinCost)} · {formatTimeAgo(g.createdAt)}
                      </p>
                    </div>
                    {g.claimed ? (
                      <span dir="ltr" className="text-xs font-extrabold text-[#2DD4BF] tabular-nums shrink-0">
                        +{formatNum(payout)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={claimingGiftId !== null}
                        onClick={() => void handleClaimSingleGift(g)}
                        className="min-h-[40px] px-3.5 rounded-xl lux-teal-gradient text-black font-black text-xs shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {claimingGiftId === g.id ? '...' : `إضافة +${formatNum(payout)}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {hasMoreGifts && (
            <SecondaryButton
              variant="neutral"
              size="sm"
              className="w-full"
              disabled={loadingMoreGifts}
              onClick={() => void handleLoadMoreGifts()}
            >
              {loadingMoreGifts ? 'جاري التحميل...' : 'تحميل هدايا أقدم'}
            </SecondaryButton>
          )}
        </div>
      ) : page === 'pack' && selectedPack ? (
        <div className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-[#1C1810] via-[#16161B] to-[#12161B] border border-[#F5B82E]/35 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-extrabold text-[#F5DE9A]">حزمة عملات FFF KSA</p>
                <p className="font-display text-3xl font-black text-white tabular-nums">
                  {formatNum(selectedPack.coins)} عملة
                </p>
                <p className="text-xs font-bold text-[#2DD4BF] tabular-nums">
                  +{formatNum(selectedPack.vipBonus)} نقطة VIP فورية عند التفعيل
                </p>
              </div>
              <span className="w-14 h-14 rounded-2xl lux-gold-gradient flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(245,184,46,0.28)]">
                <Coins className="w-7 h-7 text-black" />
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/[0.08] text-xs">
              <div>
                <p className="text-[#8E8E9B]">السعر المعتمد</p>
                <p dir="ltr" className="font-display text-lg font-black text-white tabular-nums mt-0.5 text-right">
                  $US {selectedPack.price.replace(' $', '')}
                </p>
                <p className="text-[11px] text-[#9A9AA6] tabular-nums">
                  {approxSarLabel(selectedPack.price)} (تقديري)
                </p>
              </div>
              <div>
                <p className="text-[#8E8E9B]">أثر الترقية المتوقع</p>
                <p className="font-display text-lg font-black text-[#2DD4BF] tabular-nums mt-0.5">
                  {projectedVipLevel > currentVipLevel
                    ? `VIP ${currentVipLevel} ← VIP ${projectedVipLevel}`
                    : `VIP ${currentVipLevel} (${projectedVipPct}%)`}
                </p>
                <p className="text-[11px] text-[#9A9AA6] tabular-nums">
                  إجمالي النقاط: {formatNum(projectedVipPoints)}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#16161B] border border-[#F5B82E]/25 p-4 space-y-2 text-xs leading-relaxed">
            <div className="flex items-center gap-2 text-[#F5DE9A] font-extrabold">
              <ShieldCheck className="w-4 h-4 text-[#F5B82E] shrink-0" />
              <span>جاهزية بوابة الدفع الرسمية</span>
            </div>
            <p className="text-[#D4D4DC]">
              يتم التحقق من جميع عمليات الشحن عبر الخادم مع مفاتيح منع التكرار. بوابة الدفع قيد الربط حالياً؛ عند الضغط على الزر أدناه يتم فحص مسار الخادم بأمان دون خصم أي مبلغ مالي أو إضافة رصيد تجريبي.
            </p>
          </div>

          {packServerNotice && (
            <div className="rounded-2xl bg-[#1F1A12] border border-[#F5B82E]/40 px-4 py-3 text-xs font-bold text-[#F5DE9A] leading-relaxed">
              {packServerNotice}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <GoldButton
              size="md"
              className="flex-1"
              disabled={buyingId === selectedPack.productId}
              onClick={() => void handleSubmitPackRequest(selectedPack)}
            >
              {buyingId === selectedPack.productId
                ? 'جاري التحقق عبر الخادم...'
                : `التحقق وإرسال طلب الشحن ($US ${selectedPack.price.replace(' $', '')})`}
            </GoldButton>
            <SecondaryButton
              variant="neutral"
              size="md"
              onClick={() => setPage('main')}
            >
              العودة للحزم
            </SecondaryButton>
          </div>
        </div>
      ) : page === 'faq' ? (
        <div className="bg-[#16161B] border border-white/[0.07] rounded-3xl p-5 space-y-3.5 text-sm text-[#D4D4DC] leading-relaxed">
          <div className="flex items-center gap-2 text-white font-extrabold">
            <ShieldCheck className="w-5 h-5 text-[#2DD4BF] shrink-0" />
            <span>حماية وشفافية محفظة FFF KSA</span>
          </div>
          <p>· تخضع جميع الأرصدة والمعاملات والهدايا ومشتريات المتجر لمعاملات ذرّية وقواعد أمان تمنع التلاعب أو التكرار.</p>
          <p>· يتم توجيه طلبات الشحن والاشتراكات عبر مسارات الخادم بمفاتيح منع التكرار، وحالياً لا يتم تنفيذ أي خصم أو إضافة رصيد شحن حتى اكتمال ربط بوابة الدفع الرسمية.</p>
          <p>· عند استلامك أي هدية داخل الغرف أو المحادثات، تُضاف 70% من قيمتها تلقائياً إلى رصيد عملاتك فوراً دون حاجة لاستلامها يدوياً.</p>
          <p>· سجل المعاملات غير قابل للحذف أو التعديل من جهاز المستخدم، ويمكنك تصديره بصيغة CSV أو نسخ تفاصيل كل إيصال في أي وقت.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Balance Hero + Cashflow Strip & Quick Actions */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 rounded-3xl p-5 bg-gradient-to-br from-[#1A1812] via-[#16161B] to-[#12161B] border border-[#F5B82E]/30 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-extrabold text-[#9A9AA6]">الرصيد المتاح</p>
                    <button
                      type="button"
                      onClick={toggleHideBalance}
                      aria-label={hideBalance ? 'إظهار الرصيد' : 'إخفاء الرصيد'}
                      className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-white/[0.06] text-[#9A9AA6] hover:text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {wallet === null ? (
                    <div className="h-9 w-36 rounded-xl bg-white/[0.07]" />
                  ) : (
                    <p className="font-display text-3xl sm:text-4xl font-black text-white tabular-nums">
                      {hideBalance ? '••••••' : formatNum(wallet.balance)}
                    </p>
                  )}
                  <p className="text-xs text-[#F5B82E] font-bold truncate">
                    {activeSub
                      ? `اشتراك ${activeSub.name} نشط · متبقي ${activeSubDaysRemaining} يوم`
                      : `معرّف الحساب ${formatPublicId(profile.publicId)} · عملة FFF KSA`}
                  </p>
                </div>
                <span className="w-14 h-14 rounded-2xl lux-gold-gradient flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(245,184,46,0.28)]">
                  <Coins className="w-7 h-7 text-black" />
                </span>
              </div>

              {canClaimDailySub && activeSub && (
                <button
                  type="button"
                  disabled={claimingDailySub}
                  onClick={() => void handleClaimDailySub()}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/24 border border-[#2DD4BF]/45 text-[#2DD4BF] text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  <span>
                    {claimingDailySub
                      ? 'جاري استلام المكافأة...'
                      : `استلام مكافأة اشتراكك اليومية (+${formatNum(activeSub.daily)} عملة)`}
                  </span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/[0.08]">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#8E8E9B] flex items-center gap-1">
                    <ArrowDownLeft className="w-3 h-3 text-[#2DD4BF] shrink-0" />
                    <span className="truncate">وارد السجل</span>
                  </p>
                  <p dir="ltr" className="text-xs sm:text-sm font-black text-[#2DD4BF] tabular-nums mt-0.5 text-right truncate">
                    {hideBalance ? '••••' : `+${formatNum(overallCashflow.incoming)}`}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#8E8E9B] flex items-center gap-1">
                    <ArrowUpRight className="w-3 h-3 text-[#FF8C90] shrink-0" />
                    <span className="truncate">مصروف السجل</span>
                  </p>
                  <p dir="ltr" className="text-xs sm:text-sm font-black text-[#FF8C90] tabular-nums mt-0.5 text-right truncate">
                    {hideBalance ? '••••' : `-${formatNum(overallCashflow.outgoing)}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPage('gifts')}
                  className="min-w-0 text-right cursor-pointer group"
                >
                  <p className="text-[11px] text-[#8E8E9B] group-hover:text-white truncate">
                    أرباح الهدايا
                  </p>
                  <p dir="ltr" className="text-xs sm:text-sm font-black text-[#F5B82E] tabular-nums mt-0.5 text-right truncate">
                    {hideBalance ? '••••' : `+${formatNum(claimedGiftsCoins)}`}
                  </p>
                </button>
              </div>
            </div>

            <div className="md:col-span-6 grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => setPage('gifts')}
                className="min-h-[64px] bg-[#16161B] border border-white/[0.08] hover:border-[#F5B82E]/45 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-right cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#F5B82E]/15 flex items-center justify-center shrink-0">
                    <Gift className="w-5 h-5 text-[#F5B82E]" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm text-white">الهدايا الواردة</p>
                    <p className="text-[11px] text-[#9A9AA6] truncate">
                      {giftsLoading
                        ? 'جاري تحديث صندوق الهدايا...'
                        : receivedGifts.length > 0
                          ? `${receivedGifts.length} هدية · +${formatNum(claimedGiftsCoins)} أُضيفت لمحفظتك`
                          : 'تُضاف 70% من الهدايا تلقائياً لرصيدك'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {receivedGifts.length > 0 && (
                    <span className="text-xs font-black text-[#F5B82E] tabular-nums">
                      {receivedGifts.length}
                    </span>
                  )}
                  <ChevronLeft className="w-4 h-4 text-[#9A9AA6]" />
                </div>
              </button>

              <div className={`grid gap-2.5 ${onOpenStore ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscription();
                  }}
                  className="min-h-[64px] bg-[#16161B] border border-white/[0.08] hover:border-[#2DD4BF]/50 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 text-right cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#2DD4BF]/15 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-[#2DD4BF]" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-xs sm:text-sm text-white truncate">الاشتراك</p>
                      <p className="text-[11px] text-[#9A9AA6] truncate">
                        {activeSub ? activeSub.name : 'مزايا يومية'}
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#9A9AA6] shrink-0" />
                </button>

                {onOpenStore && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStore();
                    }}
                    className="min-h-[64px] bg-[#16161B] border border-white/[0.08] hover:border-[#C084FC]/50 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 text-right cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#A855F7]/15 flex items-center justify-center shrink-0">
                        <ShoppingBag className="w-4 h-4 text-[#C084FC]" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-extrabold text-xs sm:text-sm text-white truncate">المتجر</p>
                        <p className="text-[11px] text-[#9A9AA6] truncate">الإطارات والدخوليات</p>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-[#9A9AA6] shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Visual VIP Next-Level Progress Card */}
          <div className="rounded-3xl bg-[#14141B] border border-[#F5B82E]/22 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                {currentVipLevel > 0 ? (
                  <VipBadge level={currentVipLevel} size="sm" />
                ) : (
                  <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-[11px] font-black text-[#D4D4DC]">
                    VIP 0
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-black text-white">
                    {nextVipTier
                      ? `التقدم نحو VIP ${nextVipTier.level}`
                      : `وصلت لأعلى مستوى VIP (${maxVipLevel})`}
                  </p>
                  <p className="text-[11px] text-[#9A9AA6] tabular-nums">
                    {formatNum(vipPoints)}
                    {nextVipTier ? ` / ${formatNum(nextVipTier.totalPoints)} نقطة` : ' نقطة'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {nextVipTier && <VipBadge level={nextVipTier.level} size="sm" />}
                {onOpenVip && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVip();
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-[#F5B82E]/14 border border-[#F5B82E]/35 text-[#F5DE9A] text-[11px] font-extrabold hover:bg-[#F5B82E]/22 transition-colors cursor-pointer"
                  >
                    مزايا VIP
                  </button>
                )}
              </div>
            </div>

            <div className="relative w-full h-2.5 rounded-full bg-[#09090D] border border-white/[0.06] overflow-hidden">
              {previewPack && nextVipTier && (
                <div
                  className="absolute inset-y-0 right-0 rounded-full bg-[#2DD4BF]/35 transition-all duration-200"
                  style={{ width: `${projectedVipPct}%` }}
                />
              )}
              <div
                className="relative h-full rounded-full bg-gradient-to-l from-[#F5B82E] via-[#F5DE9A] to-[#2DD4BF] transition-all duration-300"
                style={{ width: `${vipProgressPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-[#CBD5E1] tabular-nums">
                {previewPack && nextVipTier ? (
                  projectedVipLevel > currentVipLevel ? (
                    <span className="text-[#2DD4BF]">
                      مع هذه الحزمة ترتقي مباشرة إلى VIP {projectedVipLevel}!
                    </span>
                  ) : (
                    <span>
                      بعد الحزمة: {projectedVipPct}% · متبقي{' '}
                      {formatNum(Math.max(0, nextVipTier.totalPoints - projectedVipPoints))} نقطة
                    </span>
                  )
                ) : nextVipTier ? (
                  `متبقي ${formatNum(Math.max(0, nextVipTier.totalPoints - vipPoints))} نقطة للمستوى القادم`
                ) : (
                  'جميع مزايا VIP الأسطورية مفتوحة'
                )}
              </span>
              <span className="font-black text-[#F5B82E] tabular-nums shrink-0">
                {vipProgressPct}%
              </span>
            </div>
          </div>

          {/* 6 Coin Packs Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-extrabold text-[#9A9AA6]">حزم الشحن المتاحة</p>
              <span className="text-[11px] font-bold text-[#F5B82E]">اضغط على أي حزمة للمعاينة</span>
            </div>
            <div className="rounded-2xl bg-[#1C1810] border border-[#F5B82E]/28 px-4 py-3 flex items-start gap-2.5 text-xs">
              <ShieldCheck className="w-4 h-4 text-[#F5B82E] shrink-0 mt-0.5" />
              <p className="text-[#F5DE9A] font-semibold leading-relaxed">
                الشحن والاشتراكات قيد ربط بوابة الدفع الرسمية — لا يتم تنفيذ أي خصم مالي أو إضافة رصيد شحن حالياً.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {COIN_PACKS.map((p) => {
                const lvlAfterPack = vipLevelFor(vipPoints + p.vipBonus);
                const levelsUp = lvlAfterPack > currentVipLevel;
                const isSelected = hoveredPackId === p.productId;
                const isBestValue = p.productId === bestValuePackId;
                return (
                  <button
                    key={p.productId}
                    type="button"
                    onMouseEnter={() => setHoveredPackId(p.productId)}
                    onMouseLeave={() => setHoveredPackId((cur) => (cur === p.productId ? null : cur))}
                    onFocus={() => setHoveredPackId(p.productId)}
                    onBlur={() => setHoveredPackId((cur) => (cur === p.productId ? null : cur))}
                    onClick={() => handleOpenPackPreview(p)}
                    className={`relative bg-[#16161B] border rounded-2xl p-4 flex flex-col items-center justify-between gap-2.5 active:scale-[0.97] transition-all cursor-pointer ${
                      isSelected || isBestValue
                        ? 'border-[#F5B82E]/70 shadow-[0_0_0_1px_rgba(245,184,46,0.2)]'
                        : 'border-white/[0.08] hover:border-[#F5B82E]'
                    }`}
                  >
                    {(levelsUp || isBestValue) && (
                      <p className="text-[10px] font-black text-[#2DD4BF] tabular-nums">
                        {levelsUp ? `يرقيك إلى V${lvlAfterPack}` : 'أعلى قيمة لكل دولار'}
                      </p>
                    )}
                    <span className="w-11 h-11 rounded-2xl bg-[#F5B82E]/12 flex items-center justify-center">
                      <Coins className="w-6 h-6 text-[#F5B82E]" />
                    </span>
                    <div className="text-center space-y-0.5">
                      <p className="font-display font-black text-base text-white tabular-nums">
                        {formatNum(p.coins)}
                      </p>
                      <p className="text-[11px] font-bold text-[#2DD4BF] tabular-nums">
                        +{formatNum(p.vipBonus)} VIP
                      </p>
                    </div>
                    <span
                      dir="ltr"
                      className="w-full min-h-[38px] rounded-xl bg-[#24242E] text-white font-extrabold text-xs flex items-center justify-center"
                    >
                      $US {p.price.replace(' $', '')} · معاينة
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent 3 Transactions Snapshot */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-extrabold text-[#9A9AA6]">أحدث المعاملات</p>
              <button
                type="button"
                onClick={() => setPage('transactions')}
                className="text-xs font-extrabold text-[#2DD4BF] hover:underline cursor-pointer"
              >
                عرض السجل الكامل
              </button>
            </div>
            {txLoading && transactions.length === 0 ? (
              <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
                {[0, 1].map((idx) => (
                  <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="h-3.5 w-36 rounded bg-white/[0.07]" />
                    <div className="h-3.5 w-16 rounded bg-white/[0.06]" />
                  </div>
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="bg-[#16161B] border border-white/[0.06] rounded-2xl px-4 py-5 text-center text-xs text-[#8E8E9B]">
                لا توجد معاملات مسجلة في محفظتك بعد.
              </div>
            ) : (
              <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.05]">
                {transactions.slice(0, 3).map((t) => {
                  const visual = txVisualMeta(t.type);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTx(t);
                        setPage('transactions');
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-right hover:bg-white/[0.02] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${visual.bgClass}`}
                        >
                          {visual.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-xs sm:text-sm text-white truncate">{t.title}</p>
                          <p className="text-[11px] text-[#8E8E9B] truncate">
                            {visual.label} · {formatTimeAgo(t.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        dir="ltr"
                        className={`font-extrabold text-xs sm:text-sm tabular-nums shrink-0 ${
                          t.amount >= 0 ? 'text-[#2DD4BF]' : 'text-[#FF8C90]'
                        }`}
                      >
                        {t.amount >= 0 ? `+${formatNum(t.amount)}` : formatNum(t.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 text-center space-y-2">
            <p className="text-xs text-[#8E8E9B]">بالاستخدام أنت توافق على شروط الخدمة وسياسة الخصوصية.</p>
            <div className="flex items-center justify-center gap-5 text-xs font-bold text-[#2DD4BF]">
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="cursor-pointer hover:underline"
              >
                شروط الخدمة
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="cursor-pointer hover:underline"
              >
                سياسة الخصوصية
              </button>
            </div>
          </div>
        </div>
      )}
    </PushSubView>
  );
};

export const SubscriptionModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  wallet: WalletData | null;
}> = ({ open, onClose, profile, wallet }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [perksOpen, setPerksOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [subServerNotice, setSubServerNotice] = useState<string | null>(null);
  const { showToast } = useToast();

  const plan = SUBSCRIPTION_PLANS[selectedIdx];
  const isThisTierActive =
    wallet?.subscriptionTier === plan.tier && (wallet?.subscriptionExpiresAtMs || 0) > Date.now();
  const todayStr = new Date().toISOString().slice(0, 10);
  const canClaimDaily =
    wallet &&
    wallet.subscriptionTier !== 'none' &&
    wallet.subscriptionExpiresAtMs > Date.now() &&
    wallet.lastDailyClaimDate !== todayStr;

  const activePlanObj = SUBSCRIPTION_PLANS.find((p) => p.tier === wallet?.subscriptionTier);

  const curVipLvl = vipLevelFor(profile.vipPoints || 0);
  const projectedVipLvl = vipLevelFor((profile.vipPoints || 0) + plan.vipBonus);

  const tierTheme =
    selectedIdx === 0
      ? { btn: 'bg-[#2DD4BF] text-black', badge: 'text-[#2DD4BF]', tagBg: 'bg-[#2DD4BF]/20 text-[#2DD4BF]' }
      : selectedIdx === 1
        ? { btn: 'bg-[#3B82F6] text-white', badge: 'text-[#60A5FA]', tagBg: 'bg-[#3B82F6]/20 text-[#60A5FA]' }
        : { btn: 'lux-gold-gradient text-black', badge: 'text-[#F5B82E]', tagBg: 'bg-[#F5B82E]/20 text-[#F5B82E]' };

  const handleSubscribe = async () => {
    setLoading(true);
    setSubServerNotice(null);
    try {
      await subscribePlan(profile.id, plan);
      showToast('تم إرسال طلب الاشتراك بنجاح.', 'success');
      setSubServerNotice('تم توثيق طلب الاشتراك عبر الخادم.');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'الاشتراكات قيد ربط بوابة الدفع الرسمية حالياً. لم يتم تنفيذ أي خصم أو تفعيل حقيقي.';
      setSubServerNotice(msg);
      showToast(msg, 'gold');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimDaily = async () => {
    if (!activePlanObj) return;
    setLoading(true);
    try {
      const ok = await claimDailySubBonus(profile.id, activePlanObj.daily);
      if (ok) {
        showToast(`تم استلام مكافأة اليوم (${formatNum(activePlanObj.daily)} عملة)!`, 'success');
      } else {
        showToast('تم استلام مكافأة اليوم مسبقاً أو الاشتراك غير نشط.', 'gold');
      }
    } finally {
      setLoading(false);
    }
  };

  const daysRemaining = isThisTierActive && wallet?.subscriptionExpiresAtMs
    ? Math.max(1, Math.ceil((wallet.subscriptionExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;

  const expiresDateLabel =
    isThisTierActive && wallet?.subscriptionExpiresAtMs
      ? new Date(wallet.subscriptionExpiresAtMs).toLocaleDateString('ar-SA', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : '';

  return (
    <PushSubView
      open={open}
      onClose={onClose}
      title="الاشتراك الشهري"
      subtitle="مزايا مضاعفة وعملات يومية متجددة"
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-1.5 bg-[#16161B] border border-white/[0.07] p-1 rounded-2xl">
          {SUBSCRIPTION_PLANS.map((p, i) => (
            <button
              key={p.tier}
              type="button"
              onClick={() => {
                setSelectedIdx(i);
                setSubServerNotice(null);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-black transition-all cursor-pointer ${
                selectedIdx === i
                  ? i === 0
                    ? 'bg-[#2DD4BF] text-black'
                    : i === 1
                      ? 'bg-[#3B82F6] text-white'
                      : 'lux-gold-gradient text-black'
                  : 'text-[#9A9AA6] hover:text-white'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="text-center py-1 space-y-1.5">
          <div className="w-14 h-14 rounded-2xl bg-[#16161B] border border-white/10 mx-auto flex items-center justify-center">
            <Diamond className={`w-8 h-8 ${tierTheme.badge}`} />
          </div>
          <h3 className="font-display text-2xl font-black text-white">اشتراك {plan.name}</h3>
          <p className={`text-xs font-bold ${isThisTierActive ? 'text-[#2DD4BF]' : 'text-[#8E8E9B]'}`}>
            {isThisTierActive
              ? `مفعّل حالياً · متبقي ${daysRemaining} يوم (ينتهي ${expiresDateLabel})`
              : `${approxSarLabel(plan.price)} شهرياً (تقديري) · +${formatNum(plan.vipBonus)} VIP`}
          </p>
        </div>

        <div className="bg-[#16161B] border border-white/[0.08] rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-extrabold text-white">العائد الشهري الإجمالي</p>
            <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${tierTheme.tagBg}`}>
              قيمة {selectedIdx === 2 ? '3x' : '3.5x'}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl sm:text-4xl font-black text-white tabular-nums">
              {formatNum(plan.monthly)}
            </span>
            <span className="text-sm text-[#9A9AA6]">عملة شهرياً</span>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.08]">
            <div className="space-y-1">
              <p className="text-[11px] text-[#9A9AA6] flex items-center gap-1">
                <Zap className={`w-3.5 h-3.5 ${tierTheme.badge}`} />
                <span>فوراً</span>
              </p>
              <p className="text-sm sm:text-base font-black text-white tabular-nums">
                {formatNum(plan.instant)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] text-[#9A9AA6] flex items-center gap-1">
                <Calendar className={`w-3.5 h-3.5 ${tierTheme.badge}`} />
                <span>يومياً (×30)</span>
              </p>
              <p className="text-sm sm:text-base font-black text-white tabular-nums">
                {formatNum(plan.daily)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] text-[#9A9AA6] flex items-center gap-1">
                <Clock className={`w-3.5 h-3.5 ${tierTheme.badge}`} />
                <span>أثر VIP</span>
              </p>
              <p className="text-sm sm:text-base font-black text-[#2DD4BF] tabular-nums">
                {projectedVipLvl > curVipLvl ? `V${curVipLvl} ← V${projectedVipLvl}` : `+${formatNum(plan.vipBonus)}`}
              </p>
            </div>
          </div>
        </div>

        {/* Clean 3-tier comparison table */}
        <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between text-[11px] font-extrabold text-[#8E8E9B]">
            <span>مقارنة الباقات</span>
            <span>الشهري / اليومي</span>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {SUBSCRIPTION_PLANS.map((p, idx) => (
              <button
                key={p.tier}
                type="button"
                onClick={() => {
                  setSelectedIdx(idx);
                  setSubServerNotice(null);
                }}
                className={`w-full px-4 py-2.5 flex items-center justify-between text-xs transition-colors cursor-pointer ${
                  selectedIdx === idx ? 'bg-white/[0.04] text-white' : 'text-[#9A9AA6] hover:text-white'
                }`}
              >
                <span className="font-extrabold">
                  {p.name} · ${p.price.replace(' $', '')}
                </span>
                <span className="font-bold tabular-nums">
                  {formatNum(p.monthly)} / {formatNum(p.daily)} يومياً
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setPerksOpen((v) => !v)}
            className="w-full min-h-[50px] px-4 py-3.5 flex items-center justify-between text-right cursor-pointer"
          >
            <span className="font-extrabold text-sm text-white">مزايا الباقة</span>
            <ChevronLeft
              className={`w-5 h-5 text-[#9A9AA6] transition-transform ${
                perksOpen ? '-rotate-90' : ''
              }`}
            />
          </button>
          {perksOpen && (
            <div className="px-4 pb-4 space-y-2 text-xs text-[#D4D4DC] border-t border-white/[0.06] pt-3 leading-relaxed">
              <p>· مكافأة يومية متجددة طوال مدة الاشتراك (30 يوماً).</p>
              <p>· تعزيز فوري لنقاط VIP (+{formatNum(plan.vipBonus)} نقطة).</p>
              <p>· شارة تميّز وتفوق في الظهور داخل قوائم الغرف.</p>
            </div>
          )}
        </div>

        {canClaimDaily && activePlanObj && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleClaimDaily()}
            className="w-full min-h-[48px] rounded-2xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#2DD4BF] font-extrabold text-sm cursor-pointer hover:bg-[#2DD4BF]/25"
          >
            استلام مكافأة اليوم ({formatNum(activePlanObj.daily)} عملة)
          </button>
        )}

        <div className="rounded-2xl bg-[#F5B82E]/10 border border-[#F5B82E]/25 px-3.5 py-2.5 text-[11px] font-bold text-[#F5DE9A] leading-relaxed">
          {subServerNotice ||
            'الاشتراكات قيد ربط بوابة الدفع الرسمية — لا يتم تنفيذ أي خصم مالي أو تفعيل حقيقي حالياً.'}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleSubscribe}
          className={`w-full min-h-[52px] rounded-2xl font-black text-base cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50 ${tierTheme.btn}`}
        >
          {loading
            ? 'جاري التحقق عبر الخادم...'
            : isThisTierActive
              ? `تجديد باقة ${plan.name} ($US ${plan.price.replace(' $', '')} · قريباً)`
              : `التحقق وطلب الاشتراك · $US ${plan.price.replace(' $', '')} / شهرياً`}
        </button>
      </div>
    </PushSubView>
  );
};

function vipBracketPerks(level: number): string[] {
  if (level >= 23) {
    return [
      'الشارة السوداء الأسطورية VIP 23 بتاج سباعي وإطار أبيض نقي عالي الفخامة',
      'فقاعة دردشة سوداء حصرية وموجات صوتية خماسية بتوهج أبيض ساطع',
      'أعلى رتبة هيبة في التطبيق بصلاحية 365 يوماً وأقصى أولوية ظهور',
    ];
  }
  if (level === 22) {
    return [
      'الشارة البلاتينية الداكنة VIP 22 بتاج فضي مصقول وحواف كربونية',
      'موجات صوتية بلاتينية رباعية وفقاعة دردشة داكنة حصرية',
      'صلاحية كاملة لمدة 365 يوماً وأولوية قصوى في جميع القوائم',
    ];
  }
  if (level >= 21) {
    return [
      'الشارة الوردية الإمبراطورية VIP 21 بتاج وردي ذهبي مرصع بالماس',
      'هالة موجات صوتية وردية متلألئة وفقاعة دردشة وردية حصرية',
      'صلاحية كاملة لمدة 365 يوماً وأقصى أولوية ظهور في التطبيق',
    ];
  }
  if (level === 20) {
    return [
      'الشارة الإمبراطورية العليا VIP 20 بتاج خماسي مرصع وتدرج ذهبي وقرمزي',
      'هالة القمة رباعية الحلقات وبريق النجوم الماسية في الغرف الصوتية',
      'صلاحية كاملة لمدة 365 يوماً وأقصى أولوية ظهور في التطبيق',
    ];
  }
  if (level === 19) {
    return [
      'الشارة الملكية VIP 19 بتاج ماسي بلاتيني وتدرج سماوي متوهج',
      'موجات صوتية بلورية رباعية الحلقات وفقاعة دردشة سماوية حصرية',
      'صلاحية ممتدة 365 يوماً وأولوية قصوى في جميع الغرف والقوائم',
    ];
  }
  if (level >= 18) {
    return [
      'الشارة الأسطورية VIP 18 بتاج ثلاثي الأبعاد وتدرج ذهبي ملكي وبنفسجي',
      'أعلى هالة موجات صوت أسطورية متعددة الحلقات في الغرف',
      'صلاحية 180 يوماً وأعلى أولوية ظهور في التطبيق',
    ];
  }
  if (level >= 15) {
    return [
      'شارة VIP حمراء، برغندي ملكية، ووردية فاخرة بحواف ذهبية ثلاثية الأبعاد',
      'موجات صوتية متقدمة ومضيئة في المقاعد الصوتية',
      'صلاحية 180 يوماً لكل دورة تجديد',
    ];
  }
  if (level >= 13) {
    return [
      'شارة VIP نحاسية برونزية أو ذهبية فاخرة ببريق معدني بارز',
      'ظهور متقدم في قوائم المتحدثين والمجتمع',
      'صلاحية تصل إلى 180 يوماً في المستوى الذهبي الفاخر',
    ];
  }
  if (level === 12) {
    return [
      'شارة VIP 12 بنفسجية ملكية صريحة بزخارف ذهبية جانبية',
      'لون اسم بنفسجي ملكي يميز رسائلك الفورية',
      'صلاحية 90 يوماً قابلة للتجديد بنقاط الحفاظ',
    ];
  }
  if (level >= 9) {
    return [
      'شارة VIP من المجموعة الزرقاء السماوية أو الملكية أو البنفسجي البارد',
      'موجات صوتية زرقاء نقية عند التحدث على المايك',
      'صلاحية 90 يوماً من تاريخ الترقية',
    ];
  }
  if (level >= 4) {
    return [
      'شارة VIP زمردية فاخرة بإطار ذهبي ثلاثي الأبعاد',
      'لون اسم زمردي وموجات صوتية خضراء متدرجة في الغرف',
      'صلاحية 90 يوماً قابلة للتمديد',
    ];
  }
  return [
    'شارة VIP فضية بجانب الاسم في الملف والغرف',
    'توثيق نقاطك من كل شحنة أو هدية مرسلة',
    'صلاحية 90 يوماً لكل مستوى',
  ];
}

const BADGE_BOARD_GROUPS: Array<{
  key: 'green' | 'blue' | 'purple' | 'metal' | 'crimson' | 'legendary';
  title: string;
  subtitle: string;
}> = [
  { key: 'green', title: 'المجموعة الخضراء (V4 – V8)', subtitle: 'من الأخضر الزمردي الداكن إلى الملكي' },
  { key: 'blue', title: 'المجموعة الزرقاء (V9 – V11)', subtitle: 'سماوي فاتح، أزرق ملكي داكن، بنفسجي مائل للأزرق' },
  { key: 'purple', title: 'المجموعة البنفسجية (V12)', subtitle: 'بنفسجي ملكي مشبع بزخارف ذهبية' },
  { key: 'metal', title: 'المجموعة النحاسية والذهبية (V13 – V14)', subtitle: 'برونزي نحاسي ثم ذهبي فاخر' },
  { key: 'crimson', title: 'المجموعة الحمراء والوردية (V15 – V17)', subtitle: 'أحمر برتقالي، برغندي ملكي، فوشي ووردي' },
  { key: 'legendary', title: 'المستوى الملكي الأسطوري (V18 – V21)', subtitle: 'تدرج ملكي وصولاً إلى التاج الماسي والوردي الإمبراطوري الأعلى' },
];

export const VipModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onOpenWallet: () => void;
}> = ({ open, onClose, profile, onOpenWallet }) => {
  const [view, setView] = useState<'overview' | 'rules' | 'badges'>('overview');
  const points = profile.vipPoints || 0;
  const level = vipLevelFor(points);
  const [inspectLevel, setInspectLevel] = useState<number>(Math.max(4, level || 4));
  const [wavePreviewActive, setWavePreviewActive] = useState<boolean>(true);

  useEffect(() => {
    if (open) {
      setView('overview');
      setInspectLevel(Math.max(1, vipLevelFor(profile.vipPoints || 0)));
      setWavePreviewActive(true);
    }
  }, [open, profile.vipPoints]);

  const next = VIP_LEVELS.find((v) => v.level === level + 1) || null;
  const from = level === 0 ? 0 : VIP_LEVELS[level - 1].totalPoints;
  const progress = next
    ? Math.max(0, Math.min(1, (points - from) / (next.totalPoints - from)))
    : 1;

  const currentTierMeta = vipTierPerksFor(level);
  const selectedTier = VIP_LEVELS.find((v) => v.level === inspectLevel) || VIP_LEVELS[0];
  const selectedTierMeta = vipTierPerksFor(selectedTier.level);
  const selectedWave = vipWaveMeta(selectedTier.level);
  const selectedSpec = VIP_BADGE_CATALOG.find((b) => b.level === selectedTier.level);
  const previewBubbleStyle = vipChatBubbleStyle(selectedTier.level);
  const tierUnlocked = level >= selectedTier.level;
  const pointsShort = Math.max(0, selectedTier.totalPoints - points);

  const modalTitle =
    view === 'rules'
      ? 'جدول مستويات VIP (1–21)'
      : view === 'badges'
        ? 'لوحة شارات VIP (V4–V21)'
        : 'مركز امتيازات VIP';

  const modalSubtitle =
    view === 'rules'
      ? 'نقاط الوصول والحفاظ لكل مستوى'
      : view === 'badges'
        ? 'معاينة جميع الشارات الـ18 مرتبة تصاعدياً'
        : `${currentTierMeta.rankTitle} · المستويات 1 إلى 21`;

  return (
    <PushSubView
      open={open}
      onClose={view === 'overview' ? onClose : () => setView('overview')}
      title={modalTitle}
      subtitle={modalSubtitle}
      headerAction={
        view === 'overview' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setView('badges')}
              className="min-h-[38px] px-2.5 rounded-xl bg-[#1F1F26] border border-[#F5B82E]/30 text-[#F5DE9A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#F5B82E]" />
              <span>لوحة الشارات</span>
            </button>
            <button
              type="button"
              onClick={() => setView('rules')}
              className="min-h-[38px] px-2.5 rounded-xl bg-[#1F1F26] border border-white/[0.08] text-[#9A9AA6] hover:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>الجدول</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {view === 'badges' ? (
        <div className="space-y-5">
          {/* Unified Full Comparison Board (V4 -> V21) */}
          <div className="bg-[#11131B] border border-[#F5B82E]/25 rounded-3xl overflow-hidden shadow-xl">
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-[#F5DE9A]">
                  اللوحة الشاملة لشارات FFF KSA
                </h4>
                <p className="text-[11px] text-[#9A9AA6] mt-0.5">
                  18 شارة مستقلة من V4 حتى القمة الوردية V21 للمقارنة المباشرة
                </p>
              </div>
              <span className="text-[11px] font-black text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 px-2.5 py-1 rounded-lg">
                V4 → V21
              </span>
            </div>
            <div className="p-3 bg-[#0A0B10] space-y-3">
              <img
                src="/assets/vip/vip-board.png"
                alt="لوحة شارات VIP من V4 إلى V18"
                className="w-full h-auto rounded-2xl border border-white/[0.06]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-gradient-to-l from-[#0B1C3A] to-[#0E2F5A] border border-[#67E8F9]/35 px-3.5 py-3 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#A5F3FC] truncate">VIP 19 · الماسي</p>
                    <p className="text-[10px] text-[#BAE6FD]/80 mt-0.5">الشفق الماسي · 365 يوم</p>
                  </div>
                  <VipBadge level={19} size="md" />
                </div>
                <div className="rounded-2xl bg-gradient-to-l from-[#2A0E22] to-[#3A1138] border border-[#FFE885]/40 px-3.5 py-3 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#FFE885] truncate">VIP 20 · الإمبراطوري</p>
                    <p className="text-[10px] text-[#FDE68A]/85 mt-0.5">السيادة العليا · 365 يوم</p>
                  </div>
                  <VipBadge level={20} size="md" />
                </div>
                <div className="rounded-2xl bg-gradient-to-l from-[#3E0822] to-[#6B1242] border border-[#FF75C3]/50 px-3.5 py-3 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#FBCFE8] truncate">VIP 21 · الوردي الملكي</p>
                    <p className="text-[10px] text-[#F9A8D4]/90 mt-0.5">الورود الماسية · 365 يوم</p>
                  </div>
                  <VipBadge level={21} size="md" />
                </div>
              </div>
            </div>
          </div>

          {/* Ascending Grouped Cards with Live Large + Small App Preview */}
          <div className="space-y-4">
            {BADGE_BOARD_GROUPS.map((grp) => {
              const items = VIP_BADGE_CATALOG.filter((b) => b.group === grp.key);
              return (
                <div
                  key={grp.key}
                  className="bg-[#16161B] border border-white/[0.07] rounded-3xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
                    <div>
                      <h5 className="text-xs font-black text-white">{grp.title}</h5>
                      <p className="text-[11px] text-[#8E8E9B] mt-0.5">{grp.subtitle}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {items.map((spec) => {
                      const isCurrent = spec.level === level;
                      return (
                        <button
                          key={spec.level}
                          type="button"
                          onClick={() => {
                            setInspectLevel(spec.level);
                            setView('overview');
                          }}
                          className={`text-right rounded-2xl p-3.5 border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isCurrent
                              ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/50'
                              : 'bg-[#101015] border-white/[0.06] hover:border-[#F5B82E]/35'
                          }`}
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="text-xs font-black"
                                style={{ color: spec.accent }}
                              >
                                VIP {spec.level}
                              </span>
                              <span className="text-xs font-bold text-white truncate">
                                {spec.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-[#8E8E9B]">بحجم القائمة:</span>
                              <VipBadge level={spec.level} size="sm" />
                            </div>
                          </div>
                          <div className="shrink-0">
                            <VipBadge level={spec.level} size="md" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : view === 'rules' ? (
        <div className="space-y-4">
          <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl p-4 text-xs text-[#D4D4DC] space-y-1.5 leading-relaxed">
            <p>· كل عملية شحن أو إرسال هدية تمنحك نقاط VIP تُحسب فوراً نحو المستوى التالي.</p>
            <p>· نقاط الحفاظ تُبقي مستواك مفعّلاً خلال مدة الصلاحية المحددة.</p>
          </div>

          <div className="bg-[#16161B] border border-white/[0.07] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-4 px-4 py-3 text-xs font-bold text-[#9A9AA6] border-b border-white/[0.06]">
              <span>المستوى</span>
              <span>الوصول</span>
              <span>الحفاظ</span>
              <span>الصلاحية</span>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {VIP_LEVELS.map((v) => {
                const isCurrent = v.level === level;
                return (
                  <div
                    key={v.level}
                    className={`grid grid-cols-4 items-center px-4 py-3 text-xs ${
                      isCurrent ? 'bg-[#2DD4BF]/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <VipBadge level={v.level} size="sm" />
                    </div>
                    <span className="font-bold text-white tabular-nums">
                      {formatNum(v.totalPoints)}
                    </span>
                    <span className="text-[#9A9AA6] tabular-nums">{formatNum(v.keepPoints)}</span>
                    <span className="text-[#D4D4DC] tabular-nums">{v.days} يوم</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Current VIP Status Hero */}
          <div className="bg-[#16161B] border border-[#F5B82E]/25 rounded-3xl p-6 text-center space-y-3.5 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-24 rounded-full bg-[#F5B82E]/10 blur-2xl"
            />
            <div className="relative flex justify-center">
              {level > 0 ? (
                <VipBadge level={level} size="lg" />
              ) : (
                <Crown className="w-14 h-14 text-[#F5B82E]" />
              )}
            </div>
            <div className="relative">
              <h3 className="font-display text-2xl font-black text-white">
                {level === 0 ? 'VIP 0' : `VIP ${level}`}
              </h3>
              <p className="text-xs font-extrabold text-[#F5DE9A] mt-0.5">
                {currentTierMeta.rankTitle}
              </p>
              <p className="text-xs text-[#9A9AA6] mt-1 tabular-nums">
                رصيد نقاطك: {formatNum(points)} نقطة
              </p>
            </div>

            <div className="w-full h-2.5 bg-[#0B0B0E] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-[#F5B82E] to-[#2DD4BF] transition-all duration-300"
                style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }}
              />
            </div>

            <p className="text-xs font-bold text-[#D4D4DC] tabular-nums">
              {next
                ? `متبقي ${formatNum(next.totalPoints - points)} نقطة للوصول إلى VIP ${next.level}`
                : 'وصلت إلى أعلى مستوى VIP (21)!'}
            </p>
          </div>

          {/* Quick Banner to Open Ascending V4-V21 Showcase Board */}
          <button
            type="button"
            onClick={() => setView('badges')}
            className="w-full rounded-2xl bg-gradient-to-l from-[#1C1726] via-[#16161B] to-[#1D1810] border border-[#F5B82E]/30 hover:border-[#F5B82E]/60 p-3.5 flex items-center justify-between gap-3 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <VipBadge level={21} size="sm" />
              <div className="text-right min-w-0">
                <p className="text-xs font-black text-[#F5DE9A]">
                  لوحة عرض ومقارنة شارات VIP (V4 – V21)
                </p>
                <p className="text-[11px] text-[#9A9AA6] truncate">
                  استعرض الـ18 شارة كاملة مرتبة تصاعدياً من الزمردي حتى التاج الوردي الإمبراطوري
                </p>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-[#F5B82E] shrink-0" />
          </button>

          {/* Interactive Tier Explorer (V1 .. V21) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-extrabold text-[#9A9AA6]">استعراض المستويات (1–21)</p>
              <span className="text-xs font-bold text-[#2DD4BF]">
                المعاينة: VIP {selectedTier.level}
                {selectedSpec ? ` · ${selectedSpec.title}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
              {VIP_LEVELS.map((v) => {
                const selected = v.level === inspectLevel;
                return (
                  <button
                    key={v.level}
                    type="button"
                    onClick={() => setInspectLevel(v.level)}
                    className={`min-h-[44px] px-2.5 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#2DD4BF]/15 border-[#2DD4BF] scale-[1.03]'
                        : 'bg-[#16161B] border-white/[0.07] opacity-85 hover:opacity-100'
                    }`}
                  >
                    <VipBadge level={v.level} size="sm" />
                  </button>
                );
              })}
            </div>

            {/* Selected Tier Details + Interactive Previews */}
            <div className="bg-[#16161B] border border-white/[0.07] rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <VipBadge level={selectedTier.level} size="md" />
                  <div className="min-w-0">
                    <VipUsername
                      name={profile.displayName}
                      suffix={` · ${selectedTierMeta.rankTitle}`}
                      vipLevel={selectedTier.level}
                      className="font-extrabold text-sm sm:text-base"
                    />
                    <p className="text-[11px] text-[#8E8E9B] tabular-nums mt-0.5">
                      يتطلب {formatNum(selectedTier.totalPoints)} نقطة · صالح {selectedTier.days} يوم
                    </p>
                  </div>
                </div>
                {tierUnlocked ? (
                  <span className="px-2.5 py-1 rounded-xl bg-[#2DD4BF]/15 text-[#2DD4BF] text-[11px] font-black shrink-0 inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    مفتوح
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-xl bg-white/[0.05] text-[#9A9AA6] text-[11px] font-bold shrink-0 inline-flex items-center gap-1 tabular-nums">
                    <Lock className="w-3 h-3" />
                    -{formatNum(pointsShort)}
                  </span>
                )}
              </div>

              {/* Live VIP Voice Waves Preview */}
              <div className="rounded-2xl bg-[#101015] border border-white/[0.06] p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="p-2 shrink-0">
                    <GoldAvatar
                      url={profile.avatarUrl}
                      name={profile.displayName}
                      size="md"
                      frameId={profile.activeFrameId}
                      vipLevel={selectedTier.level}
                      isSpeaking={wavePreviewActive}
                      speakingIntensity={70}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p
                      className="text-xs font-black truncate"
                      style={{ color: selectedWave.primary }}
                    >
                      {selectedWave.title}
                    </p>
                    <p className="text-[11px] text-[#9A9AA6] leading-relaxed">
                      {selectedWave.description}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWavePreviewActive((v) => !v)}
                  className="min-h-[36px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {wavePreviewActive ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-[#9A9AA6]" />
                      <span>إيقاف</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-[#2DD4BF]" />
                      <span>تجربة</span>
                    </>
                  )}
                </button>
              </div>

              {/* Live Room Chat Bubble & Entry Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#101015] border border-white/[0.06] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#9A9AA6]">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5 text-[#2DD4BF]" />
                      معاينة فقاعة الدردشة
                    </span>
                    <span className="text-[#D4D4DC]">
                      {selectedTier.level >= 7 ? 'مفعّلة' : 'تُفتح عند V7'}
                    </span>
                  </div>
                  <div
                    className="rounded-2xl px-3 py-2 text-xs text-white/95"
                    style={
                      previewBubbleStyle || {
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }
                    }
                  >
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <VipBadge level={selectedTier.level} size="xs" />
                      <VipUsername
                        name={profile.displayName}
                        vipLevel={selectedTier.level}
                        className="font-bold text-[11px]"
                      />
                    </div>
                    <p className="text-[11px] text-[#E4E4EA]">أهلاً بالجميع في FFF KSA Room!</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#101015] border border-white/[0.06] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#9A9AA6]">
                    <span className="inline-flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 text-[#F5B82E]" />
                      تأثير دخول الغرف
                    </span>
                    <span className="text-[#F5DE9A]">
                      {selectedTier.level >= 14
                        ? 'شهاب ملكي'
                        : selectedTier.level >= 7
                          ? 'صقر ذهبي'
                          : 'أساسي'}
                    </span>
                  </div>
                  <div className="rounded-2xl p-2.5 bg-[#161620] border border-[#F5B82E]/25 text-[11px] text-[#E4E4EA] leading-relaxed">
                    {selectedTierMeta.entryBanner}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
                {selectedTierMeta.perks.map((perk) => (
                  <p key={perk} className="text-xs text-[#D4D4DC] flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </p>
                ))}
              </div>
            </div>
          </div>

          <GoldButton
            size="lg"
            className="w-full"
            onClick={() => {
              onClose();
              onOpenWallet();
            }}
          >
            شحن الرصيد وكسب نقاط VIP
          </GoldButton>
        </div>
      )}
    </PushSubView>
  );
};

export const StoreDecorationsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  initialTab: 'store' | 'decorations' | 'keepsakes';
  profile: UserProfile;
  wallet: WalletData | null;
  onOpenVip?: () => void;
  onOpenWallet?: () => void;
}> = ({ open, onClose, initialTab, profile, wallet, onOpenVip, onOpenWallet }) => {
  const [tab, setTab] = useState<'keepsakes' | 'store' | 'decorations'>(initialTab);
  const [keepsakeCat, setKeepsakeCat] = useState<KeepsakeCategory>('bag');
  const [previewEntryId, setPreviewEntryId] = useState<string>(profile.activeEntryEffectId || '');
  const [previewFrameId, setPreviewFrameId] = useState<string>(profile.activeFrameId || '');
  const [storeCat, setStoreCat] = useState<'all' | 'frame' | 'entry'>('all');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [previewVipLevel, setPreviewVipLevel] = useState<number>(() => vipLevelFor(profile.vipPoints || 0));
  const [previewSpeaking, setPreviewSpeaking] = useState<boolean>(true);
  const [entryReplayNonce, setEntryReplayNonce] = useState<number>(0);
  const [catalog, setCatalog] = useState<StoreItem[]>(DEFAULT_STORE_ITEMS);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [todaySpent, setTodaySpent] = useState<number>(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (open) {
      setPreviewEntryId(profile.activeEntryEffectId || '');
      setPreviewFrameId(profile.activeFrameId || '');
      setPreviewVipLevel(vipLevelFor(profile.vipPoints || 0));
      setFocusedItemId(null);
      setPreviewSpeaking(true);
      setEntryReplayNonce((n) => n + 1);
    }
  }, [open, profile.activeEntryEffectId, profile.activeFrameId, profile.vipPoints]);

  useEffect(() => {
    if (!open) return;
    void ensureStoreCatalogSeeded();
    const unsubItems = onSnapshot(
      query(collection(db, 'storeItems'), limit(50)),
      (snap) => {
        if (!snap.empty) {
          setCatalog(snap.docs.map((d) => d.data() as StoreItem));
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'storeItems')
    );

    const unsubInv = onSnapshot(
      query(collection(db, 'userInventory'), where('userId', '==', profile.id), limit(100)),
      (snap) => {
        setInventory(snap.docs.map((d) => ({ ...(d.data() as Omit<InventoryItem, 'id'>), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'userInventory')
    );

    const unsubTxs = onSnapshot(
      query(
        collection(db, 'transactions'),
        where('userId', '==', profile.id),
        where('type', '==', 'store_purchase'),
        orderBy('createdAt', 'desc'),
        limit(25)
      ),
      (snap) => {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const dayStartMs = startOfDay.getTime();
        let total = 0;
        snap.docs.forEach((d) => {
          const data = d.data() as WalletTransaction;
          if (tsMillis(data.createdAt) >= dayStartMs) {
            total += Math.abs(data.amount || 0);
          }
        });
        setTodaySpent(total);
      },
      () => {
        // non-blocking counter
      }
    );

    return () => {
      unsubItems();
      unsubInv();
      unsubTxs();
    };
  }, [open, profile.id]);

  const ownedIds = useMemo(() => new Set(inventory.map((i) => i.itemId)), [inventory]);
  const myVipPoints = profile.vipPoints || 0;
  const myVip = vipLevelFor(myVipPoints);
  const nextVip = VIP_LEVELS.find((v) => v.level === myVip + 1) || null;
  const vipFromPts = myVip === 0 ? 0 : VIP_LEVELS[myVip - 1].totalPoints;
  const vipProgressPct = nextVip
    ? Math.max(
        3,
        Math.min(100, Math.round(((myVipPoints - vipFromPts) / (nextVip.totalPoints - vipFromPts)) * 100))
      )
    : 100;

  const previewEntryItem = previewEntryId
    ? catalog.find((c) => c.id === previewEntryId) || null
    : null;
  const focusedItem = focusedItemId ? catalog.find((c) => c.id === focusedItemId) || null : null;
  const isPreviewDirty =
    previewEntryId !== (profile.activeEntryEffectId || '') ||
    previewFrameId !== (profile.activeFrameId || '') ||
    previewVipLevel !== myVip;

  const isFalconPreview = previewEntryId === 'entry_golden_falcon';
  const isMeteorPreview = previewEntryId === 'entry_royal_meteor';
  const entryBorderGradient = isMeteorPreview
    ? 'linear-gradient(110deg, #FF7A45, #FFD95E, #FF4FA3)'
    : isFalconPreview
      ? 'linear-gradient(110deg, #D4AF37, #FFF0B3, #2DD4BF)'
      : previewVipLevel >= 4
        ? (() => {
            const [c1, c2] = vipColors(previewVipLevel);
            return `linear-gradient(110deg, ${c1}, #FFF3C4, ${c2})`;
          })()
        : 'linear-gradient(110deg, rgba(45,212,191,0.55), rgba(255,255,255,0.2))';
  const previewNameBubbleStyle = vipChatBubbleStyle(previewVipLevel);

  const handleBuy = async (item: StoreItem) => {
    setBusyId(item.id);
    try {
      await buyStoreItem(profile.id, item);
      showToast(`تم شراء وتفعيل ${item.name}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إتمام الشراء.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyKeepsake = async (ks: KeepsakeDefinition) => {
    setBusyId(ks.id);
    try {
      await buyKeepsakeItem(profile.id, ks);
      showToast(`تم شراء تذكار ${ks.name} وإضافته لمقتنياتك!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إتمام الشراء.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (item: StoreItem) => {
    if (item.category === 'keepsake') return;
    const isEquipped =
      item.category === 'frame'
        ? profile.activeFrameId === item.id
        : profile.activeEntryEffectId === item.id;
    setBusyId(item.id);
    try {
      await equipStoreItem(profile.id, item.category, isEquipped ? '' : item.id);
      showToast(isEquipped ? 'تم إلغاء التفعيل' : `تم تفعيل ${item.name}`, 'success');
    } finally {
      setBusyId(null);
    }
  };

  const visibleInventoryCount = useMemo(
    () => inventory.length,
    [inventory]
  );

  const displayedItems = useMemo(() => {
    const base = tab === 'store' ? catalog : catalog.filter((item) => ownedIds.has(item.id));
    const filtered = storeCat === 'all' ? base : base.filter((item) => item.category === storeCat);
    return [...filtered].sort((a, b) => {
      if (a.category === b.category) return a.price - b.price;
      return a.category === 'frame' ? -1 : 1;
    });
  }, [tab, catalog, ownedIds, storeCat]);

  const displayedKeepsakes = useMemo(
    () => KEEPSAKE_CATALOG.filter((k) => !k.isStarter && k.category === keepsakeCat),
    [keepsakeCat]
  );

  const ownedKeepsakes = useMemo(
    () => KEEPSAKE_CATALOG.filter((k) => !k.isStarter && ownedIds.has(k.id)),
    [ownedIds]
  );

  return (
    <PushSubView
      open={open}
      onClose={onClose}
      title={tab === 'decorations' ? 'الزينة والمقتنيات' : 'المتجر'}
      subtitle={
        tab === 'keepsakes'
          ? 'تذكارات العلاقات الفاخرة القابلة للتطوير'
          : tab === 'store'
            ? 'إطارات الصور وتأثيرات دخول الغرف'
            : `${visibleInventoryCount} عنصر مملوك`
      }
      headerAction={
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1F1F26] border border-white/[0.08] text-xs font-extrabold text-[#F5B82E] tabular-nums">
          <Coins className="w-4 h-4" />
          <span>{formatNum(wallet?.balance ?? 0)}</span>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Visual VIP Next-Level Progress Strip */}
        <div className="rounded-2xl bg-[#13131A] border border-[#F5B82E]/22 px-3.5 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {myVip > 0 ? (
                <VipBadge level={myVip} size="xs" />
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-black text-[#D4D4DC]">
                  VIP 0
                </span>
              )}
              <span className="text-xs font-extrabold text-white truncate">
                {nextVip
                  ? `متبقي ${formatNum(Math.max(0, nextVip.totalPoints - myVipPoints))} نقطة لـ VIP ${nextVip.level}`
                  : 'المستوى الإمبراطوري VIP 21 مكتمل'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {nextVip && <VipBadge level={nextVip.level} size="xs" />}
              <span className="text-[11px] font-black text-[#F5B82E] tabular-nums">
                {vipProgressPct}%
              </span>
              {onOpenVip && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVip();
                  }}
                  className="px-2 py-1 rounded-lg bg-[#F5B82E]/14 border border-[#F5B82E]/35 text-[#F5DE9A] text-[10px] font-black cursor-pointer hover:bg-[#F5B82E]/22"
                >
                  مركز VIP
                </button>
              )}
              {onOpenWallet && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWallet();
                  }}
                  className="px-2 py-1 rounded-lg bg-[#2DD4BF]/14 border border-[#2DD4BF]/35 text-[#2DD4BF] text-[10px] font-black cursor-pointer hover:bg-[#2DD4BF]/22"
                >
                  شحن
                </button>
              )}
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-[#09090D] border border-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#F5B82E] via-[#F5DE9A] to-[#2DD4BF] transition-all duration-300"
              style={{ width: `${vipProgressPct}%` }}
            />
          </div>
        </div>

        {/* Top Store Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'keepsakes' as const, label: 'التذكارات' },
            { id: 'store' as const, label: 'الإطارات والدخول' },
            { id: 'decorations' as const, label: `مقتنياتي (${visibleInventoryCount})` },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#2DD4BF]/18 text-[#2DD4BF] border border-[#2DD4BF]/50'
                    : 'bg-[#16161B] text-[#9A9AA6] border border-white/[0.07] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'keepsakes' ? (
          <div className="space-y-4">
            {/* Daily Spend Status Strip (matching reference video) */}
            <div className="rounded-2xl bg-[#12171B] border border-white/[0.07] px-4 py-3 text-xs space-y-0.5">
              <p className="font-extrabold text-[#E4E4EA]">أنفق اليوم</p>
              <p className="text-[#9A9AA6] tabular-nums">
                {formatNum(todaySpent)} من الرصيد اليوم. يمكن استخدام التذكارات المملوكة في ملفات علاقاتك.
              </p>
            </div>

            {/* Category Selector Chips: حقيبة، زهرة، خاتم، ساعة */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {KEEPSAKE_CATEGORY_TABS.map((cat) => {
                const active = keepsakeCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setKeepsakeCat(cat.id)}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-extrabold transition-all cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#2DD4BF]/15 text-[#2DD4BF] border border-[#2DD4BF]'
                        : 'bg-[#16161B] text-[#9A9AA6] border border-white/[0.08] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-sm font-black text-[#15161D] dark:text-white">شراء بالرصيد</h3>
              <span className="text-[11px] font-bold text-[#5C6070] dark:text-[#8E8E9B] tabular-nums">
                المملوكة: {ownedKeepsakes.length} تذكار
              </span>
            </div>

            {/* 3-Column Keepsake Grid matching Video 1 */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {displayedKeepsakes.map((ks) => {
                const owned = ownedIds.has(ks.id);
                const busy = busyId === ks.id;
                return (
                  <div
                    key={ks.id}
                    className="rounded-2xl bg-white dark:bg-[#16161C] border border-black/[0.08] dark:border-white/[0.07] p-2 flex flex-col items-center text-center gap-2 hover:border-[#0D9488]/45 dark:hover:border-[#2DD4BF]/40 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-none transition-all"
                  >
                    {/* Starlight Keepsake Frame */}
                    <div className="w-full aspect-square rounded-xl bg-[radial-gradient(circle_at_center,rgba(13,148,136,0.08),rgba(241,238,232,0.95))] dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),rgba(11,11,15,0.95))] border border-black/[0.06] dark:border-white/[0.05] flex items-center justify-center relative overflow-hidden p-1.5">
                      <KeepsakeArtwork keepsake={ks} level={15} size="md" />
                    </div>

                    <div className="w-full space-y-0.5 px-0.5">
                      <p className="text-[11px] font-extrabold text-[#15161D] dark:text-white truncate" title={ks.name}>
                        {ks.name}
                      </p>
                      <p className="text-[11px] font-bold text-[#5C6070] dark:text-[#9A9AA6] tabular-nums">{ks.grade}</p>
                      <p className="text-xs font-black text-[#15161D] dark:text-white tabular-nums">
                        {formatNum(ks.price)}
                      </p>
                    </div>

                    {owned ? (
                      <div className="w-full min-h-[34px] rounded-xl bg-[#0D9488]/10 dark:bg-white/[0.08] border border-[#0D9488]/35 dark:border-[#2DD4BF]/40 text-[#0F766E] dark:text-[#2DD4BF] text-[11px] font-black inline-flex items-center justify-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>مملوك</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleBuyKeepsake(ks)}
                        className="w-full min-h-[34px] rounded-xl bg-[#2DD4BF] hover:bg-[#5EEAD4] text-[#08201E] text-xs font-black cursor-pointer active:scale-[0.97] transition-all disabled:opacity-50"
                      >
                        {busy ? '...' : 'شراء'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Interactive Live Identity Preview Studio: Avatar Frame + Name Card + Entry Effect */}
            <div className="rounded-3xl bg-gradient-to-b from-[#171722] to-[#111117] border border-white/[0.1] p-4 space-y-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[#2DD4BF] flex items-center justify-center">
                    <Eye className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-black text-white">معاينة حية على صورتك واسمك</p>
                    <p className="text-[10px] text-[#9A9AA6]">
                      اضغط على أي تأثير دخول بالأسفل لتجربته فوراً قبل الشراء
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewSpeaking((v) => !v)}
                    className={`min-h-[30px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      previewSpeaking
                        ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                        : 'bg-white/[0.05] border-white/10 text-[#9A9AA6] hover:text-white'
                    }`}
                  >
                    {previewSpeaking ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>الموجات</span>
                  </button>

                  {isPreviewDirty && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewEntryId(profile.activeEntryEffectId || '');
                        setPreviewFrameId(profile.activeFrameId || '');
                        setPreviewVipLevel(myVip);
                        setFocusedItemId(null);
                      }}
                      className="min-h-[30px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-bold text-[#F5DE9A] cursor-pointer"
                    >
                      استعادة
                    </button>
                  )}
                </div>
              </div>

              {/* 1. User Avatar + Name Card Preview */}
              <div className="rounded-2xl bg-[#0B0B10]/85 border border-white/[0.07] p-3.5 flex items-center gap-4">
                <div className="p-1.5 shrink-0">
                  <GoldAvatar
                    url={profile.avatarUrl}
                    name={profile.displayName}
                    size="lg"
                    frameId={previewFrameId}
                    vipLevel={previewVipLevel}
                    isSpeaking={previewSpeaking}
                    speakingIntensity={72}
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  {/* Live VIP Name Card (بطاقة الاسم) */}
                  <div
                    className="rounded-2xl px-3 py-2 border border-white/[0.08]"
                    style={
                      previewNameBubbleStyle || {
                        background:
                          'linear-gradient(135deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02))',
                      }
                    }
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <VipUsername
                        name={profile.displayName}
                        vipLevel={previewVipLevel}
                        className="font-extrabold text-sm sm:text-base"
                      />
                      <VipBadge level={previewVipLevel} size="sm" />
                    </div>
                    <p className="text-[10px] text-[#9A9AA6] tabular-nums mt-0.5 truncate">
                      ID {formatPublicId(profile.publicId)} ·{' '}
                      {previewEntryItem ? previewEntryItem.name : 'الدخول الافتراضي'}
                    </p>
                  </div>

                  {/* Quick Name Card Tier Preview Selector */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <span className="text-[10px] font-bold text-[#8E8E9B] shrink-0">
                      بطاقة الاسم:
                    </span>
                    {[
                      { lvl: myVip, label: myVip > 0 ? `مستواي V${myVip}` : 'الأساسي' },
                      { lvl: 4, label: 'V4' },
                      { lvl: 9, label: 'V9' },
                      { lvl: 12, label: 'V12' },
                      { lvl: 14, label: 'V14' },
                      { lvl: 18, label: 'V18' },
                      { lvl: 19, label: 'V19' },
                      { lvl: 20, label: 'V20' },
                      { lvl: 21, label: 'V21' },
                    ]
                      .filter((opt, idx, arr) => arr.findIndex((o) => o.lvl === opt.lvl) === idx)
                      .map((opt) => (
                        <button
                          key={opt.lvl}
                          type="button"
                          onClick={() => setPreviewVipLevel(opt.lvl)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black border shrink-0 cursor-pointer transition-colors ${
                            previewVipLevel === opt.lvl
                              ? 'bg-[#F5B82E]/20 border-[#F5B82E]/60 text-[#F5DE9A]'
                              : 'bg-white/[0.04] border-white/[0.08] text-[#9A9AA6] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              {/* 2. Live Animated Entry Effect Preview Banner */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[11px] font-bold text-[#9A9AA6] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#F5B82E]" />
                    <span>
                      معاينة تأثير الدخول:{' '}
                      <strong className="text-white">
                        {previewEntryItem ? previewEntryItem.name : 'الدخول الافتراضي'}
                      </strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setEntryReplayNonce((n) => n + 1)}
                    className="text-[11px] font-extrabold text-[#2DD4BF] hover:text-[#5EEAD4] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>تجربة الدخول</span>
                  </button>
                </div>

                <div
                  key={`${previewEntryId}_${entryReplayNonce}`}
                  className="relative w-full overflow-hidden rounded-[20px] p-[1px] shadow-[0_10px_28px_rgba(0,0,0,0.5)] animate-[stageCardIn_280ms_ease-out]"
                  style={{ background: entryBorderGradient }}
                >
                  <div className="relative flex items-center justify-between gap-3 rounded-[19px] bg-[#0B0B10]/94 px-3.5 py-2.5 backdrop-blur-xl">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-l from-white/[0.11] via-transparent to-transparent"
                    />
                    <div className="relative flex items-center gap-2.5 min-w-0">
                      <GoldAvatar
                        url={profile.avatarUrl}
                        name={profile.displayName}
                        size="sm"
                        frameId={previewFrameId}
                        vipLevel={previewVipLevel}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-black tracking-wide text-[#F5DE9A]">
                          {isMeteorPreview ? (
                            <>
                              <Flame className="w-3.5 h-3.5 text-[#FF7A45]" />
                              <span>دخول الشهاب الملكي</span>
                            </>
                          ) : isFalconPreview ? (
                            <>
                              <Crown className="w-3.5 h-3.5 text-[#F5B82E]" />
                              <span>دخول الصقر الذهبي</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5 text-[#2DD4BF]" />
                              <span>انضمام مميز إلى الـ Room</span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-white truncate">
                          <VipUsername name={profile.displayName} vipLevel={previewVipLevel} />
                        </div>
                      </div>
                    </div>
                    {previewVipLevel > 0 && <VipBadge level={previewVipLevel} size="sm" />}
                  </div>
                </div>
              </div>

              {/* 3. Direct Buy / Equip Bar for Currently Previewed Store Item */}
              {focusedItem && (
                <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-white truncate">{focusedItem.name}</p>
                    <p className="text-[11px] font-bold text-[#F5B82E] tabular-nums">
                      {ownedIds.has(focusedItem.id)
                        ? 'مملوك في خزانتك'
                        : `${formatNum(focusedItem.price)} عملة`}
                    </p>
                  </div>
                  {ownedIds.has(focusedItem.id) ? (
                    <button
                      type="button"
                      disabled={busyId === focusedItem.id}
                      onClick={() => void handleEquip(focusedItem)}
                      className="min-h-[38px] px-4 rounded-xl bg-[#2DD4BF]/18 border border-[#2DD4BF]/55 text-[#2DD4BF] text-xs font-black shrink-0 cursor-pointer"
                    >
                      {(focusedItem.category === 'frame'
                        ? profile.activeFrameId === focusedItem.id
                        : profile.activeEntryEffectId === focusedItem.id)
                        ? 'إلغاء التفعيل'
                        : 'تفعيل الآن'}
                    </button>
                  ) : (
                    <GoldButton
                      size="sm"
                      disabled={busyId === focusedItem.id}
                      onClick={() => void handleBuy(focusedItem)}
                    >
                      {busyId === focusedItem.id
                        ? 'جاري الشراء...'
                        : `شراء وتفعيل (${formatNum(focusedItem.price)})`}
                    </GoldButton>
                  )}
                </div>
              )}
            </div>

            {tab === 'decorations' && ownedKeepsakes.length > 0 && (
              <div className="bg-[#16161B] border border-[#F5B82E]/25 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#F5DE9A]">
                    التذكارات المملوكة ({ownedKeepsakes.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('keepsakes')}
                    className="text-[11px] font-bold text-[#2DD4BF] cursor-pointer hover:underline"
                  >
                    المزيد في المتجر
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {ownedKeepsakes.map((ks) => (
                    <div
                      key={ks.id}
                      className="shrink-0 w-24 rounded-xl bg-[#101015] border border-white/[0.06] p-2 text-center space-y-1"
                    >
                      <KeepsakeArtwork keepsake={ks} level={15} size="sm" className="mx-auto" />
                      <p className="text-[10px] font-bold text-white truncate">{ks.name}</p>
                      <span className="text-[9px] font-bold text-[#2DD4BF]">{ks.grade}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Category Filter Chips for Store & Decorations */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'frame', label: 'الإطارات' },
                  { id: 'entry', label: 'تأثيرات الدخول' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setStoreCat(cat.id)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-extrabold cursor-pointer transition-colors shrink-0 ${
                    storeCat === cat.id
                      ? 'bg-[#F5B82E]/20 text-[#FDE68A] border border-[#F5B82E]/60'
                      : 'bg-[#16161B] text-[#9A9AA6] border border-white/[0.08] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {displayedItems.length === 0 ? (
              <div className="py-14 text-center bg-[#16161B] border border-white/[0.06] rounded-3xl space-y-2.5">
                <Sparkles className="w-10 h-10 text-[#2DD4BF]/60 mx-auto" />
                <p className="text-sm font-bold text-white">
                  {tab === 'decorations' ? 'لم تقتنِ أي زينة بعد' : 'لا توجد عناصر متاحة'}
                </p>
                {tab === 'decorations' && (
                  <button
                    type="button"
                    onClick={() => setTab('store')}
                    className="text-xs font-extrabold text-[#2DD4BF] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>تصفح المتجر الآن</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {displayedItems.map((item) => {
                  const isFrame = item.category === 'frame';
                  const owned = ownedIds.has(item.id);
                  const equipped = isFrame
                    ? profile.activeFrameId === item.id
                    : profile.activeEntryEffectId === item.id;
                  const isPreviewed = isFrame
                    ? previewFrameId === item.id
                    : previewEntryId === item.id;

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (isFrame) {
                          setPreviewFrameId(item.id);
                        } else {
                          setPreviewEntryId(item.id);
                          setEntryReplayNonce((n) => n + 1);
                        }
                        setFocusedItemId(item.id);
                      }}
                      className={`bg-[#16161B] border rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition-colors cursor-pointer ${
                        isPreviewed
                          ? 'border-[#2DD4BF]/70 shadow-[0_0_20px_rgba(45,212,191,0.12)]'
                          : 'border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {isFrame ? (
                          <div className="w-14 h-14 flex items-center justify-center shrink-0">
                            <GoldAvatar
                              url={profile.avatarUrl}
                              name={profile.displayName}
                              size="md"
                              frameId={item.id}
                            />
                          </div>
                        ) : (
                          <div
                            style={{ backgroundColor: `${item.accentHex}1A`, color: item.accentHex }}
                            className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border border-white/[0.06]"
                          >
                            {item.id === 'entry_royal_meteor' ? (
                              <Flame className="w-6 h-6" />
                            ) : (
                              <Crown className="w-6 h-6" />
                            )}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span style={{ color: item.accentHex }} className="text-[11px] font-extrabold">
                              {isFrame ? 'إطار صورة' : 'تأثير دخول'}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isPreviewed && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[#2DD4BF]/15 text-[#2DD4BF] text-[9px] font-black">
                                  تحت المعاينة
                                </span>
                              )}
                              <span className="text-xs font-black text-[#F5B82E] tabular-nums">
                                {formatNum(item.price)}
                              </span>
                            </div>
                          </div>
                          <h4 className="font-extrabold text-sm text-white mt-0.5">{item.name}</h4>
                          <p className="text-xs text-[#8E8E9B] mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      {owned ? (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleEquip(item);
                          }}
                          className={`min-h-[42px] w-full rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border cursor-pointer ${
                            equipped
                              ? 'bg-[#2DD4BF]/20 border-[#2DD4BF]/60 text-[#2DD4BF]'
                              : 'bg-[#111116] border-white/10 text-white hover:border-white/25'
                          }`}
                        >
                          {equipped && <Check className="w-4 h-4" />}
                          <span>{equipped ? 'مُفعّل (إلغاء)' : 'تفعيل الزينة'}</span>
                        </button>
                      ) : (
                        <div onClick={(e) => e.stopPropagation()}>
                          <GoldButton
                            size="sm"
                            disabled={busyId === item.id}
                            onClick={() => void handleBuy(item)}
                            className="w-full"
                          >
                            {busyId === item.id ? 'جاري الشراء...' : 'شراء وتفعيل'}
                          </GoldButton>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </PushSubView>
  );
};
