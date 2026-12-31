import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { importX509, jwtVerify } from 'jose';
import { AccessToken, RoomServiceClient, TrackType } from 'livekit-server-sdk';
import { attachFarmGameEngine } from './src/server/farmGameEngine';

dotenv.config();

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): { projectId: string; databaseId: string } {
  const envProject = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const envDb = (process.env.FIRESTORE_DATABASE_ID || '').trim();
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return {
      projectId: envProject || (parsed.projectId || '').trim(),
      databaseId: envDb || (parsed.firestoreDatabaseId || '(default)').trim() || '(default)',
    };
  } catch {
    return {
      projectId: envProject,
      databaseId: envDb || '(default)',
    };
  }
}

const { projectId: FIREBASE_PROJECT_ID, databaseId: FIRESTORE_DATABASE_ID } =
  loadFirebaseAppletConfig();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

async function getFirebaseCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAtMs && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const resp = await fetch(GOOGLE_CERTS_URL, {
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAtMs = now + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase projectId is not configured on the server');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }

  const headerJson = Buffer.from(parts[0], 'base64url').toString('utf8');
  const header = JSON.parse(headerJson) as { alg?: string; kid?: string };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid');
  }

  const certs = await getFirebaseCerts();
  let pem = certs[header.kid];
  if (!pem) {
    certsExpiresAtMs = 0;
    const refreshed = await getFirebaseCerts();
    pem = refreshed[header.kid];
  }
  if (!pem) {
    throw new Error('Unknown signing key id');
  }

  const publicKey = await importX509(pem, 'RS256');
  const { payload } = await jwtVerify(idToken, publicKey, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    throw new Error('Invalid subject claim');
  }

  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailVerified = payload.email_verified === true;
  return { uid, email, emailVerified };
}

function cleanEnvVal(val: string | undefined): string {
  const trimmed = (val || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getLiveKitConfig() {
  const envUrl = cleanEnvVal(process.env.LIVEKIT_URL);
  const envApiKey = cleanEnvVal(process.env.LIVEKIT_API_KEY);
  const envApiSecret = cleanEnvVal(process.env.LIVEKIT_API_SECRET);

  const url =
    envUrl && !envUrl.includes('MY_LIVEKIT') && !envUrl.includes('your-project')
      ? envUrl.replace(/\/+$/, '').replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://')
      : '';

  const apiKey = envApiKey && !envApiKey.includes('MY_LIVEKIT') ? envApiKey : '';
  const apiSecret = envApiSecret && !envApiSecret.includes('MY_LIVEKIT') ? envApiSecret : '';

  const configured = Boolean(url) && Boolean(apiKey) && Boolean(apiSecret);

  return { url, apiKey, apiSecret, configured };
}

interface FirestoreRestDoc {
  fields?: Record<
    string,
    {
      stringValue?: string;
      integerValue?: string;
      booleanValue?: boolean;
      nullValue?: null;
    }
  >;
}

async function fetchFirestoreDocAsUser(
  docPath: string,
  idToken: string
): Promise<{ status: number; doc: FirestoreRestDoc | null }> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/${docPath}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
    signal: AbortSignal.timeout(2500),
  });
  if (!resp.ok) {
    return { status: resp.status, doc: null };
  }
  const json = (await resp.json()) as FirestoreRestDoc;
  return { status: resp.status, doc: json };
}

function getLiveKitHttpUrl(wsUrl: string): string {
  return wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
}

function getLiveKitRoomService(lk: { url: string; apiKey: string; apiSecret: string }): RoomServiceClient {
  return new RoomServiceClient(getLiveKitHttpUrl(lk.url), lk.apiKey, lk.apiSecret);
}

interface RoomAccessResult {
  allowed: boolean;
  status?: number;
  error?: string;
  canPublish: boolean;
  mutedByMod: boolean;
}

