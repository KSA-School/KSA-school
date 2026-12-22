# কুইজ গেইম ইউজার মডিউল (`QuizPlayView`) — Portable Code & AI Agent Integration Guide

> **AI Agent Instruction:**  
> This document is a complete, self-contained specification and copy-pasteable codebase for the **User / Player "কুইজ গেইম" (Quiz Play) button and `QuizPlayView` module**. Everything required to add this feature to another **React 19 + TypeScript + Vite + Tailwind CSS v4 + Firebase Firestore** application is included below with zero omitted logic. Follow the step-by-step wiring checklist and create each file verbatim.

---

## 1. What This Module Provides

1. **User Launcher Button (`কুইজ গেইম`)**: Drop-in button card for the Home / Student / User panel.
2. **Daily Leaderboard Lobby & Once-Per-Day Lock (`QuizPlayView`)**:
   - Displays today's (`Asia/Dhaka` date key) ranked leaderboard with Top 3 Podium Showcase (`১ম`, `২য়`, `৩য়`) + ranked list (`4th+`).
   - Bottom start bar shows active player info, total question count, and **`শুরু করুন`** button.
   - Enforces **once-per-day play** per `userId` for the current `todayDateKey` (unless an Admin resets that user or resets all players for today).
3. **Quiz Play Experience**:
   - **Auto Question Read-Aloud** + manual **`প্রশ্ন শুনুন`** button (supports recorded audio or Bengali Web Speech TTS `bn-BD`) and centered question image.
   - **MCQ Mode (`questionType === 'mcq'`)**:
     - Adaptive grid: **2×2 (`grid-cols-2`)** by default; switches to **4×1 (`grid-cols-1`)** automatically if any option text exceeds 24 characters or contains multiple lines.
     - Responsive image sizing (`max-h-[260px] sm:max-h-[300px] object-contain`), per-option `শুনুন` button, `+10` points on correct, `-5` points per wrong attempt, and after **3 wrong attempts (`MAX_WRONG_ATTEMPTS = 3`)** highlights the correct option in green and auto-advances after `2.4s`.
   - **Letter & Kar-Sign Tile Mode (`questionType === 'text'`)**:
     - Word-separated dash slots sized to the expected answer (`getQuizAnswerWordSlots`).
     - Admin-configured on-screen clickable Bengali letters & kar-signs (`বর্ণ ও কারচিহ্ন`), deterministically shuffled per question.
     - Tapping any letter/kar-sign immediately speaks it aloud (`speakQuizTile`, e.g., `া -> আ কার`) and inserts it into the active dash slot while showing a **live combined word preview** (`liveCombinedPreview`).
     - Submitting marks each individual slot **green** (correct) or **red** (wrong), deducting `-5` if any slot is wrong. Solving all slots plays a chime and speaks the full expected word; after **3 wrong attempts**, fills all slots with the correct answer in green, speaks it, and auto-advances after `2.4s`.
   - **Count-up Per-Question Timer** (`formatDurationBn`) & **Completion Summary** that persists the score to Firestore `quizLeaderboard` (`${dateKey}__${userId}`).

---

## 2. Prerequisites & NPM Dependencies

Install these runtime packages in the target React + Vite + Tailwind v4 project:

```bash
npm install firebase lucide-react
```

Ensure Tailwind CSS v4 is active in `src/index.css`:

```css
@import "tailwindcss";
```

---

## 3. Step-by-Step AI Agent Integration Checklist

1. **Verify `src/firebase.ts`**: Ensure `db`, `handleFirestoreError`, and `OperationType` are exported (reference implementation in **Section 4.1**).
2. **Create/Update Types**:
   - `src/types/directory.ts` (shared `CLASS_OPTIONS`, `USER_PROFILE_SLOTS`, `UserProfile`, `createDefaultUserProfiles`, `getUserProfileDisplayName` — **Section 4.2**).
   - `src/types/quiz.ts` (**Section 4.3**).
3. **Create Utilities**:
   - `src/utils/bengali.ts` (`toBengaliDigits` — **Section 4.4**).
   - `src/utils/quizAudio.ts` (audio playback, Bengali kar-sign speech `speakQuizTile`, Web Speech `bn-BD`, Web Audio API chime/buzzer — **Section 4.5**).
4. **Add Firestore Service Functions**:
   - Create `src/services/quizUserFirestoreService.ts` (or merge into your existing `firestoreService.ts` — **Section 4.6**).
5. **Deploy Firestore Security Rules**:
   - Merge the `quizQuestions`, `quizLeaderboard`, and `userProfiles` rules + helpers into `firestore.rules` (**Section 5**).
6. **Create Component**:
   - `src/components/QuizPlayView.tsx` (**Section 4.7**).
7. **Wire Launcher Button & State in Host App**:
   - Add the User `"কুইজ গেইম"` button and render `<QuizPlayView />` with real-time `quizQuestions` & `quizLeaderboard` subscriptions (**Section 6**).

> **Note on Player Identity (`activeUser`):** `QuizPlayView` accepts an optional `activeUser?: UserProfile` (`user-1..user-5` slot by default) and `profiles?: UserProfile[]`. If the target app already has its own user auth/profile system, either map the signed-in user to a `UserProfile` object or relax `isValidProfileSlotId` in `firestore.rules` and `USER_PROFILE_SLOTS` validation in `submitQuizLeaderboardScore` / `subscribeTodayQuizLeaderboard` to accept your app's `userId` format.

---

## 4. Complete Source Code

### 4.1 `src/firebase.ts` (Expected Contract)

```ts
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: false,
      isAnonymous: false,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
```

---

### 4.2 `src/types/directory.ts` (Player Slot & Class Types)

```ts
export const CLASS_OPTIONS = [
  'শিক্ষক',
  'প্লে',
  'নার্সারী',
  'প্রথম',
  'দ্বিতীয়',
  'তৃতীয়',
  'চতুর্থ',
  'পঞ্চম',
] as const;

export type ClassOption = (typeof CLASS_OPTIONS)[number];

export const USER_PROFILE_SLOTS = [
  { id: 'user-1', slotNumber: 1, defaultLabel: 'ব্যবহারকারী ১', shortLabel: '১' },
  { id: 'user-2', slotNumber: 2, defaultLabel: 'ব্যবহারকারী ২', shortLabel: '২' },
  { id: 'user-3', slotNumber: 3, defaultLabel: 'ব্যবহারকারী ৩', shortLabel: '৩' },
  { id: 'user-4', slotNumber: 4, defaultLabel: 'ব্যবহারকারী ৪', shortLabel: '৪' },
  { id: 'user-5', slotNumber: 5, defaultLabel: 'ব্যবহারকারী ৫', shortLabel: '৫' },
] as const;

export type UserProfileSlotId = (typeof USER_PROFILE_SLOTS)[number]['id'];

export interface UserProfile {
  id: UserProfileSlotId;
  slotNumber: 1 | 2 | 3 | 4 | 5;
  name: string;
  roll: string;
  className: ClassOption | '';
  memberId: string;
  mobile: string;
  fatherName: string;
  motherName: string;
  photoDataUrl: string;
  createdAt: number;
  updatedAt: number;
}

export function createDefaultUserProfiles(): UserProfile[] {
  return USER_PROFILE_SLOTS.map((slot) => ({
    id: slot.id,
    slotNumber: slot.slotNumber,
    name: '',
    roll: '',
    className: '',
    memberId: '',
    mobile: '',
    fatherName: '',
    motherName: '',
    photoDataUrl: '',
    createdAt: 0,
    updatedAt: 0,
  }));
}

export function getUserProfileDisplayName(profile: UserProfile): string {
  const clean = profile.name.trim();
  if (clean) return clean;
  const slot = USER_PROFILE_SLOTS.find((s) => s.id === profile.id);
  return slot ? slot.defaultLabel : 'ব্যবহারকারী';
}
```

---

### 4.3 `src/types/quiz.ts`

```ts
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
```

---

### 4.4 `src/utils/bengali.ts` (Required Digit Helper)

```ts
const EN_TO_BN: Record<string, string> = {
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => EN_TO_BN[digit] ?? digit);
}
```

---

### 4.5 `src/utils/quizAudio.ts`

