import { User, deleteUser, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import {
  ADMIN_EMAIL,
  AppPermissionFlags,
  CoinPack,
  DAILY_CHECKIN_REWARDS,
  DEFAULT_PUBLIC_ID_LENGTH,
  DEFAULT_ROOM_MOD_PERMISSIONS,
  DEFAULT_SECURITY_CONFIG,
  DEFAULT_STORE_ITEMS,
  DirectMessage,
  GameOutcome,
  GameType,
  GiftDefinition,
  GiftMessageThemeId,
  GiftMotionEffectId,
  KeepsakeDefinition,
  LiveDuel,
  LiveDuelGameType,
  PUBLIC_ID_LENGTH_OPTIONS,
  PublicIdLength,
  PublicIdSettings,
  PublicIdStyleId,
  ROLE_DEFAULT_PERMISSIONS,
  RelationLabel,
  RelationMilestone,
  RelationType,
  Relationship,
  RoomChatPermission,
  RoomLiveState,
  RoomMember,
  RoomModPermissions,
  RoomPk,
  RoomRole,
  RoomSeatPermission,
  STARTER_KEEPSAKE_ID,
  SecurityConfig,
  StaffBadgeId,
  StoreItem,
  SubscriptionPlan,
  UserProfile,
  UserWarning,
  VIP_LEVELS,
  VoiceRoom,
  WalletData,
  WarningCategory,
  WarningSeverity,
  currentWarWeekKey,
  formatPublicId,
  generateRandomPublicId,
  isReservedPublicId,
  relationLevelProgress,
  relationTypeSpec,
  resolveGiftMotionEffect,
  resolveGiftTheme,
  resolvePublicIdStyle,
  resolveStaffBadge,
  tsMillis,
  validatePublicIdInput,
  vipLevelFor,
} from '../types/app';
import { FARM_JACKPOT_CONFIG, type FarmClaimVoucher } from '../types/farmGame';

function cleanStr(val: string | null | undefined, max: number, fallback = ''): string {
  const trimmed = (val ?? '').trim();
  const s = trimmed.length > 0 ? trimmed : fallback.trim();
  return s.length > max ? s.slice(0, max) : s;
}

export function describeRoomJoinError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'تم تجاوز الحصة اليومية المجانية لقاعدة البيانات مؤقتاً، يرجى المحاولة لاحقاً.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'تعذر الاتصال بالخادم، تحقق من اتصال الإنترنت وحاول مجدداً.';
  }
  if (lower.includes('غير موجودة') || lower.includes('not-found')) {
    return 'هذه الغرفة غير موجودة أو تم إغلاقها.';
  }
  if (lower.includes('مغلقة')) {
    return 'هذه الغرفة مغلقة حالياً.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'تعذر التحقق من صلاحية دخول الغرفة، جرّب تحديث الصفحة والمحاولة مجدداً.';
  }
  return 'تعذر الانضمام إلى الغرفة حالياً، حاول مرة أخرى.';
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function pairId(a: string, b: string): string {
  return (a < b ? `${a}_${b}` : `${b}_${a}`).replace(/[^a-zA-Z0-9_\-]/g, '');
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function makeSalt(): string {
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isTransientOfflineError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '').toLowerCase();
  const message = String((err as { message?: unknown }).message ?? '').toLowerCase();
  return (
    code === 'unavailable' ||
    message.includes('the client is offline') ||
    message.includes('could not reach cloud firestore') ||
    message.includes('failed to get document because the client is offline')
  );
}

async function getDocWithOfflineRetry(ref: ReturnType<typeof doc>) {
  const delays = [0, 900, 2000];
  let lastErr: unknown;
  for (let i = 0; i < delays.length; i++) {
    if (delays[i] > 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, delays[i]));
    }
    try {
      return await getDoc(ref);
    } catch (err) {
      lastErr = err;
      if (!isTransientOfflineError(err)) throw err;
    }
  }
  try {
    return await getDocFromCache(ref);
  } catch {
    throw lastErr;
  }
}

function normalizePublicIdLength(raw: unknown): PublicIdLength {
  const n = Number(raw);
  if (n === 3 || n === 4 || n === 5 || n === 6 || n === 8 || n === 10) return n;
  return DEFAULT_PUBLIC_ID_LENGTH;
}

export async function getPublicIdSettings(): Promise<PublicIdSettings> {
  const configRef = doc(db, 'system', 'publicIdConfig');
  try {
    const snap = await getDoc(configRef);
    if (!snap.exists()) {
      return {
        defaultLength: DEFAULT_PUBLIC_ID_LENGTH,
        defaultStyle: 'default',
        updatedBy: '',
      };
    }
    const data = snap.data() as Partial<PublicIdSettings>;
    return {
      defaultLength: normalizePublicIdLength(data.defaultLength),
      defaultStyle: resolvePublicIdStyle(data.defaultStyle).id,
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
      updatedAt: data.updatedAt,
    };
  } catch {
    return {
      defaultLength: DEFAULT_PUBLIC_ID_LENGTH,
      defaultStyle: 'default',
      updatedBy: '',
    };
  }
}

export function subscribePublicIdSettings(
  cb: (settings: PublicIdSettings) => void
): () => void {
  const configRef = doc(db, 'system', 'publicIdConfig');
  return onSnapshot(
    configRef,
    (snap) => {
      if (!snap.exists()) {
        cb({
          defaultLength: DEFAULT_PUBLIC_ID_LENGTH,
          defaultStyle: 'default',
          updatedBy: '',
        });
        return;
      }
      const data = snap.data() as Partial<PublicIdSettings>;
      cb({
        defaultLength: normalizePublicIdLength(data.defaultLength),
        defaultStyle: resolvePublicIdStyle(data.defaultStyle).id,
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
        updatedAt: data.updatedAt,
      });
    },
    () => {
      cb({
        defaultLength: DEFAULT_PUBLIC_ID_LENGTH,
        defaultStyle: 'default',
        updatedBy: '',
      });
    }
  );
}

