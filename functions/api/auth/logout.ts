import {
  SESSION_COOKIE_NAME,
  buildSessionCookie,
  constantTimeStringEqual,
  getKv,
  getSessionSecret,
  isSameOriginOrCustomHeader,
  jsonResponse,
  parseCookieHeader,
  verifySessionToken,
  type PagesContext,
  type StoredUser,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isSameOriginOrCustomHeader(context.request)) {
    return jsonResponse({ error: 'অননুমোদিত অনুরোধ।' }, 403);
  }

  const kv = getKv(context.env);
  const secret = getSessionSecret(context.env);
  if (kv && secret) {
    const authHeader = context.request.headers.get('Authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;
    const cookieToken = parseCookieHeader(
      context.request.headers.get('Cookie'),
      SESSION_COOKIE_NAME
    );
    const token = bearerToken || cookieToken;
    if (token) {
      const verified = await verifySessionToken(token, secret);
      if (verified) {
        const userKey = `user:${verified.phoneE164}`;
        const rawUser = await kv.get(userKey);
        if (rawUser) {
          try {
            const user = JSON.parse(rawUser) as StoredUser;
            if (
              user.activeSessionId &&
              constantTimeStringEqual(user.activeSessionId, verified.sessionId)
            ) {
              const updated: StoredUser = {
                phoneE164: user.phoneE164,
                passwordHash: user.passwordHash,
                createdAt: user.createdAt,
                updatedAt: Date.now(),
              };
              await kv.put(userKey, JSON.stringify(updated));
            }
          } catch {
            // Ignore parse error during logout
          }
        }
      }
    }
  }

  return jsonResponse({ loggedOut: true }, 200, {
    'Set-Cookie': buildSessionCookie('', context.request, 0),
  });
}