```ts
let activeAudioEl: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let delayedSpeechTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function stopQuizAudio(): void {
  if (delayedSpeechTimer !== null) {
    window.clearTimeout(delayedSpeechTimer);
    delayedSpeechTimer = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeAudioEl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors
    }
  }
}

export function speakQuizText(text: string): void {
  const clean = text.trim();
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const hasBengali = /[\u0980-\u09FF]/.test(clean);
    const voices = window.speechSynthesis.getVoices();

    if (hasBengali) {
      utterance.lang = 'bn-BD';
      const bnVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('bn-bd')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
      if (bnVoice) {
        utterance.voice = bnVoice;
      }
    } else {
      utterance.lang = 'en-US';
    }

    utterance.rate = 0.94;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore blocked or unsupported speech synthesis
  }
}

const BENGALI_KAR_SPOKEN_MAP: Record<string, string> = {
  'া': 'আ কার',
  'ি': 'হ্রস্ব ই কার',
  'ী': 'দীর্ঘ ঈ কার',
  'ু': 'হ্রস্ব উ কার',
  'ূ': 'দীর্ঘ ঊ কার',
  'ৃ': 'ঋ কার',
  'ে': 'এ কার',
  'ৈ': 'ঐ কার',
  'ো': 'ও কার',
  'ৌ': 'ঔ কার',
  'ং': 'অনুস্বার',
  'ঃ': 'বিসর্গ',
  'ঁ': 'চন্দ্রবিন্দু',
  '্': 'হসন্ত',
  'ৎ': 'খণ্ড ত',
};

export function getBengaliTilePronunciation(tile: string): string {
  const normalized = tile.normalize('NFC').trim();
  if (!normalized) return '';
  return BENGALI_KAR_SPOKEN_MAP[normalized] ?? normalized;
}

export function speakQuizTile(tile: string): void {
  const spoken = getBengaliTilePronunciation(tile);
  if (!spoken) return;
  stopQuizAudio();
  speakQuizText(spoken);
}

export function playQuizPronunciation(params: {
  audioDataUrl?: string;
  readAloud?: boolean;
  pronunciationText?: string;
  fallbackText?: string;
  delayMs?: number;
}): void {
  const {
    audioDataUrl = '',
    readAloud = false,
    pronunciationText = '',
    fallbackText = '',
    delayMs = 0,
  } = params;

  const hasAudio = audioDataUrl.length >= 20;
  const speakTarget = (pronunciationText.trim() || fallbackText.trim()).trim();
  if (!hasAudio && (!readAloud || !speakTarget)) {
    return;
  }

  stopQuizAudio();

  const trigger = () => {
    if (hasAudio) {
      try {
        const audio = new Audio(audioDataUrl);
        activeAudioEl = audio;
        audio.onended = () => {
          if (activeAudioEl === audio) {
            activeAudioEl = null;
          }
        };
        void audio.play().catch(() => {
          if (readAloud && speakTarget) {
            speakQuizText(speakTarget);
          }
        });
        return;
      } catch {
        // Fallback to TTS below
      }
    }

    if (readAloud && speakTarget) {
      speakQuizText(speakTarget);
    }
  };

  if (delayMs > 0) {
    delayedSpeechTimer = window.setTimeout(() => {
      delayedSpeechTimer = null;
      trigger();
    }, delayMs);
  } else {
    trigger();
  }
}

export function playWrongAnswerSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [
      { start: 0, dur: 0.14, freqStart: 230, freqEnd: 185 },
      { start: 0.15, dur: 0.2, freqStart: 175, freqEnd: 130 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note.freqStart, now + note.start);
      osc.frequency.exponentialRampToValueAtTime(
        note.freqEnd,
        now + note.start + note.dur
      );

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.linearRampToValueAtTime(0.16, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.01);
    }
  } catch {
    // Ignore audio context errors
  }
}

export function playCorrectAnswerSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [
      { start: 0, dur: 0.11, freq: 523.25 },
      { start: 0.09, dur: 0.12, freq: 659.25 },
      { start: 0.19, dur: 0.22, freq: 783.99 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.linearRampToValueAtTime(0.18, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.01);
    }
  } catch {
    // Ignore audio context errors
  }
}
```

---

### 4.6 `src/services/quizUserFirestoreService.ts` (Subscriptions, Score Submit & Profiles)

```ts
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CLASS_OPTIONS,
  USER_PROFILE_SLOTS,
  createDefaultUserProfiles,
  type ClassOption,
  type UserProfile,
  type UserProfileSlotId,
} from '../types/directory';
import {
  extractAnswerTilesFromAnswer,
  sanitizeAnswerTilesList,
  type QuizLeaderboardEntry,
  type QuizOptionIndex,
  type QuizOptionItem,
  type QuizQuestionItem,
} from '../types/quiz';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function isValidClassName(value: unknown): value is ClassOption {
  return (
    typeof value === 'string' &&
    (CLASS_OPTIONS as readonly string[]).includes(value)
  );
}

function readQuizOptionField(
  data: Record<string, unknown>,
  prefix: 'optionA' | 'optionB' | 'optionC' | 'optionD'
): QuizOptionItem {
  const textRaw = data[prefix];
  const readAloudRaw = data[`${prefix}ReadAloud`];
  const pronRaw = data[`${prefix}Pronunciation`];
  const imageRaw = data[`${prefix}Image`];
  const audioRaw = data[`${prefix}Audio`];

  return {
    text: typeof textRaw === 'string' ? textRaw.trim() : '',
    readAloud: typeof readAloudRaw === 'boolean' ? readAloudRaw : false,
    pronunciation: typeof pronRaw === 'string' ? pronRaw.trim() : '',
    imageDataUrl: typeof imageRaw === 'string' ? imageRaw : '',
    audioDataUrl: typeof audioRaw === 'string' ? audioRaw : '',
  };
}

export function subscribeQuizQuestions(
  onData: (questions: QuizQuestionItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'quizQuestions';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'asc'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: QuizQuestionItem[] = [];
      for (const d of snapshot.docs) {
        const data = d.data() as Record<string, unknown>;
        const questionType = data.questionType === 'text' ? 'text' : 'mcq';
        const expectedAnswer =
          typeof data.expectedAnswer === 'string'
            ? data.expectedAnswer.trim()
            : '';
        const rawAnswerTiles = Array.isArray(data.answerTiles)
          ? data.answerTiles.filter((t): t is string => typeof t === 'string')
          : [];
        const answerTiles =
          questionType === 'text'
            ? rawAnswerTiles.length > 0
              ? sanitizeAnswerTilesList(rawAnswerTiles)
              : extractAnswerTilesFromAnswer(expectedAnswer)
            : [];
        const question =
          typeof data.question === 'string' ? data.question.trim() : '';
        const questionReadAloud =
          typeof data.questionReadAloud === 'boolean'
            ? data.questionReadAloud
            : false;
        const questionPronunciation =
          typeof data.questionPronunciation === 'string'
            ? data.questionPronunciation.trim()
            : '';
        const questionImage =
          typeof data.questionImage === 'string' ? data.questionImage : '';
        const questionAudio =
          typeof data.questionAudio === 'string' ? data.questionAudio : '';

        const optA = readQuizOptionField(data, 'optionA');
        const optB = readQuizOptionField(data, 'optionB');
        const optC = readQuizOptionField(data, 'optionC');
        const optD = readQuizOptionField(data, 'optionD');

        const rawCorrect = data.correctIndex;
        const correctIndex: QuizOptionIndex =
          rawCorrect === 0 ||
          rawCorrect === 1 ||
          rawCorrect === 2 ||
          rawCorrect === 3
            ? rawCorrect
            : 0;

        if (!question && questionImage.length < 20) {
          continue;
        }
        const opts: [
          QuizOptionItem,
          QuizOptionItem,
          QuizOptionItem,
          QuizOptionItem,
        ] = [optA, optB, optC, optD];

        if (questionType === 'text') {
          if (!expectedAnswer) continue;
        } else {
          if (opts.some((o) => !o.text && o.imageDataUrl.length < 20)) {
            continue;
          }
        }

        items.push({
          id: d.id,
          questionType,
          expectedAnswer,
          answerTiles,
          question,
          questionReadAloud,
          questionPronunciation,
          questionImage,
          questionAudio,
          options: opts,
          correctIndex,
          createdAt: toMillis(data.createdAt),
        });
      }
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserProfiles(
  onData: (profiles: UserProfile[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'userProfiles';
  const q = query(collection(db, path), limit(10));

  return onSnapshot(
    q,
    (snapshot) => {
      const defaults = createDefaultUserProfiles();
      const byId = new Map<UserProfileSlotId, UserProfile>();
      for (const item of defaults) {
        byId.set(item.id, item);
      }

      for (const d of snapshot.docs) {
        const slot = USER_PROFILE_SLOTS.find((s) => s.id === d.id);
        if (!slot) continue;
        const data = d.data();
        const rawClass = data.className;
        const className: ClassOption | '' =
          rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

        byId.set(slot.id, {
          id: slot.id,
          slotNumber: slot.slotNumber,
          name: typeof data.name === 'string' ? data.name : '',
          roll: typeof data.roll === 'string' ? data.roll : '',
          className,
          memberId: typeof data.memberId === 'string' ? data.memberId : '',
          mobile: typeof data.mobile === 'string' ? data.mobile : '',
          fatherName:
            typeof data.fatherName === 'string' ? data.fatherName : '',
          motherName:
            typeof data.motherName === 'string' ? data.motherName : '',
          photoDataUrl:
            typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        });
      }

      onData(USER_PROFILE_SLOTS.map((s) => byId.get(s.id)!));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeTodayQuizLeaderboard(
  dateKey: string,
  onData: (entries: QuizLeaderboardEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'quizLeaderboard';
  const q = query(
    collection(db, path),
    where('dateKey', '==', dateKey),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: QuizLeaderboardEntry[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (data.dateKey !== dateKey) continue;
        const slot = USER_PROFILE_SLOTS.find((s) => s.id === data.userId);
        if (!slot) continue;

        const rawClass = data.className;
        const className: ClassOption | '' =
          rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

        items.push({
          id: d.id,
          dateKey,
          userId: slot.id,
          userName:
            typeof data.userName === 'string' && data.userName.trim()
              ? data.userName.trim()
              : slot.defaultLabel,
          userRoll: typeof data.userRoll === 'string' ? data.userRoll : '',
          className,
          score: typeof data.score === 'number' ? data.score : 0,
          totalTimeMs:
            typeof data.totalTimeMs === 'number' ? data.totalTimeMs : 0,
          correctCount:
            typeof data.correctCount === 'number' ? data.correctCount : 0,
          wrongCount:
            typeof data.wrongCount === 'number' ? data.wrongCount : 0,
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        });
      }

      items.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.totalTimeMs !== b.totalTimeMs) {
          return a.totalTimeMs - b.totalTimeMs;
        }
        return a.updatedAt - b.updatedAt;
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function submitQuizLeaderboardScore(params: {
  dateKey: string;
  userId: UserProfileSlotId;
  userName: string;
  userRoll: string;
  className: ClassOption | '';
  score: number;
  totalTimeMs: number;
  correctCount: number;
  wrongCount: number;
}): Promise<void> {
  const slot = USER_PROFILE_SLOTS.find((s) => s.id === params.userId);
  if (!slot || !/^\d{4}-\d{2}-\d{2}$/.test(params.dateKey)) {
    return;
  }

  const entryId = `${params.dateKey}__${slot.id}`;
  const path = `quizLeaderboard/${entryId}`;
  const cleanClassName: ClassOption | '' =
    params.className === '' || isValidClassName(params.className)
      ? params.className
      : '';
  const cleanName = (params.userName.trim() || slot.defaultLabel).slice(0, 100);
  const cleanRoll = params.userRoll.trim().slice(0, 30);
  const cleanScore = Math.min(10000, Math.max(-5000, Math.round(params.score)));
  const cleanTimeMs = Math.min(
    36000000,
    Math.max(0, Math.round(params.totalTimeMs))
  );
  const cleanCorrect = Math.min(
    500,
    Math.max(0, Math.round(params.correctCount))
  );
  const cleanWrong = Math.min(500, Math.max(0, Math.round(params.wrongCount)));

  try {
    const ref = doc(db, 'quizLeaderboard', entryId);
    const snap = await getDoc(ref);

    // Enforce once-per-day submission per user slot
    if (snap.exists()) {
      return;
    }

    await setDoc(ref, {
      dateKey: params.dateKey,
      userId: slot.id,
      userName: cleanName,
      userRoll: cleanRoll,
      className: cleanClassName,
      score: cleanScore,
      totalTimeMs: cleanTimeMs,
      correctCount: cleanCorrect,
      wrongCount: cleanWrong,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
```

