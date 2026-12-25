import {
  buildCompactCode,
  encryptPayload,
  jsonResponse,
  type WhatsAppPagesContext,
} from './_shared';

export async function onRequestPost(
  context: WhatsAppPagesContext
): Promise<Response> {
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
  let body: {
    name?: unknown;
    roll?: unknown;
    className?: unknown;
    mobile?: unknown;
    plain?: unknown;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'সঠিক তথ্য দিন।' }, 400);
  }
  const plain =
    typeof body?.plain === 'string' && body.plain.trim()
      ? body.plain.trim().slice(0, 300)
      : buildCompactCode(body ?? {});
  if (!plain || plain.length < 4) {
    return jsonResponse({ error: 'সঠিক তথ্য দিন।' }, 400);
  }
  try {
    const code = await encryptPayload(plain, secretKey);
    return jsonResponse({ code });
  } catch {
    return jsonResponse({ error: 'কোড তৈরি করা যায়নি।' }, 500);
  }
}
