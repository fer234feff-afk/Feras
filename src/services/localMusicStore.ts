export interface RoomTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  fileSizeBytes: number;
  objectUrl: string;
  addedAtMs: number;
}

interface StoredTrackRecord {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  fileSizeBytes: number;
  blob: Blob;
  addedAtMs: number;
}

const DB_NAME = 'fff_ksa_local_music';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

function openMusicDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open music DB'));
  });
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function cleanTrackTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '').trim();
  return withoutExt || 'مقطع صوتي';
}

function buildTrackSubtitle(file: File): string {
  const extMatch = file.name.match(/\.([^/.]+)$/);
  const ext = extMatch ? extMatch[1].toUpperCase() : 'AUDIO';
  const size = formatFileSize(file.size);
  return size ? `${ext} · ${size}` : ext;
}

function probeAudioDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    let settled = false;
    const finish = (val: number) => {
      if (settled) return;
      settled = true;
      audio.removeAttribute('src');
      audio.load();
      resolve(Number.isFinite(val) && val > 0 ? Math.round(val) : 0);
    };
    const timeout = window.setTimeout(() => finish(0), 2500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timeout);
      finish(0);
    };
    audio.src = objectUrl;
  });
}

export async function loadLocalTracks(): Promise<RoomTrack[]> {
  try {
    const db = await openMusicDb();
    const records = await new Promise<StoredTrackRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredTrackRecord[]) || []);
      req.onerror = () => reject(req.error || new Error('Failed to read tracks'));
    });
    db.close();
    return records
      .sort((a, b) => b.addedAtMs - a.addedAtMs)
      .map((r) => ({
        id: r.id,
        title: r.title,
        artist: r.artist,
        durationSec: r.durationSec,
        fileSizeBytes: r.fileSizeBytes,
        objectUrl: URL.createObjectURL(r.blob),
        addedAtMs: r.addedAtMs,
      }));
  } catch {
    return [];
  }
}

export async function addLocalAudioFiles(files: FileList | File[]): Promise<RoomTrack[]> {
  const fileArr = Array.from(files).filter((f) => {
    if (f.type.startsWith('audio/')) return true;
    return /\.(mp3|m4a|wav|aac|ogg|flac|opus|webm)$/i.test(f.name);
  });

  if (fileArr.length === 0) {
    throw new Error('الرجاء اختيار ملفات صوتية صالحة (مثل MP3 أو M4A أو WAV).');
  }

  const created: StoredTrackRecord[] = [];
  for (const file of fileArr) {
    const tempUrl = URL.createObjectURL(file);
    const durationSec = await probeAudioDuration(tempUrl);
    URL.revokeObjectURL(tempUrl);

    const id = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    created.push({
      id,
      title: cleanTrackTitle(file.name),
      artist: buildTrackSubtitle(file),
      durationSec,
      fileSizeBytes: file.size,
      blob: file,
      addedAtMs: Date.now(),
    });
  }

  try {
    const db = await openMusicDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const rec of created) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save tracks'));
    });
    db.close();
  } catch {
    // Private browsing or quota fallback: tracks still play in current session via objectUrl
  }

  return created.map((r) => ({
    id: r.id,
    title: r.title,
    artist: r.artist,
    durationSec: r.durationSec,
    fileSizeBytes: r.fileSizeBytes,
    objectUrl: URL.createObjectURL(r.blob),
    addedAtMs: r.addedAtMs,
  }));
}

export async function removeLocalTrack(trackId: string): Promise<void> {
  try {
    const db = await openMusicDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete track'));
    });
    db.close();
  } catch {
    // Ignore storage error
  }
}
