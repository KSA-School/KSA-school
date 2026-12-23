import {
  OTP_COOLDOWN_SEC,
  OTP_TTL_SEC,
  checkRateLimit,
  generateSixDigitOtp,
  getClientIp,
  getKv,
  hashSecret,
  jsonResponse,
  missingKvResponse,
  normalizePhone,
  parseJsonBody,
  sendTextBeeSms,
  type PagesContext,
  type PendingOtpRecord,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const kv = getKv(context.env);
  if (!kv) return missingKvResponse();

  const ip = getClientIp(context.request);
  const allowed = await checkRateLimit(kv, `otp-ip:${ip}`, 10, 10 * 60);
  if (!allowed) {
    return jsonResponse(
      { error: 'অনেকবার OTP অনুরোধ করা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।' },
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

  const now = Date.now();
  const otpKey = `otp:${phoneE164}`;
  const prevRaw = await kv.get(otpKey);
  if (prevRaw) {
    try {
      const prev = JSON.parse(prevRaw) as PendingOtpRecord;
      if (prev.lastSentAt && now - prev.lastSentAt < OTP_COOLDOWN_SEC * 1000) {
        const waitSec = Math.ceil(
          (OTP_COOLDOWN_SEC * 1000 - (now - prev.lastSentAt)) / 1000
        );
        return jsonResponse(
          {
            error: `আবার OTP পাঠাতে ${waitSec} সেকেন্ড অপেক্ষা করুন।`,
            retryAfterSec: waitSec,
          },
          429
        );
      }
    } catch {
      // Ignore malformed record and overwrite
    }
  }

  const otp = generateSixDigitOtp();
  // WebOTP spec requires the origin-bound line "@domain #OTP" on the final line (58 chars, 1 GSM-7 segment)
  const smsText = `KSA OTP: ${otp}\n@kurighar-shishu-academy.pages.dev #${otp}`;

  try {
    await sendTextBeeSms(context.env, phoneE164, smsText);
    const record: PendingOtpRecord = {
      otpHash: await hashSecret(otp),
      expiresAt: now + OTP_TTL_SEC * 1000,
      attempts: 0,
      lastSentAt: now,
    };
    await kv.put(otpKey, JSON.stringify(record), { expirationTtl: OTP_TTL_SEC });
    return jsonResponse({
      sent: true,
      phoneE164,
      cooldownSec: OTP_COOLDOWN_SEC,
      expiresInSec: OTP_TTL_SEC,
    });
  } catch (error) {
    const err = error as Error & { status?: number; code?: string };
    return jsonResponse(
      {
        error: err.message || 'OTP পাঠানো যায়নি।',
        code: err.code ?? 'TEXTBEE_ERROR',
      },
      err.status ?? 502
    );
  }
}
