import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Delete,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toBengaliDigits } from '../utils/bengali';
import TempVoiceResultSheet from './TempVoiceResultSheet';

interface VoiceEntry {
  id: string;
  name: string;
  number: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
}

const STORAGE_KEY = 'ksa_temp_voice_numbers_v1';
const TARGET_DIGITS = 11;

const BENGALI_TO_ASCII_DIGIT: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const WORD_TO_DIGIT: Record<string, string> = {
  শূন্য: '0',
  শুন্য: '0',
  সুন্য: '0',
  জিরো: '0',
  zero: '0',
  oh: '0',
  এক: '1',
  ওয়ান: '1',
  ওয়ান: '1',
  one: '1',
  দুই: '2',
  টু: '2',
  two: '2',
  তিন: '3',
  থ্রি: '3',
  three: '3',
  চার: '4',
  ফোর: '4',
  four: '4',
  পাঁচ: '5',
  পাচ: '5',
  ফাইভ: '5',
  five: '5',
  ছয়: '6',
  ছয়: '6',
  সিক্স: '6',
  six: '6',
  সাত: '7',
  সেভেন: '7',
  seven: '7',
  আট: '8',
  এইট: '8',
  eight: '8',
  নয়: '9',
  নয়: '9',
  নাইন: '9',
  nine: '9',
};

const SERIAL_WORDS: Record<string, number> = {
  এক: 1,
  প্রথম: 1,
  দুই: 2,
  তিন: 3,
  চার: 4,
  পাঁচ: 5,
  পাচ: 5,
  ছয়: 6,
  ছয়: 6,
  সাত: 7,
  আট: 8,
  নয়: 9,
  নয়: 9,
  দশ: 10,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function createEntry(name = '', number = ''): VoiceEntry {
  return {
    id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    number,
  };
}

function readStoredEntries(): VoiceEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createEntry()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed
        .filter(
          (item): item is VoiceEntry =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            typeof item.number === 'string'
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          number: item.number.replace(/\D/g, '').slice(0, TARGET_DIGITS),
        }));
      if (valid.length > 0) return valid;
    }
  } catch {
    // Ignore storage read errors
  }
  return [createEntry()];
}

function normalizeDigits(text: string): string {
  return text.replace(/[০-৯]/g, (d) => BENGALI_TO_ASCII_DIGIT[d] ?? d);
}

function extractSpokenDigits(transcript: string): string {
  const normalized = normalizeDigits(transcript.toLowerCase());
  const tokens = normalized.split(/[\s,।.\-:/]+/).filter(Boolean);
  let digits = '';

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      digits += token;
      continue;
    }
    if (WORD_TO_DIGIT[token]) {
      digits += WORD_TO_DIGIT[token];
      continue;
    }
    // Extract embedded digit sequences if mixed
    const inlineDigits = token.replace(/\D/g, '');
    if (inlineDigits) {
      digits += inlineDigits;
    }
  }

  return digits;
}

function parseSerialNameCommand(
  transcript: string
): { serial: number; name: string } | null {
  const trimmed = transcript.trim().replace(/[।.,]+$/g, '');
  if (!trimmed) return null;

  const normalized = normalizeDigits(trimmed);
  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return null;

  let serialNum: number | null = null;
  let nameStartIdx = 1;

  const first = parts[0].toLowerCase().replace(/[.):\-]+$/g, '');
  if (/^\d{1,3}$/.test(first)) {
    serialNum = Number(first);
  } else if (SERIAL_WORDS[first]) {
    serialNum = SERIAL_WORDS[first];
  }

  if (serialNum === null || serialNum < 1 || serialNum > 500) {
    return null;
  }

  // Skip optional helper word like "নম্বর" / "নং" right after serial
  const maybeHelper = parts[1]?.toLowerCase();
  if (
    maybeHelper === 'নম্বর' ||
    maybeHelper === 'নাম্বার' ||
    maybeHelper === 'নং' ||
    maybeHelper === 'number'
  ) {
    nameStartIdx = 2;
  }

  const remaining = parts.slice(nameStartIdx).join(' ').trim();
  if (!remaining) return null;

  // Must contain actual name letters (not purely digits / digit words)
  const remainingWords = remaining.toLowerCase().split(/\s+/);
  const allDigitWords = remainingWords.every(
    (w) => /^\d+$/.test(w) || Boolean(WORD_TO_DIGIT[w])
  );
  if (allDigitWords) return null;

  // Reject voice edit commands mistaken as names
  const singleLower = remaining.toLowerCase();
  if (
    [
      'মুছো',
      'মুছ',
      'কাটো',
      'কাট',
      'ডিলিট',
      'ব্যাক',
      'পরের',
      'নেক্সট',
      'নতুন',
    ].includes(singleLower)
  ) {
    return null;
  }

  return {
    serial: serialNum,
    name: remaining,
  };
}