---

### 4.7 `src/components/QuizPlayView.tsx`

```tsx
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Delete,
  HelpCircle,
  Lock,
  Medal,
  Play,
  RotateCcw,
  Send,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  getUserProfileDisplayName,
  type ClassOption,
  type UserProfile,
  type UserProfileSlotId,
} from '../types/directory';
import {
  QUIZ_OPTION_LABELS,
  extractAnswerTilesFromAnswer,
  formatDhakaDateBn,
  getQuizAnswerWordSlots,
  hasOptionPronunciation,
  hasQuestionPronunciation,
  normalizeQuizTextAnswer,
  type QuizLeaderboardEntry,
  type QuizOptionIndex,
  type QuizQuestionItem,
} from '../types/quiz';
import { toBengaliDigits } from '../utils/bengali';
import {
  playCorrectAnswerSound,
  playQuizPronunciation,
  playWrongAnswerSound,
  speakQuizTile,
  stopQuizAudio,
} from '../utils/quizAudio';

interface QuizPlayViewProps {
  questions: QuizQuestionItem[];
  activeUser?: UserProfile;
  profiles?: UserProfile[];
  leaderboardEntries: QuizLeaderboardEntry[];
  todayDateKey: string;
  onSubmitLeaderboardScore: (params: {
    dateKey: string;
    userId: UserProfileSlotId;
    userName: string;
    userRoll: string;
    className: ClassOption | '';
    score: number;
    totalTimeMs: number;
    correctCount: number;
    wrongCount: number;
  }) => Promise<void>;
}

interface QuestionAnswerRecord {
  questionId: string;
  question: string;
  wrongAttempts: number;
  netPoints: number;
  elapsedMs: number;
  isCorrect: boolean;
}

const MAX_WRONG_ATTEMPTS = 3;

function formatDurationBn(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalTenths = Math.floor(safeMs / 100);
  const totalSeconds = Math.floor(totalTenths / 10);
  const tenths = totalTenths % 10;

  if (totalSeconds < 60) {
    return `${toBengaliDigits(totalSeconds)}.${toBengaliDigits(tenths)} সেকেন্ড`;
  }

  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${toBengaliDigits(mins)} মি ${toBengaliDigits(
    String(secs).padStart(2, '0')
  )}.${toBengaliDigits(tenths)} সে`;
}

const PROFILE_FALLBACK_AVATARS: Record<string, string> = {
  'user-1': 'bg-sky-600 text-white',
  'user-2': 'bg-emerald-600 text-white',
  'user-3': 'bg-violet-600 text-white',
  'user-4': 'bg-amber-600 text-white',
  'user-5': 'bg-rose-600 text-white',
};

function getPodiumTheme(rank: number) {
  if (rank === 1) {
    return {
      orderClass: 'order-2',
      cardClass:
        'bg-gradient-to-b from-amber-50/95 via-white to-white border-2 border-amber-300 shadow-[0_16px_34px_-10px_rgba(217,119,6,0.32),0_4px_12px_-2px_rgba(15,23,42,0.06)] px-2 sm:px-5 pt-4 sm:pt-6 pb-3.5 sm:pb-5 min-h-[222px] sm:min-h-[272px]',
      ringClass:
        'ring-[3px] ring-amber-400 ring-offset-2 ring-offset-amber-50 bg-amber-100 text-amber-900',
      rankBadgeClass: 'bg-amber-500 text-white ring-2 ring-white',
      rankColor: 'text-amber-700',
      rankLabel: '১ম স্থান',
      rankNumeral: '১',
      avatarSize: 'w-14 h-14 sm:w-20 sm:h-20',
    };
  }
  if (rank === 2) {
    return {
      orderClass: 'order-1',
      cardClass:
        'bg-white border border-slate-200/95 shadow-[0_12px_26px_-8px_rgba(15,23,42,0.14),0_4px_10px_-2px_rgba(15,23,42,0.05)] px-2 sm:px-4 pt-3.5 sm:pt-5 pb-3 sm:pb-4 min-h-[194px] sm:min-h-[240px]',
      ringClass:
        'ring-2 ring-slate-300 ring-offset-2 ring-offset-white bg-slate-200 text-slate-800',
      rankBadgeClass: 'bg-slate-600 text-white ring-2 ring-white',
      rankColor: 'text-slate-600',
      rankLabel: '২য় স্থান',
      rankNumeral: '২',
      avatarSize: 'w-12 h-12 sm:w-16 sm:h-16',
    };
  }
  return {
    orderClass: 'order-3',
    cardClass:
      'bg-white border border-orange-200/90 shadow-[0_12px_26px_-8px_rgba(194,65,12,0.14),0_4px_10px_-2px_rgba(15,23,42,0.05)] px-2 sm:px-4 pt-3.5 sm:pt-5 pb-3 sm:pb-4 min-h-[180px] sm:min-h-[224px]',
    ringClass:
      'ring-2 ring-orange-300 ring-offset-2 ring-offset-white bg-orange-100 text-orange-900',
    rankBadgeClass: 'bg-orange-500 text-white ring-2 ring-white',
    rankColor: 'text-orange-700',
    rankLabel: '৩য় স্থান',
    rankNumeral: '৩',
    avatarSize: 'w-12 h-12 sm:w-16 sm:h-16',
  };
}

