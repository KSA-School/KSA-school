import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  SESSION_COOKIE_MAX_AGE_SEC,
  buildSessionCookie,
  generateRandomToken,
  getKv,
  getSessionSecret,
  hashSecret,
  jsonResponse,
  missingKvResponse,
  missingSecretResponse,
  parseJsonBody,
  signSessionToken,
  type PagesContext,
  type SetupTokenRecord,
  type StoredUser,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const kv = getKv(context.env);
  if (!kv) return missingKvResponse();

  const secret = getSessionSecret(context.env);
  if (!secret) return missingSecretResponse();

  const body = await parseJsonBody(context.request);
  if (!body) {
    return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
  }

  const setupToken =
    typeof body.setupToken === 'string' ? body.setupToken.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!setupToken) {
    return jsonResponse({ error: 'অনুগ্রহ করে প্রথমে OTP যাচাই করুন।' }, 400);
  }

  const setupKey = `setup:${setupToken}`;
  const rawSetup = await kv.get(setupKey);
  if (!rawSetup) {
    return jsonResponse(
      { error: 'সময় শেষ হয়ে গেছে। আবার OTP যাচাই করুন।' },
      401
    );
  }

  let setup: SetupTokenRecord;
  try {
    setup = JSON.parse(rawSetup) as SetupTokenRecord;
  } catch {
    await kv.delete(setupKey);
    return jsonResponse(
      { error: 'সময় শেষ হয়ে গেছে। আবার OTP যাচাই করুন।' },
      401
    );
  }

  if (setup.expiresAt <= Date.now()) {
    await kv.delete(setupKey);
    return jsonResponse(
      { error: 'সময় শেষ হয়ে গেছে। আবার OTP যাচাই করুন।' },
      401
    );
  }

  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    return jsonResponse(
      { error: `পাসওয়ার্ড কমপক্ষে ${MIN_PASSWORD_LENGTH} অক্ষরের হতে হবে।` },
      400
    );
  }

  // Consume setup token before persisting the new password
  await kv.delete(setupKey);

  const userKey = `user:${setup.phoneE164}`;
  const prevRaw = await kv.get(userKey);
  let createdAt = Date.now();
  if (prevRaw) {
    try {
      const prev = JSON.parse(prevRaw) as StoredUser;
      if (typeof prev.createdAt === 'number') createdAt = prev.createdAt;
    } catch {
      // Ignore malformed previous record
    }
  }

  const now = Date.now();
  const sessionId = generateRandomToken(24);
  const user: StoredUser = {
    phoneE164: setup.phoneE164,
    passwordHash: await hashSecret(password),
    activeSessionId: sessionId,
    createdAt,
    updatedAt: now,
  };
  await kv.put(userKey, JSON.stringify(user));

  const token = await signSessionToken(setup.phoneE164, sessionId, secret);
  return jsonResponse(
    {
      token,
      user: { phoneE164: setup.phoneE164 },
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
