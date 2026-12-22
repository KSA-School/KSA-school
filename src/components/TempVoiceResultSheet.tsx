import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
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

interface ResultRow {
  id: string;
  roll: string;
  name: string;
  marks: Record<string, string>;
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

interface ActiveCell {
  rowIdx: number;
  col: string; // 'name' | subject name
}

const STORAGE_KEY = 'ksa_temp_voice_resultsheet_v1';
const DEFAULT_SUBJECTS = ['বাংলা', 'ইংরেজি', 'গণিত'];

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

const SINGLE_DIGIT_WORDS: Record<string, string> = {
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

// Full Bengali 0-99 spoken words (including common spelling variants)
const BENGALI_NUMBER_WORDS: Record<string, number> = {
  শূন্য: 0,
  শুন্য: 0,
  এক: 1,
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
  এগারো: 11,
  এগার: 11,
  বারো: 12,
  বার: 12,
  তেরো: 13,
  তের: 13,
  চৌদ্দ: 14,
  চোদ্দ: 14,
  পনেরো: 15,
  পনের: 15,
  ষোলো: 16,
  ষোল: 16,
  সতেরো: 17,
  সতের: 17,
  আঠারো: 18,
  আঠার: 18,
  উনিশ: 19,
  উনিস: 19,
  বিশ: 20,
  বিস: 20,
  কুড়ি: 20,
  কুড়ি: 20,
  একুশ: 21,
  একুস: 21,
  বাইশ: 22,
  বাইস: 22,
  তেইশ: 23,
  তেইস: 23,
  চব্বিশ: 24,
  চব্বিস: 24,
  পঁচিশ: 25,
  পচিশ: 25,
  পঁচিস: 25,
  পচিস: 25,
  ছাব্বিশ: 26,
  ছাব্বিস: 26,
  সাতাশ: 27,
  সাতাস: 27,
  আঠাশ: 28,
  আঠাস: 28,
  আটাশ: 28,
  আটাশটি: 28,
  ঊনত্রিশ: 29,
  উনত্রিশ: 29,
  ত্রিশ: 30,
  ত্রিস: 30,
  তিরিশ: 30,
  তিরিস: 30,
  একত্রিশ: 31,
  একত্রিস: 31,
  বত্রিশ: 32,
  বত্রিস: 32,
  তেত্রিশ: 33,
  তেত্রিস: 33,
  চৌত্রিশ: 34,
  চৌত্রিস: 34,
  পঁয়ত্রিশ: 35,
  পয়ত্রিশ: 35,
  পয়ত্রিশ: 35,
  পঁয়ত্রিস: 35,
  পয়ত্রিস: 35,
  ছত্রিশ: 36,
  ছত্রিস: 36,
  সাঁইত্রিশ: 37,
  সাইত্রিশ: 37,
  আটত্রিশ: 38,
  আটত্রিস: 38,
  ঊনচল্লিশ: 39,
  উনচল্লিশ: 39,
  চল্লিশ: 40,
  চল্লিস: 40,
  একচল্লিশ: 41,
  বিয়াল্লিশ: 42,
  বিয়াল্লিশ: 42,
  তেতাল্লিশ: 43,
  চুয়াল্লিশ: 44,
  চুয়াল্লিশ: 44,
  পঁয়তাল্লিশ: 45,
  পয়তাল্লিশ: 45,
  পয়তাল্লিশ: 45,
  ছেচল্লিশ: 46,
  সাতচল্লিশ: 47,
  আটচল্লিশ: 48,
  ঊনপঞ্চাশ: 49,
  উনপঞ্চাশ: 49,
  পঞ্চাশ: 50,
  একান্ন: 51,
  বায়ান্ন: 52,
  বায়ান্ন: 52,
  তিপ্পান্ন: 53,
  তেপ্পান্ন: 53,
  চুয়ান্ন: 54,
  চুয়ান্ন: 54,
  পঞ্চান্ন: 55,
  ছাপ্পান্ন: 56,
  সাতান্ন: 57,
  আটান্ন: 58,
  ঊনষাট: 59,
  উনষাট: 59,
  ষাট: 60,
  একষট্টি: 61,
  বাষট্টি: 62,
  তেষট্টি: 63,
  চৌষট্টি: 64,
  পঁয়ষট্টি: 65,
  পয়ষট্টি: 65,
  পয়ষট্টি: 65,
  ছেষট্টি: 66,
  সাতষট্টি: 67,
  আটষট্টি: 68,
  ঊনসত্তর: 69,
  উনসত্তর: 69,
  সত্তর: 70,
  একাত্তর: 71,
  বাহাত্তর: 72,
  তিয়াত্তর: 73,
  তিয়াত্তর: 73,
  চুয়াত্তর: 74,
  চুয়াত্তর: 74,
  পঁচাত্তর: 75,
  পচাত্তর: 75,
  ছিয়াত্তর: 76,
  ছিয়াত্তর: 76,
  সাতাত্তর: 77,
  আটাত্তর: 78,
  ঊনআশি: 79,
  উনআশি: 79,
  আশি: 80,
  একাশি: 81,
  বিরাশি: 82,
  তিরাশি: 83,
  চুরাশি: 84,
  পঁচাশি: 85,
  পচাশি: 85,
  ছিয়াশি: 86,
  ছিয়াশি: 86,
  সাতাশি: 87,
  আটাশি: 88,
  ঊননব্বই: 89,
  উননব্বই: 89,
  নব্বই: 90,
  একানব্বই: 91,
  বিরানব্বই: 92,
  তিরানব্বই: 93,
  চুরানব্বই: 94,
  পঁচানব্বই: 95,
  পচানব্বই: 95,
  ছিয়ানব্বই: 96,
  ছিয়ানব্বই: 96,
  সাতানব্বই: 97,
  আটানব্বই: 98,
  নিরানব্বই: 99,
};

const EN_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const EN_TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const EN_ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

function createRow(roll = ''): ResultRow {
  return {
    id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    roll,
    name: '',
    marks: {},
  };
}

function readStoredSheet(): { subjects: string[]; rows: ResultRow[] } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const subjects = Array.isArray(parsed?.subjects)
        ? parsed.subjects.filter(
            (s: unknown): s is string =>
              typeof s === 'string' && s.trim().length > 0
          )
        : DEFAULT_SUBJECTS;
      const rows = Array.isArray(parsed?.rows)
        ? parsed.rows.filter(
            (r: unknown): r is ResultRow =>
              Boolean(r) &&
              typeof (r as ResultRow).id === 'string' &&
              typeof (r as ResultRow).roll === 'string' &&
              typeof (r as ResultRow).name === 'string' &&
              typeof (r as ResultRow).marks === 'object' &&
              (r as ResultRow).marks !== null
          )
        : [createRow('1')];
      if (rows.length > 0) {
        return {
          subjects: subjects.length > 0 ? subjects : DEFAULT_SUBJECTS,
          rows,
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    subjects: [...DEFAULT_SUBJECTS],
    rows: [createRow('1')],
  };
}

function normalizeDigits(text: string): string {
  return text.replace(/[০-৯]/g, (d) => BENGALI_TO_ASCII_DIGIT[d] ?? d);
}

/**
 * Extracts a numeric mark string (up to 2 digits) from Bengali or English speech.
 * Examples:
 *  - "পঁচিশ" -> "25"
 *  - "টু ফাইভ" -> "25"
 *  - "twenty five" -> "25"
 *  - "২৫" -> "25"
 *  - "আট" -> "8"
 */
function parseSpokenMarkDigits(raw: string): string {
  const cleaned = normalizeDigits(raw.trim().toLowerCase().replace(/[।,]+/g, ' '));
  if (!cleaned) return '';

  // 1. Direct Bengali full number word (e.g. "পঁচিশ", "সাতান্ন", "আশি")
  if (BENGALI_NUMBER_WORDS[cleaned] !== undefined) {
    return String(BENGALI_NUMBER_WORDS[cleaned]);
  }

  const tokens = cleaned.split(/[\s\-:/]+/).filter(Boolean);

  // 2. Direct single number token like "25" or "8"
  if (tokens.length === 1 && /^\d+$/.test(tokens[0])) {
    return tokens[0].slice(0, 2);
  }

  // 3. Check English tens + ones (e.g. "twenty five", "eighty")
  if (tokens.length === 1 && EN_TEENS[tokens[0]] !== undefined) {
    return String(EN_TEENS[tokens[0]]);
  }
  if (tokens.length === 1 && EN_TENS[tokens[0]] !== undefined) {
    return String(EN_TENS[tokens[0]]);
  }
  if (
    tokens.length === 2 &&
    EN_TENS[tokens[0]] !== undefined &&
    EN_ONES[tokens[1]] !== undefined
  ) {
    return String(EN_TENS[tokens[0]] + EN_ONES[tokens[1]]);
  }

  // 4. Token-by-token Bengali words & single digits (e.g. "টু ফাইভ" -> "25", "দুই পাঁচ" -> "25")
  let digits = '';
  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      digits += token;
      continue;
    }
    if (SINGLE_DIGIT_WORDS[token] !== undefined) {
      digits += SINGLE_DIGIT_WORDS[token];
      continue;
    }
    if (BENGALI_NUMBER_WORDS[token] !== undefined) {
      digits += String(BENGALI_NUMBER_WORDS[token]);
      continue;
    }
    if (EN_TEENS[token] !== undefined) {
      digits += String(EN_TEENS[token]);
      continue;
    }
    if (EN_TENS[token] !== undefined) {
      digits += String(EN_TENS[token]);
      continue;
    }
  }

