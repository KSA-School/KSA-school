export interface KVNamespaceBinding {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AuthEnv {
  AUTH_KV?: KVNamespaceBinding;
  TEXTBEE_API_KEY?: string;
  TEXTBEE_DEVICE_ID?: string;
  AUTH_SESSION_SECRET?: string;
}

export interface PagesContext {
  request: Request;
  env: AuthEnv;
}

export interface StoredUser {
  phoneE164: string;
  passwordHash: string;
  createdAt: number;
  updatedAt: number;
}

export interface PendingOtpRecord {
  otpHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

export interface SetupTokenRecord {
  phoneE164: string;
  expiresAt: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export const TEXTBEE_ENDPOINT =
  'https://api.textbee.dev/api/v1/gateway/send-sms';
export const OTP_TTL_SEC = 5 * 60;
export const OTP_COOLDOWN_SEC = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const SETUP_TOKEN_TTL_SEC = 5 * 60;
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 4;
export const MAX_PASSWORD_LENGTH = 128;

// Cloudflare Workers Web Crypto allows up to 100,000 PBKDF2 iterations.
const PBKDF2_ITERATIONS = 100000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function getKv(env: AuthEnv): KVNamespaceBinding | null {
  return env.AUTH_KV ?? null;
}

export function missingKvResponse(): Response {
  return jsonResponse(
    {
      error:
        'সার্ভার স্টোরেজ (AUTH_KV) এখনো যুক্ত করা হয়নি। Cloudflare Pages → Settings → Bindings থেকে AUTH_KV যোগ করুন।',
      code: 'AUTH_KV_MISSING',
    },
    503
  );
}

export function getSessionSecret(env: AuthEnv): string | null {
  const secret = (env.AUTH_SESSION_SECRET ?? '').trim();
  return secret.length >= 16 ? secret : null;
}

export function missingSecretResponse(): Response {
  return jsonResponse(
    {
      error:
        'সেশন সিক্রেট (AUTH_SESSION_SECRET) এখনো কনফিগার করা হয়নি। Cloudflare Pages → Settings → Environment variables-এ কমপক্ষে ১৬ অক্ষরের AUTH_SESSION_SECRET যোগ করুন।',
      code: 'AUTH_SECRET_MISSING',
    },
    503
  );
}

export async function parseJsonBody(
  request: Request
): Promise<Record<string, unknown> | null> {
  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > 16 * 1024) {
    return null;
  }
  try {
    const text = await request.text();
    if (text.length > 16 * 1024) return null;
    if (!text.trim()) return {};
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function toEnglishDigits(input: string): string {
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

export function normalizePhone(raw: unknown): string | null {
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

export function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function checkRateLimit(
  kv: KVNamespaceBinding,
  key: string,
  maxRequests: number,
  windowSec: number
): Promise<boolean> {
  const kvKey = `rl:${key}`;
  const now = Date.now();
  try {
    const raw = await kv.get(kvKey);
    let bucket: RateBucket | null = raw ? (JSON.parse(raw) as RateBucket) : null;
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 1, resetAt: now + windowSec * 1000 };
      await kv.put(kvKey, JSON.stringify(bucket), {
        expirationTtl: Math.max(60, windowSec),
      });
      return true;
    }
    if (bucket.count >= maxRequests) {
      return false;
    }
    bucket.count += 1;
    const remainingSec = Math.max(60, Math.ceil((bucket.resetAt - now) / 1000));
    await kv.put(kvKey, JSON.stringify(bucket), { expirationTtl: remainingSec });
    return true;
  } catch {
    return true;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const padded = input
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(input.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashSecret(value: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(value),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2:${PBKDF2_ITERATIONS}:${bytesToHex(salt)}:${bytesToHex(
    new Uint8Array(bits)
  )}`;
}

export async function verifySecret(
  value: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 1000 || !salt || !expected) {
    return false;
  }
  try {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(value),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      expected.length * 8
    );
    return constantTimeEqual(new Uint8Array(bits), expected);
  } catch {
    return false;
  }
}

export function generateSixDigitOtp(): string {
  // Rejection sampling avoids modulo bias across [100000, 999999].
  const range = 900000;
  const maxValid = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  let num = 0;
  do {
    crypto.getRandomValues(buf);
    num = buf[0];
  } while (num >= maxValid);
  return String(100000 + (num % range));
}

export function generateRandomToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

export async function signSessionToken(
  phoneE164: string,
  secret: string
): Promise<string> {
  const payload = bytesToBase64Url(
    encoder.encode(
      JSON.stringify({ sub: phoneE164, exp: Date.now() + SESSION_TTL_MS })
    )
  );
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return `${payload}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken(
  token: string,
  secret: string
): Promise<{ phoneE164: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sigB64] = parts;
  if (!payload || !sigB64) return null;

  const sigBytes = base64UrlToBytes(sigB64);
  if (!sigBytes) return null;

  const key = await importHmacKey(secret);
  const expectedBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(payload)
  );
  if (!constantTimeEqual(sigBytes, new Uint8Array(expectedBuf))) return null;

  const payloadBytes = base64UrlToBytes(payload);
  if (!payloadBytes) return null;

  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as {
      sub?: unknown;
      exp?: unknown;
    };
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

export async function sendTextBeeSms(
  env: AuthEnv,
  phoneE164: string,
  message: string
): Promise<void> {
  const apiKey = (env.TEXTBEE_API_KEY ?? '').trim();
  const deviceId = (env.TEXTBEE_DEVICE_ID ?? '').trim();

  if (!apiKey) {
    const err = new Error(
      'SMS সার্ভিস (TextBee) এখনো কনফিগার করা হয়নি। Cloudflare Pages → Settings → Environment variables-এ TEXTBEE_API_KEY যোগ করুন।'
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
