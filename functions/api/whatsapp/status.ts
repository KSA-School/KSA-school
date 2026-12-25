import {
  jsonResponse,
  verifyAdminFirebaseToken,
  type WhatsAppPagesContext,
} from './_shared';

export async function onRequestGet(
  context: WhatsAppPagesContext
): Promise<Response> {
  const auth = await verifyAdminFirebaseToken(context.request);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status);
  }
  const configured = Boolean((context.env.WHATSAPP_CODE_KEY ?? '').trim());
  return jsonResponse({ configured });
}
