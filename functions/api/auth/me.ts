import {
  SESSION_COOKIE_MAX_AGE_SEC,
  SESSION_COOKIE_NAME,
  buildSessionCookie,
  constantTimeStringEqual,
  getKv,
  getSessionSecret,
  jsonResponse,
  missingKvResponse,
  missingSecretResponse,
  parseCookieHeader,
  verifySessionToken,
  type PagesContext,
  type StoredUser,
} from './_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const kv = getKv(context.env);
  if (!kv) return missingKvResponse();

  const secret = getSessionSecret(context.env);
  if (!secret) return missingSecretResponse();

  const authHeader = context.request.headers.get('Authorization') ?? '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : null;
  const cookieToken = parseCookieHeader(
    context.request.headers.get('Cookie'),
    SESSION_COOKIE_NAME
  );
  const token = bearerToken || cookieToken;
  if (!token) {
    return jsonResponse({ error: 'লগইন করা নেই।' }, 401);
  }

  const verified = await verifySessionToken(token, secret);
  if (!verified) {
    return jsonResponse(
      { error: 'সেশনের মেয়াদ শেষ হয়েছে।', code: 'SESSION_INVALID' },
      401,
      { 'Set-Cookie': buildSessionCookie('', context.request, 0) }
    );
  }

  const rawUser = await kv.get(`user:${verified.phoneE164}`);
  let user: StoredUser | null = null;
  if (rawUser) {
    try {
      user = JSON.parse(rawUser) as StoredUser;
    } catch {
      user = null;
    }
  }

  if (
    !user?.activeSessionId ||
    !constantTimeStringEqual(user.activeSessionId, verified.sessionId)
  ) {
    return jsonResponse(
      {
        error: 'অন্য ডিভাইসে লগইন করা হয়েছে। আবার লগইন করুন।',
        code: 'SESSION_REPLACED',
      },
      401,
      { 'Set-Cookie': buildSessionCookie('', context.request, 0) }
    );
  }

  return jsonResponse(
    { user: { phoneE164: verified.phoneE164 } },
    200,
    {
      'Set-Cookie': buildSessionCookie(
        token,
        context.request,
        SESSION_COOKIE_MAX_AGE_SEC
      ),
    }
  );
}
