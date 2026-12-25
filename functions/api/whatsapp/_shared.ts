export interface WhatsAppEnv {
  WHATSAPP_CODE_KEY?: string;
}

export interface WhatsAppPagesContext {
  request: Request;
  env: WhatsAppEnv;
}

const FIREBASE_PROJECT_ID = 'ksa-app-14520';
const FIREBASE_ADMIN_EMAIL = 'h2097909@gmail.com';
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const WA_PBKDF2_ITERATIONS = 100000;

const EN_DIGITS: Record<string, string> = {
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

const CLASS_TO_CODE: Record<string, string> = {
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

const CODE_TO_CLASS: Record<string, string> = {
  p: 'প্লে',
  nr: 'নার্সারী',
  '1': 'প্রথম',
  '2': 'দ্বিতীয়',
  '3': 'তৃতীয়',
  '4': 'চতুর্থ',
  '5': 'পঞ্চম',
  t: 'শিক্ষক',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function toEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => EN_DIGITS[d] ?? d);
}

export function buildCompactCode(input: {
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
  const classCode = CLASS_TO_CODE[rawClass] ?? '';
  const rawMobile = toEnglishDigits(
    typeof input.mobile === 'string' ? input.mobile : ''
  ).replace(/\D/g, '');
  const localMobile =
    rawMobile.startsWith('8801') && rawMobile.length === 13
      ? `0${rawMobile.slice(3)}`
      : rawMobile.slice(0, 15);
  return `n${cleanName}r${cleanRoll}c${classCode}mn${localMobile}`;
}

export function parseCompactCode(raw: string) {
  const match = raw.trim().match(/^n(.*)r([^rc]*)c([a-z0-9]*)mn(\d*)$/i);
  if (!match) return null;
  const [, name, roll, classCode, mobile] = match;
  const lowerCode = classCode.toLowerCase();
  return {
    name: name.trim(),
    roll: roll.trim(),
    classCode: lowerCode,
    className: CODE_TO_CLASS[lowerCode] ?? classCode,
    mobile: mobile.trim(),
  };
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64UrlToBytes(segment: string): Uint8Array {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return base64ToBytes(padded + '='.repeat(padLen));
}

function decodeJwtSegment<T>(segment: string): T {
  const bytes = base64UrlToBytes(segment);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

async function deriveAesKey(
  secretKey: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretKey),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBuf = new Uint8Array(salt.byteLength);
  saltBuf.set(salt);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuf,
      iterations: WA_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptPayload(
  plain: string,
  secretKey: string
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(secretKey, salt);
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plain)
  );
  const payload = new Uint8Array(salt.length + iv.length + ctBuf.byteLength);
  payload.set(salt, 0);
  payload.set(iv, salt.length);
  payload.set(new Uint8Array(ctBuf), salt.length + iv.length);
  return bytesToBase64(payload);
}

export async function decryptPayload(
  rawCode: string,
  secretKey: string
): Promise<string> {
  const prefix = 'Hi! আমি এপটি ব্যবহার করছি।';
  let clean = rawCode.trim();
  const idx = clean.indexOf(prefix);
  if (idx !== -1) {
    clean = clean.slice(idx + prefix.length);
  }
  clean = clean.replace(/\s+/g, '');
  const raw = base64ToBytes(clean);
  if (raw.length <= 44) {
    throw new Error('INVALID_CODE');
  }
  const salt = raw.slice(0, 16);
  const iv = raw.slice(16, 28);
  const ct = raw.slice(28);
  const key = await deriveAesKey(secretKey, salt);
  const ptBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ct
  );
  return new TextDecoder().decode(ptBuf);
}

let cachedJwks: { keys: Map<string, CryptoKey>; expiresAt: number } | null = null;

async function getFirebasePublicKeys(): Promise<Map<string, CryptoKey>> {
  if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
    return cachedJwks.keys;
  }
  const resp = await fetch(FIREBASE_JWKS_URL);
  if (!resp.ok) {
    throw new Error('JWKS_FETCH_FAILED');
  }
  const body = (await resp.json()) as {
    keys?: Array<JsonWebKey & { kid?: string }>;
  };
  const map = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (jwk.kid) {
      const key = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      map.set(jwk.kid, key);
    }
  }
  cachedJwks = { keys: map, expiresAt: Date.now() + 60 * 60 * 1000 };
  return map;
}

export async function verifyAdminFirebaseToken(
  request: Request
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = request.headers.get('Authorization') || '';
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
    let pubKey = (await getFirebasePublicKeys()).get(header.kid);
    if (!pubKey) {
      cachedJwks = null;
      pubKey = (await getFirebasePublicKeys()).get(header.kid);
    }
    if (!pubKey) {
      return { ok: false, status: 401, error: 'টোকেন যাচাই করা যায়নি।' };
    }
    const sigBytes = base64UrlToBytes(parts[2]);
    const sigCopy = new Uint8Array(sigBytes.byteLength);
    sigCopy.set(sigBytes);
    const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      pubKey,
      sigCopy,
      dataBytes
    );
    if (!valid) {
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
