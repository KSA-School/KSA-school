import type { ClassOption } from '../types/directory';
import { toEnglishDigits, toLocalBangladeshiPhone } from './bengali';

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

const CODE_TO_CLASS: Record<string, ClassOption> = {
  p: 'প্লে',
  nr: 'নার্সারী',
  '1': 'প্রথম',
  '2': 'দ্বিতীয়',
  '3': 'তৃতীয়',
  '4': 'চতুর্থ',
  '5': 'পঞ্চম',
  t: 'শিক্ষক',
};

export interface CompactStudentInfo {
  name?: string;
  roll?: string;
  className?: string;
  mobile?: string;
}

export function buildCompactStudentCode(info: CompactStudentInfo): string {
  const cleanName = (info.name ?? '').trim().replace(/\s+/g, ' ');
  const cleanRoll = toEnglishDigits(info.roll ?? '').trim().replace(/\s+/g, '');
  const rawClass = (info.className ?? '').normalize('NFC').trim();
  const classCode = CLASS_TO_CODE[rawClass] ?? CLASS_TO_CODE[(info.className ?? '').trim()] ?? '';
  const localMobile = toLocalBangladeshiPhone(info.mobile ?? '');
  const cleanMobile = toEnglishDigits(localMobile).replace(/\D/g, '');
  return `n${cleanName}r${cleanRoll}c${classCode}mn${cleanMobile}`;
}

export function parseCompactStudentCode(raw: string): {
  name: string;
  roll: string;
  className: string;
  classCode: string;
  mobile: string;
} | null {
  const text = raw.trim();
  const match = text.match(/^n(.*)r([^rc]*)c([a-z0-9]*)mn(\d*)$/i);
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

export function extractCodeFromWhatsAppMessage(raw: string): string {
  const trimmed = raw.trim();
  const prefix = 'Hi! আমি এপটি ব্যবহার করছি।';
  if (trimmed.startsWith(prefix)) {
    return trimmed.slice(prefix.length).replace(/\s+/g, '');
  }
  const idx = trimmed.indexOf(prefix);
  if (idx !== -1) {
    return trimmed.slice(idx + prefix.length).replace(/\s+/g, '');
  }
  return trimmed.replace(/\s+/g, '');
}

export function buildWhatsAppVerifyMessage(encryptedCode?: string): string {
  const code = (encryptedCode ?? '').trim();
  if (code) {
    return `Hi! আমি এপটি ব্যবহার করছি। ${code}`;
  }
  return 'Hi! আমি এপটি ব্যবহার করছি।';
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(str: string): Uint8Array {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function deriveAesGcmKey(
  keyStr: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(keyStr),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBuf = new Uint8Array(salt.byteLength);
  saltBuf.set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuf, iterations: 200000, hash: 'SHA-256' },
    baseKey,
    256
  );
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptTextToCode(
  plain: string,
  keyStr: string
): Promise<string> {
  const cleanKey = keyStr.trim();
  if (!plain || !cleanKey) {
    throw new Error('লেখা আর key দুটোই দিন।');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await deriveAesGcmKey(cleanKey, salt);
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    new TextEncoder().encode(plain)
  );
  const payload = new Uint8Array(salt.length + iv.length + ctBuf.byteLength);
  payload.set(salt, 0);
  payload.set(iv, salt.length);
  payload.set(new Uint8Array(ctBuf), salt.length + iv.length);
  return bytesToBase64(payload);
}

export async function decryptCodeToText(
  rawCode: string,
  keyStr: string
): Promise<string> {
  const codeVal = extractCodeFromWhatsAppMessage(rawCode);
  const cleanKey = keyStr.trim();
  if (!codeVal || !cleanKey) {
    throw new Error('কোড আর key দুটোই দিন।');
  }
  const raw = base64ToBytes(codeVal);
  if (raw.length <= 28) {
    throw new Error('লেখা বের করা যায়নি — key বা কোড ভুল হতে পারে।');
  }
  const salt = raw.slice(0, 16);
  const iv = raw.slice(16, 28);
  const ct = raw.slice(28);
  const cryptoKey = await deriveAesGcmKey(cleanKey, salt);
  const ptBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    ct
  );
  return new TextDecoder().decode(ptBuf);
}

export async function requestServerEncryptWhatsAppCode(
  info: CompactStudentInfo
): Promise<string | null> {
  try {
    const resp = await fetch('/api/whatsapp/encrypt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: info.name ?? '',
        roll: info.roll ?? '',
        className: info.className ?? '',
        mobile: info.mobile ?? '',
      }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { code?: unknown };
    return typeof data.code === 'string' && data.code.trim()
      ? data.code.trim()
      : null;
  } catch {
    return null;
  }
}

export async function fetchServerWhatsAppKeyStatus(
  idToken: string
): Promise<{ configured: boolean } | null> {
  try {
    const resp = await fetch('/api/whatsapp/status', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { configured?: unknown };
    return { configured: Boolean(data.configured) };
  } catch {
    return null;
  }
}

export async function requestServerDecryptWhatsAppCode(
  codeOrMessage: string,
  idToken: string
): Promise<{
  text: string;
  parsed: ReturnType<typeof parseCompactStudentCode>;
}> {
  const resp = await fetch('/api/whatsapp/decrypt', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ code: codeOrMessage }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    text?: unknown;
    parsed?: ReturnType<typeof parseCompactStudentCode>;
    error?: unknown;
  };
  if (!resp.ok || typeof data.text !== 'string') {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'লেখা বের করা যায়নি — কোড বা সার্ভারের key মিলছে না।'
    );
  }
  return {
    text: data.text,
    parsed: data.parsed ?? parseCompactStudentCode(data.text),
  };
}