  return digits.slice(0, 2);
}

function parseReplaceCommand(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^[।,?!;:]+|[।,?!;:]+$/g, '')
    .trim();
  const match = trimmed.match(
    /^(?:রিপ্লেস|রিপলেস|রিপ্লেছ|রিপ্রেস|রিপ্লাইস|ইরিপ্লেস|replace|re\s+place|পরিবর্তন|বদল|চেঞ্জ|change)[\s,।:\-]+(.+)$/i
  );
  if (!match) return null;
  const parsed = parseSpokenMarkDigits(match[1]);
  return parsed || null;
}

function isBackspaceCommand(raw: string): boolean {
  return /^(মুছো|মুছে দাও|মুছ|কাটো|কাট|ডিলিট|ব্যাক|delete|backspace|remove|undo)$/i.test(
    raw.trim().toLowerCase()
  );
}

function isTotalCommand(raw: string): boolean {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[।,?!;:]+/g, '')
    .trim();
  return /^(?:মোট|মোট কত|মোট বলো|মোট বল|মোট সংখ্যা|সর্বমোট|টোটাল|total|what is the total)$/i.test(
    cleaned
  );
}

function isPureNumberToken(token: string): boolean {
  const norm = normalizeDigits(token.trim().toLowerCase());
  if (!norm) return false;
  return (
    /^\d+$/.test(norm) ||
    SINGLE_DIGIT_WORDS[norm] !== undefined ||
    BENGALI_NUMBER_WORDS[norm] !== undefined ||
    EN_ONES[norm] !== undefined ||
    EN_TEENS[norm] !== undefined ||
    EN_TENS[norm] !== undefined
  );
}

