import {
  decryptPayload,
  jsonResponse,
  parseCompactCode,
  verifyAdminFirebaseToken,
  type WhatsAppPagesContext,
} from './_shared';

export async function onRequestPost(
  context: WhatsAppPagesContext
): Promise<Response> {
  const auth = await verifyAdminFirebaseToken(context.request);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status);
  }
  const secretKey = (context.env.WHATSAPP_CODE_KEY ?? '').trim();
  if (!secretKey) {
    return jsonResponse(
      {
        error: 'সার্ভারে WHATSAPP_CODE_KEY সেট করা হয়নি।',
        code: 'WHATSAPP_KEY_MISSING',
      },
      503
    );
  }
  let body: { code?: unknown };
  try {
    body = (await context.request.json()) as { code?: unknown };
  } catch {
    return jsonResponse({ error: 'সঠিক কোড দিন।' }, 400);
  }
  const rawCode = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!rawCode || rawCode.length > 2000) {
    return jsonResponse({ error: 'সঠিক কোড দিন।' }, 400);
  }
  try {
    const text = await decryptPayload(rawCode, secretKey);
    return jsonResponse({ text, parsed: parseCompactCode(text) });
  } catch {
    return jsonResponse(
      { error: 'লেখা বের করা যায়নি — কোড বা সার্ভারের key মিলছে না।' },
      400
    );
  }
}
