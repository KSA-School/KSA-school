import {
  OTP_MAX_ATTEMPTS,
  SETUP_TOKEN_TTL_SEC,
  checkRateLimit,
  generateRandomToken,
  getClientIp,
  getKv,
  jsonResponse,
  missingKvResponse,
  normalizePhone,
  parseJsonBody,
  toEnglishDigits,
  verifySecret,
  type PagesContext,
  type PendingOtpRecord,
  type SetupTokenRecord,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const kv = getKv(context.env);
  if (!kv) return missingKvResponse();

  const ip = getClientIp(context.request);
  const allowed = await checkRateLimit(kv, `verify-ip:${ip}`, 20, 10 * 60);
  if (!allowed) {
    return jsonResponse(
      { error: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।' },
      429
    );
  }

  const body = await parseJsonBody(context.request);
  if (!body) {
    return jsonResponse({ error: 'অবৈধ অনুরোধ।' }, 400);
  }

  const phoneE164 = normalizePhone(body.phone);
  const otpRaw =
    typeof body.otp === 'string' ? toEnglishDigits(body.otp).trim() : '';
  const otp = otpRaw.replace(/\D/g, '');

  if (!phoneE164 || otp.length !== 6) {
    return jsonResponse({ error: 'সঠিক ৬ সংখ্যার OTP কোড দিন।' }, 400);
  }

  const otpKey = `otp:${phoneE164}`;
  const rawRecord = await kv.get(otpKey);
  if (!rawRecord) {
    return jsonResponse(
      { error: 'OTP-এর মেয়াদ শেষ হয়েছে। আবার OTP পাঠান।' },
      400
    );
  }

  let record: PendingOtpRecord;
  try {
    record = JSON.parse(rawRecord) as PendingOtpRecord;
  } catch {
    await kv.delete(otpKey);
    return jsonResponse(
      { error: 'OTP-এর মেয়াদ শেষ হয়েছে। আবার OTP পাঠান।' },
      400
    );
  }

  if (record.expiresAt <= Date.now()) {
    await kv.delete(otpKey);
    return jsonResponse(
      { error: 'OTP-এর মেয়াদ শেষ হয়েছে। আবার OTP পাঠান।' },
      400
    );
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await kv.delete(otpKey);
    return jsonResponse(
      { error: 'অনেকবার ভুল OTP দেওয়া হয়েছে। নতুন OTP পাঠান।' },
      429
    );
  }

  const valid = await verifySecret(otp, record.otpHash);
  if (!valid) {
    record.attempts += 1;
    const remainingSec = Math.max(
      60,
      Math.ceil((record.expiresAt - Date.now()) / 1000)
    );
    await kv.put(otpKey, JSON.stringify(record), {
      expirationTtl: remainingSec,
    });
    return jsonResponse(
      { error: 'OTP কোডটি সঠিক নয়। আবার চেষ্টা করুন।' },
      400
    );
  }

  await kv.delete(otpKey);
  const setupToken = generateRandomToken(24);
  const setupRecord: SetupTokenRecord = {
    phoneE164,
    expiresAt: Date.now() + SETUP_TOKEN_TTL_SEC * 1000,
  };
  await kv.put(`setup:${setupToken}`, JSON.stringify(setupRecord), {
    expirationTtl: SETUP_TOKEN_TTL_SEC,
  });

  return jsonResponse({ verified: true, phoneE164, setupToken });
}