function isBackspaceCommand(transcript: string): boolean {
  const lower = transcript.trim().toLowerCase();
  return /^(মুছো|মুছে দাও|মুছ|কাটো|কাট|ডিলিট|ব্যাক|delete|backspace|remove|undo)$/i.test(
    lower
  );
}

function isNextRowCommand(transcript: string): boolean {
  const lower = transcript.trim().toLowerCase();
  return /^(পরের|পরেরটা|নেক্সট|নতুন|next|new)$/i.test(lower);
}

/**
 * Smart prefix-overlap correction:
 * Example: current = "013", spoken = "017" -> replaces "013" with "017".
 * Example: current = "01713", spoken = "01717" -> replaces "01713" with "01717".
 * Otherwise appends spoken digits cleanly.
 */
function mergeDigitsWithSmartCorrection(
  current: string,
  spoken: string
): { nextNumber: string; replacedFrom: string | null } {
  if (!spoken) return { nextNumber: current, replacedFrom: null };
  if (!current) {
    return {
      nextNumber: spoken.slice(0, TARGET_DIGITS),
      replacedFrom: null,
    };
  }

  const countCommonPrefix = (a: string, b: string): number => {
    const len = Math.min(a.length, b.length);
    let i = 0;
    while (i < len && a[i] === b[i]) i += 1;
    return i;
  };

  // Case 1: Full-length re-say of current entry (e.g. "013" -> "017" or "03" -> "07")
  if (spoken.length >= 2 && current.length === spoken.length && current !== spoken) {
    const common = countCommonPrefix(current, spoken);
    const minRequired = spoken.length === 2 ? 1 : Math.max(2, Math.floor(spoken.length * 0.6));
    if (common >= minRequired) {
      return {
        nextNumber: spoken.slice(0, TARGET_DIGITS),
        replacedFrom: current,
      };
    }
  }

  // Case 2: Trailing chunk correction (e.g. "01713" + "1717" or "0171013" + "017")
  if (spoken.length >= 3 && current.length > spoken.length) {
    const tail = current.slice(-spoken.length);
    if (tail !== spoken) {
      const common = countCommonPrefix(tail, spoken);
      const minRequired = Math.max(2, Math.floor(spoken.length * 0.6));
      if (common >= minRequired) {
        const prefix = current.slice(0, current.length - spoken.length);
        return {
          nextNumber: (prefix + spoken).slice(0, TARGET_DIGITS),
          replacedFrom: tail,
        };
      }
    }
  }

  // Default: append new digits up to 11 digits
  return {
    nextNumber: (current + spoken).slice(0, TARGET_DIGITS),
    replacedFrom: null,
  };
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function playCompleteSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 880, start: 0, dur: 0.14 },
      { freq: 1174.66, start: 0.12, dur: 0.24 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + note.start + note.dur
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore audio errors if blocked
  }
}

