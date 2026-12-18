import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { importX509, jwtVerify } from 'jose';
import { AccessToken } from 'livekit-server-sdk';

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

async function verifyRoomAccessAndPublishGrant(params: {
  idToken: string;
  uid: string;
  roomId: string;
  requestedCanPublish: boolean;
}): Promise<{ allowed: boolean; status?: number; error?: string; canPublish: boolean }> {
  const { idToken, uid, roomId, requestedCanPublish } = params;
  if (!FIREBASE_PROJECT_ID) {
    return { allowed: true, canPublish: requestedCanPublish };
  }

  try {
    const [profileRes, banRes, roomRes, memberRes] = await Promise.all([
      fetchFirestoreDocAsUser(`profiles/${uid}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${roomId}/bans/${uid}`, idToken).catch(() => null),
      fetchFirestoreDocAsUser(`voiceRooms/${roomId}`, idToken).catch(() => null),
      requestedCanPublish
        ? fetchFirestoreDocAsUser(`voiceRooms/${roomId}/members/${uid}`, idToken).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (
      profileRes &&
      profileRes.status === 200 &&
      profileRes.doc?.fields?.isBanned?.booleanValue === true
    ) {
      return {
        allowed: false,
        status: 403,
        error: 'هذا الحساب موقوف ولا يمكنه الانضمام إلى الصوت.',
        canPublish: false,
      };
    }

    if (banRes && banRes.status === 200) {
      return {
        allowed: false,
        status: 403,
        error: 'أنت محظور من دخول هذه الغرفة.',
        canPublish: false,
      };
    }

    let isOwner = false;
    if (roomRes && roomRes.status === 200 && roomRes.doc?.fields) {
      const f = roomRes.doc.fields;
      const ownerId = f.ownerId?.stringValue || '';
      const isActive = f.isActive?.booleanValue;
      isOwner = ownerId === uid;
      if (isActive === false && !isOwner) {
        return {
          allowed: false,
          status: 403,
          error: 'هذه الغرفة مغلقة حالياً.',
          canPublish: false,
        };
      }
    }

    let effectiveCanPublish = requestedCanPublish;
    if (requestedCanPublish && memberRes) {
      if (memberRes.status === 200 && memberRes.doc?.fields) {
        const mf = memberRes.doc.fields;
        const mutedByMod = mf.mutedByModerator?.booleanValue === true;
        const hasSeat =
          mf.seatNumber !== undefined &&
          mf.seatNumber.nullValue === undefined &&
          mf.seatNumber.integerValue !== undefined;
        if (mutedByMod || !hasSeat) {
          effectiveCanPublish = false;
        }
      } else if (memberRes.status === 404 && !isOwner) {
        effectiveCanPublish = false;
      }
    }

    return { allowed: true, canPublish: effectiveCanPublish };
  } catch {
    return { allowed: true, canPublish: requestedCanPublish };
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
    });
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
        canPublishData: true,
      });

      const token = await at.toJwt();

      try {
        const httpBase = lk.url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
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

  const httpServer = http.createServer(app);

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
