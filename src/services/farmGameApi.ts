import { auth } from '../firebase';
import type {
  FarmBetTicket,
  FarmClaimVoucher,
  FarmGlobalSnapshot,
  FarmPlaceBetPayload,
} from '../types/farmGame';

async function getOptionalIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(false);
  } catch {
    return null;
  }
}

async function getRequiredIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول أولاً.');
  }
  return user.getIdToken(false);
}

export function buildFarmWebSocketUrl(idToken?: string | null): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = `${proto}//${window.location.host}/ws/farm`;
  if (idToken && idToken.trim()) {
    return `${base}?token=${encodeURIComponent(idToken.trim())}`;
  }
  return base;
}

export async function fetchFarmGlobalState(): Promise<FarmGlobalSnapshot> {
  const token = await getOptionalIdToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch('/api/farm/state', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    snapshot?: FarmGlobalSnapshot;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.snapshot) {
    throw new Error(data.error || 'تعذر جلب حالة جولة لعبة المزرعة.');
  }
  return data.snapshot;
}

export async function placeFarmBet(
  payload: FarmPlaceBetPayload
): Promise<{ ticket: FarmBetTicket; snapshot: FarmGlobalSnapshot }> {
  const token = await getRequiredIdToken();
  const resp = await fetch('/api/farm/bet', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    ticket?: FarmBetTicket;
    snapshot?: FarmGlobalSnapshot;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.ticket || !data.snapshot) {
    throw new Error(data.error || 'تعذر تسجيل الرهان في الجولة الحالية.');
  }
  return { ticket: data.ticket, snapshot: data.snapshot };
}

export async function claimFarmRoundVoucher(roundId: number): Promise<FarmClaimVoucher> {
  const token = await getRequiredIdToken();
  const resp = await fetch('/api/farm/claim', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ roundId }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    voucher?: FarmClaimVoucher;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.voucher) {
    throw new Error(data.error || 'تعذر التحقق من مكاسب الجولة.');
  }
  return data.voucher;
}
