import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  streamAiChatResponse,
  type AiChatTurn,
} from '../services/aiChatService';
import {
  DEFAULT_AI_HOME_CONFIG,
  type AiHomeConfig,
} from '../types/ai';
import {
  getUserProfileDisplayName,
  type UserProfile,
} from '../types/directory';
import { compressChatImage } from '../utils/chatMedia';

interface AiChatMessage extends AiChatTurn {
  id: string;
}

interface AiChatPageProps {
  activeUser?: UserProfile;
  homeConfig?: AiHomeConfig;
}

const STORAGE_KEY = 'ksa_ai_chat_history_v1';
const MAX_STORED_MESSAGES = 30;
const MAX_STORED_PAYLOAD_CHARS = 1_200_000;
const DEFAULT_IMAGE_PROMPT = 'এই ছবিটি দেখে বুঝিয়ে উত্তর দাও।';

function createMessageId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadStoredMessages(): AiChatMessage[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is AiChatMessage => {
        if (!item || typeof item !== 'object') return false;
        const m = item as AiChatMessage;
        const validRole = m.role === 'user' || m.role === 'assistant';
        const hasText = typeof m.text === 'string' && m.text.trim().length > 0;
        const hasImage =
          typeof m.imageDataUrl === 'string' &&
          m.imageDataUrl.startsWith('data:image/');
        return validRole && (hasText || hasImage) && typeof m.id === 'string';
      })
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