function hashTileKey(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function shuffleTilesDeterministic(tiles: string[], seedKey: string): string[] {
  return tiles
    .map((tile, idx) => ({
      tile,
      sortKey: hashTileKey(`${seedKey}::${idx}::${tile}`),
    }))
    .sort((a, b) => a.sortKey - b.sortKey)
    .map((entry) => entry.tile);
}

export default function QuizPlayView({
  questions,
  activeUser,
  profiles = [],
  leaderboardEntries,
  todayDateKey,
  onSubmitLeaderboardScore,
}: QuizPlayViewProps) {
  const activePlayerName = activeUser
    ? getUserProfileDisplayName(activeUser)
    : 'ব্যবহারকারী';

  const [hasStarted, setHasStarted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [isSolved, setIsSolved] = useState(false);
  const [isRevealedAfterMaxErrors, setIsRevealedAfterMaxErrors] =
    useState(false);
  const [pendingAutoAdvance, setPendingAutoAdvance] = useState(false);
  const [triedWrongIndices, setTriedWrongIndices] = useState<QuizOptionIndex[]>(
    []
  );
  const [slotValues, setSlotValues] = useState<string[]>([]);
  const [slotStatuses, setSlotStatuses] = useState<
    ('idle' | 'correct' | 'wrong')[]
  >([]);
  const [activeSlotIndex, setActiveSlotIndex] = useState(0);
  const [wrongAttemptsOnCurrent, setWrongAttemptsOnCurrent] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'correct' | 'wrong' | 'hint';
    message: string;
  } | null>(null);
  const [answeredElapsedMs, setAnsweredElapsedMs] = useState(0);
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const [history, setHistory] = useState<QuestionAnswerRecord[]>([]);
  const [isFinished, setIsFinished] = useState(false);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>(
    {}
  );

  const questionStartRef = useRef<number>(Date.now());
  const lastClickAtRef = useRef<number>(0);
  const handleNextRef = useRef<() => void>(() => {});

  const totalQuestions = questions.length;
  const safeIndex =
    totalQuestions > 0 ? Math.min(currentIndex, totalQuestions - 1) : 0;
  const currentQuestion = questions[safeIndex] ?? null;

  const isTypedQuestion = Boolean(
    currentQuestion && currentQuestion.questionType === 'text'
  );

  const expectedWordSlots = useMemo(() => {
    if (!currentQuestion || currentQuestion.questionType !== 'text') return [];
    return getQuizAnswerWordSlots(
      currentQuestion.expectedAnswer,
      currentQuestion.answerTiles
    );
  }, [currentQuestion]);

  const expectedFlatChars = useMemo(
    () => expectedWordSlots.flat(),
    [expectedWordSlots]
  );

  const wordStartOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 0;
    for (const word of expectedWordSlots) {
      offsets.push(running);
      running += word.length;
    }
    return offsets;
  }, [expectedWordSlots]);

  const displayTiles = useMemo(() => {
    if (!currentQuestion || currentQuestion.questionType !== 'text') return [];
    const rawTiles =
      currentQuestion.answerTiles.length > 0
        ? currentQuestion.answerTiles
        : extractAnswerTilesFromAnswer(currentQuestion.expectedAnswer);
    return shuffleTilesDeterministic(rawTiles, currentQuestion.id);
  }, [currentQuestion]);

  const todayEntry = activeUser
    ? leaderboardEntries.find((entry) => entry.userId === activeUser.id)
    : undefined;
  const hasPlayedToday = Boolean(todayEntry);

  // Sync dash slots whenever question changes or quiz restarts
  useEffect(() => {
    setSlotValues(Array(expectedFlatChars.length).fill(''));
    setSlotStatuses(Array(expectedFlatChars.length).fill('idle'));
    setActiveSlotIndex(0);
  }, [currentQuestion?.id, expectedFlatChars.length, hasStarted]);

  const isQuestionConcluded = isSolved || isRevealedAfterMaxErrors;

  // Start a fresh count-up timer once quiz has started and current question is active
  useEffect(() => {
    if (!hasStarted || !currentQuestion || isFinished || isQuestionConcluded) {
      return;
    }

    const startedAt = Date.now();
    questionStartRef.current = startedAt;
    setLiveElapsedMs(0);

    const timer = window.setInterval(() => {
      setLiveElapsedMs(Date.now() - startedAt);
    }, 100);

    return () => window.clearInterval(timer);
  }, [hasStarted, currentQuestion?.id, isFinished, isQuestionConcluded]);

  // Auto-advance to the next question after revealing the correct answer on 3rd wrong attempt
  useEffect(() => {
    if (!pendingAutoAdvance || !hasStarted || isFinished) {
      return;
    }

    const timer = window.setTimeout(() => {
      setPendingAutoAdvance(false);
      handleNextRef.current();
    }, 2400);

    return () => window.clearTimeout(timer);
  }, [pendingAutoAdvance, hasStarted, isFinished]);

  // Read the question aloud automatically whenever a new question starts
  useEffect(() => {
    if (!hasStarted || !currentQuestion || isFinished) return;

    if (hasQuestionPronunciation(currentQuestion)) {
      playQuizPronunciation({
        audioDataUrl: currentQuestion.questionAudio,
        readAloud: currentQuestion.questionReadAloud,
        pronunciationText: currentQuestion.questionPronunciation,
        fallbackText: currentQuestion.question,
      });
    }

    return () => {
      stopQuizAudio();
    };
  }, [hasStarted, currentQuestion?.id, isFinished]);

  useEffect(() => {
    return () => {
      stopQuizAudio();
    };
  }, []);

  const handleStartQuiz = () => {
    if (totalQuestions === 0 || hasPlayedToday) return;
    stopQuizAudio();
    setHasStarted(true);
    setCurrentIndex(0);
    setScore(0);
    setIsSolved(false);
    setIsRevealedAfterMaxErrors(false);
    setPendingAutoAdvance(false);
    setTriedWrongIndices([]);
    setSlotValues(Array(expectedFlatChars.length).fill(''));
    setSlotStatuses(Array(expectedFlatChars.length).fill('idle'));
    setActiveSlotIndex(0);
    setWrongAttemptsOnCurrent(0);
    setLastFeedback(null);
    setAnsweredElapsedMs(0);
    setLiveElapsedMs(0);
    setHistory([]);
    setIsFinished(false);
  };

  const handleSelectOption = (optionIndex: QuizOptionIndex) => {
    if (!hasStarted || !currentQuestion || isQuestionConcluded || isFinished) {
      return;
    }
    if (currentQuestion.questionType === 'text') return;

    const now = Date.now();
    if (now - lastClickAtRef.current < 240) return;
    lastClickAtRef.current = now;

    const chosenOption = currentQuestion.options[optionIndex];
    const hasOptSpeech = hasOptionPronunciation(chosenOption);

    if (optionIndex === currentQuestion.correctIndex) {
      const elapsedMs = Math.max(100, Date.now() - questionStartRef.current);
      const netPoints = 10 - wrongAttemptsOnCurrent * 5;

      playCorrectAnswerSound();
      if (hasOptSpeech) {
        playQuizPronunciation({
          audioDataUrl: chosenOption.audioDataUrl,
          readAloud: chosenOption.readAloud,
          pronunciationText: chosenOption.pronunciation,
          fallbackText: chosenOption.text,
          delayMs: 280,
        });
      }

      setIsSolved(true);
      setAnsweredElapsedMs(elapsedMs);
      setLiveElapsedMs(elapsedMs);
      setScore((prev) => prev + 10);
      setLastFeedback({
        type: 'correct',
        message: 'সঠিক উত্তর! +১০ পয়েন্ট',
      });
      setHistory((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          question: currentQuestion.question || 'ছবির প্রশ্ন',
          wrongAttempts: wrongAttemptsOnCurrent,
          netPoints,
          elapsedMs,
          isCorrect: true,
        },
      ]);
      return;
    }

    const nextWrongAttempts = wrongAttemptsOnCurrent + 1;
    playWrongAnswerSound();

    setScore((prev) => prev - 5);
    setWrongAttemptsOnCurrent(nextWrongAttempts);
    setTriedWrongIndices((prev) =>
      prev.includes(optionIndex) ? prev : [...prev, optionIndex]
    );

    if (nextWrongAttempts >= MAX_WRONG_ATTEMPTS) {
      const elapsedMs = Math.max(100, Date.now() - questionStartRef.current);
      const netPoints = -(nextWrongAttempts * 5);
      const correctOption = currentQuestion.options[currentQuestion.correctIndex];

      if (hasOptionPronunciation(correctOption)) {
        playQuizPronunciation({
          audioDataUrl: correctOption.audioDataUrl,
          readAloud: correctOption.readAloud,
          pronunciationText: correctOption.pronunciation,
          fallbackText: correctOption.text,
          delayMs: 360,
        });
      }

      setIsRevealedAfterMaxErrors(true);
      setAnsweredElapsedMs(elapsedMs);
      setLiveElapsedMs(elapsedMs);
      setPendingAutoAdvance(true);
      setHistory((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          question: currentQuestion.question || 'ছবির প্রশ্ন',
          wrongAttempts: nextWrongAttempts,
          netPoints,
          elapsedMs,
          isCorrect: false,
        },
      ]);
      setLastFeedback({
        type: 'wrong',
        message:
          safeIndex + 1 >= totalQuestions
            ? '৩ বার ভুল হয়েছে! সঠিক উত্তর সবুজ রঙে দাগিয়ে দেওয়া হলো। ফলাফল দেখানো হচ্ছে...'
            : '৩ বার ভুল হয়েছে! সঠিক উত্তর সবুজ রঙে দাগিয়ে দেওয়া হলো। পরের প্রশ্নে নেওয়া হচ্ছে...',
      });
      return;
    }

    if (hasOptSpeech) {
      playQuizPronunciation({
        audioDataUrl: chosenOption.audioDataUrl,
        readAloud: chosenOption.readAloud,
        pronunciationText: chosenOption.pronunciation,
        fallbackText: chosenOption.text,
        delayMs: 280,
      });
    }

    setLastFeedback({
      type: 'wrong',
      message: `ভুল উত্তর! -৫ পয়েন্ট কাটা গেছে (${toBengaliDigits(
        nextWrongAttempts
      )}/${toBengaliDigits(MAX_WRONG_ATTEMPTS)})। সঠিক উত্তর দিন।`,
    });
  };

  const handleSelectSlot = (flatIndex: number) => {
    if (!hasStarted || !currentQuestion || isQuestionConcluded || isFinished) {
      return;
    }
    if (flatIndex < 0 || flatIndex >= expectedFlatChars.length) return;
    setActiveSlotIndex(flatIndex);
  };

  const handleTapTile = (tile: string) => {
    if (!hasStarted || !currentQuestion || isQuestionConcluded || isFinished) {
      return;
    }
    if (currentQuestion.questionType !== 'text') return;
    if (expectedFlatChars.length === 0) return;

    // Pronounce the tapped letter or kar-sign right away
    speakQuizTile(tile);

    const targetIdx = Math.min(
      Math.max(0, activeSlotIndex),
      expectedFlatChars.length - 1
    );

    const nextValues = [...slotValues];
    while (nextValues.length < expectedFlatChars.length) nextValues.push('');
    nextValues[targetIdx] = tile;

    const nextStatuses = [...slotStatuses];
    while (nextStatuses.length < expectedFlatChars.length) {
      nextStatuses.push('idle');
    }
    nextStatuses[targetIdx] = 'idle';

    setSlotValues(nextValues);
    setSlotStatuses(nextStatuses);

    if (lastFeedback?.type === 'hint') {
      setLastFeedback(null);
    }

    // Move cursor to the next empty or wrong slot ahead, else wrap around, else advance by 1
    let nextCursor = -1;
    for (let i = targetIdx + 1; i < expectedFlatChars.length; i += 1) {
      if (!nextValues[i] || nextStatuses[i] === 'wrong') {
        nextCursor = i;
        break;
      }
    }
    if (nextCursor === -1) {
      for (let i = 0; i < targetIdx; i += 1) {
        if (!nextValues[i] || nextStatuses[i] === 'wrong') {
          nextCursor = i;
          break;
        }
      }
    }
    if (nextCursor === -1) {
      nextCursor = Math.min(targetIdx + 1, expectedFlatChars.length - 1);
    }
    setActiveSlotIndex(nextCursor);
  };

  const handleSlotBackspace = () => {
    if (!hasStarted || !currentQuestion || isQuestionConcluded || isFinished) {
      return;
    }
    if (expectedFlatChars.length === 0) return;

    const targetIdx = Math.min(
      Math.max(0, activeSlotIndex),
      expectedFlatChars.length - 1
    );

    const nextValues = [...slotValues];
    const nextStatuses = [...slotStatuses];

    if (nextValues[targetIdx]) {
      nextValues[targetIdx] = '';
      nextStatuses[targetIdx] = 'idle';
      setSlotValues(nextValues);
      setSlotStatuses(nextStatuses);
      return;
    }

    if (targetIdx > 0) {
      const prevIdx = targetIdx - 1;
      nextValues[prevIdx] = '';
      nextStatuses[prevIdx] = 'idle';
      setSlotValues(nextValues);
      setSlotStatuses(nextStatuses);
      setActiveSlotIndex(prevIdx);
    }
  };

  const handleClearSlots = () => {
    if (!hasStarted || !currentQuestion || isQuestionConcluded || isFinished) {
      return;
    }
    setSlotValues(Array(expectedFlatChars.length).fill(''));
    setSlotStatuses(Array(expectedFlatChars.length).fill('idle'));
    setActiveSlotIndex(0);
    if (lastFeedback?.type === 'hint') {
      setLastFeedback(null);
    }
  };

  const handleSubmitTileAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasStarted || !currentQuestion || isQuestionConcluded || isFinished) {
      return;
    }
    if (currentQuestion.questionType !== 'text') return;
    if (expectedFlatChars.length === 0) return;

    const hasAnyValue = slotValues.some((val) => val.length > 0);
    if (!hasAnyValue) {
      setLastFeedback({
        type: 'hint',
        message: 'অনুগ্রহ করে নিচের বর্ণ ও কারচিহ্ন থেকে উত্তর সাজান।',
      });
      return;
    }

    const nextStatuses: ('correct' | 'wrong')[] = expectedFlatChars.map(
      (expectedChar, idx) => {
        const entered = slotValues[idx] ?? '';
        if (!entered) return 'wrong';
        return normalizeQuizTextAnswer(entered) ===
          normalizeQuizTextAnswer(expectedChar)
          ? 'correct'
          : 'wrong';
      }
    );

    const allCorrect = nextStatuses.every((status) => status === 'correct');

    if (allCorrect) {
      const elapsedMs = Math.max(100, Date.now() - questionStartRef.current);
      const netPoints = 10 - wrongAttemptsOnCurrent * 5;

      setSlotStatuses(nextStatuses);
      playCorrectAnswerSound();
      // Pronounce the complete correct word/phrase right after the chime
      playQuizPronunciation({
        readAloud: true,
        fallbackText: currentQuestion.expectedAnswer,
        delayMs: 320,
      });

      setIsSolved(true);
      setAnsweredElapsedMs(elapsedMs);
      setLiveElapsedMs(elapsedMs);
      setScore((prev) => prev + 10);
      setLastFeedback({
        type: 'correct',
        message: 'সঠিক উত্তর! +১০ পয়েন্ট',
      });
      setHistory((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          question: currentQuestion.question || 'বর্ণ সাজানো প্রশ্ন',
          wrongAttempts: wrongAttemptsOnCurrent,
          netPoints,
          elapsedMs,
          isCorrect: true,
        },
      ]);
      return;
    }

    const nextWrongAttempts = wrongAttemptsOnCurrent + 1;
    playWrongAnswerSound();
    setScore((prev) => prev - 5);
    setWrongAttemptsOnCurrent(nextWrongAttempts);

    if (nextWrongAttempts >= MAX_WRONG_ATTEMPTS) {
      const elapsedMs = Math.max(100, Date.now() - questionStartRef.current);
      const netPoints = -(nextWrongAttempts * 5);

      // Fill slots with the exact correct answer highlighted in green and speak it
      setSlotValues([...expectedFlatChars]);
      setSlotStatuses(Array(expectedFlatChars.length).fill('correct'));
      playQuizPronunciation({
        readAloud: true,
        fallbackText: currentQuestion.expectedAnswer,
        delayMs: 360,
      });

      setIsRevealedAfterMaxErrors(true);
      setAnsweredElapsedMs(elapsedMs);
      setLiveElapsedMs(elapsedMs);
      setPendingAutoAdvance(true);
      setHistory((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          question: currentQuestion.question || 'বর্ণ সাজানো প্রশ্ন',
          wrongAttempts: nextWrongAttempts,
          netPoints,
          elapsedMs,
          isCorrect: false,
        },
      ]);
      setLastFeedback({
        type: 'wrong',
        message:
          safeIndex + 1 >= totalQuestions
            ? '৩ বার ভুল হয়েছে! সঠিক উত্তর সবুজ রঙে দাগিয়ে দেওয়া হলো। ফলাফল দেখানো হচ্ছে...'
            : '৩ বার ভুল হয়েছে! সঠিক উত্তর সবুজ রঙে দাগিয়ে দেওয়া হলো। পরের প্রশ্নে নেওয়া হচ্ছে...',
      });
      return;
    }

    setSlotStatuses(nextStatuses);

    const firstWrongIdx = nextStatuses.findIndex((status) => status === 'wrong');
    if (firstWrongIdx !== -1) {
      setActiveSlotIndex(firstWrongIdx);
    }

    setLastFeedback({
      type: 'wrong',
      message: `কিছু বর্ণ ভুল হয়েছে! সবুজগুলো সঠিক এবং লালগুলো ভুল (-৫ পয়েন্ট, ${toBengaliDigits(
        nextWrongAttempts
      )}/${toBengaliDigits(MAX_WRONG_ATTEMPTS)})। লাল ঘরগুলো ঠিক করুন।`,
    });
  };

  const handleNext = () => {
    if (!isQuestionConcluded) return;
    setPendingAutoAdvance(false);
    stopQuizAudio();

    if (safeIndex + 1 >= totalQuestions) {
      setIsFinished(true);
      if (activeUser) {
        const totalTimeMs = history.reduce(
          (sum, item) => sum + item.elapsedMs,
          0
        );
        const totalWrongAttempts = history.reduce(
          (sum, item) => sum + item.wrongAttempts,
          0
        );
        const correctQuestionCount = history.filter(
          (item) => item.isCorrect
        ).length;
        void onSubmitLeaderboardScore({
          dateKey: todayDateKey,
          userId: activeUser.id,
          userName: getUserProfileDisplayName(activeUser),
          userRoll: activeUser.roll,
          className: activeUser.className,
          score,
          totalTimeMs,
          correctCount: correctQuestionCount,
          wrongCount: totalWrongAttempts,
        });
      }
      return;
    }

    setCurrentIndex(safeIndex + 1);
    setIsSolved(false);
    setIsRevealedAfterMaxErrors(false);
    setTriedWrongIndices([]);
    setSlotValues([]);
    setSlotStatuses([]);
    setActiveSlotIndex(0);
    setWrongAttemptsOnCurrent(0);
    setLastFeedback(null);
    setAnsweredElapsedMs(0);
    setLiveElapsedMs(0);
  };

  handleNextRef.current = handleNext;

  const handleReturnToLeaderboard = () => {
    setPendingAutoAdvance(false);
    stopQuizAudio();
    setHasStarted(false);
    setIsFinished(false);
    setIsRevealedAfterMaxErrors(false);
  };

  // Lobby View: Floating Leaderboard Header + Floating Top 3 + Floating Ranked Cards + Start Card
  if (!hasStarted) {
    const topThree = leaderboardEntries.slice(0, 3);
    const remainingEntries = leaderboardEntries.slice(3);

    const resolvePlayerMeta = (entry: QuizLeaderboardEntry) => {
      const matchedProfile = profiles.find((p) => p.id === entry.userId);
      const displayName =
        matchedProfile && matchedProfile.name.trim()
          ? matchedProfile.name.trim()
          : entry.userName;
      const displayRoll = matchedProfile?.roll?.trim() || entry.userRoll;
      const displayClass = matchedProfile?.className || entry.className;
      const rawPhoto = matchedProfile?.photoDataUrl?.trim() || '';
      const photoUrl =
        rawPhoto && !brokenPhotoIds[entry.userId] ? rawPhoto : '';

      return {
        displayName,
        displayRoll,
        displayClass,
        photoUrl,
      };
    };

    const activeUserPhoto =
      activeUser?.photoDataUrl?.trim() && !brokenPhotoIds[activeUser.id]
        ? activeUser.photoDataUrl.trim()
        : '';

    return (
      <section
        aria-label="আজকের লিডারবোর্ড ও কুইজ শুরু"
        className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-6 py-6 sm:py-8 flex flex-col gap-5"
      >
        {/* Floating Leaderboard Header Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 sm:px-7 py-5 sm:py-6 text-white flex flex-wrap items-center justify-between gap-4 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.28)]">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-400 text-amber-950 flex items-center justify-center shrink-0 shadow-xs">
              <Trophy className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-balance">
                আজকের লিডারবোর্ড
              </h1>
              <div className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-2 mt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar
                    className="w-3.5 h-3.5 shrink-0 text-amber-300"
                    aria-hidden="true"
                  />
                  <span>{formatDhakaDateBn()}</span>
                </span>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span>প্রতিদিন নতুন তালিকা</span>
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <span className="text-xs text-slate-400 block">অংশগ্রহণকারী</span>
            <span className="text-lg sm:text-xl font-bold tabular-nums text-white">
              {toBengaliDigits(leaderboardEntries.length)} জন
            </span>
          </div>
        </div>

        {/* Floating Leaderboard Profiles */}
        {leaderboardEntries.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center gap-3 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.12),0_4px_10px_-2px_rgba(15,23,42,0.05)]">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Crown className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1 max-w-xs">
              <p className="text-base font-semibold text-slate-900">
                আজ এখনো কোনো বিজয়ী নেই
              </p>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                নিচের শুরু করুন বাটনে চাপ দিয়ে আজকের প্রথম বিজয়ী হোন।
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Top 3 Floating Podium Cards */}
            <div
              className={`grid items-end pt-1 ${
                topThree.length === 1
                  ? 'grid-cols-1 max-w-[260px] mx-auto w-full'
                  : topThree.length === 2
                    ? 'grid-cols-2 gap-3 sm:gap-5 max-w-lg mx-auto w-full'
                    : 'grid-cols-3 gap-2 sm:gap-4 w-full'
              }`}
            >
              {topThree.map((entry, idx) => {
                const rank = idx + 1;
                const theme = getPodiumTheme(rank);
                const isActiveUser = activeUser?.id === entry.userId;
                const { displayName, displayRoll, displayClass, photoUrl } =
                  resolvePlayerMeta(entry);
                const subLine = [
                  displayRoll ? `রোল ${displayRoll}` : '',
                  displayClass || '',
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <article
                    key={entry.id}
                    className={`rounded-2xl flex flex-col items-center justify-between text-center transition-transform duration-150 hover:-translate-y-1 ${
                      theme.cardClass
                    } ${topThree.length === 3 ? theme.orderClass : ''}`}
                  >
                    <div className="w-full flex flex-col items-center gap-2 sm:gap-2.5 min-w-0">
                      {/* Rank Crown / Medal */}
                      <div
                        className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold whitespace-nowrap ${theme.rankColor}`}
                      >
                        {rank === 1 ? (
                          <Crown
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Medal
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span>{theme.rankLabel}</span>
                      </div>

                      {/* Profile Photo / Avatar with Rank Badge */}
                      <div className="relative my-0.5 shrink-0">
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenPhotoIds((prev) => ({
                                ...prev,
                                [entry.userId]: true,
                              }))
                            }
                            className={`${theme.avatarSize} rounded-full object-cover ${theme.ringClass}`}
                          />
                        ) : (
                          <span
                            className={`${theme.avatarSize} rounded-full text-base sm:text-xl font-bold flex items-center justify-center ${theme.ringClass}`}
                          >
                            {displayName.charAt(0)}
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className={`absolute -bottom-1 -right-1 w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[11px] sm:text-xs font-bold tabular-nums flex items-center justify-center shadow-xs ${theme.rankBadgeClass}`}
                        >
                          {theme.rankNumeral}
                        </span>
                      </div>

                      {/* Name & Class/Roll */}
                      <div className="w-full min-w-0 pt-0.5">
                        <p className="text-xs sm:text-base font-bold text-slate-900 leading-snug line-clamp-2 break-words">
                          {displayName}
                          {isActiveUser && (
                            <span className="text-indigo-700 font-semibold">
                              {' '}
                              (আপনি)
                            </span>
                          )}
                        </p>
                        {subLine && (
                          <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 leading-tight line-clamp-1 tabular-nums">
                            {subLine}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Score & Time Footer */}
                    <div className="w-full pt-2.5 mt-2.5 border-t border-slate-100 flex flex-col items-center gap-0.5">
                      <span className="text-xs sm:text-base font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                        {toBengaliDigits(entry.score)} পয়েন্ট
                      </span>
                      <span className="text-[10px] sm:text-xs text-slate-500 inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                        <Clock
                          className="w-3 h-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{formatDurationBn(entry.totalTimeMs)}</span>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Remaining Ranked Profiles (4th+) — Each as an Individual Floating Card */}
            {remainingEntries.length > 0 && (
              <div className="flex flex-col gap-3">
                {remainingEntries.map((entry, idx) => {
                  const rank = idx + 4;
                  const isActiveUser = activeUser?.id === entry.userId;
                  const { displayName, displayRoll, displayClass, photoUrl } =
                    resolvePlayerMeta(entry);
                  const fallbackAvatarStyle =
                    PROFILE_FALLBACK_AVATARS[entry.userId] ??
                    'bg-slate-800 text-white';

                  return (
                    <article
                      key={entry.id}
                      className={`rounded-2xl border px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-4 transition-all duration-150 hover:-translate-y-0.5 ${
                        isActiveUser
                          ? 'bg-indigo-50/55 border-indigo-300 shadow-[0_10px_24px_-8px_rgba(79,70,229,0.2),0_4px_10px_-2px_rgba(15,23,42,0.05)]'
                          : 'bg-white border-slate-200/95 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.12),0_2px_8px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_14px_28px_-8px_rgba(15,23,42,0.16)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold tabular-nums flex items-center justify-center shrink-0">
                          {toBengaliDigits(rank)}
                        </span>

                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenPhotoIds((prev) => ({
                                ...prev,
                                [entry.userId]: true,
                              }))
                            }
                            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover ring-2 ring-slate-200 ring-offset-1 shrink-0"
                          />
                        ) : (
                          <span
                            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full text-sm sm:text-base font-bold flex items-center justify-center ring-2 ring-slate-200 ring-offset-1 shrink-0 ${fallbackAvatarStyle}`}
                          >
                            {displayName.charAt(0)}
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug break-words">
                            {displayName}
                            {isActiveUser && (
                              <span className="text-indigo-700 font-semibold">
                                {' '}
                                (আপনি)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            {displayRoll && <span>রোল {displayRoll}</span>}
                            {displayRoll && displayClass && (
                              <span aria-hidden="true">·</span>
                            )}
                            {displayClass && <span>{displayClass}</span>}
                            {(displayRoll || displayClass) && (
                              <span aria-hidden="true">·</span>
                            )}
                            <span>{formatDurationBn(entry.totalTimeMs)}</span>
                            {entry.correctCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  সঠিক {toBengaliDigits(entry.correctCount)}টি
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums leading-tight block">
                          {toBengaliDigits(entry.score)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          পয়েন্ট
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Bottom Floating Start Section */}
        <div className="mt-auto bg-white border border-slate-200/95 rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.12),0_4px_10px_-2px_rgba(15,23,42,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600">
            <div className="flex items-center gap-2.5 min-w-0">
              {activeUserPhoto ? (
                <img
                  src={activeUserPhoto}
                  alt={activePlayerName}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    activeUser &&
                    setBrokenPhotoIds((prev) => ({
                      ...prev,
                      [activeUser.id]: true,
                    }))
                  }
                  className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-300 shrink-0"
                />
              ) : (
                <span
                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    (activeUser && PROFILE_FALLBACK_AVATARS[activeUser.id]) ||
                    'bg-slate-800 text-white'
                  }`}
                >
                  {activePlayerName.charAt(0)}
                </span>
              )}
              <span className="truncate">
                খেলোয়াড়:{' '}
                <strong className="text-slate-900">{activePlayerName}</strong>
                {activeUser?.roll ? ` · রোল ${activeUser.roll}` : ''}
                {activeUser?.className ? ` · ${activeUser.className}` : ''}
              </span>
            </div>
            <span className="tabular-nums font-medium shrink-0">
              মোট প্রশ্ন: {toBengaliDigits(totalQuestions)} টি
            </span>
          </div>

          {totalQuestions === 0 ? (
            <div className="py-3 px-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center gap-2 text-sm font-medium text-slate-500">
              <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>এখনো কোনো প্রশ্ন যোগ করা হয়নি।</span>
            </div>
          ) : hasPlayedToday && todayEntry ? (
            <div className="flex flex-col gap-3">
              <div className="py-3 px-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-amber-900">
                <Lock
                  className="w-4 h-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  আপনি আজকের কুইজ খেলে ফেলেছেন (পয়েন্ট:{' '}
                  {toBengaliDigits(todayEntry.score)} · সময়:{' '}
                  {formatDurationBn(todayEntry.totalTimeMs)})। আগামীকাল আবার
                  খেলতে পারবেন।
                </span>
              </div>
              <button
                type="button"
                disabled
                className="w-full min-h-[52px] px-6 py-3.5 rounded-xl bg-slate-200 text-slate-500 text-base font-semibold flex items-center justify-center gap-2.5 cursor-not-allowed whitespace-nowrap"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>আজকের খেলা সম্পন্ন হয়েছে</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartQuiz}
              className="w-full min-h-[52px] px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-base font-semibold flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              <span>শুরু করুন</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  if (totalQuestions === 0 || !currentQuestion) {
    return (
      <section
        aria-label="কুইজ"
        className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-14"
      >
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <HelpCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm sm:text-base font-medium text-slate-600">
            এখনো কোনো প্রশ্ন যোগ করা হয়নি।
          </p>
        </div>
      </section>
    );
  }

  if (isFinished) {
    const totalWrongAttempts = history.reduce(
      (sum, item) => sum + item.wrongAttempts,
      0
    );
    const totalTimeMs = history.reduce((sum, item) => sum + item.elapsedMs, 0);
    const correctQuestionCount = history.filter(
      (item) => item.isCorrect
    ).length;

    return (
      <section
        aria-label="কুইজ ফলাফল"
        className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
      >
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center gap-5 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
            <Trophy className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              কুইজ সম্পন্ন হয়েছে
            </h1>
            <p className="text-sm text-slate-500">
              {activePlayerName} · মোট {toBengaliDigits(correctQuestionCount)} টি
              প্রশ্নের সঠিক উত্তর দিয়েছেন
            </p>
          </div>

          <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-xs text-slate-500">মোট পয়েন্ট</span>
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {toBengaliDigits(score)}
              </span>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-xs text-emerald-700">সঠিক প্রশ্ন</span>
              <span className="text-xl font-bold text-emerald-800 tabular-nums">
                {toBengaliDigits(correctQuestionCount)}
              </span>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-xs text-red-700">মোট ভুল</span>
              <span className="text-xl font-bold text-red-800 tabular-nums">
                {toBengaliDigits(totalWrongAttempts)}
              </span>
            </div>
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-xs text-indigo-700">মোট সময়</span>
              <span className="text-sm sm:text-base font-bold text-indigo-900 tabular-nums mt-1">
                {formatDurationBn(totalTimeMs)}
              </span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-500">
            একদিনে একবারই খেলা যায় — আগামীকাল আবার নতুন কুইজ খেলতে পারবেন।
          </p>

          <button
            type="button"
            onClick={handleReturnToLeaderboard}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Trophy className="w-4 h-4" aria-hidden="true" />
            <span>লিডারবোর্ড দেখুন</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <h2 className="text-sm sm:text-base font-semibold text-slate-900">
            প্রশ্ন অনুযায়ী সময় ও পয়েন্ট
          </h2>

          <div className="divide-y divide-slate-100">
            {history.map((item, idx) => (
              <div
                key={`${item.questionId}-${idx}`}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {toBengaliDigits(idx + 1)}. {item.question}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    সময়: {formatDurationBn(item.elapsedMs)}
                    {item.wrongAttempts > 0
                      ? ` · ভুল চেষ্টা: ${toBengaliDigits(item.wrongAttempts)} বার`
                      : ''}
                  </p>
                </div>

                <span
                  className={`text-xs font-bold tabular-nums shrink-0 ${
                    item.netPoints >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {item.netPoints > 0
                    ? `+${toBengaliDigits(item.netPoints)}`
                    : toBengaliDigits(item.netPoints)}{' '}
                  পয়েন্ট
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const questionHasVoice = hasQuestionPronunciation(currentQuestion);
  const hasLongOptionText =
    !isTypedQuestion &&
    currentQuestion.options.some(
      (opt) => opt.text.trim().length > 24 || opt.text.includes('\n')
    );

  const liveCombinedPreview = isTypedQuestion
    ? expectedWordSlots
        .map((wordChars, wIdx) => {
          const offset = wordStartOffsets[wIdx] ?? 0;
          return wordChars
            .map((_, chIdx) => slotValues[offset + chIdx] ?? '')
            .join('')
            .normalize('NFC');
        })
        .filter((word) => word.length > 0)
        .join(' ')
    : '';

  return (
    <section
      aria-label="কুইজ খেলা"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
    >
      {/* Top Status: Question number, Active User & Score */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 tabular-nums">
          <span className="font-semibold text-slate-900">
            প্রশ্ন {toBengaliDigits(safeIndex + 1)} /{' '}
            {toBengaliDigits(totalQuestions)}
          </span>
          {activePlayerName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">
                {activePlayerName}
                {activeUser?.roll ? ` (রোল ${activeUser.roll})` : ''}
              </span>
            </>
          )}
        </div>
        <span className="text-sm sm:text-base font-bold text-slate-900 tabular-nums">
          পয়েন্ট: {toBengaliDigits(score)}
        </span>
      </div>

      {/* Question + Options / Typed Answer Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 flex flex-col gap-5 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
        {/* Question Text, Centered Image, and Bottom Sound Button */}
        <div className="flex flex-col items-center text-center gap-3">
          {currentQuestion.question ? (
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed">
              {currentQuestion.question}
            </h1>
          ) : (
            <h1 className="text-base font-medium text-slate-600">
              {isTypedQuestion
                ? 'ছবিটি দেখে নিচের বর্ণ থেকে সঠিক উত্তর সাজান'
                : 'ছবিটি দেখে সঠিক উত্তর নির্বাচন করুন'}
            </h1>
          )}

          {currentQuestion.questionImage && (
            <div className="w-full flex justify-center">
              <img
                src={currentQuestion.questionImage}
                alt="প্রশ্নের ছবি"
                referrerPolicy="no-referrer"
                className="max-h-56 w-auto max-w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
              />
            </div>
          )}

          {questionHasVoice && (
            <button
              type="button"
              onClick={() =>
                playQuizPronunciation({
                  audioDataUrl: currentQuestion.questionAudio,
                  readAloud: currentQuestion.questionReadAloud,
                  pronunciationText: currentQuestion.questionPronunciation,
                  fallbackText: currentQuestion.question,
                })
              }
              aria-label="প্রশ্নটি শুনুন"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>প্রশ্ন শুনুন</span>
            </button>
          )}
        </div>

        {isTypedQuestion ? (
          /* Tile-Based Answer Builder with Per-Letter Green/Red Feedback Slots */
          <form
            onSubmit={handleSubmitTileAnswer}
            className="flex flex-col gap-4 pt-1"
          >
            <div
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-3.5 transition-colors ${
                isQuestionConcluded
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              {/* Word & Character Dash Slots (Green = Correct, Red = Wrong) */}
              {expectedWordSlots.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-x-6 sm:gap-x-8 gap-y-4 py-2">
                  {expectedWordSlots.map((wordChars, wIdx) => {
                    const wordOffset = wordStartOffsets[wIdx] ?? 0;
                    return (
                      <div
                        key={wIdx}
                        className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
                      >
                        {wordChars.map((_, chIdx) => {
                          const flatIdx = wordOffset + chIdx;
                          const slotChar = slotValues[flatIdx] ?? '';
                          const status = slotStatuses[flatIdx] ?? 'idle';
                          const isActiveSlot =
                            !isQuestionConcluded && flatIdx === activeSlotIndex;

                          let slotStyle =
                            'border-slate-300 border-b-slate-400 bg-white text-slate-400';

                          if (status === 'correct') {
                            slotStyle = isActiveSlot
                              ? 'border-emerald-500 border-b-emerald-600 bg-emerald-100 text-emerald-950 ring-2 ring-indigo-500/40'
                              : 'border-emerald-500 border-b-emerald-600 bg-emerald-100 text-emerald-950';
                          } else if (status === 'wrong') {
                            slotStyle = isActiveSlot
                              ? 'border-red-500 border-b-red-600 bg-red-100 text-red-950 ring-2 ring-red-500/35'
                              : 'border-red-400 border-b-red-600 bg-red-100 text-red-950';
                          } else if (isActiveSlot) {
                            slotStyle =
                              'border-indigo-500 border-b-indigo-600 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-500/25';
                          } else if (slotChar) {
                            slotStyle =
                              'border-slate-300 border-b-slate-800 bg-white text-slate-900';
                          }

                          return (
                            <button
                              key={flatIdx}
                              type="button"
                              disabled={isQuestionConcluded}
                              onClick={() => handleSelectSlot(flatIdx)}
                              aria-label={`বর্ণের ঘর ${toBengaliDigits(flatIdx + 1)}`}
                              className={`min-w-[40px] sm:min-w-[46px] min-h-[48px] px-2 rounded-xl border border-b-[4px] flex items-center justify-center text-lg sm:text-xl font-bold transition-all ${slotStyle} ${
                                isQuestionConcluded ? 'cursor-default' : 'cursor-pointer'
                              }`}
                            >
                              <span>{slotChar}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live Combined Word Preview */}
              {liveCombinedPreview && (
                <div
                  aria-live="polite"
                  className={`rounded-xl border px-4 py-2.5 flex items-center justify-center gap-2 text-center transition-colors ${
                    isQuestionConcluded
                      ? 'border-emerald-300 bg-white'
                      : 'border-indigo-200 bg-white'
                  }`}
                >
                  {isRevealedAfterMaxErrors && (
                    <span className="text-xs font-semibold text-emerald-700">
                      সঠিক উত্তর:
                    </span>
                  )}
                  <p
                    className={`text-xl sm:text-2xl font-bold leading-relaxed break-words ${
                      isQuestionConcluded ? 'text-emerald-900' : 'text-slate-900'
                    }`}
                  >
                    {liveCombinedPreview}
                  </p>
                </div>
              )}

              {/* Slot Edit Controls */}
              {!isQuestionConcluded && (
                <div className="flex items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleSlotBackspace}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Delete className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>একটি মুছুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSlots}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>সব মুছুন</span>
                  </button>
                </div>
              )}
            </div>

            {/* On-Screen Clickable Letter & Kar-Sign Tiles Configured by Admin */}
            {!isQuestionConcluded && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                {displayTiles.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                    {displayTiles.map((tile, idx) => (
                      <button
                        key={`${tile}-${idx}`}
                        type="button"
                        onClick={() => handleTapTile(tile)}
                        className="min-w-[46px] sm:min-w-[52px] min-h-[46px] sm:min-h-[50px] px-3 rounded-xl border border-slate-300 border-b-[3px] border-b-slate-400 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-400 hover:border-b-indigo-600 active:translate-y-0.5 text-slate-900 hover:text-indigo-950 text-lg sm:text-xl font-bold flex items-center justify-center cursor-pointer transition-all shadow-2xs"
                      >
                        <span>{tile}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 text-center py-2">
                    বর্ণ যোগ করা হয়নি।
                  </p>
                )}
              </div>
            )}

            {!isQuestionConcluded && (
              <button
                type="submit"
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm sm:text-base font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>উত্তর জমা দিন</span>
              </button>
            )}
          </form>
        ) : (
          /* 4 Options: 2x2 Grid by default, 4x1 when any option text is long */
          <div
            className={`grid gap-3.5 sm:gap-4 ${
              hasLongOptionText
                ? 'grid-cols-1 items-stretch'
                : 'grid-cols-2 items-stretch'
            }`}
          >
            {currentQuestion.options.map((option, idx) => {
              const optionIdx = idx as QuizOptionIndex;
              const isCorrectOption = currentQuestion.correctIndex === optionIdx;
              const isTriedWrong = triedWrongIndices.includes(optionIdx);
              const optHasVoice = hasOptionPronunciation(option);

              let cardStyle =
                'bg-white border-slate-200/90 text-slate-900 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.06)] hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-50/30 hover:shadow-[0_10px_22px_-8px_rgba(79,70,229,0.2)]';
              let badgeStyle =
                'bg-slate-100 border border-slate-200 text-slate-700 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600';

              if (isQuestionConcluded && isCorrectOption) {
                cardStyle =
                  'bg-emerald-50/90 border-emerald-500 text-emerald-950 font-semibold ring-2 ring-emerald-500/20 shadow-xs';
                badgeStyle = 'bg-emerald-600 text-white border-emerald-600';
              } else if (isTriedWrong) {
                cardStyle = 'bg-red-50/90 border-red-400 text-red-950';
                badgeStyle = 'bg-red-600 text-white border-red-600';
              } else if (isQuestionConcluded) {
                cardStyle =
                  'bg-slate-50/50 border-slate-200 text-slate-400 opacity-70';
                badgeStyle = 'bg-slate-100 border border-slate-200 text-slate-400';
              }

              return (
                <div
                  key={optionIdx}
                  className={`group rounded-2xl border-2 flex flex-col overflow-hidden transition-all duration-150 ${cardStyle}`}
                >
                  <button
                    type="button"
                    disabled={isQuestionConcluded}
                    onClick={() => handleSelectOption(optionIdx)}
                    className={`flex-1 w-full p-3.5 sm:p-4 flex flex-col items-center justify-between gap-3 text-center ${
                      isQuestionConcluded
                        ? 'cursor-default'
                        : 'cursor-pointer active:scale-[0.98]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-2">
                      <span
                        className={`w-8 h-8 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center shrink-0 transition-colors ${badgeStyle}`}
                      >
                        {QUIZ_OPTION_LABELS[optionIdx]}
                      </span>

                      {isQuestionConcluded && isCorrectOption ? (
                        <CheckCircle2
                          className="w-5 h-5 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                      ) : isTriedWrong ? (
                        <XCircle
                          className="w-5 h-5 text-red-600 shrink-0"
                          aria-hidden="true"
                        />
                      ) : !isQuestionConcluded ? (
                        <span
                          aria-hidden="true"
                          className="w-5 h-5 rounded-full border-2 border-slate-300 group-hover:border-indigo-500 group-hover:bg-indigo-50 transition-colors shrink-0"
                        />
                      ) : null}
                    </div>

                    <div className="flex-1 w-full flex flex-col items-center justify-center gap-2.5 py-1">
                      {option.imageDataUrl && (
                        <div className="w-full flex items-center justify-center">
                          <img
                            src={option.imageDataUrl}
                            alt={`অপশন ${QUIZ_OPTION_LABELS[optionIdx]}`}
                            referrerPolicy="no-referrer"
                            className="w-auto h-auto max-w-full max-h-[260px] sm:max-h-[300px] rounded-xl object-contain block mx-auto"
                          />
                        </div>
                      )}

                      {option.text && (
                        <span className="text-sm sm:text-base font-medium leading-snug break-words">
                          {option.text}
                        </span>
                      )}
                    </div>
                  </button>

                  {optHasVoice && (
                    <div className="border-t border-slate-200/80 bg-slate-50/85 px-3 py-2 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          playQuizPronunciation({
                            audioDataUrl: option.audioDataUrl,
                            readAloud: option.readAloud,
                            pronunciationText: option.pronunciation,
                            fallbackText: option.text,
                          })
                        }
                        aria-label={`অপশন ${QUIZ_OPTION_LABELS[optionIdx]} শুনুন`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>শুনুন</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Feedback banner */}
        {lastFeedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-sm font-semibold ${
              lastFeedback.type === 'correct'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : lastFeedback.type === 'hint'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span>{lastFeedback.message}</span>
            {isQuestionConcluded && (
              <span className="text-xs sm:text-sm tabular-nums">
                সময় লেগেছে: {formatDurationBn(answeredElapsedMs)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Timer Below the Options */}
      <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-2.5 text-slate-800">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs text-slate-500">উত্তরের সময়</span>
            <span className="text-base sm:text-lg font-bold text-slate-900 tabular-nums">
              {formatDurationBn(isQuestionConcluded ? answeredElapsedMs : liveElapsedMs)}
            </span>
          </div>
        </div>

        {isQuestionConcluded && (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>
              {safeIndex + 1 >= totalQuestions ? 'ফলাফল দেখুন' : 'পরের প্রশ্ন'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
```

---

## 5. Firestore Rules (`firestore.rules` Excerpt)

Add these helper functions and collection rules inside `match /databases/{database}/documents { ... }`:

```rules
    function incoming() {
      return request.resource.data;
    }

    function existing() {
      return resource.data;
    }

    function isValidId(id) {
      return id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$');
    }

    function isValidClassName(cls) {
      return cls is string &&
        cls.size() >= 1 &&
        cls.size() <= 30 &&
        cls in ['শিক্ষক', 'প্লে', 'নার্সারী', 'প্রথম', 'দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম'];
    }

    function isValidProfileSlotId(profileId) {
      return profileId in ['user-1', 'user-2', 'user-3', 'user-4', 'user-5'];
    }

    function isValidUserProfile(data) {
      return data.keys().hasAll([
          'slotNumber', 'name', 'roll', 'className', 'memberId',
          'mobile', 'fatherName', 'motherName', 'photoDataUrl',
          'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'slotNumber', 'name', 'roll', 'className', 'memberId',
          'mobile', 'fatherName', 'motherName', 'photoDataUrl',
          'createdAt', 'updatedAt'
        ]) &&
        data.slotNumber is number && data.slotNumber in [1, 2, 3, 4, 5] &&
        data.name is string && data.name.size() <= 100 &&
        data.roll is string && data.roll.size() <= 30 &&
        (data.className == '' || isValidClassName(data.className)) &&
        data.memberId is string && data.memberId.size() <= 40 &&
        data.mobile is string && data.mobile.size() <= 30 &&
        data.fatherName is string && data.fatherName.size() <= 100 &&
        data.motherName is string && data.motherName.size() <= 100 &&
        data.photoDataUrl is string && data.photoDataUrl.size() <= 150000 &&
        data.createdAt is timestamp &&
        data.updatedAt is timestamp;
    }

    function isValidQuizLeaderboardEntry(data) {
      return data.keys().hasAll([
          'dateKey', 'userId', 'userName', 'userRoll', 'className',
          'score', 'totalTimeMs', 'correctCount', 'wrongCount',
          'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'dateKey', 'userId', 'userName', 'userRoll', 'className',
          'score', 'totalTimeMs', 'correctCount', 'wrongCount',
          'createdAt', 'updatedAt'
        ]) &&
        data.dateKey is string && data.dateKey.size() == 10 && data.dateKey.matches('^\\d{4}-\\d{2}-\\d{2}$') &&
        isValidProfileSlotId(data.userId) &&
        data.userName is string && data.userName.size() >= 1 && data.userName.size() <= 100 &&
        data.userRoll is string && data.userRoll.size() <= 30 &&
        (data.className == '' || isValidClassName(data.className)) &&
        data.score is number && data.score >= -5000 && data.score <= 10000 &&
        data.totalTimeMs is number && data.totalTimeMs >= 0 && data.totalTimeMs <= 36000000 &&
        data.correctCount is number && data.correctCount >= 0 && data.correctCount <= 500 &&
        data.wrongCount is number && data.wrongCount >= 0 && data.wrongCount <= 500 &&
        data.createdAt is timestamp &&
        data.updatedAt is timestamp;
    }

    match /quizQuestions/{questionId} {
      allow get: if isValidId(questionId);
      allow list: if request.query.limit != null && request.query.limit <= 100;
    }

    match /userProfiles/{profileId} {
      allow get: if isValidProfileSlotId(profileId);
      allow list: if request.query.limit != null && request.query.limit <= 10;
      allow create: if isValidProfileSlotId(profileId) &&
        isValidUserProfile(incoming()) &&
        incoming().createdAt == request.time &&
        incoming().updatedAt == request.time;
      allow update: if isValidProfileSlotId(profileId) &&
        isValidUserProfile(incoming()) &&
        incoming().slotNumber == existing().slotNumber &&
        incoming().createdAt == existing().createdAt &&
        incoming().updatedAt == request.time &&
        incoming().diff(existing()).affectedKeys().hasOnly([
          'name', 'roll', 'className', 'memberId', 'mobile',
          'fatherName', 'motherName', 'photoDataUrl', 'updatedAt'
        ]);
      allow delete: if false;
    }

    match /quizLeaderboard/{entryId} {
      allow get: if isValidId(entryId);
      allow list: if request.query.limit != null && request.query.limit <= 50;
      allow create: if isValidId(entryId) &&
        isValidQuizLeaderboardEntry(incoming()) &&
        entryId == incoming().dateKey + '__' + incoming().userId &&
        incoming().createdAt == request.time &&
        incoming().updatedAt == request.time;
      allow update: if false;
      allow delete: if isValidId(entryId);
    }
```

---

## 6. Launcher Button & Host App Wiring (`StudentPanel` / `App.tsx`)

### 6.1 User Panel `"কুইজ গেইম"` Button JSX

Place inside your User / Home action buttons row:

```tsx
import { Trophy } from 'lucide-react';

<button
  type="button"
  onClick={onOpenQuiz}
  className="group flex flex-col items-center gap-2.5 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
>
  <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-[22px] bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
    <Trophy className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
  </span>
  <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
    কুইজ গেইম
  </span>
</button>
```

### 6.2 Host State & Subscriptions Snippet

```tsx
import { useEffect, useState } from 'react';
import QuizPlayView from './components/QuizPlayView';
import {
  subscribeQuizQuestions,
  subscribeTodayQuizLeaderboard,
  subscribeUserProfiles,
  submitQuizLeaderboardScore,
} from './services/quizUserFirestoreService';
import {
  createDefaultUserProfiles,
  type UserProfile,
  type UserProfileSlotId,
} from './types/directory';
import {
  getDhakaDateKey,
  type QuizLeaderboardEntry,
  type QuizQuestionItem,
} from './types/quiz';

// Inside your root/User component:
const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
const [todayDateKey, setTodayDateKey] = useState<string>(() => getDhakaDateKey());
const [quizLeaderboard, setQuizLeaderboard] = useState<QuizLeaderboardEntry[]>([]);
const [userProfiles, setUserProfiles] = useState<UserProfile[]>(() =>
  createDefaultUserProfiles()
);
const [activeUserId] = useState<UserProfileSlotId>('user-1');

useEffect(() => {
  const syncDateKey = () => {
    const next = getDhakaDateKey();
    setTodayDateKey((prev) => (prev === next ? prev : next));
  };
  const timer = window.setInterval(syncDateKey, 30000);
  window.addEventListener('focus', syncDateKey);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', syncDateKey);
  };
}, []);

useEffect(() => {
  const unsubQuestions = subscribeQuizQuestions(setQuizQuestions, console.error);
  const unsubProfiles = subscribeUserProfiles(setUserProfiles, console.error);
  const unsubLeaderboard = subscribeTodayQuizLeaderboard(
    todayDateKey,
    setQuizLeaderboard,
    console.error
  );
  return () => {
    unsubQuestions();
    unsubProfiles();
    unsubLeaderboard();
  };
}, [todayDateKey]);

const activeUserProfile =
  userProfiles.find((p) => p.id === activeUserId) ?? userProfiles[0];

// Render when the User "কুইজ গেইম" button is active:
<QuizPlayView
  key={activeUserProfile.id}
  questions={quizQuestions}
  activeUser={activeUserProfile}
  profiles={userProfiles}
  leaderboardEntries={quizLeaderboard}
  todayDateKey={todayDateKey}
  onSubmitLeaderboardScore={submitQuizLeaderboardScore}
/>
```
