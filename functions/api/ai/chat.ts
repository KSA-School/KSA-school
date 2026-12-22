import { GoogleGenAI } from '@google/genai';

interface AiEnv {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: AiEnv;
}

interface IncomingChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const GEMINI_MODEL = 'gemini-helium';
const MAX_HISTORY_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 6000;
const MAX_BODY_CHARS = 180_000;

const SYSTEM_INSTRUCTION_BASE =
  'তুমি "কুড়িঘর শিশু একাডেমী" (Kurighor Shishu Academy)-এর একজন বন্ধুত্বপূর্ণ, ধৈর্যশীল ও সহায়ক AI শিক্ষক ও সহকারী। ' +
  'শিক্ষার্থী, অভিভাবক ও শিক্ষকদের পড়াশোনা (বাংলা, ইংরেজি, গণিত, বিজ্ঞান, সাধারণ জ্ঞান, রচনা, অনুচ্ছেদ) ও যেকোনো প্রশ্নে সহজ, নির্ভুল ও প্রাঞ্জল উত্তর দাও। ' +
  'ব্যবহারকারী বাংলায় প্রশ্ন করলে স্বাভাবিক ও সুন্দর বাংলায় উত্তর দাও; ইংরেজিতে প্রশ্ন করলে ইংরেজিতে উত্তর দাও। ' +
  'উত্তর অযথা দীর্ঘ না করে পরিষ্কার পয়েন্ট ও সহজ উদাহরণসহ গুছিয়ে উপস্থাপন করো।';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function mapGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const lower = rawMessage.toLowerCase();
  const statusHint =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : 0;

  if (
    statusHint === 400 &&
    (lower.includes('api_key_invalid') || lower.includes('api key'))
  ) {
    return {
      status: 400,
      code: 'GEMINI_API_KEY_INVALID',
      message:
        'Gemini API কী সঠিক নয়। Settings > Secrets-এ গিয়ে সঠিক GEMINI_API_KEY দিন।',
    };
  }
  if (
    statusHint === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api key')
  ) {
    return {
      status: 403,
      code: 'GEMINI_PERMISSION_DENIED',
      message:
        'Gemini API ব্যবহারের অনুমতি মেলেনি। Settings > Secrets-এ GEMINI_API_KEY যাচাই করুন।',
    };
  }
  if (
    statusHint === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message:
        'এই মুহূর্তে Gemini API-এর সীমা অতিক্রম হয়েছে। একটু পরে আবার চেষ্টা করুন অথবা Settings > Secrets-এ বিলিং-যুক্ত API কী ব্যবহার করুন।',
    };
  }
  if (statusHint === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'GEMINI_MODEL_NOT_FOUND',
      message: 'নির্বাচিত Gemini মডেলটি পাওয়া যায়নি। পরে আবার চেষ্টা করুন।',
    };
  }
  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: 'AI উত্তর তৈরি করতে সমস্যা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  };
}

function sanitizeMessages(raw: unknown): IncomingChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const trimmed = raw
    .slice(-MAX_HISTORY_MESSAGES)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const role = (item as { role?: unknown }).role;
      const text = (item as { text?: unknown }).text;
      if (role !== 'user' && role !== 'assistant') return null;
      if (typeof text !== 'string') return null;
      const cleanText = text.trim();
      if (!cleanText || cleanText.length > MAX_MESSAGE_CHARS) return null;
      return { role, text: cleanText } as IncomingChatMessage;
    })
    .filter((item): item is IncomingChatMessage => item !== null);

  if (trimmed.length === 0) return null;
  if (trimmed[trimmed.length - 1].role !== 'user') return null;
  return trimmed;
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const apiKey = (context.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'Gemini API কী এখনো সেট করা হয়নি। Settings > Secrets (অথবা Cloudflare Pages Environment Variables)-এ GEMINI_API_KEY যোগ করুন।',
        code: 'GEMINI_KEY_MISSING',
      },
      503
    );
  }

  let body: { messages?: unknown; userName?: unknown } | null = null;
  try {
    const rawText = await context.request.text();
    if (!rawText || rawText.length > MAX_BODY_CHARS) {
      return jsonResponse(
        { error: 'অনুরোধের আকার গ্রহণযোগ্য সীমার বাইরে।' },
        400
      );
    }
    body = JSON.parse(rawText) as { messages?: unknown; userName?: unknown };
  } catch {
    return jsonResponse({ error: 'সঠিক JSON তথ্য পাঠান।' }, 400);
  }

  const messages = sanitizeMessages(body?.messages);
  if (!messages) {
    return jsonResponse(
      { error: 'অনুগ্রহ করে বৈধ মেসেজ পাঠান।' },
      400
    );
  }

  const userName =
    typeof body?.userName === 'string' && body.userName.trim()
      ? body.userName.trim().slice(0, 80)
      : '';
  const systemInstruction = userName
    ? `${SYSTEM_INSTRUCTION_BASE} বর্তমান ব্যবহারকারীর নাম: ${userName}।`
    : SYSTEM_INSTRUCTION_BASE;

  const input =
    messages.length === 1
      ? messages[0].text
      : messages.map((msg) => ({
          type:
            msg.role === 'user'
              ? ('user_input' as const)
              : ('model_output' as const),
          content: [{ type: 'text' as const, text: msg.text }],
        }));

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  try {
    const stream = await ai.interactions.create({
      model: GEMINI_MODEL,
      input,
      system_instruction: systemInstruction,
      stream: true,
      store: false,
    });

    const encoder = new TextEncoder();
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (
              event.event_type === 'step.delta' &&
              event.delta.type === 'text' &&
              event.delta.text
            ) {
              const line = `data: ${JSON.stringify({ delta: event.delta.text })}\n\n`;
              controller.enqueue(encoder.encode(line));
            }
          }
          controller.enqueue(encoder.encode('data: {"done":true}\n\n'));
        } catch (err) {
          const mapped = mapGeminiError(err);
          const line = `data: ${JSON.stringify({
            error: mapped.message,
            code: mapped.code,
          })}\n\n`;
          controller.enqueue(encoder.encode(line));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    return jsonResponse(
      { error: mapped.message, code: mapped.code },
      mapped.status
    );
  }
};
