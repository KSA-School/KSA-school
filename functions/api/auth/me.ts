import {
  getSessionSecret,
  jsonResponse,
  missingSecretResponse,
  verifySessionToken,
  type PagesContext,
} from './_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const secret = getSessionSecret(context.env);
  if (!secret) return missingSecretResponse();

  const authHeader = context.request.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'লগইন করা নেই।' }, 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const verified = await verifySessionToken(token, secret);
  if (!verified) {
    return jsonResponse({ error: 'সেশনের মেয়াদ শেষ হয়েছে।' }, 401);
  }

  return jsonResponse({ user: { phoneE164: verified.phoneE164 } });
}
