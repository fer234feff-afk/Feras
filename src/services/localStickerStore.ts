export interface CustomSticker {
  id: string;
  ownerUid: string;
  dataUrl: string;
  isGif: boolean;
  addedAtMs: number;
}

const DB_NAME = 'fff_ksa_custom_stickers';
const DB_VERSION = 1;
const STORE_NAME = 'stickers';
const MAX_STICKERS_PER_USER = 30;

function openStickerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('ownerUid', 'ownerUid', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open sticker DB'));
  });
}

export async function loadLocalStickers(ownerUid: string): Promise<CustomSticker[]> {
  if (!ownerUid) return [];
  try {
    const db = await openStickerDb();
    const records = await new Promise<CustomSticker[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.index('ownerUid').getAll(ownerUid);
      req.onsuccess = () => resolve((req.result as CustomSticker[]) || []);
      req.onerror = () => reject(req.error || new Error('Failed to load stickers'));
    });
    db.close();
    return records.sort((a, b) => b.addedAtMs - a.addedAtMs);
  } catch {
    return [];
  }
}

export async function saveLocalSticker(params: {
  ownerUid: string;
  dataUrl: string;
  isGif: boolean;
}): Promise<CustomSticker> {
  const existing = await loadLocalStickers(params.ownerUid);
  if (existing.length >= MAX_STICKERS_PER_USER) {
    throw new Error(`وصلت للحد الأقصى للملصقات المحفوظة (${MAX_STICKERS_PER_USER} ملصق). احذف أحدها لإضافة جديد.`);
  }

  const record: CustomSticker = {
    id: `cstk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    ownerUid: params.ownerUid,
    dataUrl: params.dataUrl,
    isGif: params.isGif,
    addedAtMs: Date.now(),
  };

  try {
    const db = await openStickerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save sticker'));
    });
    db.close();
  } catch {
    // Session-only fallback if storage is unavailable
  }

  return record;
}

export async function removeLocalSticker(stickerId: string): Promise<void> {
  try {
    const db = await openStickerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(stickerId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete sticker'));
    });
    db.close();
  } catch {
    // Ignore storage error
  }
}