export async function ensureUserInitialized(user: User): Promise<void> {
  const uid = user.uid;
  const profileRef = doc(db, 'profiles', uid);
  const walletRef = doc(db, 'wallets', uid);
  const myRoomId = `room_${uid}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  const myRoomRef = doc(db, 'voiceRooms', myRoomId);

  try {
    const existingProfile = await getDocWithOfflineRetry(profileRef);
    const isBootAdmin =
      Boolean(user.email) && user.email!.toLowerCase() === ADMIN_EMAIL && user.emailVerified;

    if (existingProfile.exists()) {
      const existingData = existingProfile.data() as UserProfile;
      if (isBootAdmin && existingData.role !== 'admin') {
        await updateDoc(profileRef, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
      }
      const [wSnap, rSnap] = await Promise.all([getDoc(walletRef), getDoc(myRoomRef)]);
      if (rSnap.exists()) {
        const curRoom = rSnap.data() as Partial<VoiceRoom>;
        if (typeof curRoom.title === 'string' && curRoom.title.trim().startsWith('مجلس ')) {
          const rest = curRoom.title.trim().slice(5).trim();
          const renamed = cleanStr(rest ? `room ${rest}` : 'room', 60, 'Voice Room');
          try {
            await updateDoc(myRoomRef, { title: renamed, updatedAt: serverTimestamp() });
          } catch {
            // Non-blocking legacy room title rename
          }
        }
      }
      const needsWallet = !wSnap.exists();
      const needsRoom = !rSnap.exists();
      if (needsWallet || needsRoom) {
        const batch = writeBatch(db);
        if (needsWallet) {
          batch.set(walletRef, {
            userId: uid,
            balance: 1000,
            subscriptionTier: 'none',
            subscriptionExpiresAtMs: 0,
            lastDailyClaimDate: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (needsRoom) {
          const safeName = cleanStr(
            existingData.displayName || user.displayName || user.email?.split('@')[0],
            40,
            'عضو FFF'
          );
          batch.set(myRoomRef, {
            id: myRoomId,
            title: cleanStr(`room ${safeName}`, 60, 'Voice Room'),
            logoUrl: '',
            category: 'دردشة وسوالف',
            coverUrl: '',
            backgroundId: 'default',
            seatCount: 16,
            seatPermission: 'all',
            chatPermission: 'all',
            modPermissions: DEFAULT_ROOM_MOD_PERMISSIONS,
            announcement: 'مرحباً بالجميع في غرفتي الشخصية — التزموا بالاحترام والاستمتاع.',
            ownerId: uid,
            ownerName: safeName,
            isActive: true,
            isFeatured: false,
            isPrivate: false,
            lockedSeats: [],
            memberCount: 0,
            roomXp: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch {
          if (needsWallet) {
            await setDoc(walletRef, {
              userId: uid,
              balance: 1000,
              subscriptionTier: 'none',
              subscriptionExpiresAtMs: 0,
              lastDailyClaimDate: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      return;
    }

    const displayName = cleanStr(user.displayName || user.email?.split('@')[0], 40, 'عضو FFF');
    const avatarUrl = cleanStr(user.photoURL, 350000, '');
    const idSettings = await getPublicIdSettings();
    const targetLength = idSettings.defaultLength;
    const defaultStyle = idSettings.defaultStyle;

    for (let attempt = 0; attempt < 10; attempt++) {
      let candidate = generateRandomPublicId(targetLength);
      let foundFreeCandidate = false;

      for (let probe = 0; probe < 8; probe++) {
        if (!isReservedPublicId(candidate)) {
          const [regSnap, dupSnap] = await Promise.all([
            getDoc(doc(db, 'publicIdRegistry', String(candidate))),
            getDocs(
              query(
                collection(db, 'profiles'),
                where('isBanned', '==', false),
                where('publicId', '==', candidate),
                limit(1)
              )
            ).catch(() => null),
          ]);
          if (!regSnap.exists() && (!dupSnap || dupSnap.empty)) {
            foundFreeCandidate = true;
            break;
          }
        }
        candidate = generateRandomPublicId(targetLength);
      }

      if (!foundFreeCandidate) {
        continue;
      }

      try {
        await runTransaction(db, async (tx) => {
          const pSnap = await tx.get(profileRef);
          if (pSnap.exists()) return;

          const registryRef = doc(db, 'publicIdRegistry', String(candidate));
          const regSnap = await tx.get(registryRef);
          if (regSnap.exists()) {
            throw new Error('PUBLIC_ID_COLLISION');
          }

          tx.set(registryRef, {
            uid,
            publicId: candidate,
            updatedAt: serverTimestamp(),
          });

          tx.set(profileRef, {
            id: uid,
            publicId: candidate,
            publicIdStyle: defaultStyle,
            displayName,
            avatarUrl,
            bio: 'أهلاً بكم في عالم FFF KSA الصوتي الفاخر',
            vipPoints: 0,
            activeFrameId: '',
            activeEntryEffectId: '',
            role: isBootAdmin ? 'admin' : 'member',
            isBanned: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(walletRef, {
            userId: uid,
            balance: 1000,
            subscriptionTier: 'none',
            subscriptionExpiresAtMs: 0,
            lastDailyClaimDate: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(myRoomRef, {
            id: myRoomId,
            title: `room ${displayName}`.slice(0, 60),
            logoUrl: '',
            category: 'دردشة وسوالف',
            coverUrl: '',
            backgroundId: 'default',
            seatCount: 16,
            seatPermission: 'all',
            chatPermission: 'all',
            modPermissions: DEFAULT_ROOM_MOD_PERMISSIONS,
            announcement: 'مرحباً بالجميع في غرفتي الشخصية — التزموا بالاحترام والاستمتاع.',
            ownerId: uid,
            ownerName: displayName,
            isActive: true,
            isFeatured: false,
            isPrivate: false,
            lockedSeats: [],
            memberCount: 0,
            roomXp: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const notifRef = doc(db, 'notifications', makeDocId('notif'));
          tx.set(notifRef, {
            userId: uid,
            title: 'مرحباً بك في FFF KSA',
            body: `تم تفعيل حسابك ومنحك 1,000 عملة ترحيبية ورقم ID الخاص بك هو ${formatPublicId(candidate)}.`,
            type: 'system',
            isRead: false,
            createdAt: serverTimestamp(),
          });
        });
        return;
      } catch (txErr) {
        if (txErr instanceof Error && txErr.message === 'PUBLIC_ID_COLLISION' && attempt < 9) {
          continue;
        }
        throw txErr;
      }
    }
    throw new Error('تعذر توليد رقم حساب فريد، يرجى المحاولة مرة أخرى.');
  } catch (error) {
    if (isTransientOfflineError(error)) {
      console.warn(`Firestore temporarily offline while initializing profile ${uid}`);
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `profiles/${uid}`);
  }
}

export async function ensurePersonalRoom(profile: UserProfile): Promise<VoiceRoom> {
  const uid = profile.id;
  const myRoomId = `room_${uid}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  const myRoomRef = doc(db, 'voiceRooms', myRoomId);
  try {
    const snap = await getDoc(myRoomRef);
    if (snap.exists()) {
      const data = snap.data() as VoiceRoom;
      const patch: Record<string, unknown> = {};
      let nextTitle = data.title;
      if (typeof data.title === 'string' && data.title.trim().startsWith('مجلس ')) {
        const rest = data.title.trim().slice(5).trim();
        nextTitle = cleanStr(rest ? `room ${rest}` : 'room', 60, 'Voice Room');
        patch.title = nextTitle;
      }
      if (data.isActive === false) {
        patch.isActive = true;
      }
      if (Object.keys(patch).length > 0) {
        try {
          await updateDoc(myRoomRef, { ...patch, updatedAt: serverTimestamp() });
          return { ...data, id: snap.id, title: nextTitle, isActive: true };
        } catch {
          // return existing room data even if migration update skipped
        }
      }
      return { ...data, id: snap.id };
    }

    const ownedSnap = await getDocs(
      query(collection(db, 'voiceRooms'), where('ownerId', '==', uid), limit(1))
    );
    if (!ownedSnap.empty) {
      const firstDoc = ownedSnap.docs[0];
      return { ...(firstDoc.data() as VoiceRoom), id: firstDoc.id };
    }

    const safeName = cleanStr(profile.displayName, 40, 'عضو FFF');
    const newRoomPayload = {
      id: myRoomId,
      title: cleanStr(`room ${safeName}`, 60, 'Voice Room'),
      logoUrl: '',
      category: 'دردشة وسوالف',
      coverUrl: '',
      backgroundId: 'default',
      seatCount: 16 as const,
      seatPermission: 'all' as const,
      chatPermission: 'all' as const,
      modPermissions: DEFAULT_ROOM_MOD_PERMISSIONS,
      announcement: 'مرحباً بالجميع في غرفتي الشخصية — التزموا بالاحترام والاستمتاع.',
      ownerId: uid,
      ownerName: safeName,
      isActive: true,
      isFeatured: false,
      isPrivate: false,
      lockedSeats: [] as number[],
      memberCount: 0,
      roomXp: 0,
    };

    await setDoc(myRoomRef, {
      ...newRoomPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return newRoomPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${myRoomId}`);
  }
}

export const STARTER_ROOM_IDS: readonly string[] = [
  'starter_diwaniya_riyadh',
  'starter_tarab_night',
  'starter_gaming_ksa',
];

export async function deleteStarterRoomsIfOwned(
  rooms: Array<{ id: string; ownerId: string }>,
  uid: string
): Promise<void> {
  const ownedStarters = rooms.filter(
    (r) => STARTER_ROOM_IDS.includes(r.id) && r.ownerId === uid
  );
  if (ownedStarters.length === 0) return;
  try {
    await Promise.all(
      ownedStarters.map((r) => deleteDoc(doc(db, 'voiceRooms', r.id)))
    );
  } catch {
    // Non-blocking cleanup for legacy starter rooms
  }
}

let storeCatalogChecked = false;

export async function ensureStoreCatalogSeeded(): Promise<void> {
  if (storeCatalogChecked) return;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'storeItems'), limit(DEFAULT_STORE_ITEMS.length + 5))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = DEFAULT_STORE_ITEMS.filter((item) => !existingIds.has(item.id));
    if (missing.length > 0) {
      const batch = writeBatch(db);
      for (const item of missing) {
        batch.set(doc(db, 'storeItems', item.id), item);
      }
      await batch.commit();
    }
    storeCatalogChecked = true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeItems');
  }
}

export async function createVoiceRoom(params: {
  owner: UserProfile;
  title: string;
  category: string;
  announcement: string;
  isFeatured?: boolean;
  password?: string;
}): Promise<string> {
  const roomId = makeDocId('room');
  const trimmedTitle = cleanStr(params.title, 60, 'غرفة صوتية');
  const trimmedCategory = cleanStr(params.category, 40, 'دردشة');
  const trimmedAnnouncement = cleanStr(params.announcement, 300, '');
  const hasPassword = Boolean(params.password && params.password.trim().length >= 4);

  try {
    const batch = writeBatch(db);
    const roomRef = doc(db, 'voiceRooms', roomId);
    batch.set(roomRef, {
      id: roomId,
      title: trimmedTitle,
      logoUrl: '',
      category: trimmedCategory,
      coverUrl: '',
      backgroundId: 'default',
      seatCount: 16,
      seatPermission: 'all',
      chatPermission: 'all',
      modPermissions: DEFAULT_ROOM_MOD_PERMISSIONS,
      announcement: trimmedAnnouncement,
      ownerId: params.owner.id,
      ownerName: cleanStr(params.owner.displayName, 40, 'عضو'),
      isActive: true,
      isFeatured: Boolean(params.isFeatured),
      isPrivate: hasPassword,
      lockedSeats: [],
      memberCount: 0,
      roomXp: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (hasPassword && params.password) {
      const salt = makeSalt();
      const passwordHash = await sha256Hex(`${salt}:${params.password.trim()}`);
      batch.set(doc(db, 'voiceRooms', roomId, 'secrets', 'config'), {
        roomId,
        ownerId: params.owner.id,
        salt,
        passwordHash,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `voiceRooms/${roomId}`);
  }
}

export async function recordRoomAuditLog(params: {
  roomId: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'voiceRooms', params.roomId, 'auditLogs', makeDocId('log')), {
      actorId: params.actorId,
      actorName: cleanStr(params.actorName, 40, 'مشرف'),
      action: cleanStr(params.action, 60, 'إجراء'),
      details: cleanStr(params.details, 200, ''),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

export async function updateRoomSettings(params: {
  roomId: string;
  title: string;
  category: string;
  announcement: string;
  isFeatured: boolean;
  coverUrl?: string;
  logoUrl?: string;
  backgroundId?: string;
  seatCount?: 4 | 8 | 12 | 16;
  seatPermission?: RoomSeatPermission;
  chatPermission?: RoomChatPermission;
  modPermissions?: RoomModPermissions;
  hostSeatReserved?: boolean;
  vipSeatIndex?: number;
  vipSeatMinLevel?: number;
  actorName?: string;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      title: cleanStr(params.title, 60, 'غرفة'),
      category: cleanStr(params.category, 40, 'عام'),
      announcement: cleanStr(params.announcement, 300, ''),
      isFeatured: params.isFeatured,
      updatedAt: serverTimestamp(),
    };
    if (params.logoUrl !== undefined) {
      payload.logoUrl = cleanStr(params.logoUrl, 80000, '');
    }
    if (params.coverUrl !== undefined) {
      payload.coverUrl = cleanStr(params.coverUrl, 80000, '');
    }
    if (params.backgroundId !== undefined) {
      payload.backgroundId = cleanStr(params.backgroundId, 40, 'default');
    }
    if (params.seatCount !== undefined && [4, 8, 12, 16].includes(params.seatCount)) {
      payload.seatCount = params.seatCount;
    }
    if (params.seatPermission !== undefined) {
      payload.seatPermission = params.seatPermission === 'members' ? 'members' : 'all';
    }
    if (params.chatPermission !== undefined) {
      payload.chatPermission = ['all', 'members', 'moderators'].includes(params.chatPermission)
        ? params.chatPermission
        : 'all';
    }
    if (params.modPermissions !== undefined) {
      payload.modPermissions = {
        canLockSeats: Boolean(params.modPermissions.canLockSeats),
        canMuteMembers: Boolean(params.modPermissions.canMuteMembers),
        canKickBan: Boolean(params.modPermissions.canKickBan),
        canManageMedia: Boolean(params.modPermissions.canManageMedia),
        canClearChat: Boolean(params.modPermissions.canClearChat),
      };
    }
    if (params.hostSeatReserved !== undefined) {
      payload.hostSeatReserved = Boolean(params.hostSeatReserved);
    }
    if (params.vipSeatIndex !== undefined) {
      const idx = Math.round(Number(params.vipSeatIndex));
      payload.vipSeatIndex = Number.isFinite(idx) && idx >= 0 && idx <= 15 ? idx : -1;
    }
    if (params.vipSeatMinLevel !== undefined) {
      const lvl = Math.round(Number(params.vipSeatMinLevel));
      payload.vipSeatMinLevel = Number.isFinite(lvl) ? Math.max(1, Math.min(23, lvl)) : 1;
    }
    await updateDoc(doc(db, 'voiceRooms', params.roomId), payload);
    const uid = auth.currentUser?.uid;
    if (uid) {
      void recordRoomAuditLog({
        roomId: params.roomId,
        actorId: uid,
        actorName: params.actorName || 'المالك',
        action: 'تحديث إعدادات الغرفة',
        details: cleanStr(params.title, 60, 'غرفة'),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${params.roomId}`);
  }
}

export async function updateRoomAppearance(params: {
  roomId: string;
  title: string;
  logoUrl: string;
  coverUrl: string;
  actorName?: string;
}): Promise<void> {
  try {
    const cleanTitle = cleanStr(params.title, 60, 'غرفة صوتية');
    await updateDoc(doc(db, 'voiceRooms', params.roomId), {
      title: cleanTitle,
      logoUrl: cleanStr(params.logoUrl, 80000, ''),
      coverUrl: cleanStr(params.coverUrl, 80000, ''),
      updatedAt: serverTimestamp(),
    });
    const uid = auth.currentUser?.uid;
    if (uid) {
      void recordRoomAuditLog({
        roomId: params.roomId,
        actorId: uid,
        actorName: params.actorName || 'المالك',
        action: 'تعديل مظهر الغرفة',
        details: cleanTitle,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${params.roomId}`);
  }
}

export async function setRoomPassword(roomId: string, ownerId: string, password: string | null): Promise<void> {
  const roomRef = doc(db, 'voiceRooms', roomId);
  const secretRef = doc(db, 'voiceRooms', roomId, 'secrets', 'config');
  try {
    if (!password || password.trim() === '') {
      const batch = writeBatch(db);
      batch.delete(secretRef);
      batch.update(roomRef, { isPrivate: false, updatedAt: serverTimestamp() });
      await batch.commit();
      return;
    }

    const cleanPw = password.trim();
    if (cleanPw.length < 4 || cleanPw.length > 12) {
      throw new Error('كلمة السر يجب أن تكون بين 4 و 12 حرفاً أو رقماً.');
    }

    const salt = makeSalt();
    const passwordHash = await sha256Hex(`${salt}:${cleanPw}`);
    const batch = writeBatch(db);
    batch.set(secretRef, {
      roomId,
      ownerId,
      salt,
      passwordHash,
      updatedAt: serverTimestamp(),
    });
    batch.update(roomRef, { isPrivate: true, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.includes('كلمة السر')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/secrets/config`);
  }
}

export type JoinRoomStatus = 'ok' | 'password_required' | 'wrong_password' | 'too_many_attempts' | 'banned';

export async function joinRoom(params: {
  roomId: string;
  profile: UserProfile;
  password?: string;
  isPrivate: boolean;
  ownerId: string;
}): Promise<JoinRoomStatus> {
  const { roomId, profile, password, isPrivate, ownerId } = params;
  const uid = profile.id;
  const memberRef = doc(db, 'voiceRooms', roomId, 'members', uid);
  const banRef = doc(db, 'voiceRooms', roomId, 'bans', uid);
  const roomRef = doc(db, 'voiceRooms', roomId);
  const secretRef = doc(db, 'voiceRooms', roomId, 'secrets', 'config');
  const attemptRef = doc(db, 'voiceRooms', roomId, 'passwordAttempts', uid);

  try {
    const [banSnap, roomSnap, existingMember] = await Promise.all([
      getDoc(banRef),
      getDoc(roomRef),
      getDoc(memberRef),
    ]);
    if (banSnap.exists()) return 'banned';
    if (!roomSnap.exists()) {
      throw new Error('الغرفة غير موجودة أو تم إغلاقها.');
    }

    const roomData = roomSnap.data() as Partial<VoiceRoom>;
    const actualOwnerId = roomData.ownerId || ownerId;
    const actualIsPrivate = roomData.isPrivate !== undefined ? Boolean(roomData.isPrivate) : isPrivate;
    const isOwner = actualOwnerId === uid;

    if (roomData.isActive === false && !isOwner) {
      throw new Error('هذه الغرفة مغلقة حالياً.');
    }

    const vipLevel = vipLevelFor(profile.vipPoints);
    const syncedDisplayName = cleanStr(profile.displayName, 40, 'عضو');
    const syncedAvatarUrl = cleanStr(profile.avatarUrl, 350000, '');
    const syncedFrameId = cleanStr(profile.activeFrameId, 64, '');

    if (existingMember.exists()) {
      const prev = existingMember.data();
      const lockedSeats = Array.isArray(roomData.lockedSeats) ? roomData.lockedSeats : [];
      const maxSeatCount = typeof roomData.seatCount === 'number' ? roomData.seatCount : 16;
      const effectiveRole = (prev.role as RoomRole) || (isOwner ? 'host' : 'listener');
      const isModOrHost = isOwner || effectiveRole === 'host' || effectiveRole === 'moderator';
      const vipSeatIdx = typeof roomData.vipSeatIndex === 'number' ? roomData.vipSeatIndex : -1;
      const vipSeatMin = typeof roomData.vipSeatMinLevel === 'number' && roomData.vipSeatMinLevel >= 1
        ? roomData.vipSeatMinLevel
        : 1;
      const hasInvalidSeat =
        typeof prev.seatNumber === 'number' &&
        (prev.seatNumber < 0 ||
          prev.seatNumber >= maxSeatCount ||
          lockedSeats.includes(prev.seatNumber) ||
          (Boolean(roomData.hostSeatReserved) && prev.seatNumber === 0 && !isModOrHost) ||
          (vipSeatIdx === prev.seatNumber && !isModOrHost && vipLevel < vipSeatMin));
      const hasInvalidMuteState = prev.seatNumber == null && (prev.isMuted === false || prev.isSpeaking === true);

      const needsProfileSync =
        prev.displayName !== syncedDisplayName ||
        prev.avatarUrl !== syncedAvatarUrl ||
        prev.vipLevel !== vipLevel ||
        prev.activeFrameId !== syncedFrameId;

      if (needsProfileSync || hasInvalidSeat || hasInvalidMuteState) {
        const updatePayload: Record<string, unknown> = {
          displayName: syncedDisplayName,
          avatarUrl: syncedAvatarUrl,
          vipLevel,
          activeFrameId: syncedFrameId,
          updatedAt: serverTimestamp(),
        };
        if (hasInvalidSeat || hasInvalidMuteState) {
          updatePayload.seatNumber = null;
          updatePayload.isMuted = true;
          updatePayload.isSpeaking = false;
          if (prev.role === 'speaker') {
            updatePayload.role = 'listener';
          }
        }
        try {
          await updateDoc(memberRef, updatePayload);
        } catch {
          // Existing member doc is already present; do not block room re-entry on non-critical metadata sync
        }
      }
      return 'ok';
    }

    if (actualIsPrivate && !isOwner) {
      const secretSnap = await getDoc(secretRef);
      if (secretSnap.exists()) {
        const attemptSnap = await getDoc(attemptRef);
        const nowMs = Date.now();
        if (attemptSnap.exists()) {
          const data = attemptSnap.data();
          if ((data.attempts as number) >= 5 && (data.lockedUntilMs as number) > nowMs) {
            return 'too_many_attempts';
          }
        }

        if (!password || !password.trim()) {
          return 'password_required';
        }

        const { salt, passwordHash } = secretSnap.data() as { salt: string; passwordHash: string };
        const candidateHash = await sha256Hex(`${salt}:${password.trim()}`);
        if (candidateHash !== passwordHash) {
          const prevAttempts = attemptSnap.exists() && (attemptSnap.data().lockedUntilMs as number) <= nowMs
            ? 0
            : ((attemptSnap.data()?.attempts as number) || 0);
          const nextAttempts = prevAttempts + 1;
          await setDoc(attemptRef, {
            userId: uid,
            attempts: nextAttempts,
            lockedUntilMs: nextAttempts >= 5 ? nowMs + 10 * 60 * 1000 : 0,
            updatedAt: serverTimestamp(),
          });
          return nextAttempts >= 5 ? 'too_many_attempts' : 'wrong_password';
        }

        if (attemptSnap.exists()) {
          try {
            await deleteDoc(attemptRef);
          } catch {
            // Non-blocking cleanup
          }
        }
      }
    }

    const memberPayload: Record<string, unknown> = {
      userId: uid,
      displayName: syncedDisplayName,
      avatarUrl: syncedAvatarUrl,
      vipLevel,
      activeFrameId: syncedFrameId,
      role: isOwner ? ('host' as const) : ('listener' as const),
      seatNumber: null,
      isMuted: true,
      mutedByModerator: false,
      handRaised: false,
      isSpeaking: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await runTransaction(db, async (tx) => {
      const [rTxSnap, mTxSnap] = await Promise.all([tx.get(roomRef), tx.get(memberRef)]);
      if (!rTxSnap.exists()) {
        throw new Error('الغرفة غير موجودة أو تم إغلاقها.');
      }
      if (mTxSnap.exists()) return;
      const curCount = (rTxSnap.data().memberCount as number) || 0;
      tx.set(memberRef, memberPayload);
      tx.update(roomRef, {
        memberCount: curCount + 1,
        updatedAt: serverTimestamp(),
      });
    });

    if (profile.activeEntryEffectId) {
      try {
        await setDoc(doc(db, 'voiceRooms', roomId, 'messages', makeDocId('msg')), {
          senderId: uid,
          senderName: syncedDisplayName,
          senderVipLevel: vipLevel,
          text: `انضم ${syncedDisplayName} إلى الغرفة بتأثير الدخول الملكي ✨`,
          type: 'system',
          giftName: '',
          giftCoins: 0,
          recipientName: '',
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking entry effect broadcast
      }
    }

    return 'ok';
  } catch (error) {
    if (error instanceof Error && (error.message.includes('الغرفة') || error.message.includes('مغلقة'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/members/${uid}`);
  }
}

export async function leaveRoom(roomId: string, uid: string): Promise<void> {
  const memberRef = doc(db, 'voiceRooms', roomId, 'members', uid);
  const roomRef = doc(db, 'voiceRooms', roomId);
  try {
    await runTransaction(db, async (tx) => {
      const mSnap = await tx.get(memberRef);
      if (!mSnap.exists()) return;
      const rSnap = await tx.get(roomRef);
      tx.delete(memberRef);
      if (rSnap.exists()) {
        const current = (rSnap.data().memberCount as number) || 0;
        tx.update(roomRef, {
          memberCount: Math.max(0, current - 1),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voiceRooms/${roomId}/members/${uid}`);
  }
}

export async function joinRoomSeat(params: {
  roomId: string;
  uid: string;
  seatNumber: number;
  currentRole: RoomRole;
  mutedByModerator: boolean;
  displayName?: string;
}): Promise<void> {
  const { roomId, uid, seatNumber, currentRole, mutedByModerator, displayName } = params;
  const memberRef = doc(db, 'voiceRooms', roomId, 'members', uid);
  const roomRef = doc(db, 'voiceRooms', roomId);
  const liveStateRef = doc(db, 'voiceRooms', roomId, 'liveState', 'current');
  try {
    const [rSnap, occSnap, lsSnap] = await Promise.all([
      getDoc(roomRef),
      getDocs(
        query(
          collection(db, 'voiceRooms', roomId, 'members'),
          where('seatNumber', '==', seatNumber),
          limit(2)
        )
      ),
      getDoc(liveStateRef).catch(() => null),
    ]);

    if (rSnap.exists()) {
      const rData = rSnap.data();
      const maxSeats = (rData.seatCount as number) || 16;
      if (seatNumber >= maxSeats) {
        throw new Error('هذا المقعد غير متاح في إعدادات الغرفة الحالية.');
      }
      const locked = (rData.lockedSeats as number[]) || [];
      if (locked.includes(seatNumber)) {
        throw new Error('هذا المقعد مقفل من إدارة الغرفة.');
      }
    }

    const takenByOther = occSnap.docs.some((d) => d.id !== uid);
    if (takenByOther) {
      throw new Error('المقعد مشغول حالياً بعضو آخر.');
    }

    const mutedSeats = lsSnap && lsSnap.exists() ? ((lsSnap.data().mutedSeats as number[]) || []) : [];
    const seatIsMuted = mutedSeats.includes(seatNumber);

    await runTransaction(db, async (tx) => {
      const [rTxSnap, mTxSnap] = await Promise.all([tx.get(roomRef), tx.get(memberRef)]);
      if (!rTxSnap.exists()) {
        throw new Error('الغرفة غير موجودة أو تم إغلاقها.');
      }
      if (!mTxSnap.exists()) {
        throw new Error('يرجى إعادة الدخول إلى الغرفة أولاً.');
      }
      const rData = rTxSnap.data();
      const maxSeats = (rData.seatCount as number) || 16;
      if (seatNumber < 0 || seatNumber >= maxSeats) {
        throw new Error('هذا المقعد غير متاح في إعدادات الغرفة الحالية.');
      }
      const locked = Array.isArray(rData.lockedSeats) ? (rData.lockedSeats as number[]) : [];
      if (locked.includes(seatNumber)) {
        throw new Error('هذا المقعد مقفل من إدارة الغرفة.');
      }
      const mData = mTxSnap.data();
      const memberRole = (mData.role as RoomRole) || currentRole;
      const isModOrOwner =
        rData.ownerId === uid || memberRole === 'host' || memberRole === 'moderator';
      if (Boolean(rData.hostSeatReserved) && seatNumber === 0 && !isModOrOwner) {
        throw new Error('المقعد 1 محجوز للمضيف والمشرفين.');
      }
      const vipSeatIdx = typeof rData.vipSeatIndex === 'number' ? rData.vipSeatIndex : -1;
      const vipMin = typeof rData.vipSeatMinLevel === 'number' ? rData.vipSeatMinLevel : 1;
      const memberVip = typeof mData.vipLevel === 'number' ? mData.vipLevel : 0;
      if (vipSeatIdx === seatNumber && !isModOrOwner && memberVip < vipMin) {
        throw new Error(`هذا المقعد مخصص لمستوى VIP ${vipMin} فأعلى.`);
      }
      const serverRole = (mData.role as RoomRole) || currentRole;
      const serverMutedByMod =
        typeof mData.mutedByModerator === 'boolean' ? mData.mutedByModerator : mutedByModerator;
      const nextRole: RoomRole =
        serverRole === 'host' || serverRole === 'moderator' ? serverRole : 'speaker';

      tx.update(memberRef, {
        seatNumber,
        role: nextRole,
        isMuted: serverMutedByMod || seatIsMuted,
        handRaised: false,
        isSpeaking: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('مقفل') ||
        error.message.includes('مشغول') ||
        error.message.includes('غير متاح') ||
        error.message.includes('الغرفة'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}/members/${uid}`);
  }
}

export async function leaveRoomSeat(roomId: string, uid: string, currentRole: RoomRole): Promise<void> {
  const memberRef = doc(db, 'voiceRooms', roomId, 'members', uid);
  try {
    await runTransaction(db, async (tx) => {
      const mSnap = await tx.get(memberRef);
      if (!mSnap.exists()) return;
      const serverRole = (mSnap.data().role as RoomRole) || currentRole;
      tx.update(memberRef, {
        seatNumber: null,
        role: serverRole === 'speaker' ? 'listener' : serverRole,
        isMuted: true,
        handRaised: false,
        isSpeaking: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}/members/${uid}`);
  }
}

export async function setSelfMute(roomId: string, uid: string, muted: boolean): Promise<void> {
  const memberRef = doc(db, 'voiceRooms', roomId, 'members', uid);
  try {
    await runTransaction(db, async (tx) => {
      const mSnap = await tx.get(memberRef);
      if (!mSnap.exists()) return;
      const mData = mSnap.data();
      if (!muted) {
        if (mData.seatNumber === null || mData.seatNumber === undefined) {
          throw new Error('اجلس على أحد المقاعد أولاً لاستخدام المايك.');
        }
        if (mData.mutedByModerator === true) {
          throw new Error('تم كتمك من قِبل المشرف ولا يمكنك فتح المايك بنفسك.');
        }
      }
      tx.update(memberRef, {
        isMuted: muted,
        isSpeaking: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('المقاعد') || error.message.includes('كتمك'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}/members/${uid}`);
  }
}

export async function setSpeakingState(roomId: string, uid: string, speaking: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'voiceRooms', roomId, 'members', uid), {
      isSpeaking: speaking,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal mic level indicator update
  }
}

export async function setHandRaised(roomId: string, uid: string, raised: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'voiceRooms', roomId, 'members', uid), {
      handRaised: raised,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}/members/${uid}`);
  }
}

export async function toggleSeatLock(
  roomId: string,
  seatNumber: number,
  currentLocked: number[],
  actorName?: string
): Promise<void> {
  const exists = currentLocked.includes(seatNumber);
  const nextLocked = exists
    ? currentLocked.filter((s) => s !== seatNumber)
    : [...currentLocked, seatNumber].slice(0, 16);
  try {
    await updateDoc(doc(db, 'voiceRooms', roomId), {
      lockedSeats: nextLocked,
      updatedAt: serverTimestamp(),
    });
    const uid = auth.currentUser?.uid;
    if (uid) {
      void recordRoomAuditLog({
        roomId,
        actorId: uid,
        actorName: actorName || 'مشرف',
        action: exists ? 'فتح مقعد' : 'قفل مقعد',
        details: `المقعد رقم ${seatNumber + 1}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}`);
  }
}

export async function setRoomLockedSeats(
  roomId: string,
  lockedSeats: number[],
  actorName?: string
): Promise<void> {
  const normalized = Array.from(
    new Set(lockedSeats.filter((n) => Number.isInteger(n) && n >= 0 && n < 16))
  ).slice(0, 16);
  try {
    await updateDoc(doc(db, 'voiceRooms', roomId), {
      lockedSeats: normalized,
      updatedAt: serverTimestamp(),
    });
    const uid = auth.currentUser?.uid;
    if (uid) {
      void recordRoomAuditLog({
        roomId,
        actorId: uid,
        actorName: actorName || 'مشرف',
        action: normalized.length > 0 ? 'قفل المقاعد الفارغة' : 'فتح جميع المقاعد',
        details: normalized.length > 0 ? `عدد المقاعد المقفلة: ${normalized.length}` : 'المقاعد مفتوحة',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}`);
  }
}

export interface ResolvedRoomSeats {
  seatMap: Map<number, RoomMember>;
  duplicateMembers: RoomMember[];
  outOfRangeMembers: RoomMember[];
}

function seatPriorityRank(member: RoomMember, ownerId: string): number {
  if (member.userId === ownerId || member.role === 'host') return 0;
  if (member.role === 'moderator') return 1;
  if (member.role === 'speaker') return 2;
  return 3;
}

export function resolveRoomSeats(
  members: RoomMember[],
  room: Pick<VoiceRoom, 'ownerId' | 'seatCount'>
): ResolvedRoomSeats {
  const maxSeatCount =
    typeof room.seatCount === 'number' && [4, 8, 12, 16].includes(room.seatCount)
      ? room.seatCount
      : 16;
  const seatMap = new Map<number, RoomMember>();
  const duplicateMembers: RoomMember[] = [];
  const outOfRangeMembers: RoomMember[] = [];

  const seatedCandidates = members.filter(
    (m) => typeof m.seatNumber === 'number' && Number.isInteger(m.seatNumber)
  );

  const orderedCandidates = [...seatedCandidates].sort((a, b) => {
    const rankDiff = seatPriorityRank(a, room.ownerId) - seatPriorityRank(b, room.ownerId);
    if (rankDiff !== 0) return rankDiff;
    const updA = tsMillis(a.updatedAt);
    const updB = tsMillis(b.updatedAt);
    if (updA > 0 && updB > 0 && updA !== updB) return updA - updB;
    const joinA = tsMillis(a.joinedAt);
    const joinB = tsMillis(b.joinedAt);
    if (joinA > 0 && joinB > 0 && joinA !== joinB) return joinA - joinB;
    return a.userId.localeCompare(b.userId);
  });

  for (const m of orderedCandidates) {
    const seatIdx = m.seatNumber as number;
    if (seatIdx < 0 || seatIdx >= maxSeatCount) {
      outOfRangeMembers.push(m);
      continue;
    }
    if (seatMap.has(seatIdx)) {
      duplicateMembers.push(m);
      continue;
    }
    seatMap.set(seatIdx, m);
  }

  return { seatMap, duplicateMembers, outOfRangeMembers };
}

export type ResyncActiveVoiceRoomResult =
  | { status: 'closed' }
  | {
      status: 'ok';
      room: VoiceRoom;
      members: RoomMember[];
      liveState: RoomLiveState | null;
      pkState: RoomPk | null;
      repairedCount: number;
    };

export async function resyncActiveVoiceRoomState(params: {
  roomId: string;
  uid: string;
  profile?: UserProfile;
  repairAuthorizedState?: boolean;
}): Promise<ResyncActiveVoiceRoomResult> {
  const { roomId, uid, profile, repairAuthorizedState = true } = params;
  const roomRef = doc(db, 'voiceRooms', roomId);
  const membersQuery = query(collection(db, 'voiceRooms', roomId, 'members'), limit(120));
  const liveStateRef = doc(db, 'voiceRooms', roomId, 'liveState', 'current');
  const pkRef = doc(db, 'voiceRooms', roomId, 'pk', 'current');

  try {
    let roomSnap;
    try {
      roomSnap = await getDoc(roomRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `voiceRooms/${roomId}`);
    }
    if (!roomSnap.exists()) {
      return { status: 'closed' };
    }

    let freshRoom: VoiceRoom = { ...(roomSnap.data() as Omit<VoiceRoom, 'id'>), id: roomSnap.id };

    let membersSnap;
    try {
      membersSnap = await getDocs(membersQuery);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `voiceRooms/${roomId}/members`);
    }

    let freshMembers: RoomMember[] = membersSnap.docs.map((d) => d.data() as RoomMember);

    const [lsSnap, pkSnap] = await Promise.all([
      getDoc(liveStateRef).catch(() => null),
      getDoc(pkRef).catch(() => null),
    ]);

    let freshLiveState: RoomLiveState | null =
      lsSnap && lsSnap.exists() ? (lsSnap.data() as RoomLiveState) : null;
    const freshPkState: RoomPk | null =
      pkSnap && pkSnap.exists() ? (pkSnap.data() as RoomPk) : null;

    if (!repairAuthorizedState) {
      return {
        status: 'ok',
        room: freshRoom,
        members: freshMembers,
        liveState: freshLiveState,
        pkState: freshPkState,
        repairedCount: 0,
      };
    }

    let repairedCount = 0;
    const activeSeatCount =
      typeof freshRoom.seatCount === 'number' && [4, 8, 12, 16].includes(freshRoom.seatCount)
        ? freshRoom.seatCount
        : 16;
    const myMember = freshMembers.find((m) => m.userId === uid) || null;
    const isOwner = freshRoom.ownerId === uid;
    const isModerator = isOwner || myMember?.role === 'host' || myMember?.role === 'moderator';
    const { seatMap, duplicateMembers, outOfRangeMembers } = resolveRoomSeats(
      freshMembers,
      freshRoom
    );

    if (isOwner) {
      const roomPatch: Record<string, unknown> = {};
      if (freshMembers.length < 120 && (freshRoom.memberCount || 0) !== freshMembers.length) {
        roomPatch.memberCount = freshMembers.length;
      }
      const rawLocked = Array.isArray(freshRoom.lockedSeats) ? freshRoom.lockedSeats : [];
      const sanitizedLocked = Array.from(
        new Set(rawLocked.filter((n) => Number.isInteger(n) && n >= 0 && n < activeSeatCount))
      );
      if (
        sanitizedLocked.length !== rawLocked.length ||
        sanitizedLocked.some((n, idx) => n !== rawLocked[idx])
      ) {
        roomPatch.lockedSeats = sanitizedLocked;
      }
      if (Object.keys(roomPatch).length > 0) {
        try {
          await updateDoc(roomRef, { ...roomPatch, updatedAt: serverTimestamp() });
          freshRoom = { ...freshRoom, ...(roomPatch as Partial<VoiceRoom>) };
          repairedCount += 1;
        } catch {
          // Non-blocking room metadata reconciliation
        }
      }
    }

    const mutedSeats = Array.isArray(freshLiveState?.mutedSeats) ? freshLiveState.mutedSeats : [];
    const sanitizedMutedSeats = Array.from(
      new Set(mutedSeats.filter((n) => Number.isInteger(n) && n >= 0 && n < activeSeatCount))
    );
    if (
      isModerator &&
      freshLiveState &&
      (sanitizedMutedSeats.length !== mutedSeats.length ||
        sanitizedMutedSeats.some((n, idx) => n !== mutedSeats[idx]))
    ) {
      try {
        await syncRoomLiveState(roomId, uid, { mutedSeats: sanitizedMutedSeats });
        freshLiveState = { ...freshLiveState, mutedSeats: sanitizedMutedSeats };
        repairedCount += 1;
      } catch {
        // Non-blocking mutedSeats cleanup
      }
    }

    const conflictingTargets = [...duplicateMembers, ...outOfRangeMembers];
    if (isModerator && conflictingTargets.length > 0) {
      for (const target of conflictingTargets) {
        if (target.userId === uid) continue;
        if (target.userId === freshRoom.ownerId || target.role === 'host') continue;
        if (!isOwner && target.role === 'moderator') continue;
        try {
          const nextRole: RoomRole = target.role === 'speaker' ? 'listener' : target.role;
          await updateDoc(doc(db, 'voiceRooms', roomId, 'members', target.userId), {
            seatNumber: null,
            role: nextRole,
            isMuted: true,
            handRaised: false,
            isSpeaking: false,
            updatedAt: serverTimestamp(),
          });
          freshMembers = freshMembers.map((m) =>
            m.userId === target.userId
              ? { ...m, seatNumber: null, role: nextRole, isMuted: true, isSpeaking: false, handRaised: false }
              : m
          );
          repairedCount += 1;
        } catch {
          // Ignore individual member cleanup failures (e.g. concurrent leave)
        }
      }
    }

    if (myMember) {
      const mySeat = myMember.seatNumber;
      const seatedOutOfBounds =
        typeof mySeat === 'number' && (mySeat < 0 || mySeat >= activeSeatCount);
      const lostSeatConflict =
        typeof mySeat === 'number' &&
        !seatedOutOfBounds &&
        seatMap.get(mySeat)?.userId !== uid;
      const unseatedWithStaleMicOrRole =
        mySeat === null &&
        (!myMember.isMuted || myMember.isSpeaking || myMember.role === 'speaker');
      const shouldBeMutedOnSeat =
        typeof mySeat === 'number' &&
        !seatedOutOfBounds &&
        !lostSeatConflict &&
        (myMember.mutedByModerator || sanitizedMutedSeats.includes(mySeat)) &&
        !myMember.isMuted;

      const selfPatch: Record<string, unknown> = {};
      if (profile) {
        const vipLevel = vipLevelFor(profile.vipPoints);
        const syncedName = cleanStr(profile.displayName, 40, 'عضو');
        const syncedAvatar = cleanStr(profile.avatarUrl, 350000, '');
        const syncedFrame = cleanStr(profile.activeFrameId, 64, '');
        if (myMember.displayName !== syncedName) selfPatch.displayName = syncedName;
        if (myMember.avatarUrl !== syncedAvatar) selfPatch.avatarUrl = syncedAvatar;
        if (myMember.vipLevel !== vipLevel) selfPatch.vipLevel = vipLevel;
        if (myMember.activeFrameId !== syncedFrame) selfPatch.activeFrameId = syncedFrame;
      }

      if (seatedOutOfBounds || lostSeatConflict || unseatedWithStaleMicOrRole) {
        const nextRole: RoomRole = myMember.role === 'speaker' ? 'listener' : myMember.role;
        selfPatch.seatNumber = null;
        selfPatch.role = nextRole;
        selfPatch.isMuted = true;
        selfPatch.handRaised = false;
        selfPatch.isSpeaking = false;
      } else if (shouldBeMutedOnSeat) {
        selfPatch.isMuted = true;
        selfPatch.isSpeaking = false;
      }

      if (Object.keys(selfPatch).length > 0) {
        try {
          await updateDoc(doc(db, 'voiceRooms', roomId, 'members', uid), {
            ...selfPatch,
            updatedAt: serverTimestamp(),
          });
          freshMembers = freshMembers.map((m) =>
            m.userId === uid ? ({ ...m, ...(selfPatch as Partial<RoomMember>) } as RoomMember) : m
          );
          repairedCount += 1;
        } catch {
          // Non-blocking self member sync
        }
      }
    }

    return {
      status: 'ok',
      room: freshRoom,
      members: freshMembers,
      liveState: freshLiveState,
      pkState: freshPkState,
      repairedCount,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `voiceRooms/${roomId}`);
  }
}

export async function moderateMember(params: {
  roomId: string;
  targetUserId: string;
  targetCurrentRole: RoomRole;
  targetSeatNumber: number | null;
  action: 'mute' | 'unmute' | 'remove_from_seat' | 'kick' | 'ban' | 'make_moderator' | 'remove_moderator';
  actorName?: string;
  targetDisplayName?: string;
}): Promise<void> {
  const { roomId, targetUserId, targetCurrentRole, targetSeatNumber, action, actorName, targetDisplayName } = params;
  const memberRef = doc(db, 'voiceRooms', roomId, 'members', targetUserId);
  const roomRef = doc(db, 'voiceRooms', roomId);
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  try {
    if (action === 'mute') {
      await updateDoc(memberRef, {
        isMuted: true,
        mutedByModerator: true,
        isSpeaking: false,
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'unmute') {
      await updateDoc(memberRef, {
        mutedByModerator: false,
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'remove_from_seat') {
      await updateDoc(memberRef, {
        seatNumber: null,
        isMuted: true,
        handRaised: false,
        isSpeaking: false,
        role: targetCurrentRole === 'speaker' ? 'listener' : targetCurrentRole,
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'make_moderator') {
      await updateDoc(memberRef, {
        role: 'moderator',
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'remove_moderator') {
      await updateDoc(memberRef, {
        role: targetSeatNumber === null ? 'listener' : 'speaker',
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'kick') {
      await runTransaction(db, async (tx) => {
        const rSnap = await tx.get(roomRef);
        tx.delete(memberRef);
        if (rSnap.exists()) {
          const cur = (rSnap.data().memberCount as number) || 0;
          tx.update(roomRef, { memberCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
        }
      });
    } else if (action === 'ban') {
      const banRef = doc(db, 'voiceRooms', roomId, 'bans', targetUserId);
      await runTransaction(db, async (tx) => {
        const rSnap = await tx.get(roomRef);
        tx.delete(memberRef);
        tx.set(banRef, {
          userId: targetUserId,
          bannedBy: uid,
          reason: targetDisplayName ? `حظر: ${cleanStr(targetDisplayName, 40, '')}` : 'حظر من إدارة الغرفة',
          createdAt: serverTimestamp(),
        });
        if (rSnap.exists()) {
          const cur = (rSnap.data().memberCount as number) || 0;
          tx.update(roomRef, { memberCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
        }
      });
    }

    if (action === 'kick' || action === 'ban' || action === 'mute' || action === 'unmute' || action === 'remove_from_seat') {
      void (async () => {
        try {
          const idToken = await auth.currentUser?.getIdToken(false);
          if (!idToken) return;
          await fetch('/api/livekit/moderate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ roomId, targetUserId, action }),
          });
        } catch {
          // Non-blocking fallback; Firestore state already updated
        }
      })();
    }

    const actionLabels: Record<typeof action, string> = {
      mute: 'كتم عضو',
      unmute: 'فك كتم عضو',
      remove_from_seat: 'إنزال من المقعد',
      kick: 'طرد عضو',
      ban: 'حظر من الغرفة',
      make_moderator: 'تعيين مشرف',
      remove_moderator: 'إزالة الإشراف',
    };
    void recordRoomAuditLog({
      roomId,
      actorId: uid,
      actorName: actorName || 'مشرف',
      action: actionLabels[action],
      details: targetDisplayName || targetUserId.slice(0, 10),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/members/${targetUserId}`);
  }
}

export async function unbanFromRoom(
  roomId: string,
  targetUserId: string,
  actorName?: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'voiceRooms', roomId, 'bans', targetUserId));
    const uid = auth.currentUser?.uid;
    if (uid) {
      void recordRoomAuditLog({
        roomId,
        actorId: uid,
        actorName: actorName || 'مشرف',
        action: 'رفع حظر',
        details: targetUserId.slice(0, 12),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voiceRooms/${roomId}/bans/${targetUserId}`);
  }
}

export async function sendRoomMessage(params: {
  roomId: string;
  profile: UserProfile;
  text: string;
  type?: 'chat' | 'system';
  giftName?: string;
  giftCoins?: number;
  recipientName?: string;
}): Promise<void> {
  const cleanText = cleanStr(params.text, 500, '');
  if (!cleanText) return;
  try {
    await setDoc(doc(db, 'voiceRooms', params.roomId, 'messages', makeDocId('rmsg')), {
      senderId: params.profile.id,
      senderName: cleanStr(params.profile.displayName, 40, 'عضو'),
      senderVipLevel: vipLevelFor(params.profile.vipPoints),
      text: cleanText,
      type: params.type === 'system' ? 'system' : 'chat',
      giftName: cleanStr(params.giftName, 60, ''),
      giftCoins: Math.max(0, Math.min(10000000, Math.floor(params.giftCoins || 0))),
      recipientName: cleanStr(params.recipientName, 40, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `voiceRooms/${params.roomId}/messages`);
  }
}

export async function deleteRoomMessage(roomId: string, messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'voiceRooms', roomId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voiceRooms/${roomId}/messages/${messageId}`);
  }
}

export async function clearRoomMessages(roomId: string, actorName?: string): Promise<number> {
  try {
    const snap = await getDocs(query(collection(db, 'voiceRooms', roomId, 'messages'), limit(200)));
    if (snap.empty) return 0;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    const uid = auth.currentUser?.uid;
    if (uid) {
      void recordRoomAuditLog({
        roomId,
        actorId: uid,
        actorName: actorName || 'مشرف',
        action: 'مسح المحادثة',
        details: `تم حذف ${snap.size} رسالة للجميع`,
      });
    }
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voiceRooms/${roomId}/messages`);
  }
}

export async function sendGift(params: {
  sender: UserProfile;
  recipientId: string;
  recipientName: string;
  roomId?: string;
  gift: GiftDefinition;
  quantity?: number;
  giftMessage?: string;
  giftTheme?: GiftMessageThemeId;
  giftEffect?: GiftMotionEffectId;
}): Promise<{ totalCoins: number; totalVipBonus: number; quantity: number; giftLabel: string }> {
  const { sender, recipientId, recipientName, roomId = '', gift } = params;
  const qty = Math.max(1, Math.min(99, Math.floor(params.quantity || 1)));
  const totalCoins = Math.floor(gift.coins * qty);
  const totalVipBonus = Math.floor(gift.vipBonus * qty);
  if (totalCoins > 10000000) {
    throw new Error('تجاوزت قيمة الهدية الحد الأقصى المسموح به للعملية الواحدة.');
  }
  const giftLabel = qty > 1 ? `${gift.name} x${qty}` : gift.name;
  const customGiftMsg = cleanStr(params.giftMessage || '', 120, '');
  const resolvedTheme = resolveGiftTheme(params.giftTheme).id;
  const resolvedEffect = resolveGiftMotionEffect(params.giftEffect).id;

  const giftId = makeDocId('gift');
  const rewardCoins = Math.max(1, Math.floor((totalCoins * 70) / 100));
  const isSelf = sender.id === recipientId;

  const walletRef = doc(db, 'wallets', sender.id);
  const recipientWalletRef = doc(db, 'wallets', recipientId);
  const profileRef = doc(db, 'profiles', sender.id);
  const giftRef = doc(db, 'gifts', giftId);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  const recipientTxRef = doc(db, 'transactions', `gcredit_${giftId}`);
  const notifRef = doc(db, 'notifications', makeDocId('notif'));

  const roomRef = roomId ? doc(db, 'voiceRooms', roomId) : null;
  const supporterRef = !isSelf
    ? doc(db, 'profiles', recipientId, 'supporters', sender.id)
    : null;

  try {
    await runTransaction(db, async (tx) => {
      const [wSnap, pSnap, wRecipientSnap, rSnap, supSnap] = await Promise.all([
        tx.get(walletRef),
        tx.get(profileRef),
        !isSelf ? tx.get(recipientWalletRef) : Promise.resolve(null),
        roomRef ? tx.get(roomRef) : Promise.resolve(null),
        supporterRef ? tx.get(supporterRef) : Promise.resolve(null),
      ]);
      if (!wSnap.exists() || !pSnap.exists()) throw new Error('تعذر قراءة المحفظة.');

      const balance = (wSnap.data().balance as number) || 0;
      if (balance < totalCoins) {
        throw new Error('رصيدك غير كافٍ لإرسال هذه الهدية.');
      }

      const canCreditDirectly = isSelf || Boolean(wRecipientSnap && wRecipientSnap.exists());
      const currentVip = (pSnap.data().vipPoints as number) || 0;
      const nextVipPoints = Math.min(500000000, currentVip + totalVipBonus);

      if (isSelf) {
        tx.update(walletRef, {
          balance: Math.min(500000000, balance - totalCoins + rewardCoins),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(walletRef, {
          balance: balance - totalCoins,
          updatedAt: serverTimestamp(),
        });
        if (wRecipientSnap && wRecipientSnap.exists()) {
          const recipientBal = (wRecipientSnap.data().balance as number) || 0;
          tx.update(recipientWalletRef, {
            balance: Math.min(500000000, recipientBal + rewardCoins),
            lastGiftCreditId: giftId,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(profileRef, {
        vipPoints: nextVipPoints,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: sender.id,
        type: 'gift_sent',
        amount: -totalCoins,
        title: cleanStr(`إهداء ${giftLabel}`, 120, gift.name),
        details: `إلى ${cleanStr(recipientName, 40, 'عضو')}${qty > 1 ? ` · الكمية ${qty}` : ''}`,
        createdAt: serverTimestamp(),
      });
      tx.set(giftRef, {
        senderId: sender.id,
        senderName: cleanStr(sender.displayName, 40, 'عضو'),
        recipientId,
        recipientName: cleanStr(recipientName, 40, 'عضو'),
        roomId: cleanStr(roomId, 128, ''),
        giftId: gift.id,
        giftName: cleanStr(giftLabel, 60, gift.name),
        coinCost: totalCoins,
        claimed: canCreditDirectly,
        createdAt: serverTimestamp(),
      });
      if (canCreditDirectly) {
        tx.set(recipientTxRef, {
          userId: recipientId,
          type: 'gift_received',
          amount: rewardCoins,
          title: cleanStr(`استلام هدية ${giftLabel}`, 120, gift.name),
          details: `من ${cleanStr(sender.displayName, 40, 'عضو')}`,
          createdAt: serverTimestamp(),
        });
      }
      if (supporterRef) {
        const prevSupported = supSnap && supSnap.exists() ? (supSnap.data().totalCoins as number) || 0 : 0;
        tx.set(supporterRef, {
          senderId: sender.id,
          senderName: cleanStr(sender.displayName, 40, 'عضو'),
          totalCoins: Math.min(500000000, prevSupported + totalCoins),
          updatedAt: serverTimestamp(),
        });
      }
      const notifBase = canCreditDirectly
        ? `أرسل لك ${cleanStr(sender.displayName, 40, 'عضو')} ${giftLabel} وأُضيفت +${rewardCoins.toLocaleString('en-US')} عملة إلى محفظتك تلقائياً.`
        : `أرسل لك ${cleanStr(sender.displayName, 40, 'عضو')} ${giftLabel} بقيمة ${totalCoins.toLocaleString('en-US')} عملة.`;
      tx.set(notifRef, {
        userId: recipientId,
        title: cleanStr(`وصلتك هدية: ${giftLabel}`, 100, 'هدية جديدة'),
        body: customGiftMsg
          ? cleanStr(`${notifBase} "${customGiftMsg}"`, 300, notifBase)
          : notifBase,
        type: 'gift',
        isRead: false,
        createdAt: serverTimestamp(),
      });

      if (roomId) {
        const roomMsgRef = doc(db, 'voiceRooms', roomId, 'messages', makeDocId('rmsg'));
        tx.set(roomMsgRef, {
          senderId: sender.id,
          senderName: cleanStr(sender.displayName, 40, 'عضو'),
          senderVipLevel: vipLevelFor(nextVipPoints),
          text: `أرسل ${gift.emoji} ${giftLabel} إلى ${cleanStr(recipientName, 40, 'عضو')}`,
          type: 'gift',
          giftName: cleanStr(giftLabel, 60, gift.name),
          giftCoins: totalCoins,
          recipientName: cleanStr(recipientName, 40, 'عضو'),
          ...(customGiftMsg ? { giftMessage: customGiftMsg } : {}),
          giftTheme: resolvedTheme,
          giftEffect: resolvedEffect,
          createdAt: serverTimestamp(),
        });

        if (roomRef && rSnap && rSnap.exists()) {
          const curRoomXp = (rSnap.data().roomXp as number) || 0;
          const roomXpGain = Math.max(10, Math.min(100000, Math.floor(totalCoins / 5)));
          tx.update(roomRef, {
            roomXp: Math.min(500000000, curRoomXp + roomXpGain),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
    if (!isSelf) {
      const bonusXp = Math.max(25, Math.min(5000, Math.floor(totalCoins / 10)));
      void incrementActiveRelationXP(sender.id, recipientId, bonusXp);
    }
    return { totalCoins, totalVipBonus, quantity: qty, giftLabel };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('رصيدك') || error.message.includes('تجاوزت'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'gifts');
  }
}

export async function claimGiftToWallet(giftId: string, uid: string): Promise<number> {
  const giftRef = doc(db, 'gifts', giftId);
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  try {
    let credited = 0;
    await runTransaction(db, async (tx) => {
      const gSnap = await tx.get(giftRef);
      const wSnap = await tx.get(walletRef);
      if (!gSnap.exists() || !wSnap.exists()) return;
      const g = gSnap.data();
      if (g.claimed === true || g.recipientId !== uid) return;

      const reward = Math.max(1, Math.floor((((g.coinCost as number) || 0) * 70) / 100));
      credited = reward;
      tx.update(giftRef, { claimed: true });
      tx.update(walletRef, {
        balance: ((wSnap.data().balance as number) || 0) + reward,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'gift_received',
        amount: reward,
        title: `استلام هدية ${g.giftName as string}`,
        details: `من ${g.senderName as string}`,
        createdAt: serverTimestamp(),
      });
    });
    return credited;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `gifts/${giftId}`);
  }
}

export async function claimAllGiftsToWallet(giftIds: string[], uid: string): Promise<number> {
  const targetIds = Array.from(new Set(giftIds.filter(Boolean))).slice(0, 25);
  if (targetIds.length === 0) return 0;

  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  try {
    let totalCredited = 0;
    let claimedCount = 0;
    await runTransaction(db, async (tx) => {
      const [wSnap, ...giftSnaps] = await Promise.all([
        tx.get(walletRef),
        ...targetIds.map((id) => tx.get(doc(db, 'gifts', id))),
      ]);
      if (!wSnap.exists()) return;

      const validRefs: Array<{ ref: ReturnType<typeof doc>; reward: number }> = [];
      for (const gSnap of giftSnaps) {
        if (!gSnap.exists()) continue;
        const g = gSnap.data();
        if (g.claimed === true || g.recipientId !== uid) continue;
        const reward = Math.max(1, Math.floor((((g.coinCost as number) || 0) * 70) / 100));
        validRefs.push({ ref: gSnap.ref, reward });
        totalCredited += reward;
      }
      if (validRefs.length === 0 || totalCredited <= 0) return;

      claimedCount = validRefs.length;
      const curBal = (wSnap.data().balance as number) || 0;
      for (const item of validRefs) {
        tx.update(item.ref, { claimed: true });
      }
      tx.update(walletRef, {
        balance: Math.min(500000000, curBal + totalCredited),
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'gift_received',
        amount: Math.min(10000000, totalCredited),
        title: cleanStr(`استلام ${claimedCount} هدايا واردة`, 120),
        details: `تحويل مجمّع بقيمة ${totalCredited.toLocaleString('en-US')} عملة`,
        createdAt: serverTimestamp(),
      });
    });
    return totalCredited;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'gifts');
  }
}

function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`;
}

export async function buyCoinPack(_uid: string, pack: CoinPack): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول أولاً.');
  }
  const idToken = await user.getIdToken(false);
  const resp = await fetch('/api/wallet/topup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      productId: pack.productId,
      idempotencyKey: makeIdempotencyKey('topup'),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as { error?: string };
  if (!resp.ok) {
    throw new Error(
      data.error ||
        'الشحن قيد ربط بوابة الدفع الرسمية حالياً. لم يتم تنفيذ أي خصم أو شحن حقيقي للرصيد.'
    );
  }
}

export async function subscribePlan(_uid: string, plan: SubscriptionPlan): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول أولاً.');
  }
  const idToken = await user.getIdToken(false);
  const resp = await fetch('/api/wallet/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      tier: plan.tier,
      idempotencyKey: makeIdempotencyKey('sub'),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as { error?: string };
  if (!resp.ok) {
    throw new Error(
      data.error ||
        'الاشتراكات قيد ربط بوابة الدفع الرسمية حالياً. لم يتم تنفيذ أي خصم أو تفعيل حقيقي.'
    );
  }
}

export async function claimDailySubBonus(uid: string, dailyAmount: number): Promise<boolean> {
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  const today = new Date().toISOString().slice(0, 10);
  try {
    let claimed = false;
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) return;
      const w = wSnap.data() as WalletData;
      if (w.subscriptionTier === 'none' || w.subscriptionExpiresAtMs < Date.now()) return;
      if (w.lastDailyClaimDate === today) return;

      tx.update(walletRef, {
        balance: w.balance + dailyAmount,
        lastDailyClaimDate: today,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'daily_bonus',
        amount: dailyAmount,
        title: 'مكافأة الاشتراك اليومية',
        details: today,
        createdAt: serverTimestamp(),
      });
      claimed = true;
    });
    return claimed;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
  }
}

export async function buyStoreItem(uid: string, item: StoreItem): Promise<void> {
  const walletRef = doc(db, 'wallets', uid);
  const profileRef = doc(db, 'profiles', uid);
  const invRef = doc(db, 'userInventory', `${uid}_${item.id}`.replace(/[^a-zA-Z0-9_\-]/g, ''));
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const pSnap = await tx.get(profileRef);
      const iSnap = await tx.get(invRef);
      if (!wSnap.exists() || !pSnap.exists()) throw new Error('تعذر العثور على الحساب.');
      if (iSnap.exists()) throw new Error('تمتلك هذا العنصر بالفعل.');

      const curBal = (wSnap.data().balance as number) || 0;
      if (curBal < item.price) throw new Error('رصيدك لا يكفي لشراء هذا العنصر.');

      tx.update(walletRef, {
        balance: curBal - item.price,
        updatedAt: serverTimestamp(),
      });
      tx.set(invRef, {
        userId: uid,
        itemId: item.id,
        category: item.category,
        name: item.name,
        purchasedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'store_purchase',
        amount: -item.price,
        title: `شراء ${item.name}`,
        details: item.category === 'frame' ? 'إطار صورة رمزية' : 'تأثير دخول للغرف',
        createdAt: serverTimestamp(),
      });
      if (item.category === 'frame') {
        tx.update(profileRef, { activeFrameId: item.id, updatedAt: serverTimestamp() });
      } else {
        tx.update(profileRef, { activeEntryEffectId: item.id, updatedAt: serverTimestamp() });
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('رصيدك') || error.message.includes('تمتلك'))) throw error;
    handleFirestoreError(error, OperationType.WRITE, `userInventory`);
  }
}

export async function equipStoreItem(uid: string, category: 'frame' | 'entry', itemId: string): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'profiles', uid),
      category === 'frame'
        ? { activeFrameId: itemId, updatedAt: serverTimestamp() }
        : { activeEntryEffectId: itemId, updatedAt: serverTimestamp() }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function updateProfile(params: {
  uid: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl?: string;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      displayName: cleanStr(params.displayName, 40, 'عضو FFF'),
      bio: cleanStr(params.bio, 240, ''),
      avatarUrl: cleanStr(params.avatarUrl, 350000, ''),
      updatedAt: serverTimestamp(),
    };
    if (params.coverUrl !== undefined) {
      payload.coverUrl = cleanStr(params.coverUrl, 350000, '');
    }
    await updateDoc(doc(db, 'profiles', params.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${params.uid}`);
  }
}

export function followDocId(followerId: string, targetId: string): string {
  return `${followerId}__${targetId}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export async function followUser(follower: UserProfile, target: UserProfile): Promise<void> {
  if (!follower.id || !target.id || follower.id === target.id) return;
  const fid = followDocId(follower.id, target.id);
  const ref = doc(db, 'userFollows', fid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    const batch = writeBatch(db);
    batch.set(ref, {
      id: fid,
      followerId: follower.id,
      targetId: target.id,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: 'متابع جديد',
      body: `بدأ ${cleanStr(follower.displayName, 40, 'عضو')} بمتابعتك الآن.`,
      type: 'friend',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `userFollows/${fid}`);
  }
}

export async function unfollowUser(followerId: string, targetId: string): Promise<void> {
  if (!followerId || !targetId || followerId === targetId) return;
  const fid = followDocId(followerId, targetId);
  try {
    await deleteDoc(doc(db, 'userFollows', fid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `userFollows/${fid}`);
  }
}

export async function createMoment(profile: UserProfile, content: string, tag: string): Promise<void> {
  const cleanContent = cleanStr(content, 600, '');
  if (!cleanContent) return;
  try {
    await setDoc(doc(db, 'moments', makeDocId('mom')), {
      authorId: profile.id,
      authorName: cleanStr(profile.displayName, 40, 'عضو'),
      authorAvatar: cleanStr(profile.avatarUrl, 350000, ''),
      authorVipLevel: vipLevelFor(profile.vipPoints),
      authorFrameId: cleanStr(profile.activeFrameId, 64, ''),
      content: cleanContent,
      tag: cleanStr(tag, 40, 'لحظتي'),
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'moments');
  }
}

export async function updateMoment(
  momentId: string,
  content: string,
  tag: string
): Promise<void> {
  const cleanContent = cleanStr(content, 600, '');
  if (!momentId || !cleanContent) return;
  try {
    await updateDoc(doc(db, 'moments', momentId), {
      content: cleanContent,
      tag: cleanStr(tag, 40, 'لحظتي'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `moments/${momentId}`);
  }
}

async function commitDeletesInBatches(refs: Array<ReturnType<typeof doc>>): Promise<void> {
  const CHUNK = 400;
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = writeBatch(db);
    refs.slice(i, i + CHUNK).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

export async function deleteMoment(momentId: string): Promise<void> {
  if (!momentId) return;
  try {
    const [likesSnap, commentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'moments', momentId, 'likes'), limit(200))).catch(() => null),
      getDocs(query(collection(db, 'moments', momentId, 'comments'), limit(200))).catch(() => null),
    ]);
    const refs: Array<ReturnType<typeof doc>> = [];
    if (likesSnap) likesSnap.docs.forEach((d) => refs.push(d.ref));
    if (commentsSnap) commentsSnap.docs.forEach((d) => refs.push(d.ref));
    refs.push(doc(db, 'moments', momentId));
    await commitDeletesInBatches(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `moments/${momentId}`);
  }
}

export async function toggleMomentLike(momentId: string, uid: string): Promise<void> {
  const momentRef = doc(db, 'moments', momentId);
  const likeRef = doc(db, 'moments', momentId, 'likes', uid);
  try {
    await runTransaction(db, async (tx) => {
      const mSnap = await tx.get(momentRef);
      const lSnap = await tx.get(likeRef);
      if (!mSnap.exists()) return;
      const curLikes = (mSnap.data().likesCount as number) || 0;
      if (lSnap.exists()) {
        tx.delete(likeRef);
        tx.update(momentRef, { likesCount: Math.max(0, curLikes - 1), updatedAt: serverTimestamp() });
      } else {
        tx.set(likeRef, { userId: uid, createdAt: serverTimestamp() });
        tx.update(momentRef, { likesCount: curLikes + 1, updatedAt: serverTimestamp() });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `moments/${momentId}/likes/${uid}`);
  }
}

export async function addMomentComment(momentId: string, profile: UserProfile, text: string): Promise<void> {
  const cleanText = cleanStr(text, 300, '');
  if (!cleanText) return;
  const momentRef = doc(db, 'moments', momentId);
  const commentRef = doc(db, 'moments', momentId, 'comments', makeDocId('cmt'));
  try {
    await runTransaction(db, async (tx) => {
      const mSnap = await tx.get(momentRef);
      if (!mSnap.exists()) return;
      const curComments = (mSnap.data().commentsCount as number) || 0;
      tx.set(commentRef, {
        authorId: profile.id,
        authorName: cleanStr(profile.displayName, 40, 'عضو'),
        authorVipLevel: vipLevelFor(profile.vipPoints),
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      tx.update(momentRef, {
        commentsCount: curComments + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `moments/${momentId}/comments`);
  }
}

export async function createStory(params: {
  profile: UserProfile;
  text: string;
  imageUrl?: string;
  bgStyle: 'obsidian' | 'gold' | 'teal' | 'crimson' | 'royal' | 'sunset';
}): Promise<string> {
  const cleanImage = String(params.imageUrl || '').trim();
  if (cleanImage) {
    const validImg =
      cleanImage.length <= 350000 &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(cleanImage);
    if (!validImg) {
      throw new Error('صيغة الصورة غير مدعومة أو حجمها كبير جداً.');
    }
  }
  const cleanText = cleanStr(params.text, 240, '');
  if (!cleanText && !cleanImage) {
    throw new Error('أضف نصاً أو صورة لنشر القصة.');
  }
  const storyId = makeDocId('story');
  const expiresAtMs = Date.now() + 24 * 60 * 60 * 1000;
  try {
    await setDoc(doc(db, 'stories', storyId), {
      authorId: params.profile.id,
      authorName: cleanStr(params.profile.displayName, 40, 'عضو'),
      authorAvatar: cleanStr(params.profile.avatarUrl, 350000, ''),
      authorVipLevel: vipLevelFor(params.profile.vipPoints),
      authorFrameId: cleanStr(params.profile.activeFrameId, 64, ''),
      text: cleanText,
      imageUrl: cleanImage,
      bgStyle: params.bgStyle,
      viewsCount: 0,
      expiresAtMs,
      createdAt: serverTimestamp(),
    });
    return storyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'stories');
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  if (!storyId) return;
  try {
    const viewsSnap = await getDocs(query(collection(db, 'stories', storyId, 'views'), limit(200))).catch(
      () => null
    );
    const refs: Array<ReturnType<typeof doc>> = [];
    if (viewsSnap) viewsSnap.docs.forEach((d) => refs.push(d.ref));
    refs.push(doc(db, 'stories', storyId));
    await commitDeletesInBatches(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function recordStoryView(storyId: string, uid: string): Promise<void> {
  if (!storyId || !uid) return;
  const storyRef = doc(db, 'stories', storyId);
  const viewRef = doc(db, 'stories', storyId, 'views', uid);
  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(storyRef);
      if (!sSnap.exists()) return;
      const vSnap = await tx.get(viewRef);
      if (vSnap.exists()) return;
      const curViews = (sSnap.data().viewsCount as number) || 0;
      tx.set(viewRef, { userId: uid, createdAt: serverTimestamp() });
      tx.update(storyRef, { viewsCount: curViews + 1 });
    });
  } catch {
    // Non-blocking story view tracking
  }
}

export async function sendFriendRequest(me: UserProfile, target: UserProfile): Promise<void> {
  if (me.id === target.id) return;
  const fid = pairId(me.id, target.id);
  const ref = doc(db, 'friendships', fid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    const users = [me.id, target.id].sort();
    const batch = writeBatch(db);
    batch.set(ref, {
      users,
      requesterId: me.id,
      addresseeId: target.id,
      status: 'pending',
      relationLabel: 'friend',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: 'طلب صداقة جديد',
      body: `أرسل لك ${cleanStr(me.displayName, 40, 'عضو')} طلب صداقة.`,
      type: 'friend',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `friendships/${fid}`);
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function updateRelationLabel(friendshipId: string, relationLabel: RelationLabel): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      relationLabel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

export async function getOrCreateConversation(me: UserProfile, other: UserProfile): Promise<string> {
  const cid = pairId(me.id, other.id);
  const convRef = doc(db, 'conversations', cid);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      const [u1, u2] = me.id < other.id ? [me, other] : [other, me];
      await setDoc(convRef, {
        participants: [u1.id, u2.id],
        userA: u1.id,
        userB: u2.id,
        userAName: cleanStr(u1.displayName, 40, 'عضو'),
        userBName: cleanStr(u2.displayName, 40, 'عضو'),
        userAAvatar: cleanStr(u1.avatarUrl, 350000, ''),
        userBAvatar: cleanStr(u2.avatarUrl, 350000, ''),
        lastMessage: '',
        lastSenderId: '',
        updatedAt: serverTimestamp(),
      });
    }
    return cid;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${cid}`);
  }
}

export const DM_REACTION_EMOJIS = ['❤️', '😂', '🔥', '👍', '😢', '😮', '👏', '👑'] as const;

export interface DirectMessageReplyInput {
  id: string;
  senderName: string;
  text: string;
}

export interface DirectMessageMediaInput {
  mediaType: 'image' | 'sticker';
  mediaUrl?: string;
  stickerId?: string;
  previewLabel?: string;
}

export async function sendDirectMessage(
  conversationId: string,
  senderId: string,
  text: string,
  replyTo?: DirectMessageReplyInput | null,
  media?: DirectMessageMediaInput | null
): Promise<void> {
  const isImage = media?.mediaType === 'image';
  const isSticker = media?.mediaType === 'sticker';
  const cleanMediaUrl = isImage ? String(media?.mediaUrl || '').trim() : '';
  const cleanStickerId = isSticker
    ? String(media?.stickerId || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 48)
    : '';

  if (isImage) {
    const isSafeUrl =
      cleanMediaUrl.length > 10 &&
      cleanMediaUrl.length <= 350000 &&
      (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(cleanMediaUrl) ||
        /^https:\/\/.+/.test(cleanMediaUrl));
    if (!isSafeUrl) {
      throw new Error('صيغة الصورة غير مدعومة أو حجمها كبير جداً.');
    }
  } else if (isSticker && !cleanStickerId) {
    return;
  }

  const fallbackText = isImage
    ? '📷 صورة'
    : isSticker
      ? cleanStr(media?.previewLabel || 'ملصق', 80, 'ملصق')
      : '';
  const cleanText = cleanStr(text, 1000, fallbackText);
  if (!cleanText) return;

  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', makeDocId('dm'));
  const payload: Record<string, unknown> = {
    senderId,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  if (isImage) {
    payload.mediaType = 'image';
    payload.mediaUrl = cleanMediaUrl;
  } else if (isSticker) {
    payload.mediaType = 'sticker';
    payload.stickerId = cleanStickerId;
  }
  if (replyTo?.id) {
    const cleanReplyId = replyTo.id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
    const cleanReplyName = cleanStr(replyTo.senderName, 40, 'عضو');
    const cleanReplyText = cleanStr(replyTo.text, 140, '');
    if (cleanReplyId && cleanReplyName && cleanReplyText) {
      payload.replyToId = cleanReplyId;
      payload.replyToSenderName = cleanReplyName;
      payload.replyToText = cleanReplyText;
    }
  }
  const previewText = isImage
    ? media?.previewLabel === '✨ ملصق'
      ? '✨ ملصق'
      : text.trim()
        ? `📷 ${cleanText}`
        : '📷 صورة'
    : isSticker
      ? `✨ ${cleanText}`
      : cleanText;
  try {
    const batch = writeBatch(db);
    batch.set(msgRef, payload);
    batch.update(convRef, {
      lastMessage: previewText.slice(0, 500),
      lastSenderId: senderId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    void incrementRelationXpByConversation(conversationId, senderId, 12);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages`);
  }
}

export async function toggleDirectMessageReaction(params: {
  conversationId: string;
  messageId: string;
  uid: string;
  emoji: string;
}): Promise<void> {
  const { conversationId, messageId, uid, emoji } = params;
  if (!DM_REACTION_EMOJIS.includes(emoji as (typeof DM_REACTION_EMOJIS)[number])) return;
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists()) return;
      const data = snap.data() as Partial<DirectMessage>;
      const current: Record<string, string> = { ...(data.reactions || {}) };
      if (current[uid] === emoji) {
        delete current[uid];
      } else {
        current[uid] = emoji;
      }
      tx.update(msgRef, { reactions: current });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${conversationId}/messages/${messageId}`
    );
  }
}

export async function deleteDirectMessage(conversationId: string, messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function recordProfileVisit(visitor: UserProfile, targetProfileId: string): Promise<void> {
  if (visitor.id === targetProfileId) return;
  const vid = `${visitor.id}_${targetProfileId}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  const ref = doc(db, 'profileVisits', vid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          visitorId: visitor.id,
          profileId: targetProfileId,
          visitorName: cleanStr(visitor.displayName, 40, 'عضو'),
          visitorAvatar: cleanStr(visitor.avatarUrl, 350000, ''),
          visitorPublicId: visitor.publicId,
          visitorVipPoints: visitor.vipPoints,
          visitCount: 1,
          lastVisitedAt: serverTimestamp(),
        });
      } else {
        const lastMs =
          snap.data().lastVisitedAt && typeof snap.data().lastVisitedAt.toMillis === 'function'
            ? (snap.data().lastVisitedAt.toMillis() as number)
            : 0;
        if (Date.now() - lastMs >= 10 * 60 * 1000) {
          tx.update(ref, {
            visitCount: ((snap.data().visitCount as number) || 1) + 1,
            visitorName: cleanStr(visitor.displayName, 40, 'عضو'),
            visitorAvatar: cleanStr(visitor.avatarUrl, 350000, ''),
            visitorVipPoints: visitor.vipPoints,
            lastVisitedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch {
    // Silent non-blocking visit log
  }
}

export async function blockUser(meId: string, target: UserProfile): Promise<void> {
  if (meId === target.id) return;
  const bid = `${meId}_${target.id}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  try {
    await setDoc(doc(db, 'userBlocks', bid), {
      blockerId: meId,
      blockedId: target.id,
      blockedName: cleanStr(target.displayName, 40, 'عضو'),
      blockedAvatar: cleanStr(target.avatarUrl, 350000, ''),
      blockedPublicId: target.publicId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `userBlocks/${bid}`);
  }
}

export async function unblockUser(meId: string, blockedId: string): Promise<void> {
  const bid = `${meId}_${blockedId}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  try {
    await deleteDoc(doc(db, 'userBlocks', bid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `userBlocks/${bid}`);
  }
}

export async function submitReport(params: {
  reporterId: string;
  targetUserId?: string;
  roomId?: string;
  reason: 'spam' | 'harassment' | 'hate' | 'sexual' | 'violence' | 'underage' | 'other';
  details: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'userReports', makeDocId('rep')), {
      reporterId: params.reporterId,
      targetUserId: cleanStr(params.targetUserId, 128, ''),
      roomId: cleanStr(params.roomId, 128, ''),
      reason: params.reason,
      details: cleanStr(params.details, 1000, ''),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'userReports');
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(notifIds: string[]): Promise<void> {
  if (notifIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    notifIds.slice(0, 45).forEach((id) => {
      batch.update(doc(db, 'notifications', id), { isRead: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function deleteMyAccount(user: User): Promise<void> {
  const uid = user.uid;
  try {
    const profileRef = doc(db, 'profiles', uid);
    const [profileSnap, ownedRooms, blocks, inv, notifs, txs, follows] = await Promise.all([
      getDoc(profileRef).catch(() => null),
      getDocs(query(collection(db, 'voiceRooms'), where('ownerId', '==', uid), limit(30))),
      getDocs(query(collection(db, 'userBlocks'), where('blockerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'userInventory'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'transactions'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'userFollows'), where('followerId', '==', uid), limit(100))),
    ]);

    const refsToDelete: Array<ReturnType<typeof doc>> = [];
    ownedRooms.forEach((d) => {
      if ((d.data() as Partial<VoiceRoom>).isPrivate) {
        refsToDelete.push(doc(db, 'voiceRooms', d.id, 'secrets', 'config'));
      }
      refsToDelete.push(d.ref);
    });
    blocks.forEach((d) => refsToDelete.push(d.ref));
    inv.forEach((d) => refsToDelete.push(d.ref));
    notifs.forEach((d) => refsToDelete.push(d.ref));
    txs.forEach((d) => refsToDelete.push(d.ref));
    follows.forEach((d) => refsToDelete.push(d.ref));

    if (profileSnap && profileSnap.exists()) {
      const publicId = (profileSnap.data() as Partial<UserProfile>).publicId;
      if (publicId) {
        refsToDelete.push(doc(db, 'publicIdRegistry', String(publicId)));
      }
    }
    refsToDelete.push(doc(db, 'wallets', uid));
    refsToDelete.push(profileRef);

    await commitDeletesInBatches(refsToDelete);

    try {
      await deleteUser(user);
    } catch {
      await signOut(auth);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `profiles/${uid}`);
  }
}

const GAME_NAMES_AR: Record<GameType, string> = {
  ludo: 'لودو الملكي',
  domino: 'دومينو',
  uno: 'كروت الألوان',
  xo: 'تحدي XO',
  connect4: 'الأربعة في صف',
};

const GAME_WIN_COINS: Record<GameType, number> = {
  ludo: 350,
  domino: 300,
  uno: 280,
  xo: 180,
  connect4: 240,
};

export async function recordGameMatch(params: {
  profile: UserProfile;
  gameType: GameType;
  outcome: GameOutcome;
  roomId?: string;
}): Promise<{ coinsEarned: number; vipPointsEarned: number }> {
  const { profile, gameType, outcome, roomId = '' } = params;
  const uid = profile.id;
  const coinsEarned =
    outcome === 'win' ? GAME_WIN_COINS[gameType] : outcome === 'draw' ? 60 : 25;
  const vipPointsEarned = outcome === 'win' ? 80 : outcome === 'draw' ? 25 : 10;

  const walletRef = doc(db, 'wallets', uid);
  const profileRef = doc(db, 'profiles', uid);
  const matchRef = doc(db, 'gameMatches', makeDocId('gm'));
  const txRef = doc(db, 'transactions', makeDocId('tx'));

  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const pSnap = await tx.get(profileRef);
      if (!wSnap.exists() || !pSnap.exists()) return;

      const curBal = (wSnap.data().balance as number) || 0;
      const curVip = (pSnap.data().vipPoints as number) || 0;

      tx.update(walletRef, {
        balance: curBal + coinsEarned,
        updatedAt: serverTimestamp(),
      });
      tx.update(profileRef, {
        vipPoints: curVip + vipPointsEarned,
        updatedAt: serverTimestamp(),
      });
      tx.set(matchRef, {
        userId: uid,
        playerName: cleanStr(profile.displayName, 40, 'لاعب'),
        gameType,
        outcome,
        coinsEarned,
        vipPointsEarned,
        roomId: cleanStr(roomId, 128, ''),
        createdAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'game_win',
        amount: coinsEarned,
        title: `مكافأة ${GAME_NAMES_AR[gameType]}`,
        details: outcome === 'win' ? 'فوز في المباراة' : outcome === 'draw' ? 'تعادل' : 'مشاركة في اللعب',
        createdAt: serverTimestamp(),
      });

      if (roomId && outcome === 'win') {
        const msgRef = doc(db, 'voiceRooms', roomId, 'messages', makeDocId('rmsg'));
        tx.set(msgRef, {
          senderId: uid,
          senderName: cleanStr(profile.displayName, 40, 'لاعب'),
          senderVipLevel: vipLevelFor(curVip + vipPointsEarned),
          text: `فاز في لعبة ${GAME_NAMES_AR[gameType]} وحصل على ${coinsEarned} عملة!`,
          type: 'system',
          giftName: '',
          giftCoins: 0,
          recipientName: '',
          createdAt: serverTimestamp(),
        });
      }
    });
    return { coinsEarned, vipPointsEarned };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'gameMatches');
  }
}

export async function claimDailyCheckIn(uid: string): Promise<{
  claimed: boolean;
  coins: number;
  streak: number;
}> {
  const today = new Date().toISOString().slice(0, 10);
  const checkRef = doc(db, 'dailyCheckIns', uid);
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', makeDocId('tx'));

  try {
    let result = { claimed: false, coins: 0, streak: 1 };
    await runTransaction(db, async (tx) => {
      const cSnap = await tx.get(checkRef);
      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) return;

      const prevDate = cSnap.exists() ? (cSnap.data().lastClaimDate as string) || '' : '';
      const prevStreak = cSnap.exists() ? (cSnap.data().streak as number) || 0 : 0;
      const gamesWon = cSnap.exists() ? (cSnap.data().gamesWonToday as number) || 0 : 0;

      if (prevDate === today) {
        result = { claimed: false, coins: 0, streak: prevStreak || 1 };
        return;
      }

      const nextStreak = prevStreak >= 7 ? 1 : prevStreak + 1;
      const rewardCoins = DAILY_CHECKIN_REWARDS[nextStreak - 1] ?? 150;
      const curBal = (wSnap.data().balance as number) || 0;

      tx.set(checkRef, {
        userId: uid,
        lastClaimDate: today,
        streak: nextStreak,
        gamesWonToday: gamesWon,
        updatedAt: serverTimestamp(),
      });
      tx.update(walletRef, {
        balance: curBal + rewardCoins,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'daily_checkin',
        amount: rewardCoins,
        title: `مكافأة الحضور اليومي (اليوم ${nextStreak})`,
        details: today,
        createdAt: serverTimestamp(),
      });
      result = { claimed: true, coins: rewardCoins, streak: nextStreak };
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dailyCheckIns/${uid}`);
  }
}

export async function createClub(params: {
  owner: UserProfile;
  name: string;
  tag: string;
  description: string;
  accentHex: string;
}): Promise<string> {
  const clubId = makeDocId('club');
  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', params.owner.id);
  try {
    const batch = writeBatch(db);
    batch.set(clubRef, {
      id: clubId,
      name: cleanStr(params.name, 40, 'نادي النخبة'),
      tag: cleanStr(params.tag, 8, 'KSA'),
      description: cleanStr(params.description, 200, 'نادي تفاعلي للألعاب والدردشة الصوتية'),
      ownerId: params.owner.id,
      ownerName: cleanStr(params.owner.displayName, 40, 'قائد'),
      accentHex: cleanStr(params.accentHex, 16, '#D4AF37'),
      memberCount: 1,
      totalScore: 100,
      weeklyScore: 100,
      weekKey: currentWarWeekKey(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      userId: params.owner.id,
      displayName: cleanStr(params.owner.displayName, 40, 'قائد'),
      avatarUrl: cleanStr(params.owner.avatarUrl, 350000, ''),
      vipLevel: vipLevelFor(params.owner.vipPoints),
      role: 'leader',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return clubId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clubs/${clubId}`);
  }
}

export async function joinClub(clubId: string, profile: UserProfile): Promise<void> {
  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', profile.id);
  const wk = currentWarWeekKey();
  try {
    await runTransaction(db, async (tx) => {
      const cSnap = await tx.get(clubRef);
      const mSnap = await tx.get(memberRef);
      if (!cSnap.exists() || mSnap.exists()) return;
      const data = cSnap.data();
      const curCount = (data.memberCount as number) || 1;
      const curScore = (data.totalScore as number) || 0;
      const curWeekKey = (data.weekKey as string) || '';
      const curWeekly = curWeekKey === wk ? (data.weeklyScore as number) || 0 : 0;
      tx.set(memberRef, {
        userId: profile.id,
        displayName: cleanStr(profile.displayName, 40, 'عضو'),
        avatarUrl: cleanStr(profile.avatarUrl, 350000, ''),
        vipLevel: vipLevelFor(profile.vipPoints),
        role: 'member',
        joinedAt: serverTimestamp(),
      });
      tx.update(clubRef, {
        memberCount: curCount + 1,
        totalScore: curScore + 25,
        weeklyScore: curWeekly + 25,
        weekKey: wk,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}/members/${profile.id}`);
  }
}

export async function contributeToClubWar(
  clubId: string,
  uid: string,
  points: number
): Promise<boolean> {
  const safePts = Math.min(500000, Math.max(0, Math.floor(points)));
  if (!clubId || !uid || safePts <= 0) return false;
  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', uid);
  const wk = currentWarWeekKey();
  try {
    let applied = false;
    await runTransaction(db, async (tx) => {
      const [cSnap, mSnap] = await Promise.all([tx.get(clubRef), tx.get(memberRef)]);
      if (!cSnap.exists() || !mSnap.exists()) return;
      const data = cSnap.data();
      const curScore = (data.totalScore as number) || 0;
      const curWeekKey = (data.weekKey as string) || '';
      const curWeekly = curWeekKey === wk ? (data.weeklyScore as number) || 0 : 0;
      tx.update(clubRef, {
        totalScore: curScore + safePts,
        weeklyScore: curWeekly + safePts,
        weekKey: wk,
        updatedAt: serverTimestamp(),
      });
      applied = true;
    });
    return applied;
  } catch {
    return false;
  }
}

export async function leaveClub(clubId: string, uid: string): Promise<void> {
  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', uid);
  try {
    await runTransaction(db, async (tx) => {
      const cSnap = await tx.get(clubRef);
      const mSnap = await tx.get(memberRef);
      if (!cSnap.exists() || !mSnap.exists()) return;
      const curCount = (cSnap.data().memberCount as number) || 1;
      tx.delete(memberRef);
      tx.update(clubRef, {
        memberCount: Math.max(1, curCount - 1),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}/members/${uid}`);
  }
}

export async function updateClub(params: {
  clubId: string;
  name: string;
  tag: string;
  description: string;
  accentHex: string;
}): Promise<void> {
  const clubRef = doc(db, 'clubs', params.clubId);
  try {
    await updateDoc(clubRef, {
      name: cleanStr(params.name, 40, 'نادي النخبة'),
      tag: cleanStr(params.tag, 8, 'KSA').toUpperCase(),
      description: cleanStr(params.description, 200, ''),
      accentHex: cleanStr(params.accentHex, 16, '#D4AF37'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubs/${params.clubId}`);
  }
}

export async function kickClubMember(clubId: string, targetUserId: string): Promise<void> {
  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', targetUserId);
  try {
    await runTransaction(db, async (tx) => {
      const cSnap = await tx.get(clubRef);
      const mSnap = await tx.get(memberRef);
      if (!cSnap.exists() || !mSnap.exists()) return;
      if (cSnap.data().ownerId === targetUserId) return;
      const curCount = (cSnap.data().memberCount as number) || 1;
      tx.delete(memberRef);
      tx.update(clubRef, {
        memberCount: Math.max(1, curCount - 1),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}/members/${targetUserId}`);
  }
}

export async function deleteClub(clubId: string): Promise<void> {
  const clubRef = doc(db, 'clubs', clubId);
  try {
    const mSnap = await getDocs(query(collection(db, 'clubs', clubId, 'members'), limit(200)));
    const batch = writeBatch(db);
    mSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(clubRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}`);
  }
}

export async function startRoomPk(
  roomId: string,
  teamAName: string,
  teamBName: string,
  durationSec = 300
): Promise<void> {
  const safeDuration = Math.max(60, Math.min(600, Math.round(durationSec)));
  try {
    await setDoc(doc(db, 'voiceRooms', roomId, 'pk', 'current'), {
      roomId,
      isActive: true,
      teamAName: cleanStr(teamAName, 30, 'الفريق الذهبي'),
      teamBName: cleanStr(teamBName, 30, 'الفريق الملكي'),
      teamAScore: 0,
      teamBScore: 0,
      endsAtMs: Date.now() + safeDuration * 1000,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/pk/current`);
  }
}

export async function cheerRoomPk(roomId: string, side: 'A' | 'B', points: number): Promise<void> {
  const pkRef = doc(db, 'voiceRooms', roomId, 'pk', 'current');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(pkRef);
      if (!snap.exists()) return;
      const data = snap.data();
      if (!data.isActive) return;
      tx.update(pkRef, {
        teamAScore: side === 'A' ? ((data.teamAScore as number) || 0) + points : (data.teamAScore as number) || 0,
        teamBScore: side === 'B' ? ((data.teamBScore as number) || 0) + points : (data.teamBScore as number) || 0,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}/pk/current`);
  }
}

export async function endRoomPk(roomId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'voiceRooms', roomId, 'pk', 'current'), {
      isActive: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${roomId}/pk/current`);
  }
}

function defaultLiveState(roomId: string, uid: string): Omit<RoomLiveState, 'updatedAt'> {
  return {
    roomId,
    updatedBy: uid,
    videoMode: false,
    videoTitle: '',
    videoSource: '',
    videoKind: 'mp4',
    videoPlaying: false,
    videoPositionMs: 0,
    videoVolume: 75,
    videoHostName: '',
    musicTrackId: '',
    musicPlaying: false,
    musicTitle: '',
    musicDjName: '',
    musicPositionMs: 0,
    musicVolume: 65,
    timerEndsAtMs: 0,
    fxName: '',
    fxTriggeredAtMs: 0,
    pollId: '',
    pollQuestion: '',
    pollOptionA: '',
    pollOptionB: '',
    pollVotesA: 0,
    pollVotesB: 0,
    mutedSeats: [],
    ambiencePreset: 'off',
    ambienceMood: 'none',
    ambienceIntensity: 65,
    ambienceDim: 0,
  };
}

const VALID_AMBIENCE_PRESETS = ['off', 'obsidian', 'aurora', 'sunset', 'neon', 'starlight', 'emerald', 'velvet'] as const;
const VALID_AMBIENCE_MOODS = ['none', 'sparkles', 'floating_orbs', 'embers', 'rain', 'pulse'] as const;

export async function syncRoomLiveState(
  roomId: string,
  uid: string,
  patch: Partial<Omit<RoomLiveState, 'roomId' | 'updatedBy' | 'updatedAt'>>
): Promise<void> {
  const stateRef = doc(db, 'voiceRooms', roomId, 'liveState', 'current');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(stateRef);
      const base = snap.exists()
        ? { ...defaultLiveState(roomId, uid), ...(snap.data() as Omit<RoomLiveState, 'updatedAt'>) }
        : defaultLiveState(roomId, uid);
      const rawPosMs = Number(patch.musicPositionMs ?? base.musicPositionMs ?? 0);
      const safePosMs = Number.isFinite(rawPosMs)
        ? Math.max(0, Math.min(86400000, Math.round(rawPosMs)))
        : 0;
      const rawVol = Number(patch.musicVolume ?? base.musicVolume ?? 65);
      const safeVol = Number.isFinite(rawVol)
        ? Math.max(0, Math.min(100, Math.round(rawVol)))
        : 65;
      const rawVideoPosMs = Number(patch.videoPositionMs ?? base.videoPositionMs ?? 0);
      const safeVideoPosMs = Number.isFinite(rawVideoPosMs)
        ? Math.max(0, Math.min(86400000, Math.round(rawVideoPosMs)))
        : 0;
      const rawVideoVol = Number(patch.videoVolume ?? base.videoVolume ?? 75);
      const safeVideoVol = Number.isFinite(rawVideoVol)
        ? Math.max(0, Math.min(100, Math.round(rawVideoVol)))
        : 75;
      const rawAmbPreset = patch.ambiencePreset ?? base.ambiencePreset ?? 'off';
      const safeAmbPreset = VALID_AMBIENCE_PRESETS.includes(rawAmbPreset as (typeof VALID_AMBIENCE_PRESETS)[number])
        ? rawAmbPreset
        : 'off';
      const rawAmbMood = patch.ambienceMood ?? base.ambienceMood ?? 'none';
      const safeAmbMood = VALID_AMBIENCE_MOODS.includes(rawAmbMood as (typeof VALID_AMBIENCE_MOODS)[number])
        ? rawAmbMood
        : 'none';
      const rawAmbIntensity = Number(patch.ambienceIntensity ?? base.ambienceIntensity ?? 65);
      const safeAmbIntensity = Number.isFinite(rawAmbIntensity)
        ? Math.max(0, Math.min(100, Math.round(rawAmbIntensity)))
        : 65;
      const rawAmbDim = Number(patch.ambienceDim ?? base.ambienceDim ?? 0);
      const safeAmbDim = Number.isFinite(rawAmbDim)
        ? Math.max(0, Math.min(70, Math.round(rawAmbDim)))
        : 0;
      const next: Record<string, unknown> = {
        ...base,
        ...patch,
        roomId,
        updatedBy: uid,
        videoTitle: cleanStr((patch.videoTitle ?? base.videoTitle) as string, 100, ''),
        videoSource: cleanStr((patch.videoSource ?? base.videoSource) as string, 500, ''),
        videoKind: (patch.videoKind ?? base.videoKind) === 'youtube' ? 'youtube' : 'mp4',
        videoPlaying: Boolean(patch.videoPlaying ?? base.videoPlaying ?? false),
        videoPositionMs: safeVideoPosMs,
        videoVolume: safeVideoVol,
        videoHostName: cleanStr((patch.videoHostName ?? base.videoHostName) as string, 40, ''),
        musicTrackId: cleanStr((patch.musicTrackId ?? base.musicTrackId) as string, 64, ''),
        musicTitle: cleanStr((patch.musicTitle ?? base.musicTitle) as string, 100, ''),
        musicDjName: cleanStr((patch.musicDjName ?? base.musicDjName) as string, 40, ''),
        musicPositionMs: safePosMs,
        musicVolume: safeVol,
        fxName: cleanStr((patch.fxName ?? base.fxName) as string, 40, ''),
        pollId: cleanStr((patch.pollId ?? base.pollId) as string, 64, ''),
        pollQuestion: cleanStr((patch.pollQuestion ?? base.pollQuestion) as string, 120, ''),
        pollOptionA: cleanStr((patch.pollOptionA ?? base.pollOptionA) as string, 40, ''),
        pollOptionB: cleanStr((patch.pollOptionB ?? base.pollOptionB) as string, 40, ''),
        mutedSeats: ((patch.mutedSeats ?? base.mutedSeats) || []).slice(0, 16),
        ambiencePreset: safeAmbPreset,
        ambienceMood: safeAmbMood,
        ambienceIntensity: safeAmbIntensity,
        ambienceDim: safeAmbDim,
        updatedAt: serverTimestamp(),
      };
      tx.set(stateRef, next);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/liveState/current`);
  }
}

export async function voteRoomPoll(
  roomId: string,
  uid: string,
  pollId: string,
  choice: 'A' | 'B'
): Promise<void> {
  const stateRef = doc(db, 'voiceRooms', roomId, 'liveState', 'current');
  const voteRef = doc(db, 'voiceRooms', roomId, 'pollVotes', uid);
  try {
    await runTransaction(db, async (tx) => {
      const [sSnap, vSnap] = await Promise.all([tx.get(stateRef), tx.get(voteRef)]);
      if (!sSnap.exists()) return;
      const state = sSnap.data() as RoomLiveState;
      if (!state.pollId || state.pollId !== pollId) return;

      const prevVote =
        vSnap.exists() && vSnap.data().pollId === pollId
          ? (vSnap.data().choice as 'A' | 'B')
          : null;

      if (prevVote === choice) return;

      let votesA = state.pollVotesA || 0;
      let votesB = state.pollVotesB || 0;
      if (prevVote === 'A') votesA = Math.max(0, votesA - 1);
      if (prevVote === 'B') votesB = Math.max(0, votesB - 1);
      if (choice === 'A') votesA += 1;
      if (choice === 'B') votesB += 1;

      tx.set(voteRef, {
        userId: uid,
        pollId,
        choice,
        createdAt: serverTimestamp(),
      });
      tx.update(stateRef, {
        pollVotesA: votesA,
        pollVotesB: votesB,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/pollVotes/${uid}`);
  }
}

export async function createRoomLuckyBag(params: {
  roomId: string;
  creator: UserProfile;
  totalCoins: number;
  sharesTotal: number;
}): Promise<string> {
  const { roomId, creator, totalCoins, sharesTotal } = params;
  const safeCoins = Math.max(50, Math.min(500000, Math.floor(totalCoins)));
  const safeShares = Math.max(1, Math.min(20, Math.floor(sharesTotal)));
  const bagId = makeDocId('bag');

  const walletRef = doc(db, 'wallets', creator.id);
  const roomRef = doc(db, 'voiceRooms', roomId);
  const bagRef = doc(db, 'voiceRooms', roomId, 'luckyBags', bagId);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  const msgRef = doc(db, 'voiceRooms', roomId, 'messages', makeDocId('rmsg'));

  try {
    await runTransaction(db, async (tx) => {
      const [wSnap, rSnap] = await Promise.all([tx.get(walletRef), tx.get(roomRef)]);
      if (!wSnap.exists()) throw new Error('تعذر العثور على المحفظة.');
      const curBal = (wSnap.data().balance as number) || 0;
      if (curBal < safeCoins) {
        throw new Error('رصيدك لا يكفي لإطلاق كيس الحظ.');
      }

      tx.update(walletRef, {
        balance: curBal - safeCoins,
        updatedAt: serverTimestamp(),
      });
      if (rSnap.exists()) {
        const curRoomXp = (rSnap.data().roomXp as number) || 0;
        const bagXpGain = Math.max(15, Math.min(25000, Math.floor(safeCoins / 10)));
        tx.update(roomRef, {
          roomXp: Math.min(500000000, curRoomXp + bagXpGain),
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(txRef, {
        userId: creator.id,
        type: 'gift_sent',
        amount: -safeCoins,
        title: 'إطلاق كيس حظ في الغرفة',
        details: `${safeShares} حصص داخل الغرفة`,
        createdAt: serverTimestamp(),
      });
      tx.set(bagRef, {
        roomId,
        creatorId: creator.id,
        creatorName: cleanStr(creator.displayName, 40, 'عضو'),
        totalCoins: safeCoins,
        remainingCoins: safeCoins,
        sharesTotal: safeShares,
        sharesRemaining: safeShares,
        claimedBy: [],
        createdAt: serverTimestamp(),
      });
      tx.set(msgRef, {
        senderId: creator.id,
        senderName: cleanStr(creator.displayName, 40, 'عضو'),
        senderVipLevel: vipLevelFor(creator.vipPoints),
        text: `🧧 أطلق ${cleanStr(creator.displayName, 40, 'عضو')} كيس حظ بقيمة ${safeCoins.toLocaleString('en-US')} عملة (${safeShares} فائزين)!`,
        type: 'system',
        giftName: 'lucky_bag',
        giftCoins: safeCoins,
        recipientName: '',
        createdAt: serverTimestamp(),
      });
    });
    return bagId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('رصيدك')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/luckyBags/${bagId}`);
  }
}

export async function claimRoomLuckyBag(params: {
  roomId: string;
  bagId: string;
  claimer: UserProfile;
}): Promise<number> {
  const { roomId, bagId, claimer } = params;
  const bagRef = doc(db, 'voiceRooms', roomId, 'luckyBags', bagId);
  const walletRef = doc(db, 'wallets', claimer.id);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  const msgRef = doc(db, 'voiceRooms', roomId, 'messages', makeDocId('rmsg'));

  try {
    let won = 0;
    await runTransaction(db, async (tx) => {
      const [bSnap, wSnap] = await Promise.all([tx.get(bagRef), tx.get(walletRef)]);
      if (!bSnap.exists() || !wSnap.exists()) throw new Error('كيس الحظ لم يعد متاحاً.');

      const b = bSnap.data();
      const sharesRem = (b.sharesRemaining as number) || 0;
      const coinsRem = (b.remainingCoins as number) || 0;
      const claimedBy = (b.claimedBy as string[]) || [];

      if (sharesRem <= 0 || coinsRem <= 0) {
        throw new Error('تم استلام جميع حصص كيس الحظ!');
      }
      if (claimedBy.includes(claimer.id)) {
        throw new Error('لقد استلمت حصتك من هذا الكيس مسبقاً.');
      }

      if (sharesRem === 1) {
        won = coinsRem;
      } else {
        const avg = coinsRem / sharesRem;
        const maxPossible = Math.max(1, Math.min(coinsRem - (sharesRem - 1), Math.floor(avg * 1.7)));
        won = Math.max(1, Math.floor(Math.random() * maxPossible) + 1);
      }

      const curBal = (wSnap.data().balance as number) || 0;
      tx.update(bagRef, {
        remainingCoins: coinsRem - won,
        sharesRemaining: sharesRem - 1,
        claimedBy: [...claimedBy, claimer.id],
      });
      tx.update(walletRef, {
        balance: curBal + won,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: claimer.id,
        type: 'gift_received',
        amount: won,
        title: `جائزة كيس الحظ من ${b.creatorName as string}`,
        details: `${won.toLocaleString('en-US')} عملة`,
        createdAt: serverTimestamp(),
      });
      tx.set(msgRef, {
        senderId: claimer.id,
        senderName: cleanStr(claimer.displayName, 40, 'عضو'),
        senderVipLevel: vipLevelFor(claimer.vipPoints),
        text: `🎉 حصل ${cleanStr(claimer.displayName, 40, 'عضو')} على ${won.toLocaleString('en-US')} عملة من كيس الحظ!`,
        type: 'system',
        giftName: 'lucky_bag_claim',
        giftCoins: won,
        recipientName: cleanStr(b.creatorName as string, 40, ''),
        createdAt: serverTimestamp(),
      });
    });
    return won;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('مسبقاً') ||
        error.message.includes('جميع حصص') ||
        error.message.includes('متاحاً'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `voiceRooms/${roomId}/luckyBags/${bagId}`);
  }
}

// ============================================================
// Global App Admin Management APIs
// ============================================================

export async function adminSetUserVip(params: {
  actor: UserProfile;
  target: UserProfile;
  level?: number;
  customPoints?: number;
}): Promise<{ newLevel: number; newPoints: number }> {
  const { actor, target, level, customPoints } = params;
  const oldLevel = vipLevelFor(target.vipPoints || 0);

  let nextPoints = 0;
  if (typeof customPoints === 'number' && !Number.isNaN(customPoints)) {
    nextPoints = Math.max(0, Math.min(2000000000, Math.floor(customPoints)));
  } else {
    const safeLevel = Math.max(0, Math.min(23, Math.floor(level ?? 0)));
    nextPoints = safeLevel === 0 ? 0 : VIP_LEVELS[safeLevel - 1].totalPoints;
  }

  const newLevel = vipLevelFor(nextPoints);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', target.id), {
      vipPoints: nextPoints,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: 'تحديث مستوى VIP من الإدارة',
      body:
        newLevel > 0
          ? `تم تعديل مستواك إلى VIP ${newLevel} (${nextPoints.toLocaleString('en-US')} نقطة).`
          : 'تم إعادة ضبط مستوى VIP لحسابك إلى VIP 0.',
      type: 'vip',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'تعديل مستوى VIP',
      targetId: target.id,
      targetName: cleanStr(target.displayName, 60, 'عضو'),
      details: cleanStr(
        `من VIP ${oldLevel} إلى VIP ${newLevel} (${nextPoints.toLocaleString('en-US')} نقطة)`,
        240
      ),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { newLevel, newPoints: nextPoints };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${target.id}`);
  }
}

export async function adminSetUserRole(params: {
  actor: UserProfile;
  target: UserProfile;
  role: 'member' | 'moderator' | 'admin';
}): Promise<void> {
  const { actor, target, role } = params;
  if (actor.id === target.id && role !== 'admin') {
    throw new Error('لا يمكنك خفض رتبة حسابك الإداري بنفسك.');
  }

  const roleNames: Record<'member' | 'moderator' | 'admin', string> = {
    member: 'عضو',
    moderator: 'مشرف',
    admin: 'مدير / أدمن',
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', target.id), {
      role,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: 'تحديث صلاحيات الحساب',
      body: `تم تعيين رتبة حسابك في التطبيق إلى: ${roleNames[role]}.`,
      type: 'system',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'تعديل الرتبة',
      targetId: target.id,
      targetName: cleanStr(target.displayName, 60, 'عضو'),
      details: cleanStr(`تعيين الرتبة إلى ${roleNames[role]}`, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${target.id}`);
  }
}

export async function adminSetUserStaffBadge(params: {
  actor: UserProfile;
  target: UserProfile;
  staffBadgeId: StaffBadgeId;
  staffBadgeTitle?: string;
}): Promise<void> {
  const { actor, target, staffBadgeId } = params;
  const cleanedTitle = cleanStr(params.staffBadgeTitle, 32, '');
  const resolved = resolveStaffBadge(staffBadgeId, cleanedTitle);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', target.id), {
      staffBadgeId,
      staffBadgeTitle: staffBadgeId === 'none' ? '' : cleanedTitle,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: resolved ? 'منح بنر إداري رسمي' : 'تحديث الشارة الإدارية',
      body: resolved
        ? `مبروك! منحتك الإدارة البنر الرسمي: ${resolved.displayTitle}.`
        : 'تمت إزالة البنر الإداري الرسمي من ملفك الشخصي.',
      type: 'system',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: resolved ? 'منح بنر إداري' : 'إزالة بنر إداري',
      targetId: target.id,
      targetName: cleanStr(target.displayName, 60, 'عضو'),
      details: cleanStr(
        resolved ? `منح بنر: ${resolved.displayTitle}` : 'إزالة البنر الإداري من البروفايل',
        240
      ),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${target.id}`);
  }
}

export async function adminUpdatePublicIdSettings(params: {
  actor: UserProfile;
  defaultLength: PublicIdLength;
  defaultStyle: PublicIdStyleId;
}): Promise<PublicIdSettings> {
  const { actor, defaultLength, defaultStyle } = params;
  if (!PUBLIC_ID_LENGTH_OPTIONS.includes(defaultLength)) {
    throw new Error('عدد الأرقام المسموح للحسابات الجديدة هو 3 أو 4 أو 5 أو 6 أو 8 أو 10 أرقام.');
  }
  const styleSpec = resolvePublicIdStyle(defaultStyle);
  const configRef = doc(db, 'system', 'publicIdConfig');

  try {
    const batch = writeBatch(db);
    batch.set(configRef, {
      defaultLength,
      defaultStyle: styleSpec.id,
      updatedBy: actor.id,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'إعدادات رقم الحساب (publicId)',
      targetId: 'publicIdConfig',
      targetName: 'إعدادات النظام',
      details: cleanStr(
        `طول الأرقام الجديدة: ${defaultLength} أرقام · النمط الافتراضي: ${styleSpec.label} (الحسابات الحالية دون تغيير)`,
        240
      ),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      defaultLength,
      defaultStyle: styleSpec.id,
      updatedBy: actor.id,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('الأرقام')) throw error;
    handleFirestoreError(error, OperationType.WRITE, 'system/publicIdConfig');
  }
}

export async function adminUpdateUserPublicId(params: {
  actor: UserProfile;
  target: UserProfile;
  newPublicId?: number | string;
  newStyle?: PublicIdStyleId;
}): Promise<{ publicId: number; publicIdStyle: PublicIdStyleId }> {
  const { actor, target, newPublicId, newStyle } = params;
  const currentId = Math.floor(Number(target.publicId) || 10000);
  const currentStyle = resolvePublicIdStyle(target.publicIdStyle).id;
  const nextStyle = resolvePublicIdStyle(newStyle ?? currentStyle).id;
  const styleLabel = resolvePublicIdStyle(nextStyle).label;

  let nextIdNum = currentId;
  const rawCandidate =
    newPublicId !== undefined && newPublicId !== null ? String(newPublicId).trim() : '';

  if (rawCandidate !== '' && Number(rawCandidate) !== currentId) {
    const validation = validatePublicIdInput(rawCandidate, { allowCustom: true });
    if (validation.ok === false) {
      throw new Error(validation.error);
    }
    nextIdNum = validation.value;
  }

  const idChanged = nextIdNum !== currentId;
  const styleChanged = nextStyle !== currentStyle;
  if (!idChanged && !styleChanged) {
    return { publicId: currentId, publicIdStyle: currentStyle };
  }

  const profileRef = doc(db, 'profiles', target.id);
  try {
    if (idChanged) {
      const dupSnap = await getDocs(
        query(collection(db, 'profiles'), where('publicId', '==', nextIdNum), limit(1))
      );
      if (!dupSnap.empty) {
        const existingDoc = dupSnap.docs[0];
        if (existingDoc.id !== target.id) {
          throw new Error(
            `رقم الحساب (${nextIdNum}) مستخدم بالفعل من قبل العضو "${existingDoc.data().displayName || existingDoc.id}".`
          );
        }
      }
    }

    let finalOldId = currentId;
    await runTransaction(db, async (tx) => {
      const pSnap = await tx.get(profileRef);
      if (!pSnap.exists()) {
        throw new Error('حساب المستخدم غير موجود.');
      }
      const pData = pSnap.data() as UserProfile;
      finalOldId = Math.floor(Number(pData.publicId) || currentId);

      const newRegistryRef = doc(db, 'publicIdRegistry', String(nextIdNum));
      const oldRegistryRef = doc(db, 'publicIdRegistry', String(finalOldId));

      let shouldCreateNewReg = false;
      let shouldDeleteOldReg = false;

      if (finalOldId !== nextIdNum) {
        const [newRegSnap, oldRegSnap] = await Promise.all([
          tx.get(newRegistryRef),
          tx.get(oldRegistryRef),
        ]);
        if (newRegSnap.exists()) {
          const ownerUid = String(newRegSnap.data().uid || '');
          if (ownerUid !== target.id) {
            throw new Error(`رقم الحساب (${nextIdNum}) محجوز لحساب آخر بالفعل.`);
          }
        } else {
          shouldCreateNewReg = true;
        }
        if (oldRegSnap.exists() && String(oldRegSnap.data().uid || '') === target.id) {
          shouldDeleteOldReg = true;
        }
      }

      if (shouldDeleteOldReg) {
        tx.delete(oldRegistryRef);
      }
      if (shouldCreateNewReg) {
        tx.set(newRegistryRef, {
          uid: target.id,
          publicId: nextIdNum,
          updatedAt: serverTimestamp(),
        });
      }

      const profilePatch: Record<string, unknown> = {
        publicIdStyle: nextStyle,
        updatedAt: serverTimestamp(),
      };
      if (finalOldId !== nextIdNum) {
        profilePatch.publicId = nextIdNum;
      }
      tx.update(profileRef, profilePatch);

      const notifRef = doc(db, 'notifications', makeDocId('notif'));
      tx.set(notifRef, {
        userId: target.id,
        title: finalOldId !== nextIdNum ? 'تحديث رقم المعرّف (ID)' : 'تحديث مظهر رقم المعرّف (ID)',
        body:
          finalOldId !== nextIdNum
            ? `تم تحديث رقم الـ ID الخاص بك من قبل الإدارة إلى ${nextIdNum} (النمط: ${styleLabel}).`
            : `تم تحديث مظهر شارة الـ ID الخاصة بك من قبل الإدارة إلى النمط ${styleLabel}.`,
        type: 'system',
        isRead: false,
        createdAt: serverTimestamp(),
      });

      const logDetails =
        finalOldId !== nextIdNum
          ? `من ${finalOldId} إلى ${nextIdNum} · النمط: ${styleLabel}`
          : `الرقم ${nextIdNum} (دون تغيير) · النمط: ${styleLabel}`;

      const logRef = doc(db, 'adminLogs', makeDocId('adm'));
      tx.set(logRef, {
        actorId: actor.id,
        actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
        action: finalOldId !== nextIdNum ? 'تغيير رقم الـ ID' : 'تحديث نمط رقم الـ ID',
        targetId: target.id,
        targetName: cleanStr(target.displayName, 60, 'عضو'),
        details: cleanStr(logDetails, 240),
        createdAt: serverTimestamp(),
      });
    });

    return { publicId: nextIdNum, publicIdStyle: nextStyle };
  } catch (error) {
    if (error instanceof Error) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${target.id}`);
  }
}

export async function adminToggleUserBan(params: {
  actor: UserProfile;
  target: UserProfile;
  ban: boolean;
}): Promise<void> {
  const { actor, target, ban } = params;
  if (actor.id === target.id && ban) {
    throw new Error('لا يمكنك إيقاف حسابك الشخصي.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', target.id), {
      isBanned: ban,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: ban ? 'إيقاف حساب' : 'فك إيقاف حساب',
      targetId: target.id,
      targetName: cleanStr(target.displayName, 60, 'عضو'),
      details: ban ? 'تم تعليق الحساب إدارياً' : 'تمت إعادة تفعيل الحساب',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${target.id}`);
  }
}

export async function adminGrantCoins(params: {
  actor: UserProfile;
  target: UserProfile;
  deltaCoins: number;
}): Promise<number> {
  const { actor, target, deltaCoins } = params;
  const walletRef = doc(db, 'wallets', target.id);
  const logRef = doc(db, 'adminLogs', makeDocId('adm'));
  const notifRef = doc(db, 'notifications', makeDocId('notif'));

  try {
    let nextBalance = 0;
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) {
        throw new Error('لم يتم تهيئة محفظة هذا المستخدم بعد.');
      }
      const cur = (wSnap.data().balance as number) || 0;
      nextBalance = Math.max(0, Math.min(500000000, cur + Math.floor(deltaCoins)));

      tx.update(walletRef, {
        balance: nextBalance,
        updatedAt: serverTimestamp(),
      });
      tx.set(notifRef, {
        userId: target.id,
        title: deltaCoins >= 0 ? 'هدية رصيد من الإدارة' : 'تعديل رصيد من الإدارة',
        body:
          deltaCoins >= 0
            ? `تمت إضافة ${Math.floor(deltaCoins).toLocaleString('en-US')} عملة إلى محفظتك.`
            : `تم خصم ${Math.abs(Math.floor(deltaCoins)).toLocaleString('en-US')} عملة إدارياً.`,
        type: 'system',
        isRead: false,
        createdAt: serverTimestamp(),
      });
      tx.set(logRef, {
        actorId: actor.id,
        actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
        action: deltaCoins >= 0 ? 'شحن عملات إداري' : 'خصم عملات إداري',
        targetId: target.id,
        targetName: cleanStr(target.displayName, 60, 'عضو'),
        details: cleanStr(
          `${deltaCoins >= 0 ? '+' : ''}${Math.floor(deltaCoins).toLocaleString('en-US')} عملة (الرصيد الجديد: ${nextBalance.toLocaleString('en-US')})`,
          240
        ),
        createdAt: serverTimestamp(),
      });
    });
    return nextBalance;
  } catch (error) {
    if (error instanceof Error && error.message.includes('محفظة')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `wallets/${target.id}`);
  }
}

export async function adminUpdateReportStatus(params: {
  actor: UserProfile;
  reportId: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  summary: string;
}): Promise<void> {
  const { actor, reportId, status, summary } = params;
  const statusLabels: Record<'open' | 'reviewing' | 'resolved' | 'dismissed', string> = {
    open: 'مفتوح',
    reviewing: 'قيد المراجعة',
    resolved: 'تم الحل',
    dismissed: 'مرفوض',
  };
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'userReports', reportId), { status });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'معالجة بلاغ',
      targetId: reportId,
      targetName: 'بلاغ',
      details: cleanStr(`${summary} ← ${statusLabels[status]}`, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `userReports/${reportId}`);
  }
}

export async function adminUpdateRoomFlags(params: {
  actor: UserProfile;
  room: VoiceRoom;
  patch: { isFeatured?: boolean; isActive?: boolean };
  actionLabel: string;
}): Promise<void> {
  const { actor, room, patch, actionLabel } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'voiceRooms', room.id), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'إدارة غرفة',
      targetId: room.id,
      targetName: cleanStr(room.title, 60, 'غرفة'),
      details: cleanStr(actionLabel, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voiceRooms/${room.id}`);
  }
}

export async function adminDeleteRoom(params: {
  actor: UserProfile;
  room: VoiceRoom;
}): Promise<void> {
  const { actor, room } = params;
  try {
    const batch = writeBatch(db);
    if (room.isPrivate) {
      batch.delete(doc(db, 'voiceRooms', room.id, 'secrets', 'config'));
    }
    batch.delete(doc(db, 'voiceRooms', room.id));
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'حذف غرفة',
      targetId: room.id,
      targetName: cleanStr(room.title, 60, 'غرفة'),
      details: cleanStr(`تم حذف غرفة ${room.ownerName}`, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `voiceRooms/${room.id}`);
  }
}

export async function adminBroadcastNotification(params: {
  actor: UserProfile;
  title: string;
  body: string;
  type?: 'system' | 'room' | 'vip';
  audience?: 'all' | 'vip';
  onProgress?: (sent: number, total: number) => void;
}): Promise<{ sentCount: number; targetCount: number }> {
  const { actor, type = 'system', audience = 'all', onProgress } = params;
  const cleanTitle = cleanStr(params.title, 100);
  const cleanBody = cleanStr(params.body, 300);

  if (!cleanTitle) {
    throw new Error('يرجى كتابة عنوان الإشعار أولاً.');
  }
  if (!cleanBody) {
    throw new Error('يرجى كتابة نص الإشعار أولاً.');
  }

  try {
    const snap = await getDocs(query(collection(db, 'profiles'), limit(500)));
    const recipients = snap.docs
      .map((d) => ({ ...(d.data() as UserProfile), id: d.id }))
      .filter((u) => {
        if (u.isBanned) return false;
        if (audience === 'vip') return vipLevelFor(u.vipPoints || 0) > 0;
        return true;
      });

    const targetCount = recipients.length;
    if (targetCount === 0) {
      throw new Error(
        audience === 'vip'
          ? 'لا يوجد أعضاء VIP نشطون لإرسال الإشعار إليهم حالياً.'
          : 'لا يوجد أعضاء نشطون لإرسال الإشعار إليهم حالياً.'
      );
    }

    const CHUNK_SIZE = 400;
    let sentCount = 0;

    for (let i = 0; i < recipients.length; i += CHUNK_SIZE) {
      const chunk = recipients.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const user of chunk) {
        const notifId = makeDocId('notif');
        batch.set(doc(db, 'notifications', notifId), {
          userId: user.id,
          title: cleanTitle,
          body: cleanBody,
          type,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      }
      const isLastChunk = i + CHUNK_SIZE >= recipients.length;
      if (isLastChunk) {
        batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
          actorId: actor.id,
          actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
          action: 'إشعار عام',
          targetId: audience === 'vip' ? 'broadcast_vip' : 'broadcast_all',
          targetName: audience === 'vip' ? 'أعضاء VIP' : 'جميع الأعضاء',
          details: cleanStr(
            `إرسال "${cleanTitle}" إلى ${targetCount} عضو`,
            240
          ),
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      sentCount += chunk.length;
      onProgress?.(sentCount, targetCount);
    }

    return { sentCount, targetCount };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('يرجى كتابة') || error.message.includes('لا يوجد أعضاء'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'notifications');
    return { sentCount: 0, targetCount: 0 };
  }
}

export async function adminSetAllRoomsActive(params: {
  actor: UserProfile;
  isActive: boolean;
  rooms?: VoiceRoom[];
  onProgress?: (done: number, total: number) => void;
}): Promise<{ updatedCount: number }> {
  const { actor, isActive, rooms, onProgress } = params;
  try {
    let targetIds: string[] = [];
    if (rooms && rooms.length > 0) {
      targetIds = rooms.filter((r) => Boolean(r.isActive) !== isActive).map((r) => r.id);
    } else {
      const snap = await getDocs(
        query(collection(db, 'voiceRooms'), where('isActive', '==', !isActive), limit(200))
      );
      targetIds = snap.docs.map((d) => d.id);
    }

    if (targetIds.length === 0) {
      return { updatedCount: 0 };
    }

    const CHUNK_SIZE = 400;
    let updatedCount = 0;

    for (let i = 0; i < targetIds.length; i += CHUNK_SIZE) {
      const chunk = targetIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const roomId of chunk) {
        batch.update(doc(db, 'voiceRooms', roomId), {
          isActive,
          updatedAt: serverTimestamp(),
        });
      }
      const isLastChunk = i + CHUNK_SIZE >= targetIds.length;
      if (isLastChunk) {
        batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
          actorId: actor.id,
          actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
          action: isActive ? 'تفعيل الغرف' : 'تعطيل الغرف',
          targetId: 'bulk_rooms',
          targetName: 'جميع الغرف',
          details: cleanStr(
            isActive
              ? `إعادة تفعيل ${targetIds.length} غرفة متوقفة`
              : `تعطيل ${targetIds.length} غرفة نشطة مؤقتاً`,
            240
          ),
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      updatedCount += chunk.length;
      onProgress?.(updatedCount, targetIds.length);
    }

    return { updatedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'voiceRooms');
    return { updatedCount: 0 };
  }
}

// ============================================================
// Keepsakes Store & Full Mutual Relationships System
// ============================================================

export async function buyKeepsakeItem(uid: string, keepsake: KeepsakeDefinition): Promise<void> {
  if (keepsake.price <= 0 || keepsake.isStarter) return;
  const walletRef = doc(db, 'wallets', uid);
  const invRef = doc(db, 'userInventory', `${uid}_${keepsake.id}`.replace(/[^a-zA-Z0-9_\-]/g, ''));
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const iSnap = await tx.get(invRef);
      if (!wSnap.exists()) throw new Error('تعذر العثور على المحفظة.');
      if (iSnap.exists()) throw new Error('تمتلك هذا التذكار بالفعل.');

      const curBal = (wSnap.data().balance as number) || 0;
      if (curBal < keepsake.price) throw new Error('رصيدك لا يكفي لشراء هذا التذكار.');

      tx.update(walletRef, {
        balance: curBal - keepsake.price,
        updatedAt: serverTimestamp(),
      });
      tx.set(invRef, {
        userId: uid,
        itemId: keepsake.id,
        category: 'keepsake',
        name: cleanStr(keepsake.name, 60, 'تذكار'),
        purchasedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'store_purchase',
        amount: -keepsake.price,
        title: cleanStr(`شراء تذكار ${keepsake.name}`, 120),
        details: `الفئة ${keepsake.grade}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('رصيدك') || error.message.includes('تمتلك') || error.message.includes('المحفظة'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'userInventory');
  }
}

export async function sendRelationRequest(params: {
  me: UserProfile;
  target: UserProfile;
  relationType: RelationType;
  keepsakeId?: string;
}): Promise<void> {
  const { me, target, relationType, keepsakeId = STARTER_KEEPSAKE_ID } = params;
  if (me.id === target.id) {
    throw new Error('لا يمكنك إرسال طلب علاقة لنفسك.');
  }
  const relId = pairId(me.id, target.id);
  const relRef = doc(db, 'relationships', relId);
  try {
    const existing = await getDoc(relRef);
    if (existing.exists()) {
      const data = existing.data() as Relationship;
      throw new Error(
        data.status === 'active'
          ? 'تجمعكما علاقة مفعّلة بالفعل.'
          : 'يوجد طلب علاقة قيد الانتظار بينكما بالفعل.'
      );
    }

    const users = [me.id, target.id].sort();
    const spec = relationTypeSpec(relationType);
    const batch = writeBatch(db);
    batch.set(relRef, {
      id: relId,
      users,
      requesterId: me.id,
      addresseeId: target.id,
      requesterName: cleanStr(me.displayName, 40, 'عضو'),
      requesterAvatar: cleanStr(me.avatarUrl, 350000, ''),
      addresseeName: cleanStr(target.displayName, 40, 'عضو'),
      addresseeAvatar: cleanStr(target.avatarUrl, 350000, ''),
      relationType,
      status: 'pending',
      keepsakeId: cleanStr(keepsakeId, 64, STARTER_KEEPSAKE_ID),
      interactionPoints: 0,
      startedAtMs: 0,
      lastPulseA: '',
      lastPulseB: '',
      hiddenBy: [],
      isPublic: false,
      claimedRewards: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: `طلب علاقة جديد: ${spec.label}`,
      body: `أرسل لك ${cleanStr(me.displayName, 40, 'عضو')} طلب إنشاء علاقة (${spec.label}).`,
      type: 'relation',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && (error.message.includes('علاقة') || error.message.includes('طلب'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `relationships/${relId}`);
  }
}

export async function acceptRelationRequest(rel: Relationship, accepter: UserProfile): Promise<void> {
  if (rel.addresseeId !== accepter.id) {
    throw new Error('الموافقة متاحة لمستقبل الطلب فقط.');
  }
  const relRef = doc(db, 'relationships', rel.id);
  const spec = relationTypeSpec(rel.relationType);
  try {
    const batch = writeBatch(db);
    batch.update(relRef, {
      status: 'active',
      startedAtMs: Date.now(),
      isPublic: (rel.hiddenBy || []).length === 0,
      addresseeName: cleanStr(accepter.displayName, 40, rel.addresseeName),
      addresseeAvatar: cleanStr(accepter.avatarUrl, 350000, rel.addresseeAvatar),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: rel.requesterId,
      title: 'تمت الموافقة على العلاقة!',
      body: `وافق ${cleanStr(accepter.displayName, 40, 'شريكك')} على طلب علاقة (${spec.label}) وبدأ تذكاركما الآن.`,
      type: 'relation',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `relationships/${rel.id}`);
  }
}

export async function terminateRelation(
  rel: Relationship,
  actor: UserProfile
): Promise<void> {
  const relRef = doc(db, 'relationships', rel.id);
  const partnerId = rel.requesterId === actor.id ? rel.addresseeId : rel.requesterId;
  try {
    const batch = writeBatch(db);
    batch.delete(relRef);
    if (rel.status === 'active') {
      batch.set(doc(db, 'notifications', makeDocId('notif')), {
        userId: partnerId,
        title: 'تم إنهاء العلاقة',
        body: `قام ${cleanStr(actor.displayName, 40, 'الطرف الآخر')} بإنهاء العلاقة المشتركة.`,
        type: 'relation',
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `relationships/${rel.id}`);
  }
}

export async function updateRelationAppearance(params: {
  relId: string;
  keepsakeId: string;
  relationType: RelationType;
}): Promise<void> {
  const { relId, keepsakeId, relationType } = params;
  try {
    await updateDoc(doc(db, 'relationships', relId), {
      keepsakeId: cleanStr(keepsakeId, 64, STARTER_KEEPSAKE_ID),
      relationType,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `relationships/${relId}`);
  }
}

export async function toggleRelationPrivacy(rel: Relationship, myUid: string): Promise<boolean> {
  const relRef = doc(db, 'relationships', rel.id);
  const currentHidden = Array.isArray(rel.hiddenBy) ? rel.hiddenBy : [];
  const willHide = !currentHidden.includes(myUid);
  const nextHidden = willHide
    ? Array.from(new Set([...currentHidden, myUid])).slice(0, 2)
    : currentHidden.filter((id) => id !== myUid);

  try {
    await updateDoc(relRef, {
      hiddenBy: nextHidden,
      isPublic: rel.status === 'active' && nextHidden.length === 0,
      updatedAt: serverTimestamp(),
    });
    return willHide;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `relationships/${rel.id}`);
  }
}

export async function sendDailyRelationPulse(
  rel: Relationship,
  me: UserProfile
): Promise<{ xpAdded: number; newTotal: number }> {
  const today = new Date().toISOString().slice(0, 10);
  const relRef = doc(db, 'relationships', rel.id);
  const XP_GAIN = 35;

  try {
    let result = { xpAdded: XP_GAIN, newTotal: rel.interactionPoints + XP_GAIN };
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(relRef);
      if (!snap.exists()) throw new Error('لم تعد العلاقة موجودة.');
      const cur = snap.data() as Relationship;
      if (cur.status !== 'active') throw new Error('العلاقة غير مفعّلة بعد.');

      const isUserA = cur.users[0] === me.id;
      const alreadyPulsed = isUserA ? cur.lastPulseA === today : cur.lastPulseB === today;
      if (alreadyPulsed) {
        throw new Error('أرسلت نبضة التفاعل اليوم بالفعل! تفاعل بالرسائل أو الهدايا لرفع المستوى.');
      }

      const nextPts = Math.min(500000000, (cur.interactionPoints || 0) + XP_GAIN);
      const isRequester = cur.requesterId === me.id;
      tx.update(relRef, {
        interactionPoints: nextPts,
        lastPulseA: isUserA ? today : cur.lastPulseA || '',
        lastPulseB: !isUserA ? today : cur.lastPulseB || '',
        requesterName: isRequester ? cleanStr(me.displayName, 40, cur.requesterName) : cur.requesterName,
        requesterAvatar: isRequester ? cleanStr(me.avatarUrl, 350000, cur.requesterAvatar) : cur.requesterAvatar,
        addresseeName: !isRequester ? cleanStr(me.displayName, 40, cur.addresseeName) : cur.addresseeName,
        addresseeAvatar: !isRequester ? cleanStr(me.avatarUrl, 350000, cur.addresseeAvatar) : cur.addresseeAvatar,
        updatedAt: serverTimestamp(),
      });
      result = { xpAdded: XP_GAIN, newTotal: nextPts };
    });
    return result;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('اليوم') || error.message.includes('العلاقة'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `relationships/${rel.id}`);
  }
}

export async function claimRelationMilestone(
  rel: Relationship,
  meId: string,
  milestone: RelationMilestone
): Promise<number> {
  const relRef = doc(db, 'relationships', rel.id);
  const walletRef = doc(db, 'wallets', meId);
  const txRef = doc(db, 'transactions', makeDocId('tx'));
  const claimToken = `${meId}_L${milestone.level}`;

  try {
    await runTransaction(db, async (tx) => {
      const rSnap = await tx.get(relRef);
      const wSnap = await tx.get(walletRef);
      if (!rSnap.exists() || !wSnap.exists()) throw new Error('تعذر إتمام استلام المكافأة.');

      const r = rSnap.data() as Relationship;
      if (r.status !== 'active') throw new Error('العلاقة غير مفعّلة.');
      const prog = relationLevelProgress(r.interactionPoints || 0);
      if (prog.level < milestone.level) {
        throw new Error(`يتطلب الوصول إلى المستوى ${milestone.level} أولاً.`);
      }
      const claimed = Array.isArray(r.claimedRewards) ? r.claimedRewards : [];
      if (claimed.includes(claimToken)) {
        throw new Error('تم استلام هذه المكافأة مسبقاً.');
      }
      if (claimed.length >= 30) {
        throw new Error('تم بلوغ الحد الأقصى للمكافآت المسجلة.');
      }

      const curBal = (wSnap.data().balance as number) || 0;
      tx.update(relRef, {
        claimedRewards: [...claimed, claimToken],
        updatedAt: serverTimestamp(),
      });
      tx.update(walletRef, {
        balance: Math.min(500000000, curBal + milestone.coins),
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: meId,
        type: 'relation_reward',
        amount: milestone.coins,
        title: cleanStr(`مكافأة العلاقة: ${milestone.title}`, 120),
        details: `المستوى ${milestone.level}`,
        createdAt: serverTimestamp(),
      });
    });
    return milestone.coins;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('المستوى') ||
        error.message.includes('مسبقاً') ||
        error.message.includes('استلام'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `relationships/${rel.id}`);
  }
}

export async function incrementActiveRelationXP(
  userA: string,
  userB: string,
  delta: number
): Promise<void> {
  if (!userA || !userB || userA === userB) return;
  const safeDelta = Math.max(1, Math.min(5000, Math.floor(delta)));
  const relId = pairId(userA, userB);
  const relRef = doc(db, 'relationships', relId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(relRef);
      if (!snap.exists()) return;
      const cur = snap.data() as Relationship;
      if (cur.status !== 'active') return;
      const nextPts = Math.min(500000000, (cur.interactionPoints || 0) + safeDelta);
      tx.update(relRef, {
        interactionPoints: nextPts,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Silent non-blocking XP progression hook
  }
}

async function incrementRelationXpByConversation(
  conversationId: string,
  senderId: string,
  delta: number
): Promise<void> {
  try {
    const cSnap = await getDoc(doc(db, 'conversations', conversationId));
    if (!cSnap.exists()) return;
    const participants = (cSnap.data().participants as string[]) || [];
    const otherId = participants.find((id) => id !== senderId);
    if (otherId) {
      await incrementActiveRelationXP(senderId, otherId, delta);
    }
  } catch {
    // Silent non-blocking XP progression hook
  }
}

export function checkLiveDuelWinner(
  gameType: LiveDuelGameType,
  boardStr: string
): 'X' | 'O' | 'draw' | '' {
  if (gameType === 'xo') {
    const lines = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];
    for (const [a, b, c] of lines) {
      const ch = boardStr[a];
      if ((ch === 'X' || ch === 'O') && ch === boardStr[b] && ch === boardStr[c]) {
        return ch;
      }
    }
    return boardStr.includes('_') ? '' : 'draw';
  }

  // connect4: 6 rows x 7 cols = 42 cells (row 0 = top, row 5 = bottom)
  const rows = 6;
  const cols = 7;
  const cell = (r: number, c: number) => boardStr[r * cols + c] || '_';
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = cell(r, c);
      if (ch !== 'X' && ch !== 'O') continue;
      for (const [dr, dc] of dirs) {
        let ok = true;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || cell(nr, nc) !== ch) {
            ok = false;
            break;
          }
        }
        if (ok) return ch;
      }
    }
  }
  return boardStr.includes('_') ? '' : 'draw';
}

export async function createLiveDuel(params: {
  host: UserProfile;
  gameType: LiveDuelGameType;
  roomId?: string;
}): Promise<string> {
  const { host, gameType, roomId = '' } = params;
  const duelId = makeDocId('duel');
  const emptyBoard = '_'.repeat(gameType === 'xo' ? 9 : 42);
  try {
    await setDoc(doc(db, 'liveDuels', duelId), {
      id: duelId,
      gameType,
      roomId: cleanStr(roomId, 128, ''),
      hostId: host.id,
      hostName: cleanStr(host.displayName, 40, 'لاعب'),
      hostAvatar: cleanStr(host.avatarUrl, 350000, ''),
      guestId: '',
      guestName: '',
      guestAvatar: '',
      status: 'waiting',
      boardStr: emptyBoard,
      turn: 'X',
      winner: '',
      moveCount: 0,
      rewardClaimedBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return duelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `liveDuels/${duelId}`);
  }
}

export async function joinLiveDuel(duelId: string, guest: UserProfile): Promise<void> {
  const duelRef = doc(db, 'liveDuels', duelId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(duelRef);
      if (!snap.exists()) throw new Error('لم تعد طاولة التحدي متاحة.');
      const cur = snap.data() as LiveDuel;
      if (cur.hostId === guest.id) return;
      if (cur.status !== 'waiting' || cur.guestId) {
        throw new Error('انضم لاعب آخر إلى هذه الطاولة بالفعل.');
      }
      tx.update(duelRef, {
        guestId: guest.id,
        guestName: cleanStr(guest.displayName, 40, 'خصم'),
        guestAvatar: cleanStr(guest.avatarUrl, 350000, ''),
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('طاولة') || error.message.includes('لاعب'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `liveDuels/${duelId}`);
  }
}

export async function playLiveDuelMove(params: {
  duelId: string;
  uid: string;
  indexOrCol: number;
}): Promise<void> {
  const { duelId, uid, indexOrCol } = params;
  const duelRef = doc(db, 'liveDuels', duelId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(duelRef);
      if (!snap.exists()) throw new Error('التحدي غير موجود.');
      const cur = snap.data() as LiveDuel;
      if (cur.status !== 'active') return;

      const myPiece: 'X' | 'O' | null =
        cur.hostId === uid ? 'X' : cur.guestId === uid ? 'O' : null;
      if (!myPiece || cur.turn !== myPiece) return;

      const chars = cur.boardStr.split('');
      let targetIdx = -1;
      if (cur.gameType === 'xo') {
        if (indexOrCol < 0 || indexOrCol >= 9 || chars[indexOrCol] !== '_') return;
        targetIdx = indexOrCol;
      } else {
        // connect4 drop into column 0..6
        const col = indexOrCol;
        if (col < 0 || col >= 7) return;
        for (let r = 5; r >= 0; r--) {
          const idx = r * 7 + col;
          if (chars[idx] === '_') {
            targetIdx = idx;
            break;
          }
        }
        if (targetIdx < 0) return;
      }

      chars[targetIdx] = myPiece;
      const nextBoardStr = chars.join('');
      const winner = checkLiveDuelWinner(cur.gameType, nextBoardStr);
      const isFinished = winner !== '';

      tx.update(duelRef, {
        boardStr: nextBoardStr,
        turn: myPiece === 'X' ? 'O' : 'X',
        status: isFinished ? 'finished' : 'active',
        winner,
        moveCount: (cur.moveCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveDuels/${duelId}`);
  }
}

export async function rematchLiveDuel(duelId: string): Promise<void> {
  const duelRef = doc(db, 'liveDuels', duelId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(duelRef);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveDuel;
      if (cur.status !== 'finished' || !cur.guestId) return;
      tx.update(duelRef, {
        boardStr: '_'.repeat(cur.gameType === 'xo' ? 9 : 42),
        turn: 'X',
        status: 'active',
        winner: '',
        moveCount: 0,
        rewardClaimedBy: [],
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveDuels/${duelId}`);
  }
}

export async function forfeitOrCancelLiveDuel(duelId: string, uid: string): Promise<void> {
  const duelRef = doc(db, 'liveDuels', duelId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(duelRef);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveDuel;
      if (cur.status === 'waiting' && cur.hostId === uid) {
        tx.delete(duelRef);
        return;
      }
      if (cur.status === 'active' && (cur.hostId === uid || cur.guestId === uid)) {
        tx.update(duelRef, {
          status: 'finished',
          winner: cur.hostId === uid ? 'O' : 'X',
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `liveDuels/${duelId}`);
  }
}

export async function claimLiveDuelReward(params: {
  duel: LiveDuel;
  profile: UserProfile;
}): Promise<{ coinsEarned: number; vipPointsEarned: number } | null> {
  const { duel, profile } = params;
  if (duel.status !== 'finished') return null;
  const myPiece: 'X' | 'O' | null =
    duel.hostId === profile.id ? 'X' : duel.guestId === profile.id ? 'O' : null;
  if (!myPiece) return null;
  if ((duel.rewardClaimedBy || []).includes(profile.id)) return null;

  const outcome: GameOutcome =
    duel.winner === 'draw' ? 'draw' : duel.winner === myPiece ? 'win' : 'loss';

  const duelRef = doc(db, 'liveDuels', duel.id);
  let canRecord = false;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(duelRef);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveDuel;
      const claimed = Array.isArray(cur.rewardClaimedBy) ? cur.rewardClaimedBy : [];
      if (cur.status !== 'finished' || claimed.includes(profile.id)) return;
      tx.update(duelRef, {
        rewardClaimedBy: [...claimed, profile.id],
        updatedAt: serverTimestamp(),
      });
      canRecord = true;
    });
  } catch {
    return null;
  }

  if (!canRecord) return null;
  return await recordGameMatch({
    profile,
    gameType: duel.gameType,
    outcome,
    roomId: duel.roomId || '',
  });
}

export async function placeFfCatBet(params: {
  uid: string;
  catName: string;
  betAmount: number;
  multiplier: number;
  won: boolean;
}): Promise<{ newBalance: number; payout: number; netDelta: number }> {
  const { uid, catName, betAmount, multiplier, won } = params;
  const safeBet = Math.max(10, Math.min(100000, Math.floor(betAmount)));
  const payout = won ? Math.round(safeBet * multiplier) : 0;
  const netDelta = payout - safeBet;

  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', makeDocId('tx'));

  let newBalance = 0;

  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) {
        throw new Error('لم يتم العثور على محفظتك، أعد المحاولة.');
      }
      const curBalance = (wSnap.data().balance as number) || 0;
      if (curBalance < safeBet) {
        throw new Error('رصيدك لا يكفي لإتمام هذا الرهان.');
      }

      newBalance = Math.min(500000000, Math.max(0, curBalance + netDelta));

      tx.update(walletRef, {
        balance: newBalance,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: uid,
        type: 'game_bet',
        amount: netDelta,
        title: won ? 'فوز في سباق ff cat' : 'رهان في سباق ff cat',
        details: cleanStr(
          `${catName} · رهان ${safeBet.toLocaleString('en-US')} ×${multiplier}`,
          240
        ),
        createdAt: serverTimestamp(),
      });
    });

    return { newBalance, payout, netDelta };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('رصيدك') || error.message.includes('محفظتك'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
  }
}

export async function deleteReadNotifications(notifIds: string[]): Promise<void> {
  if (notifIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    notifIds.slice(0, 45).forEach((id) => {
      batch.delete(doc(db, 'notifications', id));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'notifications');
  }
}

export async function sendRoomInviteNotification(params: {
  sender: UserProfile;
  targetUserId: string;
  roomId: string;
  roomTitle: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'notifications', makeDocId('notif')), {
      userId: params.targetUserId,
      title: 'دعوة للانضمام إلى غرفة صوتية',
      body: cleanStr(`${params.sender.displayName} يدعوك للانضمام إلى "${params.roomTitle}".`, 300),
      type: 'room',
      severity: 'info',
      roomId: cleanStr(params.roomId, 128),
      senderId: cleanStr(params.sender.id, 128),
      actionLabel: 'دخول الغرفة',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export function subscribeSecurityConfig(
  onChange: (cfg: SecurityConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'system', 'securityConfig'),
    (snap) => {
      if (!snap.exists()) {
        onChange(DEFAULT_SECURITY_CONFIG);
        return;
      }
      const data = snap.data() as Partial<SecurityConfig>;
      onChange({
        antiSpamEnabled: Boolean(data.antiSpamEnabled ?? DEFAULT_SECURITY_CONFIG.antiSpamEnabled),
        maxMessagesPer10s: Number.isFinite(Number(data.maxMessagesPer10s))
          ? Math.max(2, Math.min(20, Math.round(Number(data.maxMessagesPer10s))))
          : DEFAULT_SECURITY_CONFIG.maxMessagesPer10s,
        autoMuteSeconds: Number.isFinite(Number(data.autoMuteSeconds))
          ? Math.max(10, Math.min(600, Math.round(Number(data.autoMuteSeconds))))
          : DEFAULT_SECURITY_CONFIG.autoMuteSeconds,
        blockDuplicateMessages: Boolean(
          data.blockDuplicateMessages ?? DEFAULT_SECURITY_CONFIG.blockDuplicateMessages
        ),
        blockExternalLinks: Boolean(
          data.blockExternalLinks ?? DEFAULT_SECURITY_CONFIG.blockExternalLinks
        ),
        autoBanStrikeLimit: Number.isFinite(Number(data.autoBanStrikeLimit))
          ? Math.max(2, Math.min(10, Math.round(Number(data.autoBanStrikeLimit))))
          : DEFAULT_SECURITY_CONFIG.autoBanStrikeLimit,
        updatedBy: data.updatedBy,
        updatedAt: data.updatedAt,
      });
    },
    () => {
      onChange(DEFAULT_SECURITY_CONFIG);
    }
  );
}

export async function adminUpdateSecurityConfig(params: {
  actor: UserProfile;
  config: Omit<SecurityConfig, 'updatedBy' | 'updatedAt'>;
}): Promise<void> {
  const { actor, config } = params;
  const normalized = {
    antiSpamEnabled: Boolean(config.antiSpamEnabled),
    maxMessagesPer10s: Math.max(2, Math.min(20, Math.round(config.maxMessagesPer10s))),
    autoMuteSeconds: Math.max(10, Math.min(600, Math.round(config.autoMuteSeconds))),
    blockDuplicateMessages: Boolean(config.blockDuplicateMessages),
    blockExternalLinks: Boolean(config.blockExternalLinks),
    autoBanStrikeLimit: Math.max(2, Math.min(10, Math.round(config.autoBanStrikeLimit))),
    updatedBy: actor.id,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'system', 'securityConfig'), normalized);
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'تحديث سياسة الحماية',
      targetId: 'securityConfig',
      targetName: 'حماية السبام والأمان',
      details: cleanStr(
        `السبام: ${normalized.antiSpamEnabled ? 'مفعّل' : 'متوقف'} · الحد: ${normalized.maxMessagesPer10s}/10ث · تهدئة: ${normalized.autoMuteSeconds}ث · سقف الإنذارات: ${normalized.autoBanStrikeLimit}`,
        240
      ),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system/securityConfig');
  }
}

export function subscribeStaffPermissions(
  targetId: 'moderator' | 'member',
  onChange: (perms: AppPermissionFlags) => void
): () => void {
  return onSnapshot(
    doc(db, 'staffPermissions', targetId),
    (snap) => {
      if (!snap.exists()) {
        onChange(ROLE_DEFAULT_PERMISSIONS[targetId]);
        return;
      }
      const d = snap.data() as Partial<AppPermissionFlags>;
      const fallback = ROLE_DEFAULT_PERMISSIONS[targetId];
      onChange({
        canManageReports: Boolean(d.canManageReports ?? fallback.canManageReports),
        canIssueWarnings: Boolean(d.canIssueWarnings ?? fallback.canIssueWarnings),
        canBanUsers: Boolean(d.canBanUsers ?? fallback.canBanUsers),
        canManageRooms: Boolean(d.canManageRooms ?? fallback.canManageRooms),
        canEditVipAndCoins: Boolean(d.canEditVipAndCoins ?? fallback.canEditVipAndCoins),
        canEditRolesAndBanners: Boolean(d.canEditRolesAndBanners ?? fallback.canEditRolesAndBanners),
        canEditPublicId: Boolean(d.canEditPublicId ?? fallback.canEditPublicId),
        canManageSecurityPolicy: Boolean(d.canManageSecurityPolicy ?? fallback.canManageSecurityPolicy),
        canViewAuditLog: Boolean(d.canViewAuditLog ?? fallback.canViewAuditLog),
      });
    },
    () => {
      onChange(ROLE_DEFAULT_PERMISSIONS[targetId]);
    }
  );
}

export async function adminUpdateStaffPermissions(params: {
  actor: UserProfile;
  targetId: 'moderator' | 'member';
  permissions: AppPermissionFlags;
}): Promise<void> {
  const { actor, targetId, permissions } = params;
  const label = targetId === 'moderator' ? 'رتبة المشرفين' : 'رتبة الأعضاء';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staffPermissions', targetId), {
      targetId,
      canManageReports: Boolean(permissions.canManageReports),
      canIssueWarnings: Boolean(permissions.canIssueWarnings),
      canBanUsers: Boolean(permissions.canBanUsers),
      canManageRooms: Boolean(permissions.canManageRooms),
      canEditVipAndCoins: Boolean(permissions.canEditVipAndCoins),
      canEditRolesAndBanners: Boolean(permissions.canEditRolesAndBanners),
      canEditPublicId: Boolean(permissions.canEditPublicId),
      canManageSecurityPolicy: Boolean(permissions.canManageSecurityPolicy),
      canViewAuditLog: Boolean(permissions.canViewAuditLog),
      updatedBy: actor.id,
      updatedAt: serverTimestamp(),
    });
    const enabledCount = Object.values(permissions).filter(Boolean).length;
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'تحديث صلاحيات الرتب',
      targetId,
      targetName: label,
      details: cleanStr(`تفعيل ${enabledCount} من أصل 9 صلاحيات إدارية لـ ${label}`, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staffPermissions/${targetId}`);
  }
}

export const WARNING_SEVERITY_LABELS: Record<WarningSeverity, string> = {
  notice: 'تنبيه ودي',
  warning: 'إنذار رسمي',
  strike: 'مخالفة مسجلة',
  temp_ban: 'إيقاف مؤقت',
};

export async function adminIssueUserWarning(params: {
  actor: UserProfile;
  target: UserProfile;
  severity: WarningSeverity;
  category: WarningCategory;
  reason: string;
  autoBanStrikeLimit?: number;
}): Promise<{ strikeNumber: number; autoBanned: boolean }> {
  const { actor, target, severity, category } = params;
  const cleanedReason = cleanStr(params.reason, 240, 'مخالفة سياسات الاستخدام والمجتمع');
  const limitCount = Math.max(2, Math.min(10, Math.round(params.autoBanStrikeLimit || 3)));

  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'userWarnings'),
        where('userId', '==', target.id),
        where('isActive', '==', true),
        limit(20)
      )
    );
    const activeCount = existingSnap.size;
    const nextStrikeNumber = Math.min(10, activeCount + 1);
    const shouldAutoBan =
      severity === 'temp_ban' ||
      (severity === 'strike' && nextStrikeNumber >= limitCount && target.role !== 'admin');

    const batch = writeBatch(db);
    batch.set(doc(db, 'userWarnings', makeDocId('wrn')), {
      userId: target.id,
      issuerId: actor.id,
      issuerName: cleanStr(actor.displayName, 40, 'الإدارة'),
      severity,
      category,
      reason: cleanedReason,
      strikeNumber: nextStrikeNumber,
      isActive: true,
      createdAt: serverTimestamp(),
    });

    if (shouldAutoBan) {
      batch.update(doc(db, 'profiles', target.id), {
        isBanned: true,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: target.id,
      title: shouldAutoBan
        ? 'تم إيقاف الحساب تلقائياً'
        : `${WARNING_SEVERITY_LABELS[severity]} (#${nextStrikeNumber})`,
      body: cleanStr(
        shouldAutoBan
          ? `السبب: ${cleanedReason}. تم الوصول للحد الأقصى للإنذارات (${nextStrikeNumber}/${limitCount}).`
          : `السبب: ${cleanedReason}. يرجى الالتزام بقواعد المجتمع لتجنب تصعيد الإجراء.`,
        300
      ),
      type: shouldAutoBan ? 'security' : 'warning',
      severity: shouldAutoBan || severity === 'strike' ? 'critical' : 'warning',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: shouldAutoBan ? 'إنذار وتصعيد حظر' : `إصدار ${WARNING_SEVERITY_LABELS[severity]}`,
      targetId: target.id,
      targetName: cleanStr(target.displayName, 60, 'عضو'),
      details: cleanStr(
        `المخالفة #${nextStrikeNumber} (${category}): ${cleanedReason}${shouldAutoBan ? ' — تم تفعيل الإيقاف التلقائي' : ''}`,
        240
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { strikeNumber: nextStrikeNumber, autoBanned: shouldAutoBan };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'userWarnings');
  }
}

export async function adminRevokeUserWarning(params: {
  actor: UserProfile;
  warning: UserWarning;
  targetName: string;
}): Promise<void> {
  const { actor, warning, targetName } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'userWarnings', warning.id), { isActive: false });
    batch.set(doc(db, 'notifications', makeDocId('notif')), {
      userId: warning.userId,
      title: 'إلغاء إنذار سابق',
      body: cleanStr(`قامت الإدارة بإلغاء الإنذار السابق (${warning.reason}).`, 300),
      type: 'security',
      severity: 'info',
      isRead: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminLogs', makeDocId('adm')), {
      actorId: actor.id,
      actorName: cleanStr(actor.displayName, 40, 'الإدارة'),
      action: 'إلغاء إنذار',
      targetId: warning.userId,
      targetName: cleanStr(targetName, 60, 'عضو'),
      details: cleanStr(`إلغاء المخالفة #${warning.strikeNumber}: ${warning.reason}`, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `userWarnings/${warning.id}`);
  }
}

export function subscribeUserWarnings(
  userId: string,
  onChange: (warnings: UserWarning[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'userWarnings'), where('userId', '==', userId), limit(30)),
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Omit<UserWarning, 'id'>), id: d.id }))
        .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
      onChange(items);
    },
    () => {
      onChange([]);
    }
  );
}

export function subscribeRecentWarnings(
  onChange: (warnings: UserWarning[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'userWarnings'), orderBy('createdAt', 'desc'), limit(40)),
    (snap) => {
      onChange(
        snap.docs.map((d) => ({ ...(d.data() as Omit<UserWarning, 'id'>), id: d.id }))
      );
    },
    () => {
      onChange([]);
    }
  );
}

function sanitizeSafeDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : makeDocId(fallbackPrefix);
}

export async function debitFarmBetToWallet(params: {
  uid: string;
  amount: number;
  roundId: number;
  ticketId: string;
  betLabel: string;
}): Promise<void> {
  const safeAmount = Math.min(10_000_000, Math.max(0, Math.floor(params.amount)));
  if (!params.uid || safeAmount <= 0) return;

  const walletRef = doc(db, 'wallets', params.uid);
  const txDocId = sanitizeSafeDocId(`fb_${params.ticketId}`, 'fb');
  const txRef = doc(db, 'transactions', txDocId);

  try {
    await runTransaction(db, async (tx) => {
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) return;

      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) {
        throw new Error('تعذر العثور على المحفظة.');
      }

      const curBal = (wSnap.data().balance as number) || 0;
      if (curBal < safeAmount) {
        throw new Error('رصيدك لا يكفي لهذا الرهان.');
      }

      tx.update(walletRef, {
        balance: curBal - safeAmount,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: params.uid,
        type: 'game_bet',
        amount: -safeAmount,
        title: 'رهان لعبة المزرعة',
        details: cleanStr(
          `جولة #${params.roundId} — ${params.betLabel}`,
          240,
          `جولة #${params.roundId}`
        ),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('رصيدك') || error.message.includes('المحفظة'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `wallets/${params.uid}`);
  }
}

export async function creditFarmWinToWallet(params: {
  profile: UserProfile;
  voucher: FarmClaimVoucher;
  outcomeName: string;
  roomId?: string;
}): Promise<number> {
  const uid = params.profile.id;
  const safePayout = Math.min(10_000_000, Math.max(0, Math.floor(params.voucher.payout)));
  if (!uid || safePayout <= 0) return 0;

  const walletRef = doc(db, 'wallets', uid);
  const txDocId = sanitizeSafeDocId(`fw_${params.voucher.roundId}_${uid}`, 'fw');
  const txRef = doc(db, 'transactions', txDocId);
  let creditedAmount = 0;

  try {
    await runTransaction(db, async (tx) => {
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) return;

      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) return;

      const curBal = (wSnap.data().balance as number) || 0;
      const nextBal = Math.min(500_000_000, curBal + safePayout);
      const actualAdded = Math.max(0, nextBal - curBal);

      tx.update(walletRef, {
        balance: nextBal,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: uid,
        type: 'game_win',
        amount: safePayout,
        title:
          params.voucher.jackpotWon > 0
            ? 'ربح الجائزة الكبرى — المزرعة'
            : 'أرباح لعبة المزرعة',
        details: cleanStr(
          params.voucher.jackpotWon > 0
            ? `جولة #${params.voucher.roundId} (${params.outcomeName}) + وعاء ${params.voucher.jackpotWon.toLocaleString('en-US')}`
            : `جولة #${params.voucher.roundId} — ${params.outcomeName}`,
          240,
          `جولة #${params.voucher.roundId}`
        ),
        createdAt: serverTimestamp(),
      });
      creditedAmount = actualAdded > 0 ? safePayout : 0;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
  }

  const cleanRoomId = cleanStr(params.roomId, 128, '');
  const isBigWin =
    safePayout >= FARM_JACKPOT_CONFIG.bigWinThreshold || params.voucher.jackpotWon > 0;
  if (creditedAmount > 0 && cleanRoomId && isBigWin) {
    try {
      const msgDocId = sanitizeSafeDocId(`farmwin_${params.voucher.roundId}_${uid}`, 'farmwin');
      const playerName = cleanStr(params.profile.displayName, 40, 'لاعب');
      const text =
        params.voucher.jackpotWon > 0
          ? `🏆 اقتنص ${playerName} الجائزة الكبرى في لعبة المزرعة (${params.outcomeName}) وربح ${safePayout.toLocaleString('en-US')} عملة!`
          : `🌾 فوز كبير! حقق ${playerName} ${safePayout.toLocaleString('en-US')} عملة في لعبة المزرعة (${params.outcomeName})`;
      await setDoc(doc(db, 'voiceRooms', cleanRoomId, 'messages', msgDocId), {
        senderId: uid,
        senderName: playerName,
        senderVipLevel: vipLevelFor(params.profile.vipPoints),
        text: cleanStr(text, 500, 'فوز كبير في لعبة المزرعة!'),
        type: 'system',
        giftName: 'farm_big_win',
        giftCoins: safePayout,
        recipientName: '',
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking: wallet payout has already succeeded even if user left the room
    }
  }

  return creditedAmount;
}
