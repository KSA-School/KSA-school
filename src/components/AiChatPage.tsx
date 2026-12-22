import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  RotateCcw,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  streamAiChatResponse,
  type AiChatTurn,
} from '../services/aiChatService';
import {
  getUserProfileDisplayName,
  type UserProfile,
} from '../types/directory';

interface AiChatMessage extends AiChatTurn {
  id: string;
}

interface AiChatPageProps {
  activeUser?: UserProfile;
}

const STORAGE_KEY = 'ksa_ai_chat_history_v1';
const MAX_STORED_MESSAGES = 30;

const STARTER_PROMPTS = [
  'গণিতের ভগ্নাংশ সহজভাবে বুঝিয়ে দাও',
  'একটি সুন্দর বাংলা অনুচ্ছেদ লিখে দাও: আমাদের বিদ্যালয়',
  'ইংরেজিতে Tense মনে রাখার সহজ উপায় বলো',
  'বিজ্ঞানের ৩টি মজার ও শিক্ষণীয় তথ্য বলো',
] as const;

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
      .filter(
        (item): item is AiChatMessage =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as AiChatMessage).role === 'user' ||
            (item as AiChatMessage).role === 'assistant') &&
          typeof (item as AiChatMessage).text === 'string' &&
          Boolean((item as AiChatMessage).text.trim()) &&
          typeof (item as AiChatMessage).id === 'string'
      )
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

function saveStoredMessages(messages: AiChatMessage[]): void {
  try {
    const clean = messages
      .filter((m) => m.text.trim().length > 0)
      .slice(-MAX_STORED_MESSAGES);
    if (clean.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function renderInlineFormatting(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (!token) return null;
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[13px] font-mono"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function renderFormattedAssistantText(text: string): ReactNode {
  const blocks = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2.5 text-[14.5px] leading-relaxed text-slate-800">
      {blocks.map((block, blockIdx) => {
        if (!block) return null;
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={blockIdx}
              className="rounded-xl bg-slate-900 text-slate-100 p-3 text-xs font-mono overflow-x-auto"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        return (
          <div key={blockIdx} className="space-y-1.5">
            {lines.map((line, lineIdx) => {
              const trimmed = line.trim();
              if (!trimmed) {
                return <div key={lineIdx} className="h-1" />;
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={lineIdx} className="flex items-start gap-2 pl-1">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-2 shrink-0"
                    />
                    <span className="flex-1 min-w-0 break-words">
                      {renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''))}
                    </span>
                  </div>
                );
              }
              const orderedMatch = trimmed.match(/^([০-৯\d]+[.)])\s+(.*)$/);
              if (orderedMatch) {
                return (
                  <div key={lineIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-slate-500 font-semibold tabular-nums shrink-0">
                      {orderedMatch[1]}
                    </span>
                    <span className="flex-1 min-w-0 break-words">
                      {renderInlineFormatting(orderedMatch[2])}
                    </span>
                  </div>
                );
              }
              if (/^#{1,3}\s+/.test(trimmed)) {
                return (
                  <p
                    key={lineIdx}
                    className="font-semibold text-slate-900 pt-1 break-words"
                  >
                    {renderInlineFormatting(trimmed.replace(/^#{1,3}\s+/, ''))}
                  </p>
                );
              }
              return (
                <p key={lineIdx} className="break-words">
                  {renderInlineFormatting(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export default function AiChatPage({ activeUser }: AiChatPageProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>(() =>
    loadStoredMessages()
  );
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const userName = activeUser ? getUserProfileDisplayName(activeUser) : '';

  useEffect(() => {
    saveStoredMessages(messages);
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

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

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: AiChatMessage = {
      id: createMessageId(),
      role: 'user',
      text: trimmed,
    };
    const assistantMsg: AiChatMessage = {
      id: createMessageId(),
      role: 'assistant',
      text: '',
    };

    const historyForRequest = [...messages, userMsg];
    setMessages([...historyForRequest, assistantMsg]);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    await runPrompt(historyForRequest, assistantMsg.id);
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
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const canSend = input.trim().length > 0 && !isStreaming;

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
              Gemini · পড়াশোনা ও যেকোনো প্রশ্নে সহায়তা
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
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs flex flex-col overflow-hidden flex-1 min-h-[440px] max-h-[calc(100dvh-190px)]">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4 bg-slate-50/50">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-2 gap-5">
              <div className="space-y-2 max-w-md">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
                  <Sparkles className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 pt-1">
                  কেমন সাহায্য করতে পারি?
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  বাংলা, ইংরেজি, গণিত, বিজ্ঞান বা যেকোনো বিষয় নিয়ে সরাসরি প্রশ্ন করুন।
                </p>
              </div>

              <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors text-left cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant =
                !isUser && idx === messages.length - 1 && isStreaming;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[90%] sm:max-w-[80%] ${
                    isUser ? 'self-end items-end' : 'self-start items-start'
                  }`}
                >
                  <span className="text-[11px] font-medium text-slate-400 mb-1 px-1">
                    {isUser ? userName || 'আপনি' : 'Gemini AI'}
                  </span>

                  {isUser ? (
                    <div className="rounded-2xl rounded-br-sm bg-slate-900 text-white px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words shadow-2xs">
                      {msg.text}
                    </div>
                  ) : (
                    <div className="rounded-2xl rounded-bl-sm bg-white border border-slate-200 px-4 py-3 shadow-2xs">
                      {msg.text ? (
                        <>
                          {renderFormattedAssistantText(msg.text)}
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

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 bg-white border-t border-slate-200 flex items-end gap-2"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              adjustTextareaHeight();
            }}
            onKeyDown={handleKeyDown}
            placeholder="আপনার প্রশ্ন লিখুন..."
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
