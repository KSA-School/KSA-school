import {
  SESSION_COOKIE_MAX_AGE_SEC,
  buildSessionCookie,
  checkRateLimit,
  generateRandomToken,
  getClientIp,
  getKv,
  getSessionSecret,
  jsonResponse,
  missingKvResponse,
  missingSecretResponse,
  normalizePhone,
  parseJsonBody,
  signSessionToken,
  verifySecret,
  type PagesContext,
  type StoredUser,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const kv = getKv(context.env);
  if (!kv) return missingKvResponse();

  const secret = getSessionSecret(context.env);
  if (!secret) return missingSecretResponse();

  const ip = getClientIp(context.request);
  const allowed = await checkRateLimit(kv, `login-ip:${ip}`, 20, 10 * 60);
  if (!allowed) {
    return jsonResponse(
      { error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।' },
      429
    );
  }

  const body = await parseJsonBody(context.request);
  if (!body) {
    return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
  }

  const phoneE164 = normalizePhone(body.phone);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!phoneE164 || !password) {
    return jsonResponse({ error: 'মোবাইল নম্বর ও পাসওয়ার্ড দিন।' }, 400);
  }

  const rawUser = await kv.get(`user:${phoneE164}`);
  if (!rawUser) {
    return jsonResponse(
      { error: 'পাসওয়ার্ডটি সঠিক নয়। আবার সঠিক পাসওয়ার্ড দিন।' },
      401
    );
  }

  let user: StoredUser;
  try {
    user = JSON.parse(rawUser) as StoredUser;
  } catch {
    return jsonResponse(
      { error: 'পাসওয়ার্ডটি সঠিক নয়। আবার সঠিক পাসওয়ার্ড দিন।' },
      401
    );
  }

  const valid = await verifySecret(password, user.passwordHash);
  if (!valid) {
    return jsonResponse(
      { error: 'পাসওয়ার্ডটি সঠিক নয়। আবার সঠিক পাসওয়ার্ড দিন।' },
      401
    );
  }

  const sessionId = generateRandomToken(24);
  const updatedUser: StoredUser = {
    ...user,
    activeSessionId: sessionId,
    updatedAt: Date.now(),
  };
  await kv.put(`user:${phoneE164}`, JSON.stringify(updatedUser));

  const token = await signSessionToken(phoneE164, sessionId, secret);
  return jsonResponse(
    {
      token,
      user: { phoneE164 },
    },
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
