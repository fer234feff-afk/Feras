import { DEFAULT_SECURITY_CONFIG, SecurityConfig } from '../types/app';

export interface SpamCheckResult {
  allowed: boolean;
  reason?: string;
  cooldownSec?: number;
  triggeredStrike?: boolean;
  code?: 'cooldown' | 'burst' | 'duplicate' | 'link' | 'flood';
}

interface RoomSpamBucket {
  timestamps: number[];
  recentTexts: Array<{ text: string; at: number }>;
  mutedUntilMs: number;
  strikes: number;
  lastStrikeAtMs: number;
}

const roomBuckets = new Map<string, RoomSpamBucket>();

const EXTERNAL_LINK_RE =
  /(https?:\/\/|www\.|t\.me\/|discord\.gg\/|bit\.ly\/|tinyurl\.com\/|wa\.me\/|chat\.whatsapp\.com\/)/i;
const EXCESSIVE_REPEAT_RE = /(.)\1{9,}/u;

function normalizeTextForSpam(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip Arabic diacritics & tatweel
    .replace(/\s+/g, ' ')
    .trim();
}

function getBucket(roomId: string): RoomSpamBucket {
  let bucket = roomBuckets.get(roomId);
  if (!bucket) {
    bucket = {
      timestamps: [],
      recentTexts: [],
      mutedUntilMs: 0,
      strikes: 0,
      lastStrikeAtMs: 0,
    };
    roomBuckets.set(roomId, bucket);
  }
  return bucket;
}

export function getRoomSpamCooldownRemaining(roomId: string): number {
  const bucket = roomBuckets.get(roomId);
  if (!bucket) return 0;
  const remaining = Math.ceil((bucket.mutedUntilMs - Date.now()) / 1000);
  return remaining > 0 ? remaining : 0;
}

export function checkMessageAgainstAntiSpam(
  roomId: string,
  rawText: string,
  config: SecurityConfig = DEFAULT_SECURITY_CONFIG,
  isExemptStaff = false
): SpamCheckResult {
  if (!config.antiSpamEnabled || isExemptStaff) {
    return { allowed: true };
  }

  const now = Date.now();
  const bucket = getBucket(roomId);

  // Decay strikes after 10 minutes of clean behavior
  if (bucket.strikes > 0 && now - bucket.lastStrikeAtMs > 10 * 60 * 1000) {
    bucket.strikes = 0;
  }

  if (bucket.mutedUntilMs > now) {
    const cooldownSec = Math.max(1, Math.ceil((bucket.mutedUntilMs - now) / 1000));
    return {
      allowed: false,
      code: 'cooldown',
      cooldownSec,
      reason: `تم إيقاف الإرسال مؤقتاً لحماية الغرفة من السبام (${cooldownSec} ثانية متبقية).`,
    };
  }

  const trimmed = rawText.trim();
  const normalized = normalizeTextForSpam(trimmed);

  // Prune old timestamps (10s window) & recent texts (20s window)
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < 10_000);
  bucket.recentTexts = bucket.recentTexts.filter((entry) => now - entry.at < 20_000);

  const registerViolation = (
    code: SpamCheckResult['code'],
    baseMessage: string
  ): SpamCheckResult => {
    bucket.strikes += 1;
    bucket.lastStrikeAtMs = now;
    const baseMute = Math.max(10, Math.min(600, config.autoMuteSeconds || 30));
    const multiplier = Math.min(4, bucket.strikes);
    const muteSec = baseMute * multiplier;
    bucket.mutedUntilMs = now + muteSec * 1000;
    return {
      allowed: false,
      code,
      cooldownSec: muteSec,
      triggeredStrike: true,
      reason: `${baseMessage} تم تفعيل تهدئة تلقائية لمدة ${muteSec} ثانية (مخالفة ${bucket.strikes}).`,
    };
  };

  if (config.blockExternalLinks && EXTERNAL_LINK_RE.test(trimmed)) {
    return registerViolation('link', 'الروابط الخارجية غير مسموحة في دردشة الغرف لحماية الأعضاء.');
  }

  if (EXCESSIVE_REPEAT_RE.test(trimmed)) {
    return registerViolation('flood', 'الرسالة تحتوي على تكرار مفرط للأحرف.');
  }

  if (config.blockDuplicateMessages && normalized.length >= 2) {
    const duplicateCount = bucket.recentTexts.filter((e) => e.text === normalized).length;
    if (duplicateCount >= 2) {
      return registerViolation('duplicate', 'تم رصد تكرار نفس الرسالة عدة مرات بشكل متتالي.');
    }
  }

  const maxPer10s = Math.max(2, Math.min(20, config.maxMessagesPer10s || 5));
  if (bucket.timestamps.length >= maxPer10s) {
    return registerViolation('burst', 'تجاوزت الحد المسموح لعدد الرسائل المتتالية.');
  }

  // Record accepted message
  bucket.timestamps.push(now);
  bucket.recentTexts.push({ text: normalized, at: now });

  return { allowed: true };
}

export function resetRoomSpamState(roomId: string): void {
  roomBuckets.delete(roomId);
}
