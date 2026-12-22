import type { ClassOption, UserProfileSlotId } from './directory';

export type QuizOptionIndex = 0 | 1 | 2 | 3;

export type QuizQuestionType = 'mcq' | 'text';

export const QUIZ_OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ'] as const;

export interface QuizOptionItem {
  text: string;
  readAloud: boolean;
  pronunciation: string;
  imageDataUrl: string;
  audioDataUrl: string;
}

export interface QuizQuestionInput {
  questionType: QuizQuestionType;
  expectedAnswer: string;
  answerTiles: string[];
  question: string;
  questionReadAloud: boolean;
  questionPronunciation: string;
  questionImage: string;
  questionAudio: string;
  options: [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem];
  correctIndex: QuizOptionIndex;
}

export interface QuizQuestionItem extends QuizQuestionInput {
  id: string;
  createdAt: number;
}

export const BENGALI_KAR_SIGNS = [
  'া',
  'ি',
  'ী',
  'ু',
  'ূ',
  'ৃ',
  'ে',
  'ৈ',
  'ো',
  'ৌ',
  'ং',
  'ঃ',
  'ঁ',
  '্',
] as const;

export function normalizeQuizTextAnswer(value: string): string {
  return value
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .toLowerCase();
}

export function splitQuizGraphemes(text: string): string[] {
  const normalized = text.normalize('NFC');
  if (!normalized) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('bn', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(normalized), (part) => part.segment);
  }
  return Array.from(normalized);
}

export function sanitizeAnswerTilesList(tiles: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tiles) {
    const clean = raw.normalize('NFC').trim().slice(0, 16);
    if (!clean) continue;
    const dedupeKey = clean.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push(clean);
    if (result.length >= 40) break;
  }
  return result;
}

export function parseAnswerTilesInput(raw: string): string[] {
  const normalized = raw.normalize('NFC').trim();
  if (!normalized) return [];
  const rawParts = /[\s,।]+/.test(normalized)
    ? normalized.split(/[\s,।]+/)
    : Array.from(normalized);
  return sanitizeAnswerTilesList(rawParts);
}

export function extractAnswerTilesFromAnswer(expectedAnswer: string): string[] {
  const words = expectedAnswer
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const chars: string[] = [];
  for (const w of words) {
    chars.push(...Array.from(w));
  }
  return sanitizeAnswerTilesList(chars);
}

export function tokenizeQuizWordWithTiles(
  word: string,
  availableTiles: string[]
): string[] {
  const cleanWord = word.normalize('NFC');
  if (!cleanWord) return [];

  const multiCharTiles = sanitizeAnswerTilesList(availableTiles)
    .filter((t) => Array.from(t).length > 1)
    .sort((a, b) => Array.from(b).length - Array.from(a).length);

  const chars = Array.from(cleanWord);
  const tokens: string[] = [];
  let i = 0;

  while (i < chars.length) {
    let matchedTile: string | null = null;
    const remaining = chars.slice(i).join('');
    const remainingLower = remaining.toLowerCase();

    for (const tile of multiCharTiles) {
      if (remainingLower.startsWith(tile.toLowerCase())) {
        matchedTile = tile;
        break;
      }
    }

    if (matchedTile) {
      const len = Array.from(matchedTile).length;
      tokens.push(chars.slice(i, i + len).join(''));
      i += len;
    } else {
      tokens.push(chars[i]);
      i += 1;
    }
  }

  return tokens;
}

export function getQuizAnswerWordSlots(
  expectedAnswer: string,
  availableTiles: string[] = []
): string[][] {
  const words = expectedAnswer
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.map((word) => tokenizeQuizWordWithTiles(word, availableTiles));
}

export interface QuizLeaderboardEntry {
  id: string;
  dateKey: string;
  userId: UserProfileSlotId;
  userName: string;
  userRoll: string;
  className: ClassOption | '';
  score: number;
  totalTimeMs: number;
  correctCount: number;
  wrongCount: number;
  createdAt: number;
  updatedAt: number;
}

export function getDhakaDateKey(date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback to local YYYY-MM-DD
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDhakaDateBn(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return getDhakaDateKey(date);
  }
}

export function createEmptyQuizOption(): QuizOptionItem {
  return {
    text: '',
    readAloud: false,
    pronunciation: '',
    imageDataUrl: '',
    audioDataUrl: '',
  };
}

export function hasQuestionPronunciation(item: {
  question: string;
  questionReadAloud: boolean;
  questionPronunciation: string;
  questionAudio: string;
}): boolean {
  if (item.questionAudio.length >= 20) return true;
  if (!item.questionReadAloud) return false;
  return Boolean(item.questionPronunciation.trim() || item.question.trim());
}

export function hasOptionPronunciation(opt: QuizOptionItem): boolean {
  if (opt.audioDataUrl.length >= 20) return true;
  if (!opt.readAloud) return false;
  return Boolean(opt.pronunciation.trim() || opt.text.trim());
}