function parseRollAndNameCommand(
  raw: string
): { roll: string; name: string } | null {
  const cleaned = raw
    .trim()
    .replace(/^[।,?!;:\-–—]+|[।,?!;:\-–—]+$/g, '')
    .trim();
  if (!cleaned) return null;

  const withoutPrefix = cleaned.replace(/^(?:রোল|roll)\s+/i, '').trim();
  const match = withoutPrefix.match(/^(\S+)\s+(.+)$/);
  if (!match) return null;

  const firstRaw = match[1].trim();
  const firstNorm = normalizeDigits(firstRaw.toLowerCase());
  let roll = '';

  if (/^\d{1,6}$/.test(firstNorm)) {
    roll = firstNorm;
  } else if (BENGALI_NUMBER_WORDS[firstNorm] !== undefined) {
    roll = String(BENGALI_NUMBER_WORDS[firstNorm]);
  } else if (SINGLE_DIGIT_WORDS[firstNorm] !== undefined) {
    roll = SINGLE_DIGIT_WORDS[firstNorm];
  } else if (EN_TEENS[firstNorm] !== undefined) {
    roll = String(EN_TEENS[firstNorm]);
  } else if (EN_TENS[firstNorm] !== undefined) {
    roll = String(EN_TENS[firstNorm]);
  } else {
    return null;
  }

  const name = match[2]
    .trim()
    .replace(/^[।,?!;:\-–—]+|[।,?!;:\-–—]+$/g, '')
    .trim();
  if (!name) return null;

  const nameTokens = name.split(/\s+/).filter(Boolean);
  if (nameTokens.length === 0) return null;

  // Avoid stealing pure number sequences like "টু ফাইভ", "দুই পাঁচ", "২ ৫", "25 30"
  if (nameTokens.every((t) => isPureNumberToken(t))) {
    return null;
  }

  return { roll, name };
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function computeRowTotal(row: ResultRow, subjects: string[]): number {
  let sum = 0;
  for (const sub of subjects) {
    const val = row.marks[sub];
    if (val && /^\d+$/.test(val)) {
      sum += Number(val);
    }
  }
  return sum;
}

function areAllSubjectsFilled(row: ResultRow, subjects: string[]): boolean {
  if (subjects.length === 0) return false;
  return subjects.every((sub) => {
    const val = row.marks[sub];
    return typeof val === 'string' && val.length === 2;
  });
}

interface TempVoiceResultSheetProps {
  onClose: () => void;
  onSwitchToNumbers: () => void;
}

export default function TempVoiceResultSheet({
  onClose,
  onSwitchToNumbers,
}: TempVoiceResultSheetProps) {
  const initialDataRef = useRef<{ subjects: string[]; rows: ResultRow[] } | null>(
    null
  );
  if (!initialDataRef.current) {
    initialDataRef.current = readStoredSheet();
  }

  const [subjects, setSubjects] = useState<string[]>(
    initialDataRef.current.subjects
  );
  const [rows, setRows] = useState<ResultRow[]>(initialDataRef.current.rows);
  const [activeCell, setActiveCell] = useState<ActiveCell>(() => ({
    rowIdx: 0,
    col: initialDataRef.current?.subjects[0] ?? 'name',
  }));
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [showAddSubject, setShowAddSubject] = useState(false);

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
  const subjectsRef = useRef<string[]>(subjects);
  const rowsRef = useRef<ResultRow[]>(rows);
  const activeCellRef = useRef<ActiveCell>(activeCell);
  const lastEditedSubjectCellRef = useRef<ActiveCell | null>(null);
  const lastTotalRef = useRef<{ roll: string; name: string; total: number } | null>(
    null
  );
  const speakBackRef = useRef<boolean>(speakBackEnabled);
  const langRef = useRef<'bn-BD' | 'en-US'>(lang);
  const ignoreRecognitionUntilRef = useRef<number>(0);

  subjectsRef.current = subjects;
  rowsRef.current = rows;
  activeCellRef.current = activeCell;
  speakBackRef.current = speakBackEnabled;
  langRef.current = lang;

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ subjects, rows })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [subjects, rows]);

  // All spoken feedback in রেজাল্টশীট is strictly in Bengali (bn-BD)
  const speakBengali = useCallback((text: string) => {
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
      utterance.lang = 'bn-BD';
      const voices = window.speechSynthesis.getVoices();
      const bnVoice =
        voices.find((v) => v.lang.toLowerCase() === 'bn-bd') ??
        voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
      if (bnVoice) {
        utterance.voice = bnVoice;
      }
      utterance.rate = 1.02;
      const guardMs = Math.min(2000, Math.max(600, text.length * 100));
      ignoreRecognitionUntilRef.current = Date.now() + guardMs;
      utterance.onend = () => {
        ignoreRecognitionUntilRef.current = Date.now() + 200;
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

  const applyMarkToCell = useCallback(
    (
      target: ActiveCell,
      nextDigits: string,
      isReplace: boolean
    ) => {
      const currSubjects = subjectsRef.current;
      const currRows = [...rowsRef.current];
      if (!currRows[target.rowIdx] || !currSubjects.includes(target.col)) {
        return;
      }

      const prevRow = currRows[target.rowIdx];
      const updatedRow: ResultRow = {
        ...prevRow,
        marks: {
          ...prevRow.marks,
          [target.col]: nextDigits,
        },
      };
      currRows[target.rowIdx] = updatedRow;
      lastEditedSubjectCellRef.current = { ...target };

      const subIndex = currSubjects.indexOf(target.col);
      const isComplete = nextDigits.length === 2;
      const allFilled = areAllSubjectsFilled(updatedRow, currSubjects);

      if (isReplace) {
        const bnVal = toBengaliDigits(nextDigits);
        if (allFilled) {
          const total = computeRowTotal(updatedRow, currSubjects);
          lastTotalRef.current = {
            roll: updatedRow.roll,
            name: updatedRow.name,
            total,
          };
          setRows(currRows);
          setStatusNote(
            `${target.col}: ${bnVal} দিয়ে পরিবর্তন · মোট ${toBengaliDigits(total)}`
          );
          speakBengali(`${bnVal} দিয়ে পরিবর্তন করা হয়েছে। মোট ${toBengaliDigits(total)}`);
        } else {
          setRows(currRows);
          setStatusNote(`${target.col}: ${bnVal} দিয়ে পরিবর্তন`);
          speakBengali(`${bnVal} দিয়ে পরিবর্তন করা হয়েছে`);
        }
        return;
      }

      if (isComplete) {
        if (allFilled) {
          const total = computeRowTotal(updatedRow, currSubjects);
          lastTotalRef.current = {
            roll: updatedRow.roll,
            name: updatedRow.name,
            total,
          };
          // Move to next row's first subject (creating row if needed)
          let nextRowIdx = target.rowIdx + 1;
          if (!currRows[nextRowIdx]) {
            const nextRoll = /^\d+$/.test(updatedRow.roll.trim())
              ? String(Number(updatedRow.roll.trim()) + 1)
              : String(nextRowIdx + 1);
            currRows.push(createRow(nextRoll));
          }
          setRows(currRows);
          setActiveCell({
            rowIdx: nextRowIdx,
            col: currSubjects[0],
          });
          setStatusNote(
            `${target.col}: ${toBengaliDigits(nextDigits)} · মোট ${toBengaliDigits(total)}`
          );
          // Only announce the total after all subjects are filled (no "completed" phrase!)
          speakBengali(`মোট ${toBengaliDigits(total)}`);
        } else {
          // Move quietly to the next empty subject in the same row (or next subject)
          const nextSubIdx =
            currSubjects.findIndex(
              (s, i) => i > subIndex && (updatedRow.marks[s]?.length ?? 0) < 2
            ) !== -1
              ? currSubjects.findIndex(
                  (s, i) =>
                    i > subIndex && (updatedRow.marks[s]?.length ?? 0) < 2
                )
              : (subIndex + 1) % currSubjects.length;

          setRows(currRows);
          setActiveCell({
            rowIdx: target.rowIdx,
            col: currSubjects[nextSubIdx],
          });
          setStatusNote(`${target.col}: ${toBengaliDigits(nextDigits)}`);
          // Do NOT say "সম্পন্ন হয়েছে" after 2 digits!
          speakBengali(toBengaliDigits(nextDigits));
        }
      } else {
        setRows(currRows);
        setStatusNote(`${target.col}: ${toBengaliDigits(nextDigits)}`);
        speakBengali(toBengaliDigits(nextDigits));
      }
    },
    [speakBengali]
  );

  const handleTranscript = useCallback(
    (rawTranscript: string) => {
      const cleaned = rawTranscript.trim();
      if (!cleaned) return;
      if (Date.now() < ignoreRecognitionUntilRef.current) {
        return;
      }

      setLastHeard(cleaned);
      setErrorMsg('');

      const currSubjects = subjectsRef.current;
      const currActive = activeCellRef.current;
      const currRows = rowsRef.current;

      // 1. Backspace command
      if (isBackspaceCommand(cleaned)) {
        const target =
          currSubjects.includes(currActive.col) &&
          currRows[currActive.rowIdx]?.marks[currActive.col]
            ? currActive
            : lastEditedSubjectCellRef.current;
        if (target && currRows[target.rowIdx]) {
          const prevVal = currRows[target.rowIdx].marks[target.col] ?? '';
          if (prevVal.length > 0) {
            const nextRows = [...currRows];
            nextRows[target.rowIdx] = {
              ...nextRows[target.rowIdx],
              marks: {
                ...nextRows[target.rowIdx].marks,
                [target.col]: prevVal.slice(0, -1),
              },
            };
            setRows(nextRows);
            setActiveCell(target);
            setStatusNote(`${target.col}: একটি ডিজিট মুছা হয়েছে`);
            speakBengali('মুছা হয়েছে');
          }
        }
        return;
      }

      // 2. Replace command: "রিপ্লেস টু ফাইভ" / "রিপ্লেস পঁচিশ" / "রিপ্লেস আঠাশ" / "replace 25"
      // Always replace the previously edited subject mark first!
      const replaceDigits = parseReplaceCommand(cleaned);
      if (replaceDigits !== null) {
        const lastCell = lastEditedSubjectCellRef.current;
        const hasValidLastCell =
          lastCell &&
          currSubjects.includes(lastCell.col) &&
          Boolean(currRows[lastCell.rowIdx]);

        const targetCell = hasValidLastCell
          ? lastCell
          : currSubjects.includes(currActive.col)
            ? currActive
            : currSubjects[0]
              ? { rowIdx: currActive.rowIdx, col: currSubjects[0] }
              : null;

        if (targetCell) {
          applyMarkToCell(targetCell, replaceDigits.slice(0, 2), true);
        }
        return;
      }

      // 2.5. Total announcement command: "মোট"
      if (isTotalCommand(cleaned)) {
        if (lastTotalRef.current !== null) {
          const bnTotal = toBengaliDigits(lastTotalRef.current.total);
          setStatusNote(`সর্বশেষ মোট: ${bnTotal}`);
          speakBengali(`মোট ${bnTotal}`);
          return;
        }
        const currRow = currRows[currActive.rowIdx];
        const hasAnyMark =
          currRow &&
          currSubjects.some((s) => Boolean(currRow.marks[s]?.trim()));
        if (currRow && hasAnyMark) {
          const total = computeRowTotal(currRow, currSubjects);
          lastTotalRef.current = {
            roll: currRow.roll,
            name: currRow.name,
            total,
          };
          const bnTotal = toBengaliDigits(total);
          setStatusNote(`মোট: ${bnTotal}`);
          speakBengali(`মোট ${bnTotal}`);
        } else {
          setStatusNote('এখনো কোনো মোট হয়নি');
          speakBengali('এখনো কোনো মোট হয়নি');
        }
        return;
      }

      // 2.6. Roll + Name command: e.g. "১১ রনি" -> roll = 11, name = রনি
      const rollAndName = parseRollAndNameCommand(cleaned);
      if (rollAndName) {
        const nextRows = [...currRows];
        const existingRollIdx = nextRows.findIndex(
          (r) => r.roll.trim() === rollAndName.roll
        );
        const activeRowObj = nextRows[currActive.rowIdx];
        const activeRowHasData =
          activeRowObj &&
          (Boolean(activeRowObj.name.trim()) ||
            currSubjects.some((s) => Boolean(activeRowObj.marks[s]?.trim())));

        let targetRowIdx: number;
        if (existingRollIdx !== -1) {
          targetRowIdx = existingRollIdx;
          nextRows[targetRowIdx] = {
            ...nextRows[targetRowIdx],
            roll: rollAndName.roll,
            name: rollAndName.name,
          };
        } else if (activeRowObj && !activeRowHasData) {
          targetRowIdx = currActive.rowIdx;
          nextRows[targetRowIdx] = {
            ...nextRows[targetRowIdx],
            roll: rollAndName.roll,
            name: rollAndName.name,
          };
        } else {
          const created = createRow(rollAndName.roll);
          created.name = rollAndName.name;
          nextRows.push(created);
          targetRowIdx = nextRows.length - 1;
        }

        const targetRow = nextRows[targetRowIdx];
        const firstEmptySub =
          currSubjects.find((s) => (targetRow.marks[s]?.length ?? 0) < 2) ??
          currSubjects[0] ??
          'name';

        setRows(nextRows);
        setActiveCell({ rowIdx: targetRowIdx, col: firstEmptySub });
        setStatusNote(`নাম: ${rollAndName.name}`);
        speakBengali(rollAndName.name);
        return;
      }

      // 3. Name cell active -> write spoken name
      if (currActive.col === 'name' && currRows[currActive.rowIdx]) {
        const nextRows = [...currRows];
        nextRows[currActive.rowIdx] = {
          ...nextRows[currActive.rowIdx],
          name: cleaned,
        };
        setRows(nextRows);
        setStatusNote(`নাম: ${cleaned}`);
        speakBengali(cleaned);
        return;
      }

      // 5. Subject cell active -> parse mark (up to 2 digits)
      const spokenMark = parseSpokenMarkDigits(cleaned);
      if (!spokenMark) {
        setStatusNote('দুই ডিজিটের নম্বর বা “রিপ্লেস পঁচিশ” বলুন');
        return;
      }

      const activeRow = currRows[currActive.rowIdx];
      if (!activeRow || !currSubjects.includes(currActive.col)) return;

      const existingVal = activeRow.marks[currActive.col] ?? '';

      // If existing cell already has 2 digits, replace it with the newly spoken mark!
      if (existingVal.length === 2) {
        applyMarkToCell(currActive, spokenMark, true);
        return;
      }

      // If existing cell has 1 digit and user speaks 1 digit -> combine into 2 digits
      if (existingVal.length === 1 && spokenMark.length === 1) {
        applyMarkToCell(currActive, `${existingVal}${spokenMark}`, false);
        return;
      }

      // Otherwise write the newly spoken mark (1 or 2 digits)
      applyMarkToCell(currActive, spokenMark.slice(0, 2), false);
    },
    [applyMarkToCell, speakBengali]
  );

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(
        'এই ব্রাউজারে ভয়েস টাইপিং সাপোর্ট করছে না। Chrome ব্যবহার করুন।'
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

  useEffect(() => {
    return () => {
      stopListening();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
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

  const handleToggleMic = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleAddSubject = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = newSubjectInput.trim();
    if (!clean) return;
    if (subjects.includes(clean)) {
      setStatusNote(`“${clean}” বিষয়টি আগেই আছে`);
      return;
    }
    setSubjects((prev) => [...prev, clean]);
    setNewSubjectInput('');
    setShowAddSubject(false);
    setStatusNote(`“${clean}” বিষয় যোগ করা হয়েছে`);
  };

  const handleRemoveSubject = (subName: string) => {
    if (subjects.length <= 1) return;
    setSubjects((prev) => {
      const next = prev.filter((s) => s !== subName);
      if (activeCell.col === subName) {
        setActiveCell({ rowIdx: activeCell.rowIdx, col: next[0] });
      }
      return next;
    });
  };

  const handleAddRow = () => {
    setRows((prev) => {
      const next = [...prev, createRow(String(prev.length + 1))];
      setActiveCell({
        rowIdx: next.length - 1,
        col: subjects[0] ?? 'name',
      });
      return next;
    });
  };

  const handleDeleteRow = (idx: number) => {
    setRows((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        setActiveCell({ rowIdx: 0, col: subjects[0] ?? 'name' });
        return [createRow('1')];
      }
      setActiveCell((curr) => ({
        rowIdx: Math.min(curr.rowIdx, next.length - 1),
        col: curr.col,
      }));
      return next;
    });
  };

  const handleUpdateCell = (rowIdx: number, col: string, value: string) => {
    if (subjects.includes(col) && normalizeDigits(value).replace(/\D/g, '').length > 0) {
      lastEditedSubjectCellRef.current = { rowIdx, col };
    }
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== rowIdx) return row;
        if (col === 'name') {
          return { ...row, name: value };
        }
        const digits = normalizeDigits(value).replace(/\D/g, '').slice(0, 2);
        return {
          ...row,
          marks: {
            ...row.marks,
            [col]: digits,
          },
        };
      })
    );
  };

  const handleCopyAll = async () => {
    const header = ['নাম', ...subjects, 'মোট'].join('\t');
    const bodyLines = rows
      .filter(
        (r) =>
          r.name.trim() ||
          subjects.some((s) => Boolean(r.marks[s]?.trim()))
      )
      .map((r) => {
        const total = computeRowTotal(r, subjects);
        return [
          r.name.trim() || '-',
          ...subjects.map((s) => r.marks[s] || ''),
          String(total),
        ].join('\t');
      });

    if (bodyLines.length === 0) return;

    const text = [header, ...bodyLines].join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.className = 'fixed -left-[9999px]';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedAll(true);
    setStatusNote('পুরো রেজাল্টশীট কপি হয়েছে');
    window.setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleClearAll = () => {
    setRows([createRow('1')]);
    setActiveCell({ rowIdx: 0, col: subjects[0] ?? 'name' });
    lastEditedSubjectCellRef.current = null;
    lastTotalRef.current = null;
    setLastHeard('');
    setStatusNote('সব নম্বর মুছে ফেলা হয়েছে');
    setConfirmClearAll(false);
  };

  const activeRow = rows[activeCell.rowIdx] ?? rows[0];
  const activeColLabel = activeCell.col === 'name' ? 'নাম' : activeCell.col;
  const activeVal =
    activeCell.col === 'name'
      ? activeRow?.name ?? ''
      : activeRow?.marks[activeCell.col] ?? '';
  const hasCopyableData = rows.some(
    (r) =>
      r.name.trim() || subjects.some((s) => Boolean(r.marks[s]?.trim()))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ভয়েস রেজাল্টশীট"
      className="fixed inset-0 z-[80] bg-[#F8FAFC] text-slate-900 flex flex-col overflow-hidden"
    >
      {/* Top Header with Page Switcher */}
      <header className="px-3 sm:px-6 py-3 bg-white border-b border-slate-200 flex flex-col gap-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              রেজাল্টশীট
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              “রিপ্লেস পঁচিশ” · “রিপ্লেস আঠাশ” · “মোট”
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setLang((prev) => (prev === 'bn-BD' ? 'en-US' : 'bn-BD'))
              }
              className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              {lang === 'bn-BD' ? 'বাংলা' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => setSpeakBackEnabled((prev) => !prev)}
              aria-label={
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

            <button
              type="button"
              onClick={() => void handleCopyAll()}
              disabled={!hasCopyableData}
              aria-label="পুরো রেজাল্টশীট কপি করুন"
              title="পুরো রেজাল্টশীট কপি করুন"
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
            aria-selected={false}
            onClick={() => {
              stopListening();
              onSwitchToNumbers();
            }}
            className="min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            নম্বর খাতা
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-semibold bg-white text-slate-900 shadow-xs cursor-pointer whitespace-nowrap"
          >
            রেজাল্টশীট
          </button>
        </div>
      </header>

      {/* Active Cell Live Bar */}
      <div className="px-3 sm:px-6 pt-3 pb-2 shrink-0 max-w-5xl w-full mx-auto">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              সক্রিয় ঘর:{' '}
              {activeRow?.name
                ? `${activeRow.name} `
                : `সারি ${toBengaliDigits(activeCell.rowIdx + 1)} `}
              · {activeColLabel}
            </span>
            <span className="font-semibold text-slate-500 tabular-nums">
              মোট: {toBengaliDigits(computeRowTotal(activeRow, subjects))}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-2xl font-bold tracking-wider text-slate-900 tabular-nums min-h-[34px]">
              {activeVal
                ? activeCell.col === 'name'
                  ? activeVal
                  : toBengaliDigits(activeVal)
                : activeCell.col === 'name'
                  ? 'নাম বলুন...'
                  : '__'}
            </p>

            <button
              type="button"
              onClick={() => {
                if (!activeVal) return;
                handleUpdateCell(
                  activeCell.rowIdx,
                  activeCell.col,
                  activeVal.slice(0, -1)
                );
              }}
              disabled={!activeVal}
              aria-label="শেষ অক্ষর মুছুন"
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Delete className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {(statusNote || lastHeard || errorMsg) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-xs">
              {errorMsg ? (
                <span className="text-red-600 font-semibold">{errorMsg}</span>
              ) : (
                <span className="text-emerald-700 font-semibold">
                  {statusNote || 'প্রস্তুত'}
                </span>
              )}
              {lastHeard && !errorMsg && (
                <span className="text-slate-400 truncate max-w-[200px]">
                  শোনা গেছে: “{lastHeard}”
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Result Sheet Table */}
      <div className="flex-1 overflow-auto px-3 sm:px-6 py-2 max-w-5xl w-full mx-auto">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700">
                  <th className="px-2.5 py-2.5 text-left font-bold text-xs whitespace-nowrap min-w-[120px]">
                    নাম
                  </th>
                  {subjects.map((sub) => (
                    <th
                      key={sub}
                      className="px-2 py-2.5 text-center font-bold text-xs whitespace-nowrap min-w-[82px]"
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>{sub}</span>
                        {subjects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSubject(sub)}
                            aria-label={`${sub} বিষয় মুছুন`}
                            className="w-4 h-4 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="px-2.5 py-2.5 text-center font-bold text-xs whitespace-nowrap min-w-[70px] bg-slate-200/60">
                    মোট
                  </th>
                  <th className="px-2 py-2.5 w-10" aria-label="মুছুন" />
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {rows.map((row, rowIdx) => {
                  const total = computeRowTotal(row, subjects);
                  const allDone = areAllSubjectsFilled(row, subjects);

                  return (
                    <tr
                      key={row.id}
                      className={allDone ? 'bg-emerald-50/35' : 'bg-white'}
                    >
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={row.name}
                          onFocus={() => setActiveCell({ rowIdx, col: 'name' })}
                          onChange={(e) =>
                            handleUpdateCell(rowIdx, 'name', e.target.value)
                          }
                          placeholder="নাম"
                          aria-label={`সারি ${toBengaliDigits(rowIdx + 1)} নাম`}
                          className={`w-full min-w-[110px] min-h-[40px] px-2.5 rounded-lg border focus:outline-none ${
                            activeCell.rowIdx === rowIdx &&
                            activeCell.col === 'name'
                              ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900/20'
                              : 'border-slate-200 bg-slate-50/60'
                          }`}
                        />
                      </td>

                      {subjects.map((sub) => {
                        const isCellActive =
                          activeCell.rowIdx === rowIdx &&
                          activeCell.col === sub;
                        const val = row.marks[sub] ?? '';
                        return (
                          <td key={sub} className="px-1.5 py-1.5 text-center">
                            <input
                              type="tel"
                              inputMode="numeric"
                              maxLength={2}
                              value={val}
                              onFocus={() =>
                                setActiveCell({ rowIdx, col: sub })
                              }
                              onChange={(e) =>
                                handleUpdateCell(rowIdx, sub, e.target.value)
                              }
                              placeholder="--"
                              aria-label={`${row.name || `সারি ${toBengaliDigits(rowIdx + 1)}`} ${sub}`}
                              className={`w-16 min-h-[40px] px-2 rounded-lg text-center font-bold tabular-nums border focus:outline-none ${
                                isCellActive
                                  ? 'border-slate-900 bg-amber-50/70 ring-2 ring-slate-900/25'
                                  : val.length === 2
                                    ? 'border-emerald-200 bg-emerald-50/50 text-slate-900'
                                    : 'border-slate-200 bg-slate-50/60'
                              }`}
                            />
                          </td>
                        );
                      })}

                      <td className="px-2.5 py-1.5 text-center font-bold text-slate-900 tabular-nums bg-slate-50/80">
                        {toBengaliDigits(total)}
                      </td>

                      <td className="px-1 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(rowIdx)}
                          aria-label="সারি মুছুন"
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Subject & Add Row Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-24">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddRow}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>নতুন শিক্ষার্থী</span>
            </button>

            {showAddSubject ? (
              <form
                onSubmit={handleAddSubject}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={newSubjectInput}
                  onChange={(e) => setNewSubjectInput(e.target.value)}
                  placeholder="বিষয়ের নাম"
                  autoFocus
                  className="min-h-[42px] w-32 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:border-slate-900"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  যোগ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddSubject(false);
                    setNewSubjectInput('');
                  }}
                  aria-label="বাতিল"
                  className="w-10 h-10 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowAddSubject(true)}
                className="min-h-[42px] px-3.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>বিষয় যোগ</span>
              </button>
            )}
          </div>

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
