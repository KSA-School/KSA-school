import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  ImagePlus,
  LogIn,
  Mic,
  Send,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildConversationId,
  ensureConversationForContact,
  sendChatMessageToFirestore,
  subscribeContactConversations,
  subscribeConversationMessages,
} from '../services/firestoreService';
import type {
  ChatMessage,
  ContactEntry,
  Conversation,
} from '../types/directory';
import {
  blobToBase64DataUrl,
  compressChatImage,
  pickSupportedAudioMimeType,
} from '../utils/chatMedia';

interface ChatViewProps {
  contact: ContactEntry;
  user: User | null;
  isAdmin: boolean;
  authError?: string | null;
  onSignIn: () => Promise<void>;
  onError: (error: Error) => void;
}

const URL_REGEX = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;

function toSafeHttpUrl(raw: string): string | null {
  const candidate = raw.startsWith('www.') ? `https://${raw}` : raw;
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

function renderTextWithLinks(text: string, isOwn: boolean): ReactNode {
  const parts = text.split(URL_REGEX);
  return parts.map((part, index) => {
    if (!part) return null;
    if (/^(?:https?:\/\/|www\.)/i.test(part)) {
      const cleaned = part.replace(/[),.!?;:]+$/, '');
      const trailing = part.slice(cleaned.length);
      const safeHref = toSafeHttpUrl(cleaned);
      if (safeHref) {
        return (
          <span key={`${index}-${cleaned}`}>
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`underline underline-offset-2 font-medium break-all ${
                isOwn
                  ? 'text-sky-200 hover:text-white'
                  : 'text-sky-700 hover:text-sky-900'
              }`}
            >
              {cleaned}
            </a>
            {trailing}
          </span>
        );
      }
    }
    return <span key={`${index}-txt`}>{part}</span>;
  });
}

