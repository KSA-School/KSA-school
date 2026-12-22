export interface AuthUser {
  phoneE164: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface CheckPhoneResult {
  phoneE164: string;
  exists: boolean;
  hasPassword: boolean;
}

export interface SendOtpResult {
  sent: boolean;
  phoneE164: string;
  cooldownSec: number;
  expiresInSec: number;
}

export interface VerifyOtpResult {
  verified: boolean;
  phoneE164: string;
  setupToken: string;
}

async function parseApiJson<T>(response: Response): Promise<T> {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error
        : 'অনুরোধ সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।';
    const err = new Error(message) as Error & {
      code?: string;
      status?: number;
      retryAfterSec?: number;
    };
    err.status = response.status;
    if (typeof payload.code === 'string') err.code = payload.code;
    if (typeof payload.retryAfterSec === 'number') {
      err.retryAfterSec = payload.retryAfterSec;
    }
    throw err;
  }

  return payload as T;
}

export async function checkPhoneStatus(phone: string): Promise<CheckPhoneResult> {
  const res = await fetch('/api/auth/check-phone', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  return parseApiJson<CheckPhoneResult>(res);
}

export async function sendPhoneOtp(phone: string): Promise<SendOtpResult> {
  const res = await fetch('/api/auth/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  return parseApiJson<SendOtpResult>(res);
}

export async function verifyPhoneOtp(
  phone: string,
  otp: string
): Promise<VerifyOtpResult> {
  const res = await fetch('/api/auth/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp }),
  });
  return parseApiJson<VerifyOtpResult>(res);
}

export async function setAccountPassword(
  setupToken: string,
  password: string
): Promise<AuthSession> {
  const res = await fetch('/api/auth/set-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ setupToken, password }),
  });
  return parseApiJson<AuthSession>(res);
}

export async function loginWithPassword(
  phone: string,
  password: string
): Promise<AuthSession> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  return parseApiJson<AuthSession>(res);
}
