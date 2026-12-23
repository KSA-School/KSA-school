import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ImagePlus, Mic, Send, Trash2, WifiOff } from 'lucide-react';
import { isNetworkOrOfflineError } from '../firebase';
import {
  buildConversationId,
  ensureConversationForContact,
  sendChatMessageToFirestore,
  subscribeContactConversations,
  subscribeConversationMessages,
} from '../services/firestoreService';
import {
  getUserProfileDisplayName,
  type ChatMessage,
  type ContactEntry,
  type Conversation,
  type UserProfile,
} from '../types/directory';
import {
  blobToBase64DataUrl,
  compressChatImage,
  pickSupportedAudioMimeType,
} from '../utils/chatMedia';

interface ChatViewProps {
  contact: ContactEntry;
  isAdmin: boolean;
  activeUser?: UserProfile;
  onError: (error: Error) => void;
}

const GUEST_UID_STORAGE_KEY = 'ksa_guest_participant_id';

function getOrCreateGuestUid(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_UID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const created = `guest_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    window.localStorage.setItem(GUEST_UID_STORAGE_KEY, created);
    return created;
  } catch {
    return 'guest_local';
  }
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
  isAdmin,
  activeUser,
  onError,
}: ChatViewProps) {
  const guestUid = useMemo(() => getOrCreateGuestUid(), []);
  const participantUid = isAdmin ? 'admin' : activeUser?.id || guestUid;
  const senderName = isAdmin
    ? 'এডমিন'
    : activeUser
      ? getUserProfileDisplayName(activeUser)
      : 'ব্যবহারকারী';

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);
  const cancelRecordingFlagRef = useRef(false);
  const conversationsCountRef = useRef(0);
  const messagesCountRef = useRef(0);
  const convsFromCacheRef = useRef(false);
  const msgsFromCacheRef = useRef(false);

  useEffect(() => {
    conversationsCountRef.current = conversations.length;
  }, [conversations.length]);

  useEffect(() => {
    messagesCountRef.current = messages.length;
  }, [messages.length]);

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

  // Subscribe to threads for this contact
  useEffect(() => {
    setLoadError(null);
    const unsubConvs = subscribeContactConversations(
      contact.id,
      participantUid,
      isAdmin,
      (items) => {
        conversationsCountRef.current = items.length;
        setConversations(items);
        if (items.length > 0) {
          setLoadError(null);
          setConversationId((prev) => {
            if (prev && items.some((c) => c.id === prev)) return prev;
            return items[0].id;
          });
        } else {
          setConversationId(buildConversationId(contact.id, participantUid));
        }
      },
      (err) => {
        if (isNetworkOrOfflineError(err)) {
          if (
            conversationsCountRef.current > 0 ||
            messagesCountRef.current > 0
          ) {
            convsFromCacheRef.current = true;
            setIsUsingCache(true);
            setLoadError(null);
            return;
          }
          setLoadError(
            'ইন্টারনেট সংযোগ নেই। সংরক্ষিত মেসেজ পাওয়া যায়নি — সংযোগ ফিরে এলে আবার চেষ্টা করুন।'
          );
          return;
        }
        onError(err);
      },
      (meta) => {
        convsFromCacheRef.current = meta.fromCache;
        setIsUsingCache(convsFromCacheRef.current || msgsFromCacheRef.current);
        if (!meta.fromCache) {
          setLoadError(null);
        }
      }
    );

    return unsubConvs;
  }, [contact.id, participantUid, isAdmin, onError, retryKey]);

  const activeConvId =
    conversationId || buildConversationId(contact.id, participantUid);
  const activeConversationExists = conversations.some(
    (c) => c.id === activeConvId
  );

  // Subscribe to messages once conversation document exists
  useEffect(() => {
    if (!activeConvId || !activeConversationExists) {
      msgsFromCacheRef.current = false;
      setIsUsingCache(convsFromCacheRef.current);
      setMessages([]);
      return;
    }

    const unsub = subscribeConversationMessages(
      activeConvId,
      (items) => {
        messagesCountRef.current = items.length;
        setMessages(items);
        if (items.length > 0) {
          setLoadError(null);
        }
      },
      (err) => {
        if (isNetworkOrOfflineError(err)) {
          if (messagesCountRef.current > 0) {
            msgsFromCacheRef.current = true;
            setIsUsingCache(true);
            setLoadError(null);
            return;
          }
          setLoadError(
            'ইন্টারনেট সংযোগ নেই। এই কথোপকথনের সংরক্ষিত মেসেজ পাওয়া যায়নি।'
          );
          return;
        }
        onError(err);
      },
      (meta) => {
        msgsFromCacheRef.current = meta.fromCache;
        setIsUsingCache(convsFromCacheRef.current || msgsFromCacheRef.current);
        if (!meta.fromCache) {
          setLoadError(null);
        }
      }
    );

    return unsub;
  }, [activeConvId, activeConversationExists, onError, retryKey]);

  // Auto-scroll to newest message (including when mobile keyboard opens)
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleViewportChange = () => {
      if (document.activeElement instanceof HTMLInputElement) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      }
    };
    vv.addEventListener('resize', handleViewportChange);
    return () => {
      vv.removeEventListener('resize', handleViewportChange);
    };
  }, []);

  const ensureActiveConversation = async (): Promise<string> => {
    const activeConv = conversations.find((c) => c.id === activeConvId);
    if (activeConv) {
      return activeConv.id;
    }
    return ensureConversationForContact(contact, {
      uid: participantUid,
      displayName: senderName,
      email: null,
    });
  };

  const handleSendText = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text.trim() || isSending) return;

    const outgoingText = text.trim();
    setText('');
    setStatusError(null);
    setIsSending(true);

    try {
      const targetConvId = await ensureActiveConversation();
      setConversationId(targetConvId);
      await sendChatMessageToFirestore({
        conversationId: targetConvId,
        senderUid: participantUid,
        senderName,
        senderRole: isAdmin ? 'admin' : 'user',
        type: 'text',
        text: outgoingText,
      });
    } catch (err) {
      setText(outgoingText);
      setStatusError(
        isNetworkOrOfflineError(err)
          ? 'ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে আবার চেষ্টা করুন।'
          : err instanceof Error
            ? err.message
            : 'মেসেজ পাঠানো যায়নি।'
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
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatusError('শুধুমাত্র ইমেজ ফাইল নির্বাচন করুন।');
      return;
    }

    setStatusError(null);
    setIsSending(true);
    try {
      const dataUrl = await compressChatImage(file, 800);
      const targetConvId = await ensureActiveConversation();
      setConversationId(targetConvId);
      await sendChatMessageToFirestore({
        conversationId: targetConvId,
        senderUid: participantUid,
        senderName,
        senderRole: isAdmin ? 'admin' : 'user',
        type: 'image',
        text: '',
        mediaDataUrl: dataUrl,
      });
    } catch (err) {
      setStatusError(
        isNetworkOrOfflineError(err)
          ? 'ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে আবার চেষ্টা করুন।'
          : err instanceof Error
            ? err.message
            : 'ছবি পাঠানো যায়নি।'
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
    if (isRecording || isSending) return;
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
            const targetConvId = await ensureActiveConversation();
            setConversationId(targetConvId);
            await sendChatMessageToFirestore({
              conversationId: targetConvId,
              senderUid: participantUid,
              senderName,
              senderRole: isAdmin ? 'admin' : 'user',
              type: 'voice',
              text: '',
              mediaDataUrl,
              durationSec: duration,
            });
          } catch (err) {
            setStatusError(
              isNetworkOrOfflineError(err)
                ? 'ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে আবার চেষ্টা করুন।'
                : err instanceof Error
                  ? err.message
                  : 'ভয়েস পাঠানো যায়নি।'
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
        if (
          recordSecondsRef.current >= 45 &&
          mediaRecorderRef.current?.state === 'recording'
        ) {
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
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-[var(--app-bottom-space,92px)] flex flex-col gap-4 flex-1"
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
              {isAdmin && contact.mobile && (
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
      <div className="bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden flex-1 min-h-[240px] max-h-[calc(var(--app-vvh,100dvh)-164px-var(--app-bottom-space,92px))]">
        {/* Messages List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3 bg-slate-50/60">
          {isUsingCache && messages.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="self-center inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-[11px] font-medium text-amber-800"
            >
              <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>অফলাইন ডেটা দেখানো হচ্ছে</span>
            </div>
          )}
          {messages.length === 0 ? (
            loadError ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 gap-3 px-4">
                <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
                  <WifiOff className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-sm text-slate-600 max-w-xs leading-relaxed">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryKey((prev) => prev + 1)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  পুনরায় চেষ্টা করুন
                </button>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-center py-10">
                <p className="text-sm text-slate-400">
                  এখনো কোনো মেসেজ নেই। কথা বলা শুরু করুন।
                </p>
              </div>
            )
          ) : (
            messages.map((msg) => {
              const isOwn = msg.senderUid === participantUid;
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
              readOnly={isSending}
              onChange={(e) => setText(e.target.value)}
              placeholder="মেসেজ লিখুন..."
              maxLength={2000}
              className="flex-1 h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 read-only:opacity-70"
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
    </section>
  );
}