function formatSeconds(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function ChatView({
  contact,
  user,
  isAdmin,
  authError = null,
  onSignIn,
  onError,
}: ChatViewProps) {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);
  const cancelRecordingFlagRef = useRef(false);

  // Clean up microphone stream & timers on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Ensure current user's conversation exists and subscribe to threads
  useEffect(() => {
    if (!user || !user.emailVerified) {
      setConversationId(null);
      setConversations([]);
      setMessages([]);
      return;
    }

    let cancelled = false;

    void ensureConversationForContact(contact, {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
    })
      .then((ownConvId) => {
        if (!cancelled) {
          setConversationId((prev) => prev || ownConvId);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    const unsubConvs = subscribeContactConversations(
      contact.id,
      user.uid,
      isAdmin,
      (items) => {
        setConversations(items);
        if (items.length > 0) {
          setConversationId((prev) => {
            if (prev && items.some((c) => c.id === prev)) return prev;
            return items[0].id;
          });
        } else {
          setConversationId(buildConversationId(contact.id, user.uid));
        }
      },
      onError
    );

    return () => {
      cancelled = true;
      unsubConvs();
    };
  }, [contact, user, isAdmin, onError]);

  // Subscribe to messages for active conversation
  useEffect(() => {
    if (!user || !conversationId) {
      setMessages([]);
      return;
    }

    const unsub = subscribeConversationMessages(
      conversationId,
      setMessages,
      onError
    );

    return unsub;
  }, [user, conversationId, onError]);

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const activeConvId =
    conversationId ||
    (user ? buildConversationId(contact.id, user.uid) : null);

  const handleSendText = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !activeConvId || !text.trim() || isSending) return;

    const outgoingText = text.trim();
    setText('');
    setStatusError(null);
    setIsSending(true);

    try {
      await ensureConversationForContact(contact, {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
      });
      await sendChatMessageToFirestore({
        conversationId: activeConvId,
        senderUid: user.uid,
        senderName: user.displayName || user.email || 'ব্যবহারকারী',
        senderRole: isAdmin ? 'admin' : 'user',
        type: 'text',
        text: outgoingText,
      });
    } catch (err) {
      setText(outgoingText);
      setStatusError(
        err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleImageSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
    if (!file || !user || !activeConvId) return;

    if (!file.type.startsWith('image/')) {
      setStatusError('শুধুমাত্র ইমেজ ফাইল নির্বাচন করুন।');
      return;
    }

    setStatusError(null);
    setIsSending(true);
    try {
      const dataUrl = await compressChatImage(file, 1080);
      await ensureConversationForContact(contact, {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
      });
      await sendChatMessageToFirestore({
        conversationId: activeConvId,
        senderUid: user.uid,
        senderName: user.displayName || user.email || 'ব্যবহারকারী',
        senderRole: isAdmin ? 'admin' : 'user',
        type: 'image',
        text: '',
        mediaDataUrl: dataUrl,
      });
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'ছবি পাঠানো যায়নি।'
      );
    } finally {
      setIsSending(false);
    }
  };

  const stopTracks = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const startVoiceRecording = async () => {
    if (!user || !activeConvId || isRecording || isSending) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setStatusError('এই ব্রাউজারে ভয়েস রেকর্ডিং সাপোর্ট করে না।');
      return;
    }

    setStatusError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      cancelRecordingFlagRef.current = false;
      recordSecondsRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const shouldCancel = cancelRecordingFlagRef.current;
        const duration = Math.max(1, recordSecondsRef.current);
        const chunks = audioChunksRef.current;
        const usedMime = recorder.mimeType || mimeType || 'audio/webm';
        stopTracks();
        setIsRecording(false);
        setRecordSeconds(0);

        if (shouldCancel || chunks.length === 0) return;

        const audioBlob = new Blob(chunks, { type: usedMime });
        void (async () => {
          setIsSending(true);
          try {
            const mediaDataUrl = await blobToBase64DataUrl(audioBlob);
            await ensureConversationForContact(contact, {
              uid: user.uid,
              displayName: user.displayName,
              email: user.email,
            });
            await sendChatMessageToFirestore({
              conversationId: activeConvId,
              senderUid: user.uid,
              senderName: user.displayName || user.email || 'ব্যবহারকারী',
              senderRole: isAdmin ? 'admin' : 'user',
              type: 'voice',
              text: '',
              mediaDataUrl,
              durationSec: duration,
            });
          } catch (err) {
            setStatusError(
              err instanceof Error ? err.message : 'ভয়েস পাঠানো যায়নি।'
            );
          } finally {
            setIsSending(false);
          }
        })();
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);

      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
        if (recordSecondsRef.current >= 45 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 1000);
    } catch {
      stopTracks();
      setStatusError('মাইক্রোফোন ব্যবহারের অনুমতি দেওয়া হয়নি।');
    }
  };

  const stopAndSendVoice = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      cancelRecordingFlagRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const cancelVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      cancelRecordingFlagRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      stopTracks();
      setIsRecording(false);
      setRecordSeconds(0);
    }
  };

  const hasTypedText = text.trim().length > 0;

  return (
    <section
      aria-label="মেসেজ"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-4 flex-1"
    >
      {/* Recipient Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          {contact.photoDataUrl ? (
            <img
              src={contact.photoDataUrl}
              alt={contact.name}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-full bg-slate-900 text-white font-semibold text-base flex items-center justify-center shrink-0"
            >
              {contact.name.trim() ? contact.name.trim().charAt(0).toUpperCase() : 'ক'}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 truncate">
              {contact.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
              <span>আইডি: {contact.memberId || '—'}</span>
              <span aria-hidden="true">·</span>
              <span>শ্রেণি: {contact.className}</span>
              {contact.roll && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>রোল: {contact.roll}</span>
                </>
              )}
              {contact.mobile && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={`tel:${contact.mobile}`}
                    className="hover:text-slate-900 hover:underline"
                  >
                    {contact.mobile}
                  </a>
                </>
              )}
              {contact.gmail && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={`mailto:${contact.gmail}`}
                    className="hover:text-slate-900 hover:underline truncate max-w-[200px]"
                  >
                    {contact.gmail}
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        {isAdmin && conversations.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => setConversationId(conv.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  conv.id === activeConvId
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {conv.participantName || 'ব্যবহারকারী'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chat Area */}
      {!user ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-4 min-h-[320px]">
          <p className="text-base font-medium text-slate-800">
            মেসেজ পাঠাতে Google দিয়ে লগইন করুন
          </p>
          {authError && (
            <p className="text-xs font-medium text-red-600 max-w-sm">
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Google দিয়ে লগইন করুন
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden flex-1 min-h-[420px] max-h-[68vh]">
          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3 bg-slate-50/60">
            {messages.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-center py-10">
                <p className="text-sm text-slate-400">
                  এখনো কোনো মেসেজ নেই। কথা বলা শুরু করুন।
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.senderUid === user.uid;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-[82%] sm:max-w-[72%] ${
                      isOwn ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <span className="text-[11px] text-slate-400 mb-1 px-1">
                      {msg.senderName}
                    </span>

                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isOwn
                          ? 'bg-slate-900 text-white rounded-br-sm'
                          : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                      }`}
                    >
                      {msg.type === 'text' && (
                        <p className="whitespace-pre-wrap break-words">
                          {renderTextWithLinks(msg.text, isOwn)}
                        </p>
                      )}

                      {msg.type === 'image' && msg.mediaDataUrl && (
                        <a
                          href={msg.mediaDataUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <img
                            src={msg.mediaDataUrl}
                            alt="পাঠানো ছবি"
                            referrerPolicy="no-referrer"
                            className="rounded-xl max-w-[240px] sm:max-w-[290px] max-h-[280px] object-cover"
                          />
                        </a>
                      )}

                      {msg.type === 'voice' && msg.mediaDataUrl && (
                        <div className="flex flex-col gap-1.5 min-w-[210px]">
                          <audio
                            controls
                            src={msg.mediaDataUrl}
                            className="w-full max-w-[250px] h-9"
                          />
                          <span
                            className={`text-[11px] tabular-nums ${
                              isOwn ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            ভয়েস · {formatSeconds(msg.durationSec)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {statusError && (
            <div className="px-4 py-2 bg-red-50 border-t border-red-200 text-xs font-medium text-red-700">
              {statusError}
            </div>
          )}

          {/* Composer Bar */}
          <form
            onSubmit={handleSendText}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleImageSelect(e)}
              className="hidden"
              aria-label="ছবি পাঠান"
            />

            <button
              type="button"
              disabled={isSending || isRecording}
              onClick={() => imageInputRef.current?.click()}
              aria-label="ছবি পাঠান"
              className="w-11 h-11 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <ImagePlus className="w-5 h-5" aria-hidden="true" />
            </button>

            {isRecording ? (
              <div className="flex-1 h-11 px-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                  <span className="text-sm font-medium text-red-900 tabular-nums">
                    রেকর্ডিং {formatSeconds(recordSeconds)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  aria-label="ভয়েস বাতিল করুন"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-900 px-2 py-1 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  বাতিল
                </button>
              </div>
            ) : (
              <input
                type="text"
                value={text}
                disabled={isSending}
                onChange={(e) => setText(e.target.value)}
                placeholder="মেসেজ লিখুন..."
                maxLength={2000}
                className="flex-1 h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            )}

            {isRecording ? (
              <button
                type="button"
                onClick={stopAndSendVoice}
                aria-label="ভয়েস পাঠান"
                className="w-11 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <Send className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : hasTypedText ? (
              <button
                type="submit"
                disabled={isSending}
                aria-label="পাঠান"
                className="w-11 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <Send className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSending}
                onClick={() => void startVoiceRecording()}
                aria-label="ভয়েস রেকর্ড করুন"
                className="w-11 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <Mic className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