async function verifyRoomAccessAndPublishGrant(params: {
  idToken: string;
  uid: string;
  roomId: string;
  requestedCanPublish: boolean;
}): Promise<RoomAccessResult> {
  const { idToken, uid, roomId, requestedCanPublish } = params;
  if (!FIREBASE_PROJECT_ID) {
    return {
      allowed: false,
      status: 503,
      error: 'تعذر التحقق من إعدادات قاعدة البيانات حالياً.',
      canPublish: false,
      mutedByMod: false,
    };
  }

  try {
    const [profileRes, banRes, roomRes, memberRes] = await Promise.all([
      fetchFirestoreDocAsUser(`profiles/${uid}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${roomId}/bans/${uid}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${roomId}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${roomId}/members/${uid}`, idToken).catch(() => null),
    ]);

    if (!profileRes || (profileRes.status !== 200 && profileRes.status !== 404)) {
      return {
        allowed: false,
        status: 503,
        error: 'تعذر التحقق من حالة الحساب حالياً، حاول مرة أخرى.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    if (
      profileRes.status === 200 &&
      profileRes.doc?.fields?.isBanned?.booleanValue === true
    ) {
      return {
        allowed: false,
        status: 403,
        error: 'هذا الحساب موقوف ولا يمكنه الانضمام إلى الصوت.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    if (!banRes || (banRes.status !== 200 && banRes.status !== 404)) {
      return {
        allowed: false,
        status: 503,
        error: 'تعذر التحقق من صلاحيات دخول الغرفة حالياً.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    if (banRes.status === 200) {
      return {
        allowed: false,
        status: 403,
        error: 'أنت محظور من دخول هذه الغرفة.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    if (!roomRes || (roomRes.status !== 200 && roomRes.status !== 404)) {
      return {
        allowed: false,
        status: 503,
        error: 'تعذر التحقق من حالة الغرفة حالياً.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    if (roomRes.status === 404 || !roomRes.doc?.fields) {
      return {
        allowed: false,
        status: 404,
        error: 'هذه الغرفة غير موجودة أو تم إغلاقها.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    const rf = roomRes.doc.fields;
    const ownerId = rf.ownerId?.stringValue || '';
    const isActive = rf.isActive?.booleanValue;
    const isOwner = ownerId === uid;
    if (isActive === false && !isOwner) {
      return {
        allowed: false,
        status: 403,
        error: 'هذه الغرفة مغلقة حالياً.',
        canPublish: false,
        mutedByMod: false,
      };
    }

    let mutedByMod = false;
    let effectiveCanPublish = false;

    if (memberRes && memberRes.status === 200 && memberRes.doc?.fields) {
      const mf = memberRes.doc.fields;
      mutedByMod = mf.mutedByModerator?.booleanValue === true;
      const role = mf.role?.stringValue || '';
      const isModOrHost = isOwner || role === 'host' || role === 'moderator';
      const hasSeat =
        mf.seatNumber !== undefined &&
        mf.seatNumber.nullValue === undefined &&
        mf.seatNumber.integerValue !== undefined;
      if (requestedCanPublish && !mutedByMod && (hasSeat || isModOrHost)) {
        effectiveCanPublish = true;
      }
    } else if (memberRes && memberRes.status === 404 && isOwner && requestedCanPublish) {
      effectiveCanPublish = true;
    }

    return { allowed: true, canPublish: effectiveCanPublish, mutedByMod };
  } catch {
    return {
      allowed: false,
      status: 503,
      error: 'تعذر التحقق من صلاحيات الصوت حالياً، حاول مرة أخرى.',
      canPublish: false,
      mutedByMod: false,
    };
  }
}

const tokenRateBuckets = new Map<string, number[]>();

function isRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (tokenRateBuckets.get(key) || []).filter((t) => t > cutoff);
  if (timestamps.length >= maxRequests) {
    tokenRateBuckets.set(key, timestamps);
    return true;
  }
  timestamps.push(now);
  tokenRateBuckets.set(key, timestamps);
  if (tokenRateBuckets.size > 5000) {
    for (const [bucketKey, list] of tokenRateBuckets.entries()) {
      if (list.length === 0 || list[list.length - 1] <= cutoff) {
        tokenRateBuckets.delete(bucketKey);
      }
    }
  }
  return false;
}

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const lk = getLiveKitConfig();
    res.json({
      ok: true,
      livekitConfigured: lk.configured,
      firebaseConfigured: Boolean(FIREBASE_PROJECT_ID),
      serverTimeMs: Date.now(),
    });
  });

  interface YouTubeSearchResult {
    videoId: string;
    title: string;
    channel: string;
    duration: string;
    views: string;
    thumbnail: string;
  }

  const ytSearchCache = new Map<string, { ts: number; items: YouTubeSearchResult[] }>();

  function collectYouTubeVideoRenderers(node: unknown, out: YouTubeSearchResult[], seen: Set<string>) {
    if (!node || out.length >= 18) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (out.length >= 18) break;
        collectYouTubeVideoRenderers(item, out, seen);
      }
      return;
    }
    if (typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    const vr = obj.videoRenderer as Record<string, unknown> | undefined;
    if (vr && typeof vr === 'object') {
      const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
        const titleObj = vr.title as { simpleText?: string; runs?: Array<{ text?: string }> } | undefined;
        const title = (
          titleObj?.simpleText ||
          (Array.isArray(titleObj?.runs) ? titleObj.runs.map((r) => r.text || '').join('') : '')
        )
          .trim()
          .slice(0, 120);

        const ownerObj = (vr.ownerText || vr.longBylineText || vr.shortBylineText) as
          | { simpleText?: string; runs?: Array<{ text?: string }> }
          | undefined;
        const channel = (
          ownerObj?.simpleText ||
          (Array.isArray(ownerObj?.runs) ? ownerObj.runs.map((r) => r.text || '').join('') : '')
        )
          .trim()
          .slice(0, 60);

        const lenObj = vr.lengthText as { simpleText?: string } | undefined;
        const duration = typeof lenObj?.simpleText === 'string' ? lenObj.simpleText.trim().slice(0, 16) : '';

        const viewObj = (vr.shortViewCountText || vr.viewCountText) as
          | { simpleText?: string; runs?: Array<{ text?: string }> }
          | undefined;
        const views = (
          viewObj?.simpleText ||
          (Array.isArray(viewObj?.runs) ? viewObj.runs.map((r) => r.text || '').join('') : '')
        )
          .trim()
          .slice(0, 40);

        if (title) {
          seen.add(videoId);
          out.push({
            videoId,
            title,
            channel: channel || 'YouTube',
            duration: duration || 'مباشر',
            views,
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          });
        }
      }
    }

    for (const val of Object.values(obj)) {
      if (out.length >= 18) break;
      if (val && typeof val === 'object') {
        collectYouTubeVideoRenderers(val, out, seen);
      }
    }
  }

  app.get('/api/youtube-search', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`ytip:${clientIp}`, 40, 60_000)) {
      res.status(429).json({ error: 'طلبات بحث كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!bearerMatch) {
      res.status(401).json({ error: 'Missing Authorization bearer token' });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser;
    try {
      verifiedUser = await verifyFirebaseIdToken(bearerMatch[1].trim());
    } catch {
      res.status(401).json({ error: 'Invalid auth token' });
      return;
    }

    if (isRateLimited(`ytuid:${verifiedUser.uid}`, 30, 60_000)) {
      res.status(429).json({ error: 'طلبات بحث كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const effectiveQuery = rawQ || 'ترند السعودية أغاني وشيلات';
    const cacheKey = effectiveQuery.toLowerCase();
    const cached = ytSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 120_000) {
      res.json({ items: cached.items });
      return;
    }

    try {
      const ytResp = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(effectiveQuery)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
          },
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!ytResp.ok) {
        res.status(502).json({ error: 'تعذر الاتصال بيوتيوب حالياً.' });
        return;
      }

      const html = await ytResp.text();
      const match = /var ytInitialData = (\{.+?\});<\/script>/s.exec(html);
      if (!match) {
        res.status(502).json({ error: 'تعذر قراءة نتائج يوتيوب.' });
        return;
      }

      const initialData = JSON.parse(match[1]) as unknown;
      const items: YouTubeSearchResult[] = [];
      collectYouTubeVideoRenderers(initialData, items, new Set());

      if (ytSearchCache.size > 150) {
        const oldestKey = ytSearchCache.keys().next().value;
        if (oldestKey) ytSearchCache.delete(oldestKey);
      }
      ytSearchCache.set(cacheKey, { ts: Date.now(), items });

      res.json({ items });
    } catch {
      res.status(502).json({ error: 'حدث خطأ أثناء البحث في يوتيوب، حاول مجدداً.' });
    }
  });

  app.post('/api/livekit-token', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`ip:${clientIp}`, 35, 60_000)) {
      res.status(429).json({ configured: true, error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!bearerMatch) {
      res.status(401).json({ configured: false, error: 'Missing Authorization bearer token' });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser;
    try {
      verifiedUser = await verifyFirebaseIdToken(bearerMatch[1].trim());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid token';
      res.status(401).json({ configured: false, error: msg });
      return;
    }

    if (isRateLimited(`uid:${verifiedUser.uid}`, 20, 60_000)) {
      res.status(429).json({ configured: true, error: 'Too many token requests. Please wait a moment.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawRoomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
    const rawName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const requestedCanPublish = body.canPublish === true;

    if (!rawRoomId || !/^[a-zA-Z0-9_-]{1,128}$/.test(rawRoomId)) {
      res.status(400).json({ configured: false, error: 'Invalid roomId' });
      return;
    }

    const lk = getLiveKitConfig();
    if (!lk.configured) {
      res.status(503).json({
        configured: false,
        error: 'LiveKit credentials (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are not configured on the server.',
      });
      return;
    }

    const accessCheck = await verifyRoomAccessAndPublishGrant({
      idToken: bearerMatch[1].trim(),
      uid: verifiedUser.uid,
      roomId: rawRoomId,
      requestedCanPublish,
    });
    if (!accessCheck.allowed) {
      res.status(accessCheck.status || 403).json({
        configured: true,
        error: accessCheck.error || 'لا تملك صلاحية الوصول إلى هذه الغرفة.',
      });
      return;
    }
    const canPublish = accessCheck.canPublish;

    try {
      const safeName = (rawName || `عضو ${verifiedUser.uid.slice(0, 6)}`).slice(0, 40);
      const tokenHash = crypto
        .createHash('sha256')
        .update(`${verifiedUser.uid}:${rawRoomId}`)
        .digest('hex')
        .slice(0, 8);

      const at = new AccessToken(lk.apiKey, lk.apiSecret, {
        identity: verifiedUser.uid,
        name: safeName,
        metadata: JSON.stringify({ roomTag: tokenHash }),
        ttl: '2h',
      });

      at.addGrant({
        roomJoin: true,
        room: rawRoomId,
        canPublish,
        canSubscribe: true,
        canPublishData: !accessCheck.mutedByMod,
      });

      const token = await at.toJwt();

      try {
        const httpBase = getLiveKitHttpUrl(lk.url);
        const checkResp = await fetch(
          `${httpBase}/rtc/validate?access_token=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(2500) }
        );
        if (checkResp.status === 401 || checkResp.status === 403) {
          const reason = (await checkResp.text()).trim();
          res.status(502).json({
            configured: true,
            error: `رفض خادم LiveKit بيانات الربط (${checkResp.status} ${reason || 'invalid token'}). تأكد أن LIVEKIT_API_KEY و LIVEKIT_API_SECRET صادران من نفس مشروع ${httpBase}.`,
          });
          return;
        }
      } catch {
        // Non-blocking if LiveKit validation probe fails due to transient network error
      }

      res.json({
        configured: true,
        url: lk.url,
        token,
        identity: verifiedUser.uid,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate LiveKit token';
      res.status(500).json({ configured: true, error: msg });
    }
  });

  app.post('/api/livekit/moderate', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`modip:${clientIp}`, 40, 60_000)) {
      res.status(429).json({ ok: false, error: 'طلبات إشراف كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!bearerMatch) {
      res.status(401).json({ ok: false, error: 'Missing Authorization bearer token' });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser;
    try {
      verifiedUser = await verifyFirebaseIdToken(bearerMatch[1].trim());
    } catch {
      res.status(401).json({ ok: false, error: 'Invalid auth token' });
      return;
    }

    if (isRateLimited(`moduid:${verifiedUser.uid}`, 30, 60_000)) {
      res.status(429).json({ ok: false, error: 'طلبات إشراف كثيرة جداً، انتظر قليلاً.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawRoomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
    const rawTargetUid = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    const rawAction = typeof body.action === 'string' ? body.action.trim() : '';

    if (
      !/^[a-zA-Z0-9_-]{1,128}$/.test(rawRoomId) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(rawTargetUid) ||
      !['kick', 'ban', 'mute', 'unmute', 'remove_from_seat'].includes(rawAction)
    ) {
      res.status(400).json({ ok: false, error: 'Invalid moderation parameters' });
      return;
    }

    const lk = getLiveKitConfig();
    if (!lk.configured) {
      res.json({ ok: true, applied: false, reason: 'livekit_unconfigured' });
      return;
    }

    if (!FIREBASE_PROJECT_ID) {
      res.status(503).json({ ok: false, error: 'Firebase project not configured' });
      return;
    }

    const idToken = bearerMatch[1].trim();
    const [roomRes, actorMemberRes, targetMemberRes] = await Promise.all([
      fetchFirestoreDocAsUser(`voiceRooms/${rawRoomId}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${rawRoomId}/members/${verifiedUser.uid}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${rawRoomId}/members/${rawTargetUid}`, idToken).catch(() => null),
    ]);

    if (!roomRes || roomRes.status !== 200 || !roomRes.doc?.fields) {
      res.status(403).json({ ok: false, error: 'تعذر التحقق من صلاحية إدارة الغرفة.' });
      return;
    }

    const ownerId = roomRes.doc.fields.ownerId?.stringValue || '';
    const isOwner = ownerId === verifiedUser.uid;
    const actorRole = actorMemberRes?.status === 200 ? actorMemberRes.doc?.fields?.role?.stringValue || '' : '';
    const isMod = actorRole === 'host' || actorRole === 'moderator';

    if (!isOwner && !isMod) {
      res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الإشراف في هذه الغرفة.' });
      return;
    }
    if (rawTargetUid === ownerId && !isOwner) {
      res.status(403).json({ ok: false, error: 'لا يمكن تطبيق إجراء إشرافي على مالك الغرفة.' });
      return;
    }
    if (rawAction === 'unmute' && targetMemberRes?.status === 200 && targetMemberRes.doc?.fields?.mutedByModerator?.booleanValue === true) {
      res.status(409).json({ ok: false, error: 'العضو لا يزال مكتوماً من الإدارة في قاعدة البيانات.' });
      return;
    }

    try {
      const roomService = getLiveKitRoomService(lk);
      if (rawAction === 'kick' || rawAction === 'ban') {
        await roomService.removeParticipant(rawRoomId, rawTargetUid);
      } else if (rawAction === 'mute' || rawAction === 'remove_from_seat') {
        const participant = await roomService.getParticipant(rawRoomId, rawTargetUid);
        const audioTracks = (participant.tracks || []).filter((t) => t.type === TrackType.AUDIO && t.sid);
        await Promise.allSettled(
          audioTracks.map((t) => roomService.mutePublishedTrack(rawRoomId, rawTargetUid, t.sid, true))
        );
        await roomService.updateParticipant(rawRoomId, rawTargetUid, undefined, {
          canSubscribe: true,
          canPublish: false,
          canPublishData: rawAction !== 'mute',
        });
      } else if (rawAction === 'unmute') {
        const tf = targetMemberRes?.status === 200 ? targetMemberRes.doc?.fields : undefined;
        const hasSeat =
          tf?.seatNumber !== undefined &&
          tf.seatNumber.nullValue === undefined &&
          tf.seatNumber.integerValue !== undefined;
        await roomService.updateParticipant(rawRoomId, rawTargetUid, undefined, {
          canSubscribe: true,
          canPublish: hasSeat || rawTargetUid === ownerId,
          canPublishData: true,
        });
      }
      res.json({ ok: true, applied: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/not found|404|does not exist/i.test(msg)) {
        res.json({ ok: true, applied: false, reason: 'participant_not_in_livekit' });
        return;
      }
      res.status(502).json({ ok: false, error: 'تعذر تطبيق الإجراء على خادم الصوت حالياً.' });
    }
  });

  // Payment-gateway-ready boundary routes (Track B wires verified server transactions + payment provider webhooks).
  const ALLOWED_COIN_PACK_IDS = new Set([
    'fff.coins.099',
    'fff.coins.499',
    'fff.coins.999',
    'fff.coins.1999',
    'fff.coins.4999',
    'fff.coins.9999',
  ]);
  const ALLOWED_SUB_TIERS = new Set(['gold', 'platinum', 'diamond']);

  async function handlePaymentBoundary(
    req: Request,
    res: Response,
    kind: 'topup' | 'subscribe'
  ) {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`payip:${clientIp}`, 20, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'طلبات كثيرة جداً، انتظر قليلاً.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!bearerMatch) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser;
    try {
      verifiedUser = await verifyFirebaseIdToken(bearerMatch[1].trim());
    } catch {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'جلسة الدخول غير صالحة.' });
      return;
    }

    if (isRateLimited(`payuid:${verifiedUser.uid}`, 10, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'طلبات كثيرة جداً، انتظر قليلاً.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    if (!/^[a-zA-Z0-9_-]{12,128}$/.test(idempotencyKey)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_IDEMPOTENCY_KEY',
        error: 'معرف عدم التكرار للطلب غير صالح.',
      });
      return;
    }

    if (kind === 'topup') {
      const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
      if (!ALLOWED_COIN_PACK_IDS.has(productId)) {
        res.status(400).json({ ok: false, code: 'INVALID_PRODUCT', error: 'معرف باقة الشحن غير صالح.' });
        return;
      }
    } else {
      const tier = typeof body.tier === 'string' ? body.tier.trim() : '';
      if (!ALLOWED_SUB_TIERS.has(tier)) {
        res.status(400).json({ ok: false, code: 'INVALID_PLAN', error: 'باقة الاشتراك غير صالحة.' });
        return;
      }
    }

    res.status(501).json({
      ok: false,
      code: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
      error:
        kind === 'topup'
          ? 'الشحن قيد ربط بوابة الدفع الرسمية حالياً. لم يتم تنفيذ أي خصم أو شحن حقيقي للرصيد.'
          : 'الاشتراكات قيد ربط بوابة الدفع الرسمية حالياً. لم يتم تنفيذ أي خصم أو تفعيل حقيقي.',
    });
  }

  app.post('/api/wallet/topup', (req: Request, res: Response) => {
    void handlePaymentBoundary(req, res, 'topup');
  });

  app.post('/api/wallet/subscribe', (req: Request, res: Response) => {
    void handlePaymentBoundary(req, res, 'subscribe');
  });

  const httpServer = http.createServer(app);

  attachFarmGameEngine({
    app,
    httpServer,
    deps: {
      verifyToken: verifyFirebaseIdToken,
      isRateLimited,
      fetchUserWalletBalance: async (uid, idToken) => {
        if (!FIREBASE_PROJECT_ID) {
          return { ok: false, status: 503, balance: 0, isBanned: false };
        }
        try {
          const [profileRes, walletRes] = await Promise.all([
            fetchFirestoreDocAsUser(`profiles/${uid}`, idToken).catch(() => null),
            fetchFirestoreDocAsUser(`wallets/${uid}`, idToken).catch(() => null),
          ]);
          if (!walletRes || walletRes.status !== 200 || !walletRes.doc?.fields) {
            return {
              ok: false,
              status: walletRes?.status === 403 ? 403 : 503,
              balance: 0,
              isBanned: false,
            };
          }
          const isBanned =
            profileRes?.status === 200 &&
            profileRes.doc?.fields?.isBanned?.booleanValue === true;
          const rawBal = walletRes.doc.fields.balance?.integerValue;
          const balance = rawBal !== undefined ? Math.max(0, Number(rawBal) || 0) : 0;
          return { ok: true, status: 200, balance, isBanned };
        } catch {
          return { ok: false, status: 503, balance: 0, isBanned: false };
        }
      },
    },
  });

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR !== 'false';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-vite-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.replace(/\\/g, '/').includes('vite/dist/client/client.mjs')) {
                  return code
                    .replace(
                      'transport.connect(createHMRHandler(handleMessage));',
                      '/* HMR WebSocket disabled */'
                    )
                    .replace(
                      'else throw new SendBeforeConnectError("send was called before connect");',
                      'else return;'
                    )
                    .replace(
                      'else throw new SendBeforeConnectError("invoke was called before connect");',
                      'else return void 0;'
                    );
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ...(hmrDisabled ? { ws: false, watch: null } : { ws: { server: httpServer } }),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`FFF KSA server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start FFF KSA server:', err);
  process.exit(1);
});