interface TempVoiceNumberToolProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function TempVoiceNumberTool({
  isOpen,
  onClose,
}: TempVoiceNumberToolProps) {
  const [entries, setEntries] = useState<VoiceEntry[]>(() =>
    readStoredEntries()
  );
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    const initial = readStoredEntries();
    const incompleteIdx = initial.findIndex(
      (item) => item.number.length < TARGET_DIGITS
    );
    return incompleteIdx !== -1 ? incompleteIdx : initial.length - 1;
  });
  const [activePage, setActivePage] = useState<'numbers' | 'resultsheet'>(
    'numbers'
  );
  const [isListening, setIsListening] = useState(false);
  const [lang, setLang] = useState<'bn-BD' | 'en-US'>('bn-BD');
  const [speakBackEnabled, setSpeakBackEnabled] = useState(true);
  const [lastHeard, setLastHeard] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const entriesRef = useRef<VoiceEntry[]>(entries);
  const activeIndexRef = useRef<number>(activeIndex);
  const speakBackRef = useRef<boolean>(speakBackEnabled);
  const langRef = useRef<'bn-BD' | 'en-US'>(lang);
  const ignoreRecognitionUntilRef = useRef<number>(0);

  entriesRef.current = entries;
  activeIndexRef.current = activeIndex;
  speakBackRef.current = speakBackEnabled;
  langRef.current = lang;

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage write errors
    }
  }, [entries]);

  const speakFeedback = useCallback((text: string) => {
    if (
      !speakBackRef.current ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      const voices = window.speechSynthesis.getVoices();
      const englishVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-us') ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (englishVoice) {
        utterance.voice = englishVoice;
      }
      utterance.rate = 1.05;
      // Guard briefly so microphone doesn't transcribe its own voice output
      const guardMs = Math.min(2400, Math.max(900, text.length * 105));
      ignoreRecognitionUntilRef.current = Date.now() + guardMs;
      utterance.onend = () => {
        ignoreRecognitionUntilRef.current = Date.now() + 260;
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
  }, []);

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    setIsListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    recognitionRef.current = null;
  }, []);

  const handleTranscript = useCallback(
    (rawTranscript: string) => {
      const cleaned = rawTranscript.trim();
      if (!cleaned) return;
      if (Date.now() < ignoreRecognitionUntilRef.current) {
        return;
      }

      setLastHeard(cleaned);
      setErrorMsg('');

      // 1. Check backspace command
      if (isBackspaceCommand(cleaned)) {
        const currEntries = [...entriesRef.current];
        const idx = Math.min(
          Math.max(0, activeIndexRef.current),
          currEntries.length - 1
        );
        const curr = currEntries[idx];
        if (curr && curr.number.length > 0) {
          const nextNum = curr.number.slice(0, -1);
          currEntries[idx] = { ...curr, number: nextNum };
          setEntries(currEntries);
          setStatusNote('শেষের একটি ডিজিট মুছা হয়েছে');
          speakFeedback('Deleted');
        }
        return;
      }

      // 2. Check next row command
      if (isNextRowCommand(cleaned)) {
        const currEntries = [...entriesRef.current];
        const nextIdx = currEntries.length;
        setEntries([...currEntries, createEntry()]);
        setActiveIndex(nextIdx);
        setStatusNote(`${toBengaliDigits(nextIdx + 1)} নম্বর সারি প্রস্তুত`);
        speakFeedback(`Row ${nextIdx + 1}`);
        return;
      }

      // 3. Check serial + name command (e.g. "১ আয়েশা")
      const serialCmd = parseSerialNameCommand(cleaned);
      if (serialCmd) {
        const targetIdx = serialCmd.serial - 1;
        setEntries((prev) => {
          const next = [...prev];
          while (next.length <= targetIdx) {
            next.push(createEntry());
          }
          next[targetIdx] = {
            ...next[targetIdx],
            name: serialCmd.name,
          };
          return next;
        });
        const msg = `${toBengaliDigits(serialCmd.serial)} নম্বরে ${serialCmd.name}`;
        setStatusNote(msg);
        speakFeedback(`Row ${serialCmd.serial}, ${serialCmd.name}`);
        return;
      }

      // 4. Otherwise parse digits and write with smart prefix correction
      const spokenDigits = extractSpokenDigits(cleaned);
      if (!spokenDigits) {
        setStatusNote('সংখ্যা বা "১ নাম" বলুন');
        return;
      }

      let currEntries = [...entriesRef.current];
      let idx = activeIndexRef.current;

      // Ensure active slot exists and advance if already full (11 digits)
      if (!currEntries[idx]) {
        currEntries.push(createEntry());
        idx = currEntries.length - 1;
      } else if (currEntries[idx].number.length >= TARGET_DIGITS) {
        const nextIdx = currEntries.findIndex(
          (item, i) => i > idx && item.number.length < TARGET_DIGITS
        );
        if (nextIdx !== -1) {
          idx = nextIdx;
        } else {
          currEntries.push(createEntry());
          idx = currEntries.length - 1;
        }
      }

      const currentEntry = currEntries[idx];
      const { nextNumber, replacedFrom } = mergeDigitsWithSmartCorrection(
        currentEntry.number,
        spokenDigits
      );

      currEntries[idx] = { ...currentEntry, number: nextNumber };

      const spacedDigits = spokenDigits.split('').join(' ');

      if (nextNumber.length >= TARGET_DIGITS) {
        playCompleteSound();
        const completedSerial = idx + 1;
        // Prepare next empty row for subsequent number
        const existingIncompleteIdx = currEntries.findIndex(
          (item, i) => i > idx && item.number.length < TARGET_DIGITS
        );
        let nextActiveIdx = existingIncompleteIdx;
        if (nextActiveIdx === -1) {
          currEntries.push(createEntry());
          nextActiveIdx = currEntries.length - 1;
        }
        setEntries(currEntries);
        setActiveIndex(nextActiveIdx);
        setStatusNote(
          `${toBengaliDigits(completedSerial)} নম্বর সম্পন্ন (১১ ডিজিট)`
        );
        speakFeedback(`${spacedDigits}, eleven digits complete`);
      } else {
        setEntries(currEntries);
        setActiveIndex(idx);
        if (replacedFrom) {
          setStatusNote(`সংশোধন: ${replacedFrom} → ${spokenDigits}`);
          speakFeedback(`Corrected to ${spacedDigits}`);
        } else {
          setStatusNote(`লিখা হয়েছে: ${spokenDigits}`);
          speakFeedback(spacedDigits);
        }
      }
    },
    [speakFeedback]
  );

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(
        'এই ব্রাউজারে ভয়েস টাইপিং সাপোর্ট করছে না। Chrome ব্যবহার করে দেখুন।'
      );
      return;
    }

    setErrorMsg('');
    shouldKeepListeningRef.current = true;

    const createAndStart = () => {
      if (!shouldKeepListeningRef.current) return;
      try {
        const rec = new Ctor();
        rec.lang = langRef.current;
        rec.continuous = true;
        rec.interimResults = false;
        rec.maxAlternatives = 1;

        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            if (result.isFinal && result[0]?.transcript) {
              handleTranscript(result[0].transcript);
            }
          }
        };

        rec.onerror = (event) => {
          if (
            event.error === 'not-allowed' ||
            event.error === 'service-not-allowed'
          ) {
            setErrorMsg('মাইক্রোফোনের অনুমতি দিন।');
            shouldKeepListeningRef.current = false;
            setIsListening(false);
            return;
          }
          if (event.error === 'audio-capture') {
            setErrorMsg('কোনো মাইক্রোফোন পাওয়া যায়নি।');
            shouldKeepListeningRef.current = false;
            setIsListening(false);
          }
        };

        rec.onend = () => {
          if (shouldKeepListeningRef.current) {
            window.setTimeout(() => {
              createAndStart();
            }, 220);
          } else {
            setIsListening(false);
          }
        };

        recognitionRef.current = rec;
        rec.start();
        setIsListening(true);
      } catch {
        setErrorMsg('মাইক্রোফোন চালু করা যায়নি। আবার চেষ্টা করুন।');
        shouldKeepListeningRef.current = false;
        setIsListening(false);
      }
    };

    createAndStart();
  }, [handleTranscript]);

  // Stop listening when modal closes or component unmounts
  useEffect(() => {
    if (!isOpen) {
      stopListening();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }, [isOpen, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  // Restart recognition if language switches while listening
  useEffect(() => {
    if (!isListening) return;
    stopListening();
    const timer = window.setTimeout(() => {
      startListening();
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // Lock body scroll & handle Escape key while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  const handleToggleMic = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleUpdateEntry = (
    idx: number,
    patch: Partial<Pick<VoiceEntry, 'name' | 'number'>>
  ) => {
    setEntries((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        return {
          ...item,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.number !== undefined
            ? { number: patch.number.replace(/\D/g, '').slice(0, TARGET_DIGITS) }
            : {}),
        };
      })
    );
  };

  const handleDeleteEntry = (idx: number) => {
    setEntries((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        setActiveIndex(0);
        return [createEntry()];
      }
      setActiveIndex((curr) => Math.min(curr, next.length - 1));
      return next;
    });
  };

  const handleAddRow = () => {
    setEntries((prev) => {
      const next = [...prev, createEntry()];
      setActiveIndex(next.length - 1);
      return next;
    });
  };

  const handleCopyAll = async () => {
    const filled = entries.filter((e) => e.name.trim() || e.number.trim());
    if (filled.length === 0) return;

    const lines = entries
      .map((entry, idx) => {
        if (!entry.name.trim() && !entry.number.trim()) return '';
        const serial = toBengaliDigits(idx + 1);
        const namePart = entry.name.trim();
        const numPart = entry.number.trim();
        if (namePart && numPart) return `${serial}. ${namePart} - ${numPart}`;
        return `${serial}. ${namePart || numPart}`;
      })
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(lines);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = lines;
      ta.className = 'fixed -left-[9999px]';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }

    setCopiedAll(true);
    setStatusNote('সব নাম ও নম্বর কপি হয়েছে');
    window.setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleClearAll = () => {
    setEntries([createEntry()]);
    setActiveIndex(0);
    setLastHeard('');
    setStatusNote('সব মুছে ফেলা হয়েছে');
    setConfirmClearAll(false);
  };

  const activeEntry = entries[activeIndex] ?? entries[0];
  const hasCopyableData = entries.some(
    (e) => e.name.trim() || e.number.trim()
  );

  if (!isOpen) {
    return null;
  }

  if (activePage === 'resultsheet') {
    return (
      <TempVoiceResultSheet
        onClose={onClose}
        onSwitchToNumbers={() => setActivePage('numbers')}
      />
    );
  }

  return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ভয়েস নম্বর এন্ট্রি"
          className="fixed inset-0 z-[80] bg-[#F8FAFC] text-slate-900 flex flex-col overflow-hidden"
        >
          {/* Top Header */}
          <header className="px-3 sm:px-6 py-3 bg-white border-b border-slate-200 flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                ভয়েস নম্বর খাতা
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                নম্বর বলুন অথবা “১ আয়েশা” বলুন
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Language Switcher */}
              <button
                type="button"
                onClick={() =>
                  setLang((prev) => (prev === 'bn-BD' ? 'en-US' : 'bn-BD'))
                }
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn-BD' ? 'বাংলা' : 'EN'}
              </button>

              {/* Speaker Readback Toggle */}
              <button
                type="button"
                onClick={() => setSpeakBackEnabled((prev) => !prev)}
                aria-label={
                  speakBackEnabled ? 'কথা বলা বন্ধ করুন' : 'কথা বলা চালু করুন'
                }
                title={
                  speakBackEnabled ? 'কথা বলা বন্ধ করুন' : 'কথা বলা চালু করুন'
                }
                className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                  speakBackEnabled
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {speakBackEnabled ? (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {/* Copy All Button */}
              <button
                type="button"
                onClick={() => void handleCopyAll()}
                disabled={!hasCopyableData}
                aria-label="সব নাম ও নম্বর কপি করুন"
                title="সব নাম ও নম্বর কপি করুন"
                className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                  copiedAll
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {copiedAll ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="w-10 h-10 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
              </div>
            </div>

            {/* Page Tabs: নম্বর খাতা | রেজাল্টশীট */}
            <div
              role="tablist"
              aria-label="ভয়েস পেইজ"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 max-w-sm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={true}
                className="min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-semibold bg-white text-slate-900 shadow-xs cursor-pointer whitespace-nowrap"
              >
                নম্বর খাতা
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => {
                  stopListening();
                  setActivePage('resultsheet');
                }}
                className="min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                রেজাল্টশীট
              </button>
            </div>
          </header>

          {/* Active Number Live Banner */}
          <div className="px-3 sm:px-6 pt-3.5 pb-2 shrink-0 max-w-2xl w-full mx-auto">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">
                  সক্রিয় সারি: {toBengaliDigits(activeIndex + 1)}
                  {activeEntry?.name ? ` (${activeEntry.name})` : ''}
                </span>
                <span className="font-semibold tabular-nums">
                  {toBengaliDigits(activeEntry?.number.length ?? 0)} / ১১ ডিজিট
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-2xl sm:text-3xl font-bold tracking-wider text-slate-900 tabular-nums min-h-[38px] break-all">
                  {activeEntry?.number || '01XXXXXXXXX'}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    if (!activeEntry?.number) return;
                    handleUpdateEntry(activeIndex, {
                      number: activeEntry.number.slice(0, -1),
                    });
                  }}
                  disabled={!activeEntry?.number}
                  aria-label="শেষ ডিজিট মুছুন"
                  className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Delete className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {(statusNote || lastHeard || errorMsg) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-xs">
                  {errorMsg ? (
                    <span className="text-red-600 font-semibold">
                      {errorMsg}
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-semibold">
                      {statusNote || 'প্রস্তুত'}
                    </span>
                  )}
                  {lastHeard && !errorMsg && (
                    <span className="text-slate-400 truncate max-w-[190px]">
                      শোনা গেছে: “{lastHeard}”
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Serialized Entries List */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-2 max-w-2xl w-full mx-auto">
            <div className="flex flex-col gap-2 pb-28">
              {entries.map((entry, idx) => {
                const isActive = idx === activeIndex;
                const isComplete = entry.number.length === TARGET_DIGITS;

                return (
                  <div
                    key={entry.id}
                    onClick={() => setActiveIndex(idx)}
                    className={`rounded-2xl border p-2.5 sm:p-3 flex items-center gap-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white border-slate-900 ring-1 ring-slate-900/15 shadow-xs'
                        : isComplete
                          ? 'bg-emerald-50/40 border-emerald-200/80'
                          : 'bg-white border-slate-200'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                        isComplete
                          ? 'bg-emerald-600 text-white'
                          : isActive
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {toBengaliDigits(idx + 1)}
                    </span>

                    <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1.5">
                      <input
                        type="text"
                        value={entry.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          handleUpdateEntry(idx, { name: e.target.value })
                        }
                        placeholder="নাম"
                        aria-label={`${toBengaliDigits(idx + 1)} নম্বর সারির নাম`}
                        className="w-full min-h-[38px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-500"
                      />
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={entry.number}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          handleUpdateEntry(idx, { number: e.target.value })
                        }
                        placeholder="01XXXXXXXXX"
                        aria-label={`${toBengaliDigits(idx + 1)} নম্বর সারির মোবাইল নম্বর`}
                        className="w-full min-h-[38px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-sm font-semibold tracking-wider text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-500"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteEntry(idx);
                      }}
                      aria-label="সারি মুছুন"
                      className="w-9 h-9 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}

              {/* Bottom Utility Controls inside list */}
              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>নতুন সারি</span>
                </button>

                {confirmClearAll ? (
                  <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                    <span className="text-xs font-semibold text-red-800">
                      সব মুছবেন?
                    </span>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      হ্যাঁ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2.5 py-1 rounded-lg bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      না
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    disabled={!hasCopyableData}
                    className="min-h-[42px] px-3.5 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>সব মুছুন</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Bottom Mic Action Bar */}
          <div className="px-4 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200 flex flex-col items-center gap-2 shrink-0">
            {!speechSupported && (
              <p className="text-xs text-red-600 font-medium text-center">
                আপনার ব্রাউজার ভয়েস ইনপুট সাপোর্ট করছে না। Chrome ব্যবহার করুন।
              </p>
            )}

            <button
              type="button"
              onClick={handleToggleMic}
              disabled={!speechSupported}
              className={`min-h-[54px] px-8 rounded-full font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white ring-4 ring-rose-200'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>শুনছি... বন্ধ করতে চাপুন</span>
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>ভয়েস শুরু করুন</span>
                </>
              )}
            </button>
          </div>
        </div>
  );
}
