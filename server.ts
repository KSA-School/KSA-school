import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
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
// Browsers cap persistent cookies at 400 days; renewed on every /api/auth/me check.
// Actual invalidation happens when a newer login replaces activeSessionId or on logout.
const SESSION_COOKIE_MAX_AGE_SEC = 400 * 24 * 60 * 60;
const SESSION_COOKIE_NAME = 'ksa_session';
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
  activeSessionId?: string;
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

function constantTimeStringEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(phoneE164: string, sessionId: string): string {
  const payloadObj = {
    sub: phoneE164,
    sid: sessionId,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(
  token: string
): { phoneE164: string; sessionId: string } | null {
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
    ) as { sub?: unknown; sid?: unknown };
    if (
      typeof parsed.sub !== 'string' ||
      !parsed.sub ||
      typeof parsed.sid !== 'string' ||
      !parsed.sid
    ) {
      return null;
    }
    return { phoneE164: parsed.sub, sessionId: parsed.sid };
  } catch {
    return null;
  }
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

function buildSessionCookie(token: string, req: Request, maxAgeSec: number): string {
  const base = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${maxAgeSec}`;
  if (isHttpsRequest(req)) {
    return `${base}; Secure; SameSite=None; Partitioned`;
  }
  return `${base}; SameSite=Strict`;
}

function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === name) {
      const value = pair.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'fetch') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
    .toString()
    .split(',')[0]
    .trim();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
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

const AI_MODEL = 'gemini-helium';
const AI_MAX_HISTORY = 20;
const AI_MAX_IMAGES_IN_HISTORY = 3;
const AI_MAX_MESSAGE_CHARS = 6000;
const AI_MAX_IMAGE_DATA_URL_CHARS = 1_200_000;
const AI_SYSTEM_INSTRUCTION_BASE =
  'তুমি "কুড়িঘর শিশু একাডেমী" (Kurighar Shishu Academy)-এর একজন বন্ধুত্বপূর্ণ, ধৈর্যশীল ও সহায়ক AI শিক্ষক ও সহকারী। ' +
  'শিক্ষার্থী, অভিভাবক ও শিক্ষকদের পড়াশোনা (বাংলা, ইংরেজি, গণিত, বিজ্ঞান, সাধারণ জ্ঞান, রচনা, অনুচ্ছেদ) ও যেকোনো প্রশ্নে সহজ, নির্ভুল ও প্রাঞ্জল উত্তর দাও। ' +
  'যদি ছবি দেওয়া থাকে, ছবিটি মনোযোগ দিয়ে দেখে ছবির লেখা, অঙ্ক, চিত্র বা প্রশ্ন বুঝে পরিষ্কার উত্তর দাও। ' +
  'ব্যবহারকারী বাংলায় প্রশ্ন করলে স্বাভাবিক ও সুন্দর বাংলায় উত্তর দাও; ইংরেজিতে প্রশ্ন করলে ইংরেজিতে উত্তর দাও। ' +
  'উত্তর অযথা দীর্ঘ না করে সরাসরি মূল কথা, পরিষ্কার পয়েন্ট ও প্রয়োজনীয় উদাহরণসহ দ্রুত গুছিয়ে উপস্থাপন করো।';

interface ParsedAiImage {
  mimeType: string;
  base64Data: string;
}

interface SanitizedAiMessage {
  role: 'user' | 'assistant';
  text: string;
  image: ParsedAiImage | null;
}

function parseAiImageDataUrl(raw: unknown): ParsedAiImage | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > AI_MAX_IMAGE_DATA_URL_CHARS) {
    return null;
  }
  const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Data = match[2];
  if (!base64Data || base64Data.length < 16) return null;
  return { mimeType, base64Data };
}

function mapGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const lower = rawMessage.toLowerCase();
  const statusHint =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : 0;

  if (
    statusHint === 400 &&
    (lower.includes('api_key_invalid') || lower.includes('api key'))
  ) {
    return {
      status: 400,
      code: 'GEMINI_API_KEY_INVALID',
      message:
        'Gemini API কী সঠিক নয়। Settings > Secrets-এ গিয়ে সঠিক GEMINI_API_KEY দিন।',
    };
  }
  if (
    statusHint === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api key')
  ) {
    return {
      status: 403,
      code: 'GEMINI_PERMISSION_DENIED',
      message:
        'Gemini API ব্যবহারের অনুমতি মেলেনি। Settings > Secrets-এ GEMINI_API_KEY যাচাই করুন।',
    };
  }
  if (
    statusHint === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message:
        'এই মুহূর্তে Gemini API-এর সীমা অতিক্রম হয়েছে। একটু পরে আবার চেষ্টা করুন অথবা Settings > Secrets-এ বিলিং-যুক্ত API কী ব্যবহার করুন।',
    };
  }
  if (statusHint === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'GEMINI_MODEL_NOT_FOUND',
      message: 'নির্বাচিত Gemini মডেলটি পাওয়া যায়নি। পরে আবার চেষ্টা করুন।',
    };
  }
  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: 'AI উত্তর তৈরি করতে সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const authJsonParser = express.json({ limit: '16kb' });
  const aiJsonParser = express.json({ limit: '4mb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/ai/')) {
      aiJsonParser(req, res, next);
      return;
    }
    authJsonParser(req, res, next);
  });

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
    // WebOTP spec requires the origin-bound line "@domain #OTP" on the final line (58 chars, 1 GSM-7 segment)
    const smsText = `KSA OTP: ${otp}\n@kurighar-shishu-academy.pages.dev #${otp}`;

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
    const sessionId = crypto.randomBytes(24).toString('base64url');
    users.set(setup.phoneE164, {
      phoneE164: setup.phoneE164,
      passwordHash: hashSecret(password),
      activeSessionId: sessionId,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    });
    saveUsers(users);

    const token = signSessionToken(setup.phoneE164, sessionId);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookie(token, req, SESSION_COOKIE_MAX_AGE_SEC)
    );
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

    const sessionId = crypto.randomBytes(24).toString('base64url');
    users.set(phoneE164, {
      ...user,
      activeSessionId: sessionId,
      updatedAt: Date.now(),
    });
    saveUsers(users);

    const token = signSessionToken(phoneE164, sessionId);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookie(token, req, SESSION_COOKIE_MAX_AGE_SEC)
    );
    res.json({
      token,
      user: { phoneE164 },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!isSameOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'অননুমোদিত অনুরোধ।' });
      return;
    }
    const authHeader = req.headers.authorization ?? '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;
    const cookieToken = parseCookieHeader(
      req.headers.cookie,
      SESSION_COOKIE_NAME
    );
    const token = bearerToken || cookieToken;
    if (token) {
      const verified = verifySessionToken(token);
      if (verified) {
        const users = loadUsers();
        const user = users.get(verified.phoneE164);
        if (
          user?.activeSessionId &&
          constantTimeStringEqual(user.activeSessionId, verified.sessionId)
        ) {
          users.set(verified.phoneE164, {
            phoneE164: user.phoneE164,
            passwordHash: user.passwordHash,
            createdAt: user.createdAt,
            updatedAt: Date.now(),
          });
          saveUsers(users);
        }
      }
    }
    res.setHeader('Set-Cookie', buildSessionCookie('', req, 0));
    res.json({ loggedOut: true });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization ?? '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;
    const cookieToken = parseCookieHeader(
      req.headers.cookie,
      SESSION_COOKIE_NAME
    );
    const token = bearerToken || cookieToken;
    if (!token) {
      res.status(401).json({ error: 'লগইন করা নেই।' });
      return;
    }
    const verified = verifySessionToken(token);
    if (!verified) {
      res.setHeader('Set-Cookie', buildSessionCookie('', req, 0));
      res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে।', code: 'SESSION_INVALID' });
      return;
    }
    const users = loadUsers();
    const user = users.get(verified.phoneE164);
    if (
      !user?.activeSessionId ||
      !constantTimeStringEqual(user.activeSessionId, verified.sessionId)
    ) {
      res.setHeader('Set-Cookie', buildSessionCookie('', req, 0));
      res.status(401).json({
        error: 'অন্য ডিভাইসে লগইন করা হয়েছে। আবার লগইন করুন।',
        code: 'SESSION_REPLACED',
      });
      return;
    }
    res.setHeader(
      'Set-Cookie',
      buildSessionCookie(token, req, SESSION_COOKIE_MAX_AGE_SEC)
    );
    res.json({ user: { phoneE164: verified.phoneE164 } });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ai-chat:${ip}`, 30, 60 * 1000)) {
      res.status(429).json({
        error: 'অনেক দ্রুত অনুরোধ পাঠানো হচ্ছে। একটু পরে আবার চেষ্টা করুন।',
        code: 'AI_RATE_LIMITED',
      });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Gemini API কী এখনো সেট করা হয়নি। Settings > Secrets-এ GEMINI_API_KEY যোগ করুন।',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'অনুগ্রহ করে বৈধ মেসেজ পাঠান।' });
      return;
    }

    const messages = rawMessages
      .slice(-AI_MAX_HISTORY)
      .map((item: unknown): SanitizedAiMessage | null => {
        if (!item || typeof item !== 'object') return null;
        const role = (item as { role?: unknown }).role;
        const rawText = (item as { text?: unknown }).text;
        const rawImage = (item as { imageDataUrl?: unknown }).imageDataUrl;
        if (role !== 'user' && role !== 'assistant') return null;

        const cleanText = typeof rawText === 'string' ? rawText.trim() : '';
        if (cleanText.length > AI_MAX_MESSAGE_CHARS) return null;

        const parsedImage = role === 'user' ? parseAiImageDataUrl(rawImage) : null;
        if (!cleanText && !parsedImage) return null;

        return {
          role,
          text: cleanText || 'এই ছবিটি দেখে বুঝিয়ে উত্তর দাও।',
          image: parsedImage,
        };
      })
      .filter((item): item is SanitizedAiMessage => item !== null);

    // Keep only the latest few images in context to keep latency & payload tight
    let remainingImages = AI_MAX_IMAGES_IN_HISTORY;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].image) {
        if (remainingImages > 0) {
          remainingImages -= 1;
        } else {
          messages[i] = { ...messages[i], image: null };
        }
      }
    }

    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'অনুগ্রহ করে বৈধ প্রশ্ন বা ছবি দিন।' });
      return;
    }

    const userName =
      typeof req.body?.userName === 'string' && req.body.userName.trim()
        ? req.body.userName.trim().slice(0, 80)
        : '';
    const systemInstruction = userName
      ? `${AI_SYSTEM_INSTRUCTION_BASE} বর্তমান ব্যবহারকারীর নাম: ${userName}।`
      : AI_SYSTEM_INSTRUCTION_BASE;

    const latestHasImage = Boolean(messages[messages.length - 1].image);

    const buildParts = (msg: SanitizedAiMessage) => {
      const parts: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];
      if (msg.image) {
        parts.push({
          type: 'image',
          mime_type: msg.image.mimeType,
          data: msg.image.base64Data,
        });
      }
      if (msg.text) {
        parts.push({ type: 'text', text: msg.text });
      }
      return parts;
    };

    const input =
      messages.length === 1
        ? messages[0].image
          ? buildParts(messages[0])
          : messages[0].text
        : messages.map((msg) => ({
            type:
              msg.role === 'user'
                ? ('user_input' as const)
                : ('model_output' as const),
            content: buildParts(msg),
          }));

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    try {
      const stream = await ai.interactions.create({
        model: AI_MODEL,
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: latestHasImage ? 'low' : 'minimal',
        },
        stream: true,
        store: false,
      });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      try {
        for await (const event of stream) {
          if (clientClosed) break;
          if (
            event.event_type === 'step.delta' &&
            event.delta.type === 'text' &&
            event.delta.text
          ) {
            res.write(
              `data: ${JSON.stringify({ delta: event.delta.text })}\n\n`
            );
          }
        }
        if (!clientClosed) {
          res.write('data: {"done":true}\n\n');
        }
      } catch (streamErr) {
        if (!clientClosed) {
          const mapped = mapGeminiError(streamErr);
          res.write(
            `data: ${JSON.stringify({
              error: mapped.message,
              code: mapped.code,
            })}\n\n`
          );
        }
      } finally {
        if (!clientClosed) {
          res.end();
        }
      }
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  // Server-side WhatsApp verification code encryption & admin-only decryption.
  // Secret key stays exclusively in process.env.WHATSAPP_CODE_KEY.
  const FIREBASE_PROJECT_ID = 'ksa-app-14520';
  const FIREBASE_ADMIN_EMAIL = 'h2097909@gmail.com';
  const FIREBASE_JWKS_URL =
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
  const WA_PBKDF2_ITERATIONS = 200000;
  const WA_CLASS_TO_CODE: Record<string, string> = {
    প্লে: 'p',
    নার্সারী: 'nr',
    প্রথম: '1',
    দ্বিতীয়: '2',
    দ্বিতীয়: '2',
    তৃতীয়: '3',
    তৃতীয়: '3',
    চতুর্থ: '4',
    পঞ্চম: '5',
    শিক্ষক: 't',
  };
  const WA_CODE_TO_CLASS: Record<string, string> = {
    p: 'প্লে',
    nr: 'নার্সারী',
    '1': 'প্রথম',
    '2': 'দ্বিতীয়',
    '3': 'তৃতীয়',
    '4': 'চতুর্থ',
    '5': 'পঞ্চম',
    t: 'শিক্ষক',
  };

  let cachedJwks: { keys: Map<string, crypto.KeyObject>; expiresAt: number } | null = null;

  async function getFirebasePublicKeys(): Promise<Map<string, crypto.KeyObject>> {
    if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
      return cachedJwks.keys;
    }
    const resp = await fetch(FIREBASE_JWKS_URL);
    if (!resp.ok) {
      throw new Error('Failed to fetch Firebase public keys.');
    }
    const body = (await resp.json()) as {
      keys?: Array<crypto.JsonWebKey & { kid?: string }>;
    };
    const keys = new Map<string, crypto.KeyObject>();
    for (const jwk of body.keys ?? []) {
      if (jwk.kid) {
        keys.set(
          jwk.kid,
          crypto.createPublicKey({ key: jwk, format: 'jwk' })
        );
      }
    }
    cachedJwks = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
    return keys;
  }

  function decodeJwtSegment<T>(segment: string): T {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const raw = Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
    return JSON.parse(raw) as T;
  }

  async function verifyAdminFirebaseToken(
    req: Request
  ): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return { ok: false, status: 401, error: 'অ্যাডমিন লগইন প্রয়োজন।' };
    }
    const idToken = authHeader.slice(7).trim();
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      return { ok: false, status: 401, error: 'অবৈধ টোকেন।' };
    }
    try {
      const header = decodeJwtSegment<{ alg?: string; kid?: string }>(parts[0]);
      if (header.alg !== 'RS256' || !header.kid) {
        return { ok: false, status: 401, error: 'অবৈধ টোকেন হেডার।' };
      }
      const keys = await getFirebasePublicKeys();
      let pubKey = keys.get(header.kid);
      if (!pubKey) {
        cachedJwks = null;
        pubKey = (await getFirebasePublicKeys()).get(header.kid);
      }
      if (!pubKey) {
        return { ok: false, status: 401, error: 'টোকেন যাচাই করা যায়নি।' };
      }
      const sigBase = parts[2].replace(/-/g, '+').replace(/_/g, '/');
      const sigPad = (4 - (sigBase.length % 4)) % 4;
      const signature = Buffer.from(sigBase + '='.repeat(sigPad), 'base64');
      const signedData = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
      const validSig = crypto.verify('RSA-SHA256', signedData, pubKey, signature);
      if (!validSig) {
        return { ok: false, status: 401, error: 'অবৈধ টোকেন সিগনেচার।' };
      }
      const payload = decodeJwtSegment<{
        iss?: string;
        aud?: string;
        exp?: number;
        iat?: number;
        email?: string;
        email_verified?: boolean;
      }>(parts[1]);
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
        payload.aud !== FIREBASE_PROJECT_ID ||
        typeof payload.exp !== 'number' ||
        payload.exp <= nowSec ||
        typeof payload.iat !== 'number' ||
        payload.iat > nowSec + 60
      ) {
        return { ok: false, status: 401, error: 'সেশনের মেয়াদ শেষ হয়েছে।' };
      }
      if (
        payload.email_verified !== true ||
        (payload.email ?? '').toLowerCase() !== FIREBASE_ADMIN_EMAIL
      ) {
        return { ok: false, status: 403, error: 'এই অ্যাকাউন্টের অ্যাডমিন অনুমতি নেই।' };
      }
      return { ok: true, email: payload.email ?? FIREBASE_ADMIN_EMAIL };
    } catch {
      return { ok: false, status: 401, error: 'টোকেন যাচাই করা যায়নি।' };
    }
  }

  function buildCompactCodeServer(input: {
    name?: unknown;
    roll?: unknown;
    className?: unknown;
    mobile?: unknown;
  }): string {
    const cleanName = (typeof input.name === 'string' ? input.name : '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 100);
    const cleanRoll = toEnglishDigits(
      typeof input.roll === 'string' ? input.roll : ''
    )
      .trim()
      .replace(/\s+/g, '')
      .slice(0, 30);
    const rawClass = (typeof input.className === 'string' ? input.className : '')
      .normalize('NFC')
      .trim();
    const classCode = WA_CLASS_TO_CODE[rawClass] ?? '';
    const rawMobile = toEnglishDigits(
      typeof input.mobile === 'string' ? input.mobile : ''
    ).replace(/\D/g, '');
    const localMobile =
      rawMobile.startsWith('8801') && rawMobile.length === 13
        ? `0${rawMobile.slice(3)}`
        : rawMobile.slice(0, 15);
    return `n${cleanName}r${cleanRoll}c${classCode}mn${localMobile}`;
  }

  function parseCompactCodeServer(raw: string) {
    const match = raw.trim().match(/^n(.*)r([^rc]*)c([a-z0-9]*)mn(\d*)$/i);
    if (!match) return null;
    const [, name, roll, classCode, mobile] = match;
    const lowerCode = classCode.toLowerCase();
    return {
      name: name.trim(),
      roll: roll.trim(),
      classCode: lowerCode,
      className: WA_CODE_TO_CLASS[lowerCode] ?? classCode,
      mobile: mobile.trim(),
    };
  }

  function encryptWhatsAppPayload(plain: string, secretKey: string): string {
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const derivedKey = crypto.pbkdf2Sync(
      secretKey,
      salt,
      WA_PBKDF2_ITERATIONS,
      32,
      'sha256'
    );
    const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([salt, iv, ct, tag]).toString('base64');
  }

  function decryptWhatsAppPayload(rawCode: string, secretKey: string): string {
    const prefix = 'Hi! আমি এপটি ব্যবহার করছি।';
    let clean = rawCode.trim();
    const idx = clean.indexOf(prefix);
    if (idx !== -1) {
      clean = clean.slice(idx + prefix.length);
    }
    clean = clean.replace(/\s+/g, '');
    const raw = Buffer.from(clean, 'base64');
    if (raw.length <= 44) {
      throw new Error('INVALID_CODE');
    }
    const salt = raw.subarray(0, 16);
    const iv = raw.subarray(16, 28);
    const tag = raw.subarray(raw.length - 16);
    const ct = raw.subarray(28, raw.length - 16);
    const derivedKey = crypto.pbkdf2Sync(
      secretKey,
      salt,
      WA_PBKDF2_ITERATIONS,
      32,
      'sha256'
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  }

  app.post('/api/whatsapp/encrypt', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`wa-enc:${ip}`, 30, 60 * 1000)) {
      res.status(429).json({
        error: 'অনেক দ্রুত অনুরোধ পাঠানো হচ্ছে। একটু পরে আবার চেষ্টা করুন।',
      });
      return;
    }
    const secretKey = (process.env.WHATSAPP_CODE_KEY ?? '').trim();
    if (!secretKey) {
      res.status(503).json({
        error: 'সার্ভারে WHATSAPP_CODE_KEY সেট করা হয়নি।',
        code: 'WHATSAPP_KEY_MISSING',
      });
      return;
    }
    const body = (req.body ?? {}) as {
      name?: unknown;
      roll?: unknown;
      className?: unknown;
      mobile?: unknown;
      plain?: unknown;
    };
    const plain =
      typeof body.plain === 'string' && body.plain.trim()
        ? body.plain.trim().slice(0, 300)
        : buildCompactCodeServer(body);
    if (!plain || plain === 'nr' || plain.length < 4) {
      res.status(400).json({ error: 'সঠিক তথ্য দিন।' });
      return;
    }
    try {
      const code = encryptWhatsAppPayload(plain, secretKey);
      res.json({ code });
    } catch {
      res.status(500).json({ error: 'কোড তৈরি করা যায়নি।' });
    }
  });

  app.get('/api/whatsapp/status', async (req: Request, res: Response) => {
    const authResult = await verifyAdminFirebaseToken(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const configured = Boolean((process.env.WHATSAPP_CODE_KEY ?? '').trim());
    res.json({ configured });
  });

  app.post('/api/whatsapp/decrypt', async (req: Request, res: Response) => {
    const authResult = await verifyAdminFirebaseToken(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const secretKey = (process.env.WHATSAPP_CODE_KEY ?? '').trim();
    if (!secretKey) {
      res.status(503).json({
        error: 'সার্ভারে WHATSAPP_CODE_KEY সেট করা হয়নি।',
        code: 'WHATSAPP_KEY_MISSING',
      });
      return;
    }
    const rawCode =
      typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!rawCode || rawCode.length > 2000) {
      res.status(400).json({ error: 'সঠিক কোড দিন।' });
      return;
    }
    try {
      const text = decryptWhatsAppPayload(rawCode, secretKey);
      res.json({ text, parsed: parseCompactCodeServer(text) });
    } catch {
      res.status(400).json({
        error: 'লেখা বের করা যায়নি — কোড বা সার্ভারের key মিলছে না।',
      });
    }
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
