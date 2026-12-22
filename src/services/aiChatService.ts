export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
}

export class AiChatError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'AiChatError';
    this.code = code;
    this.status = status;
  }
}

export async function streamAiChatResponse(params: {
  messages: AiChatTurn[];
  userName?: string;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<void> {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
    },
    body: JSON.stringify({
      messages: params.messages.map((m) => ({
        role: m.role,
        text: m.text,
        ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
      })),
      userName: params.userName,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    let message = 'AI উত্তর পাওয়া যায়নি।';
    let code: string | undefined;
    try {
      const payload = (await response.json()) as {
        error?: unknown;
        code?: unknown;
      };
      if (typeof payload.error === 'string' && payload.error.trim()) {
        message = payload.error;
      }
      if (typeof payload.code === 'string') {
        code = payload.code;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new AiChatError(message, code, response.status);
  }

  if (!response.body) {
    throw new AiChatError('সার্ভার থেকে উত্তর পড়া যায়নি।');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const jsonText = line.slice(5).trim();
    if (!jsonText) return;

    let parsed: {
      delta?: unknown;
      done?: unknown;
      error?: unknown;
      code?: unknown;
    } | null = null;
    try {
      parsed = JSON.parse(jsonText) as {
        delta?: unknown;
        done?: unknown;
        error?: unknown;
        code?: unknown;
      };
    } catch {
      return;
    }

    if (typeof parsed?.error === 'string' && parsed.error.trim()) {
      throw new AiChatError(
        parsed.error,
        typeof parsed.code === 'string' ? parsed.code : undefined
      );
    }

    if (typeof parsed?.delta === 'string' && parsed.delta) {
      params.onDelta(parsed.delta);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let splitIdx = buffer.indexOf('\n');
    while (splitIdx !== -1) {
      const line = buffer.slice(0, splitIdx);
      buffer = buffer.slice(splitIdx + 1);
      processLine(line);
      splitIdx = buffer.indexOf('\n');
    }
  }

  if (buffer.trim()) {
    processLine(buffer);
  }
}
