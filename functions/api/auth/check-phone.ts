import {
  checkRateLimit,
  getClientIp,
  getKv,
  jsonResponse,
  missingKvResponse,
  normalizePhone,
  parseJsonBody,
  type PagesContext,
  type StoredUser,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const kv = getKv(context.env);
  if (!kv) return missingKvResponse();

  const ip = getClientIp(context.request);
  const allowed = await checkRateLimit(kv, `check:${ip}`, 30, 60);
  if (!allowed) {
    return jsonResponse(
      { error: 'অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।' },
      429
    );
  }

  const body = await parseJsonBody(context.request);
  if (!body) {
    return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
  }

  const phoneE164 = normalizePhone(body.phone);
  if (!phoneE164) {
    return jsonResponse(
      { error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' },
      400
    );
  }

  const rawUser = await kv.get(`user:${phoneE164}`);
  let user: StoredUser | null = null;
  if (rawUser) {
    try {
      user = JSON.parse(rawUser) as StoredUser;
    } catch {
      user = null;
    }
  }

  return jsonResponse({
    phoneE164,
    exists: Boolean(user),
    hasPassword: Boolean(user?.passwordHash),
  });
}