function saveStoredMessages(messages: AiChatMessage[]): void {
  try {
    const clean = messages
      .filter((m) => m.text.trim().length > 0 || Boolean(m.imageDataUrl))
      .slice(-MAX_STORED_MESSAGES);
    if (clean.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }

    let serialized = JSON.stringify(clean);
    if (serialized.length > MAX_STORED_PAYLOAD_CHARS) {
      // Strip oldest image attachments first so history stays well within localStorage limits
      const compacted = clean.map((m) => ({ ...m }));
      for (let i = 0; i < compacted.length; i += 1) {
        if (compacted[i].imageDataUrl) {
          delete compacted[i].imageDataUrl;
          serialized = JSON.stringify(compacted);
          if (serialized.length <= MAX_STORED_PAYLOAD_CHARS) break;
        }
      }
    }

    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function toSafeHttpUrl(rawUrl: string): string | null {
  const candidate = rawUrl.startsWith('www.') ? `https://${rawUrl}` : rawUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function copyPlainText(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const temp = document.createElement('textarea');
  temp.value = text;
  temp.className = 'fixed opacity-0 pointer-events-none';
  document.body.appendChild(temp);
  temp.select();
  document.execCommand('copy');
  document.body.removeChild(temp);
}

function CodeBlockCard({
  language,
  code,
  isDarkBubble,
}: {
  language: string;
  code: string;
  isDarkBubble: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await copyPlainText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className={`rounded-xl overflow-hidden border ${
        isDarkBubble
          ? 'bg-slate-950/90 border-white/15'
          : 'bg-slate-900 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800/80 text-[11px] text-slate-300">
        <span className="font-mono lowercase truncate">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-white/10 text-slate-200 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              <span>কপি</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>কপি</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const INLINE_TOKEN_REGEX =
  /(`[^`\n]+`|\[[^\]\n]+\]\((?:https?:\/\/|www\.)[^\s)\n]+\)|\\[*_`~\\[\]#|]|\*\*\*[^\n]+?\*\*\*|\*\*[^\n]+?\*\*|__[^\n]+?__|~~[^\n]+?~~|\*(?=\S)[^*\n]*?\S\*)/g;

function renderInlineFormatting(
  text: string,
  tone: 'light' | 'dark' = 'light',
  depth = 0
): ReactNode[] {
  if (depth > 3 || !text) {
    return [text];
  }

  const strongClass =
    tone === 'dark' ? 'font-bold text-white' : 'font-semibold text-slate-900';
  const codeClass =
    tone === 'dark'
      ? 'px-1.5 py-0.5 rounded-md bg-white/15 text-slate-100 text-[13px] font-mono break-all'
      : 'px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[13px] font-mono break-all';
  const linkClass =
    tone === 'dark'
      ? 'underline underline-offset-2 text-sky-200 hover:text-white break-all'
      : 'underline underline-offset-2 text-sky-700 hover:text-sky-900 break-all';

  const parts = text.split(INLINE_TOKEN_REGEX);
  return parts.map((token, idx) => {
    if (!token) return null;

    // Escaped markdown characters (e.g., \* or \`)
    if (token.length === 2 && token.startsWith('\\')) {
      return <span key={idx}>{token.slice(1)}</span>;
    }

    // Inline code
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code key={idx} className={codeClass}>
          {token.slice(1, -1)}
        </code>
      );
    }

    // Markdown link [label](url)
    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]\n]+)\]\(([^\s)\n]+)\)$/);
      if (linkMatch) {
        const href = toSafeHttpUrl(linkMatch[2]);
        if (href) {
          return (
            <a
              key={idx}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              {renderInlineFormatting(linkMatch[1], tone, depth + 1)}
            </a>
          );
        }
      }
    }

    // Bold + Italic ***text*** or ___text___
    if (
      ((token.startsWith('***') && token.endsWith('***')) ||
        (token.startsWith('___') && token.endsWith('___'))) &&
      token.length > 6
    ) {
      return (
        <strong key={idx} className={strongClass}>
          <em>{renderInlineFormatting(token.slice(3, -3), tone, depth + 1)}</em>
        </strong>
      );
    }

    // Bold **text** or __text__
    if (
      ((token.startsWith('**') && token.endsWith('**')) ||
        (token.startsWith('__') && token.endsWith('__'))) &&
      token.length > 4
    ) {
      return (
        <strong key={idx} className={strongClass}>
          {renderInlineFormatting(token.slice(2, -2), tone, depth + 1)}
        </strong>
      );
    }

    // Strikethrough ~~text~~
    if (token.startsWith('~~') && token.endsWith('~~') && token.length > 4) {
      return (
        <del key={idx} className="opacity-75">
          {renderInlineFormatting(token.slice(2, -2), tone, depth + 1)}
        </del>
      );
    }

    // Italic *text* or _text_
    if (
      ((token.startsWith('*') && token.endsWith('*')) ||
        (token.startsWith('_') && token.endsWith('_'))) &&
      token.length > 2
    ) {
      return (
        <em key={idx}>
          {renderInlineFormatting(token.slice(1, -1), tone, depth + 1)}
        </em>
      );
    }

    return <span key={idx}>{token}</span>;
  });
}

type SegmentBlock =
  | { type: 'code'; language: string; code: string }
  | { type: 'text'; text: string };

function splitCodeAndTextSegments(rawText: string): SegmentBlock[] {
  const segments: SegmentBlock[] = [];
  const fenceRegex = /```([^\n`]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        text: rawText.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'code',
      language: match[1].trim(),
      code: match[2].replace(/\n$/, ''),
    });
    lastIndex = fenceRegex.lastIndex;
  }

  const tail = rawText.slice(lastIndex);
  if (tail) {
    // Handle an unclosed trailing code fence gracefully during live streaming
    const openFenceIdx = tail.indexOf('```');
    if (openFenceIdx !== -1) {
      const before = tail.slice(0, openFenceIdx);
      if (before) {
        segments.push({ type: 'text', text: before });
      }
      const rest = tail.slice(openFenceIdx + 3);
      const nlIdx = rest.indexOf('\n');
      const language = nlIdx === -1 ? rest.trim() : rest.slice(0, nlIdx).trim();
      const code = nlIdx === -1 ? '' : rest.slice(nlIdx + 1);
      segments.push({ type: 'code', language, code });
    } else {
      segments.push({ type: 'text', text: tail });
    }
  }

  return segments;
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

function renderMarkdownTextBlock(
  text: string,
  tone: 'light' | 'dark',
  keyPrefix: string
): ReactNode {
  const lines = text.split('\n');
  const elements: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      elements.push(<div key={`${keyPrefix}-sp-${i}`} className="h-1" />);
      i += 1;
      continue;
    }

    // Markdown Table detection
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      const rows: string[][] = [];
      let rowIdx = i + 2;
      while (rowIdx < lines.length && lines[rowIdx].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[rowIdx]));
        rowIdx += 1;
      }

      elements.push(
        <div
          key={`${keyPrefix}-tbl-${i}`}
          className={`my-1.5 overflow-x-auto rounded-xl border ${
            tone === 'dark' ? 'border-white/20' : 'border-slate-200'
          }`}
        >
          <table className="w-full text-left text-xs sm:text-[13px] border-collapse">
            <thead
              className={
                tone === 'dark'
                  ? 'bg-white/10 text-white'
                  : 'bg-slate-100 text-slate-900'
              }
            >
              <tr>
                {headers.map((head, hIdx) => (
                  <th
                    key={hIdx}
                    className={`px-3 py-2 font-semibold border-b ${
                      tone === 'dark' ? 'border-white/15' : 'border-slate-200'
                    }`}
                  >
                    {renderInlineFormatting(head, tone)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((cells, rIdx) => (
                <tr
                  key={rIdx}
                  className={
                    tone === 'dark'
                      ? 'border-b border-white/10 last:border-b-0'
                      : 'border-b border-slate-100 last:border-b-0'
                  }
                >
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 align-top">
                      {renderInlineFormatting(cells[cIdx] ?? '', tone)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      i = rowIdx;
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      elements.push(
        <hr
          key={`${keyPrefix}-hr-${i}`}
          className={
            tone === 'dark' ? 'border-white/20 my-1.5' : 'border-slate-200 my-1.5'
          }
        />
      );
      i += 1;
      continue;
    }

    // Headings # .. ######
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const sizeClass =
        level === 1
          ? 'text-base sm:text-[17px]'
          : level === 2
            ? 'text-[15px]'
            : 'text-sm';
      elements.push(
        <p
          key={`${keyPrefix}-h-${i}`}
          className={`font-bold ${sizeClass} pt-1 break-words ${
            tone === 'dark' ? 'text-white' : 'text-slate-900'
          }`}
        >
          {renderInlineFormatting(headingMatch[2], tone)}
        </p>
      );
      i += 1;
      continue;
    }

    // Blockquote > text
    if (/^>\s?/.test(trimmed)) {
      elements.push(
        <div
          key={`${keyPrefix}-bq-${i}`}
          className={`border-l-2 pl-3 py-0.5 break-words ${
            tone === 'dark'
              ? 'border-white/35 text-slate-200'
              : 'border-slate-300 text-slate-600'
          }`}
        >
          {renderInlineFormatting(trimmed.replace(/^>\s?/, ''), tone)}
        </div>
      );
      i += 1;
      continue;
    }

    // Bullet list
    if (/^[-*•+]\s+/.test(trimmed)) {
      elements.push(
        <div key={`${keyPrefix}-ul-${i}`} className="flex items-start gap-2 pl-1">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
              tone === 'dark' ? 'bg-white/60' : 'bg-slate-400'
            }`}
          />
          <span className="flex-1 min-w-0 break-words">
            {renderInlineFormatting(trimmed.replace(/^[-*•+]\s+/, ''), tone)}
          </span>
        </div>
      );
      i += 1;
      continue;
    }

    // Numbered list (supports Bengali & English digits)
    const orderedMatch = trimmed.match(/^([০-৯\d]+[.)])\s+(.*)$/);
    if (orderedMatch) {
      elements.push(
        <div key={`${keyPrefix}-ol-${i}`} className="flex items-start gap-2 pl-1">
          <span
            className={`font-semibold tabular-nums shrink-0 ${
              tone === 'dark' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            {orderedMatch[1]}
          </span>
          <span className="flex-1 min-w-0 break-words">
            {renderInlineFormatting(orderedMatch[2], tone)}
          </span>
        </div>
      );
      i += 1;
      continue;
    }

    // Standard paragraph line
    elements.push(
      <p key={`${keyPrefix}-p-${i}`} className="break-words whitespace-pre-wrap">
        {renderInlineFormatting(line, tone)}
      </p>
    );
    i += 1;
  }

  return elements;
}

function renderFormattedMessage(
  text: string,
  tone: 'light' | 'dark' = 'light'
): ReactNode {
  const segments = splitCodeAndTextSegments(text);
  return (
    <div
      className={`space-y-2 text-[14.5px] leading-relaxed ${
        tone === 'dark' ? 'text-white' : 'text-slate-800'
      }`}
    >
      {segments.map((seg, segIdx) => {
        if (seg.type === 'code') {
          return (
            <CodeBlockCard
              key={segIdx}
              language={seg.language}
              code={seg.code}
              isDarkBubble={tone === 'dark'}
            />
          );
        }
        return (
          <div key={segIdx} className="space-y-1">
            {renderMarkdownTextBlock(seg.text, tone, `seg-${segIdx}`)}
          </div>
        );
      })}
    </div>
  );
}

export default function AiChatPage({
  activeUser,
  homeConfig = DEFAULT_AI_HOME_CONFIG,
}: AiChatPageProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>(() =>
    loadStoredMessages()
  );
  const [input, setInput] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const userName = activeUser ? getUserProfileDisplayName(activeUser) : '';

  useEffect(() => {
    saveStoredMessages(messages);
  }, [messages]);

  // Keep newest message visible when messages update or mobile keyboard opens
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleViewportResize = () => {
      if (document.activeElement === textareaRef.current) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    };
    vv.addEventListener('resize', handleViewportResize);
    return () => {
      vv.removeEventListener('resize', handleViewportResize);
    };
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  };

  const runPrompt = async (
    historyForRequest: AiChatMessage[],
    assistantMessageId: string
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setErrorMsg(null);

    try {
      await streamAiChatResponse({
        messages: historyForRequest.map((m) => ({
          role: m.role,
          text: m.text,
          ...(m.imageDataUrl ? { imageDataUrl: m.imageDataUrl } : {}),
        })),
        userName: userName || undefined,
        signal: controller.signal,
        onDelta: (chunk) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMessageId ? { ...m, text: m.text + chunk } : m
            )
          );
        },
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'AI উত্তর তৈরি করতে সমস্যা হয়েছে।';
      setErrorMsg(message);
      setMessages((prev) =>
        prev.filter((m) => !(m.id === assistantMessageId && !m.text.trim()))
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
    }
  };

  const sendMessage = async (rawText: string, explicitImageUrl?: string | null) => {
    if (isStreaming || isCompressingImage) return;
    const trimmed = rawText.trim();
    const attachedImage =
      explicitImageUrl !== undefined ? explicitImageUrl : pendingImageUrl;

    if (!trimmed && !attachedImage) return;

    const userMsg: AiChatMessage = {
      id: createMessageId(),
      role: 'user',
      text: trimmed || (attachedImage ? DEFAULT_IMAGE_PROMPT : ''),
      ...(attachedImage ? { imageDataUrl: attachedImage } : {}),
    };
    const assistantMsg: AiChatMessage = {
      id: createMessageId(),
      role: 'assistant',
      text: '',
    };

    const historyForRequest = [...messages, userMsg];
    setMessages([...historyForRequest, assistantMsg]);
    if (explicitImageUrl === undefined) {
      setInput('');
      setPendingImageUrl(null);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }

    await runPrompt(historyForRequest, assistantMsg.id);
  };

  const handleImageSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('শুধুমাত্র ইমেজ ফাইল (JPG, PNG, WebP) নির্বাচন করুন।');
      return;
    }

    setErrorMsg(null);
    setIsCompressingImage(true);
    try {
      const compressedDataUrl = await compressChatImage(file, 960);
      setPendingImageUrl(compressedDataUrl);
      textareaRef.current?.focus();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ছবি প্রক্রিয়াকরণ করা যায়নি।'
      );
    } finally {
      setIsCompressingImage(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleResetChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setErrorMsg(null);
    setPendingImageUrl(null);
    setMessages([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const handleRetryLast = () => {
    if (isStreaming || messages.length === 0) return;
    const cleaned = [...messages];
    while (
      cleaned.length > 0 &&
      cleaned[cleaned.length - 1].role === 'assistant' &&
      !cleaned[cleaned.length - 1].text.trim()
    ) {
      cleaned.pop();
    }
    if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== 'user') {
      return;
    }
    const assistantMsg: AiChatMessage = {
      id: createMessageId(),
      role: 'assistant',
      text: '',
    };
    setMessages([...cleaned, assistantMsg]);
    void runPrompt(cleaned, assistantMsg.id);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await copyPlainText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const canSend =
    (input.trim().length > 0 || Boolean(pendingImageUrl)) &&
    !isStreaming &&
    !isCompressingImage;

  return (
    <section
      aria-label="AI সহকারী চ্যাট"
      className="w-full max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-3 flex-1"
    >
      {/* Top Assistant Header */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              AI সহকারী
            </h1>
            <p className="text-xs text-slate-500 truncate">
              ছবি বা প্রশ্ন পাঠান · দ্রুত উত্তর পান
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleResetChat}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-900 text-xs sm:text-sm font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>নতুন চ্যাট</span>
          </button>
        )}
      </div>

      {/* Conversation Surface */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs flex flex-col overflow-hidden flex-1 min-h-[260px] max-h-[calc(var(--app-vvh,100dvh)-180px)]">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4 bg-slate-50/50">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-2 gap-5">
              <div className="space-y-2 max-w-md">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
                  <Sparkles className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 pt-1">
                  {homeConfig.welcomeTitle || DEFAULT_AI_HOME_CONFIG.welcomeTitle}
                </h2>
                {homeConfig.welcomeSubtitle && (
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed whitespace-pre-line">
                    {homeConfig.welcomeSubtitle}
                  </p>
                )}
              </div>

              {homeConfig.starterPrompts.length > 0 && (
                <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                  {homeConfig.starterPrompts.map((prompt, index) => (
                    <button
                      key={`${index}-${prompt}`}
                      type="button"
                      onClick={() => void sendMessage(prompt, null)}
                      className="min-h-[48px] px-4 py-3 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors text-left cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant =
                !isUser && idx === messages.length - 1 && isStreaming;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[90%] sm:max-w-[82%] ${
                    isUser ? 'self-end items-end' : 'self-start items-start'
                  }`}
                >
                  <span className="text-[11px] font-medium text-slate-400 mb-1 px-1">
                    {isUser ? userName || 'আপনি' : 'Gemini AI'}
                  </span>

                  {isUser ? (
                    <div className="rounded-2xl rounded-br-sm bg-slate-900 text-white px-4 py-2.5 shadow-2xs space-y-2">
                      {msg.imageDataUrl && (
                        <a
                          href={msg.imageDataUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block overflow-hidden rounded-xl border border-white/15 bg-black/20"
                        >
                          <img
                            src={msg.imageDataUrl}
                            alt="পাঠানো ছবি"
                            referrerPolicy="no-referrer"
                            className="max-h-60 w-auto max-w-full object-contain rounded-xl"
                          />
                        </a>
                      )}
                      {msg.text && renderFormattedMessage(msg.text, 'dark')}
                    </div>
                  ) : (
                    <div className="rounded-2xl rounded-bl-sm bg-white border border-slate-200 px-4 py-3 shadow-2xs">
                      {msg.text ? (
                        <>
                          {renderFormattedMessage(msg.text, 'light')}
                          {isLastAssistant && (
                            <span
                              aria-hidden="true"
                              className="inline-block w-1.5 h-4 ml-1 align-middle bg-slate-400 animate-pulse rounded-xs"
                            />
                          )}
                        </>
                      ) : (
                        <div
                          aria-label="উত্তর তৈরি হচ্ছে"
                          className="flex items-center gap-1.5 py-1.5 px-1"
                        >
                          <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.2s]" />
                          <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.1s]" />
                          <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                        </div>
                      )}
                    </div>
                  )}

                  {!isUser && msg.text && !isLastAssistant && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.text)}
                      aria-label="উত্তর কপি করুন"
                      className="mt-1 inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check
                            className="w-3.5 h-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span className="text-emerald-700">কপি হয়েছে</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>কপি</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Honest Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-2.5 bg-red-50 border-t border-red-200 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{errorMsg}</span>
            </div>
            {messages.length > 0 &&
              messages[messages.length - 1].role === 'user' &&
              !isStreaming && (
                <button
                  type="button"
                  onClick={handleRetryLast}
                  className="shrink-0 min-h-[36px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  আবার চেষ্টা
                </button>
              )}
          </div>
        )}

        {/* Selected Image Preview Strip */}
        {(pendingImageUrl || isCompressingImage) && (
          <div className="px-3 pt-2.5 pb-1 bg-white border-t border-slate-100 flex items-center gap-3">
            {isCompressingImage ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>ছবি প্রস্তুত হচ্ছে...</span>
              </div>
            ) : (
              pendingImageUrl && (
                <div className="relative inline-flex items-center gap-2.5 p-1.5 pr-3 rounded-xl bg-slate-100 border border-slate-200">
                  <img
                    src={pendingImageUrl}
                    alt="নির্বাচিত ছবি"
                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-800">
                      ছবি যুক্ত হয়েছে
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      প্রশ্ন লিখুন অথবা সরাসরি পাঠান
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingImageUrl(null)}
                    aria-label="ছবি সরান"
                    className="w-7 h-7 rounded-full bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer ml-1"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 bg-white border-t border-slate-200 flex items-end gap-2"
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleImageSelect(e)}
            className="hidden"
            aria-label="ছবি যুক্ত করুন"
          />

          <button
            type="button"
            disabled={isStreaming || isCompressingImage}
            onClick={() => imageInputRef.current?.click()}
            aria-label="ছবি পাঠান"
            title="ছবি যুক্ত করুন"
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:opacity-50 ${
              pendingImageUrl
                ? 'bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ImagePlus className="w-5 h-5" aria-hidden="true" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              adjustTextareaHeight();
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              pendingImageUrl ? 'ছবি সম্পর্কে কিছু লিখুন...' : 'আপনার প্রশ্ন লিখুন...'
            }
            maxLength={4000}
            disabled={isStreaming}
            aria-label="AI-কে প্রশ্ন লিখুন"
            className="flex-1 min-h-[44px] max-h-32 py-2.5 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 resize-none focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-60"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label="উত্তর থামান"
              title="থামান"
              className="w-11 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
            >
              <Square className="w-4 h-4 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label="পাঠান"
              title="পাঠান"
              className="w-11 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:hover:bg-slate-900 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <Send className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
