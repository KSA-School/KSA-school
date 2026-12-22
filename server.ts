import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const USERS_FILE = path.resolve(DATA_DIR, 'auth-users.json');

const TEXTBEE_ENDPOINT = 'https://api.textbee.dev/api/v1/gateway/send-sms';
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const SETUP_TOKEN_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 4;
const MAX_PASSWORD_LENGTH = 128;

// Process-wide signing secret with strong random in-memory fallback.
const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET && process.env.AUTH_SESSION_SECRET.length >= 16
    ? process.env.AUTH_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredUser {
  phoneE164: string;
  passwordHash: string;
  createdAt: number;
  updatedAt: number;
}

interface PendingOtpRecord {
  otpHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

interface SetupTokenRecord {
  phoneE164: string;
  expiresAt: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const pendingOtps = new Map<string, PendingOtpRecord>();
const setupTokens = new Map<string, SetupTokenRecord>();
const rateBuckets = new Map<string, RateBucket>();

function toEnglishDigits(input: string): string {
  const map: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
  };
  return input.replace(/[০-৯]/g, (d) => map[d] ?? d);
}

function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const en = toEnglishDigits(raw).trim();
  const stripped = en.replace(/[^+\d]/g, '');
  const digits = stripped.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('8801') && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `+88${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `+880${digits}`;
  }
  if (stripped.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

function hashSecret(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(value: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(value, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function loadUsers(): Map<string, StoredUser> {
  const map = new Map<string, StoredUser>();
  try {
    if (!fs.existsSync(USERS_FILE)) return map;
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return map;
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as StoredUser).phoneE164 === 'string' &&
        typeof (item as StoredUser).passwordHash === 'string'
      ) {
        const user = item as StoredUser;
        map.set(user.phoneE164, user);
      }
    }
  } catch {
    // Return empty map if file is unreadable
  }
  return map;
}

function saveUsers(users: Map<string, StoredUser>): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tempFile = path.resolve(
    DATA_DIR,
    `auth-users.${process.pid}.${Date.now()}.tmp`
  );
  // Confirm resolved path remains inside DATA_DIR
  if (!tempFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  const payload = JSON.stringify(Array.from(users.values()));
  fs.writeFileSync(tempFile, payload, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempFile, USERS_FILE);
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

function signSessionToken(phoneE164: string): string {
  const payloadObj = {
    sub: phoneE164,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { phoneE164: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { sub?: unknown; exp?: unknown };
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return { phoneE164: parsed.sub };
  } catch {
    return null;
  }
}

async function sendTextBeeSms(phoneE164: string, message: string): Promise<void> {
  const apiKey = (process.env.TEXTBEE_API_KEY ?? '').trim();
  const deviceId = (process.env.TEXTBEE_DEVICE_ID ?? '').trim();

  if (!apiKey) {
    const err = new Error(
      'SMS সার্ভিস (TextBee) এখনো কনফিগার করা হয়নি। Settings → Secrets-এ TEXTBEE_API_KEY যোগ করুন।'
    ) as Error & { code?: string; status?: number };
    err.code = 'TEXTBEE_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  const body: {
    recipients: string[];
    message: string;
    deviceId?: string;
  } = {
    recipients: [phoneE164],
    message,
  };
  if (deviceId) {
    body.deviceId = deviceId;
  }

  const response = await fetch(TEXTBEE_ENDPOINT, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = new Error(
      'OTP SMS পাঠানো যায়নি। অনুগ্রহ করে ফোনের TextBee অ্যাপ ও API কী যাচাই করুন।'
    ) as Error & { code?: string; status?: number };
    err.code = 'TEXTBEE_SEND_FAILED';
    err.status = 502;
    throw err;
  }
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function cleanupExpiredMaps(): void {
  const now = Date.now();
  for (const [k, v] of pendingOtps.entries()) {
    if (v.expiresAt <= now) pendingOtps.delete(k);
  }
  for (const [k, v] of setupTokens.entries()) {
    if (v.expiresAt <= now) setupTokens.delete(k);
  }
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) rateBuckets.delete(k);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  const cleanupTimer = setInterval(cleanupExpiredMaps, 5 * 60 * 1000);
  cleanupTimer.unref();

  app.post('/api/auth/check-phone', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`check:${ip}`, 30, 60 * 1000)) {
      res.status(429).json({ error: 'অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।' });
      return;
    }

    const phoneE164 = normalizePhone(req.body?.phone);
    if (!phoneE164) {
      res.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
      return;
    }

    const users = loadUsers();
    const user = users.get(phoneE164);
    res.json({
      phoneE164,
      exists: Boolean(user),
      hasPassword: Boolean(user?.passwordHash),
    });
  });

  app.post('/api/auth/send-otp', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`otp-ip:${ip}`, 10, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'অনেকবার OTP অনুরোধ করা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।' });
      return;
    }

    const phoneE164 = normalizePhone(req.body?.phone);
    if (!phoneE164) {
      res.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
      return;
    }

    const now = Date.now();
    const prev = pendingOtps.get(phoneE164);
    if (prev && now - prev.lastSentAt < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - prev.lastSentAt)) / 1000);
      res.status(429).json({
        error: `আবার OTP পাঠাতে ${waitSec} সেকেন্ড অপেক্ষা করুন।`,
        retryAfterSec: waitSec,
      });
      return;
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const smsText = `Kurighor Shishu Academy: Apnar OTP code ${otp}. Meyad 5 minute.`;

    try {
      await sendTextBeeSms(phoneE164, smsText);
      pendingOtps.set(phoneE164, {
        otpHash: hashSecret(otp),
        expiresAt: now + OTP_TTL_MS,
        attempts: 0,
        lastSentAt: now,
      });
      res.json({
        sent: true,
        phoneE164,
        cooldownSec: Math.round(OTP_COOLDOWN_MS / 1000),
        expiresInSec: Math.round(OTP_TTL_MS / 1000),
      });
    } catch (error) {
      const err = error as Error & { status?: number; code?: string };
      res.status(err.status ?? 502).json({
        error: err.message || 'OTP পাঠানো যায়নি।',
        code: err.code ?? 'TEXTBEE_ERROR',
      });
    }
  });

  app.post('/api/auth/verify-otp', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`verify-ip:${ip}`, 20, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।' });
      return;
    }

    const phoneE164 = normalizePhone(req.body?.phone);
    const otpRaw = typeof req.body?.otp === 'string' ? toEnglishDigits(req.body.otp).trim() : '';
    const otp = otpRaw.replace(/\D/g, '');

    if (!phoneE164 || otp.length !== 6) {
      res.status(400).json({ error: 'সঠিক ৬ সংখ্যার OTP কোড দিন।' });
      return;
    }

    const record = pendingOtps.get(phoneE164);
    if (!record || record.expiresAt <= Date.now()) {
      pendingOtps.delete(phoneE164);
      res.status(400).json({ error: 'OTP-এর মেয়াদ শেষ হয়েছে। আবার OTP পাঠান।' });
      return;
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      pendingOtps.delete(phoneE164);
      res.status(429).json({ error: 'অনেকবার ভুল OTP দেওয়া হয়েছে। নতুন OTP পাঠান।' });
      return;
    }

    if (!verifySecret(otp, record.otpHash)) {
      record.attempts += 1;
      res.status(400).json({ error: 'OTP কোডটি সঠিক নয়। আবার চেষ্টা করুন।' });
      return;
    }

    pendingOtps.delete(phoneE164);
    const setupToken = crypto.randomBytes(24).toString('base64url');
    setupTokens.set(setupToken, {
      phoneE164,
      expiresAt: Date.now() + SETUP_TOKEN_TTL_MS,
    });

    res.json({ verified: true, phoneE164, setupToken });
  });

  app.post('/api/auth/set-password', (req: Request, res: Response) => {
    const setupToken =
      typeof req.body?.setupToken === 'string' ? req.body.setupToken.trim() : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!setupToken) {
      res.status(400).json({ error: 'অনুগ্রহ করে প্রথমে OTP যাচাই করুন।' });
      return;
    }

    const setup = setupTokens.get(setupToken);
    if (!setup || setup.expiresAt <= Date.now()) {
      setupTokens.delete(setupToken);
      res.status(401).json({ error: 'সময় শেষ হয়ে গেছে। আবার OTP যাচাই করুন।' });
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({
        error: `পাসওয়ার্ড কমপক্ষে ${MIN_PASSWORD_LENGTH} অক্ষরের হতে হবে।`,
      });
      return;
    }

    setupTokens.delete(setupToken);
    const users = loadUsers();
    const now = Date.now();
    const prev = users.get(setup.phoneE164);
    users.set(setup.phoneE164, {
      phoneE164: setup.phoneE164,
      passwordHash: hashSecret(password),
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    });
    saveUsers(users);

    const token = signSessionToken(setup.phoneE164);
    res.json({
      token,
      user: { phoneE164: setup.phoneE164 },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`login-ip:${ip}`, 20, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।' });
      return;
    }

    const phoneE164 = normalizePhone(req.body?.phone);
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!phoneE164 || !password) {
      res.status(400).json({ error: 'মোবাইল নম্বর ও পাসওয়ার্ড দিন।' });
      return;
    }

    const users = loadUsers();
    const user = users.get(phoneE164);
    if (!user || !verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: 'পাসওয়ার্ডটি সঠিক নয়। আবার সঠিক পাসওয়ার্ড দিন।' });
      return;
    }

    const token = signSessionToken(phoneE164);
    res.json({
      token,
      user: { phoneE164 },
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'লগইন করা নেই।' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const verified = verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে।' });
      return;
    }
    res.json({ user: { phoneE164: verified.phoneE164 } });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // Vite 8 still injects /@vite/client and unconditionally runs transport.connect(...)
    // in middlewareMode even when hmr/ws are false; strip that call so the browser never
    // opens a doomed WebSocket while preserving all client exports (updateStyle, etc.).
    app.get('/@vite/client', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest(req.originalUrl);
        if (!result) {
          next();
          return;
        }
        const code = result.code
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
            'else return;'
          );
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(code);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
