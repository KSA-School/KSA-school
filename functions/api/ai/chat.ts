import { GoogleGenAI } from '@google/genai';

interface AiEnv {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: AiEnv;
}

interface ParsedAiImage {
  mimeType: string;
  base64Data: string;
}

interface IncomingChatMessage {
  role: 'user' | 'assistant';
  text: string;
  image: ParsedAiImage | null;
}

const GEMINI_MODEL = 'gemini-helium';
const MAX_HISTORY_MESSAGES = 20;
const MAX_IMAGES_IN_HISTORY = 3;
const MAX_MESSAGE_CHARS = 6000;
const MAX_IMAGE_DATA_URL_CHARS = 1_200_000;
const MAX_BODY_CHARS = 4_000_000;

const SYSTEM_INSTRUCTION_BASE =
  'তুমি "কুড়িঘর শিশু একাডেমী" (Kurighar Shishu Academy)-এর একজন বন্ধুত্বপূর্ণ, ধৈর্যশীল ও সহায়ক AI শিক্ষক ও সহকারী। ' +
  'শিক্ষার্থী, অভিভাবক ও শিক্ষকদের পড়াশোনা (বাংলা, ইংরেজি, গণিত, বিজ্ঞান, সাধারণ জ্ঞান, রচনা, অনুচ্ছেদ) ও যেকোনো প্রশ্নে সহজ, নির্ভুল ও প্রাঞ্জল উত্তর দাও। ' +
  'যদি ছবি দেওয়া থাকে, ছবিটি মনোযোগ দিয়ে দেখে ছবির লেখা, অঙ্ক, চিত্র বা প্রশ্ন বুঝে পরিষ্কার উত্তর দাও। ' +
  'ব্যবহারকারী বাংলায় প্রশ্ন করলে স্বাভাবিক ও সুন্দর বাংলায় উত্তর দাও; ইংরেজিতে প্রশ্ন করলে ইংরেজিতে উত্তর দাও। ' +
  'উত্তর অযথা দীর্ঘ না করে সরাসরি মূল কথা, পরিষ্কার পয়েন্ট ও প্রয়োজনীয় উদাহরণসহ দ্রুত গুছিয়ে উপস্থাপন করো।';

function parseAiImageDataUrl(raw: unknown): ParsedAiImage | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_IMAGE_DATA_URL_CHARS) {
    return null;
  }
  const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Data = match[2];
  if (!base64Data || base64Data.length < 16) return null;
  return { mimeType, base64Data };
}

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
    .map((item): IncomingChatMessage | null => {
      if (!item || typeof item !== 'object') return null;
      const role = (item as { role?: unknown }).role;
      const rawText = (item as { text?: unknown }).text;
      const rawImage = (item as { imageDataUrl?: unknown }).imageDataUrl;
      if (role !== 'user' && role !== 'assistant') return null;

      const cleanText = typeof rawText === 'string' ? rawText.trim() : '';
      if (cleanText.length > MAX_MESSAGE_CHARS) return null;

      const parsedImage = role === 'user' ? parseAiImageDataUrl(rawImage) : null;
      if (!cleanText && !parsedImage) return null;

      return {
        role,
        text: cleanText || 'এই ছবিটি দেখে বুঝিয়ে উত্তর দাও।',
        image: parsedImage,
      };
    })
    .filter((item): item is IncomingChatMessage => item !== null);

  let remainingImages = MAX_IMAGES_IN_HISTORY;
  for (let i = trimmed.length - 1; i >= 0; i -= 1) {
    if (trimmed[i].image) {
      if (remainingImages > 0) {
        remainingImages -= 1;
      } else {
        trimmed[i] = { ...trimmed[i], image: null };
      }
    }
  }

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
      { error: 'অনুগ্রহ করে বৈধ মেসেজ বা ছবি পাঠান।' },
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

  const latestHasImage = Boolean(messages[messages.length - 1].image);

  const buildParts = (msg: IncomingChatMessage) => {
    const parts: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];
    if (msg.image) {
      parts.push({
        type: 'image',
        mime_type: msg.image.mimeType,
        data: msg.image.base64Data,
      });
    }
    if (msg.text) {
      parts.push({ type: 'text', text: msg.text });
    }
    return parts;
  };

  const input =
    messages.length === 1
      ? messages[0].image
        ? buildParts(messages[0])
        : messages[0].text
      : messages.map((msg) => ({
          type:
            msg.role === 'user'
              ? ('user_input' as const)
              : ('model_output' as const),
          content: buildParts(msg),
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
      generation_config: {
        thinking_level: latestHasImage ? 'low' : 'minimal',
      },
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
