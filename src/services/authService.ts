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

export type SessionCheckResult =
  | { status: 'valid'; user: AuthUser }
  | { status: 'invalid'; code?: string }
  | { status: 'offline' };

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'fetch',
};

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

export async function fetchCurrentSession(
  token?: string
): Promise<SessionCheckResult> {
  try {
    const headers: Record<string, string> = {
      'X-Requested-With': 'fetch',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
      headers,
    });
    if (res.status === 401 || res.status === 403) {
      let code: string | undefined;
      try {
        const body = (await res.json()) as { code?: unknown };
        if (typeof body.code === 'string') code = body.code;
      } catch {
        // ignore non-JSON
      }
      return { status: 'invalid', code };
    }
    if (!res.ok) {
      return { status: 'offline' };
    }
    const data = (await res.json()) as { user?: { phoneE164?: unknown } };
    if (typeof data.user?.phoneE164 === 'string' && data.user.phoneE164) {
      return { status: 'valid', user: { phoneE164: data.user.phoneE164 } };
    }
    return { status: 'invalid' };
  } catch {
    return { status: 'offline' };
  }
}

export async function logoutSession(token?: string): Promise<void> {
  try {
    const headers: Record<string, string> = {
      'X-Requested-With': 'fetch',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    // Ignore transient network errors on logout
  }
}

export async function checkPhoneStatus(phone: string): Promise<CheckPhoneResult> {
  const res = await fetch('/api/auth/check-phone', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ phone }),
  });
  return parseApiJson<CheckPhoneResult>(res);
}

export async function sendPhoneOtp(phone: string): Promise<SendOtpResult> {
  const res = await fetch('/api/auth/send-otp', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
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
    credentials: 'include',
    headers: DEFAULT_HEADERS,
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
    credentials: 'include',
    headers: DEFAULT_HEADERS,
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
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ phone, password }),
  });
  return parseApiJson<AuthSession>(res);
}
