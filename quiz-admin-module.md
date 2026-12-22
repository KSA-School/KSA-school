# কুইজ এডমিন মডিউল (`QuizAdminView`) — Portable Code & AI Agent Integration Guide

> **AI Agent Instruction:**  
> This document is a complete, self-contained specification and copy-pasteable codebase for the **Admin Panel "কুইজ গেইম" (Quiz Admin) button and `QuizAdminView` module**. Everything required to add this feature to another **React 19 + TypeScript + Vite + Tailwind CSS v4 + Firebase Firestore** application is included below with zero omitted logic. Follow the step-by-step wiring checklist and create each file verbatim.

---

## 1. What This Module Provides

1. **Admin Launcher Button (`কুইজ গেইম`)**: Drop-in button card to open the Quiz Admin view from any Admin Dashboard.
2. **4 Primary Admin Tabs (`QuizAdminView`)**:
   - **প্রশ্ন দেখে উত্তর (`mcq_text`)**: Create/edit text MCQ questions with 4 options (`ক`, `খ`, `গ`, `ঘ`), optional question image, optional Web Speech TTS pronunciation override, and microphone recording or uploaded audio per question and per option.
   - **ছবি সিলেক্ট (`mcq_image`)**: Create/edit 4-image-option MCQ questions with client-side JPEG compression (`compressQuizImage`), optional option labels, and per-option audio/TTS.
   - **লিখা (`text_tile`)**: Create/edit Bengali letter & kar-sign tile-building questions (`expectedAnswer` + configurable `answerTiles` + quick kar-sign buttons `া ি ী ু ূ ৃ ে ৈ ো ৌ ং ঃ ঁ ্` + live dash-slot count preview + missing-tile detector).
   - **জমা প্রশ্ন (`saved`)**: View all saved questions, filter by category (`সব`, `প্রশ্ন দেখে উত্তর`, `ছবি সিলেক্ট`, `লিখা`), play audio preview, edit any question back in its category tab, or delete questions.
3. **Daily Play Reset Bar**:
   - Displays how many players completed today's quiz (`Asia/Dhaka` date key).
   - Lets the admin reset **all** players for today (`সবাইকে আবার খেলতে দিন`) or reset an **individual** player from the expandable player list (`রিসেট`), immediately unlocking their ability to play again on the User side.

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
   - `src/types/directory.ts` (minimal shared types `CLASS_OPTIONS`, `ClassOption`, `USER_PROFILE_SLOTS`, `UserProfileSlotId` — **Section 4.2**).
   - `src/types/quiz.ts` (**Section 4.3**).
3. **Create Utilities**:
   - `src/utils/bengali.ts` (`toBengaliDigits` — **Section 4.4**).
   - `src/utils/quizMedia.ts` (image compression + audio blob base64 encoding — **Section 4.5**).
   - `src/utils/quizAudio.ts` (audio playback, Web Speech `bn-BD` TTS, Web Audio API chime/buzzer — **Section 4.6**).
4. **Add Firestore Service Functions**:
   - Create `src/services/quizFirestoreService.ts` (or merge into your existing `firestoreService.ts` — **Section 4.7**).
5. **Deploy Firestore Security Rules**:
   - Merge the `quizQuestions` and `quizLeaderboard` rules + helper functions into `firestore.rules` (**Section 5**).
6. **Create Component**:
   - `src/components/QuizAdminView.tsx` (**Section 4.8**).
7. **Wire Launcher Button & State in Host App**:
   - Add the `"কুইজ গেইম"` button in your Admin Dashboard and render `<QuizAdminView />` wired to Firestore subscriptions (**Section 6**).

> **Note on User Slot IDs:** By default, `quizLeaderboard` validates `userId` against `'user-1' | 'user-2' | 'user-3' | 'user-4' | 'user-5'`. If the target app uses Firebase Auth UIDs or custom student IDs instead, update `isValidProfileSlotId` in `firestore.rules` and `USER_PROFILE_SLOTS` lookup in `quizFirestoreService.ts` accordingly (e.g., `isValidId(data.userId)`).

---

## 4. Complete Source Code

### 4.1 `src/firebase.ts` (Expected Contract)

If your app already has `src/firebase.ts`, ensure it exports `db`, `OperationType`, and `handleFirestoreError`. Otherwise, create it as follows:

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

### 4.2 `src/types/directory.ts` (Required Quiz Sub-Types)

If the target app already has `src/types/directory.ts`, ensure these exports exist; otherwise create the file with these exports:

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

### 4.5 `src/utils/quizMedia.ts`

```ts
export const MAX_QUESTION_IMAGE_CHARS = 155000;
export const MAX_OPTION_IMAGE_CHARS = 105000;
export const MAX_QUESTION_AUDIO_CHARS = 105000;
export const MAX_OPTION_AUDIO_CHARS = 80000;

function renderScaledJpeg(
  img: HTMLImageElement,
  maxDim: number,
  maxChars: number
): string | null {
  let width = img.naturalWidth;
  let height = img.naturalHeight;

  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let quality = 0.8;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxChars && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (dataUrl.length <= maxChars) {
    return dataUrl;
  }
  return null;
}

export function compressQuizImage(
  file: File,
  maxDim: number,
  maxChars: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const firstTry = renderScaledJpeg(img, maxDim, maxChars);
        if (firstTry) {
          URL.revokeObjectURL(objectUrl);
          resolve(firstTry);
          return;
        }

        const secondTry = renderScaledJpeg(
          img,
          Math.round(maxDim * 0.7),
          maxChars
        );
        URL.revokeObjectURL(objectUrl);
        if (secondTry) {
          resolve(secondTry);
        } else {
          reject(
            new Error('ছবির আকার অনেক বড়। আরও ছোট ছবি নির্বাচন করুন।')
          );
        }
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('সঠিক ইমেজ ফাইল নির্বাচন করুন।'));
    };

    img.src = objectUrl;
  });
}

export function encodeQuizAudioBlob(
  blob: Blob,
  maxChars: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        if (reader.result.length > maxChars) {
          reject(
            new Error(
              'অডিও ফাইলটি অনেক বড়। অনুগ্রহ করে ছোট উচ্চারণ (৫-১০ সেকেন্ড) রেকর্ড করুন।'
            )
          );
          return;
        }
        resolve(reader.result);
      } else {
        reject(new Error('অডিও প্রক্রিয়াকরণ করা যায়নি।'));
      }
    };
    reader.onerror = () => reject(new Error('অডিও পড়া যায়নি।'));
    reader.readAsDataURL(blob);
  });
}

export function pickQuizAudioMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  if (typeof MediaRecorder === 'undefined') return '';
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}
```

---

### 4.6 `src/utils/quizAudio.ts`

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

### 4.7 `src/services/quizFirestoreService.ts` (Admin CRUD, Subscriptions & Daily Play Reset)

```ts
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CLASS_OPTIONS,
  USER_PROFILE_SLOTS,
  type ClassOption,
} from '../types/directory';
import {
  extractAnswerTilesFromAnswer,
  sanitizeAnswerTilesList,
  type QuizLeaderboardEntry,
  type QuizOptionIndex,
  type QuizOptionItem,
  type QuizQuestionInput,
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

function sanitizeQuizOptionInput(opt: QuizOptionItem): QuizOptionItem {
  return {
    text: opt.text.trim().slice(0, 200),
    readAloud: Boolean(opt.readAloud),
    pronunciation: opt.pronunciation.trim().slice(0, 200),
    imageDataUrl: opt.imageDataUrl.trim().slice(0, 110000),
    audioDataUrl: opt.audioDataUrl.trim().slice(0, 85000),
  };
}

function buildQuizDocFields(params: QuizQuestionInput) {
  const questionType = params.questionType === 'text' ? 'text' : 'mcq';
  const expectedAnswer = params.expectedAnswer.trim().slice(0, 200);
  const rawTiles = sanitizeAnswerTilesList(params.answerTiles ?? []);
  const answerTiles =
    questionType === 'text'
      ? rawTiles.length > 0
        ? rawTiles
        : extractAnswerTilesFromAnswer(expectedAnswer)
      : [];
  const question = params.question.trim().slice(0, 500);
  const questionPronunciation = params.questionPronunciation.trim().slice(0, 300);
  const questionImage = params.questionImage.trim().slice(0, 160000);
  const questionAudio = params.questionAudio.trim().slice(0, 110000);
  const questionReadAloud =
    Boolean(params.questionReadAloud) || questionAudio.length >= 20;

  if (!question && questionImage.length < 20) {
    throw new Error('প্রশ্ন লিখুন অথবা প্রশ্নের জন্য একটি ছবি যোগ করুন।');
  }

  const opts = (
    questionType === 'text'
      ? [
          { text: '', readAloud: false, pronunciation: '', imageDataUrl: '', audioDataUrl: '' },
          { text: '', readAloud: false, pronunciation: '', imageDataUrl: '', audioDataUrl: '' },
          { text: '', readAloud: false, pronunciation: '', imageDataUrl: '', audioDataUrl: '' },
          { text: '', readAloud: false, pronunciation: '', imageDataUrl: '', audioDataUrl: '' },
        ]
      : params.options.map(sanitizeQuizOptionInput)
  ) as [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem];

  if (questionType === 'text') {
    if (!expectedAnswer) {
      throw new Error('সঠিক উত্তর লিখুন।');
    }
  } else {
    for (let i = 0; i < 4; i++) {
      if (!opts[i].text && opts[i].imageDataUrl.length < 20) {
        throw new Error('প্রতিটি অপশনে লেখা অথবা ছবি থাকা আবশ্যক।');
      }
    }
  }

  const totalMediaChars =
    questionImage.length +
    questionAudio.length +
    opts.reduce(
      (sum, o) => sum + o.imageDataUrl.length + o.audioDataUrl.length,
      0
    );

  if (totalMediaChars > 880000) {
    throw new Error(
      'সব ছবি ও অডিও মিলিয়ে আকার অনেক বেশি হয়েছে। অনুগ্রহ করে ছোট ছবি/অডিও ব্যবহার করুন।'
    );
  }

  return {
    questionType,
    expectedAnswer,
    answerTiles,
    question,
    questionReadAloud,
    questionPronunciation,
    questionImage,
    questionAudio,
    optionA: opts[0].text,
    optionAReadAloud: opts[0].readAloud || opts[0].audioDataUrl.length >= 20,
    optionAPronunciation: opts[0].pronunciation,
    optionAImage: opts[0].imageDataUrl,
    optionAAudio: opts[0].audioDataUrl,
    optionB: opts[1].text,
    optionBReadAloud: opts[1].readAloud || opts[1].audioDataUrl.length >= 20,
    optionBPronunciation: opts[1].pronunciation,
    optionBImage: opts[1].imageDataUrl,
    optionBAudio: opts[1].audioDataUrl,
    optionC: opts[2].text,
    optionCReadAloud: opts[2].readAloud || opts[2].audioDataUrl.length >= 20,
    optionCPronunciation: opts[2].pronunciation,
    optionCImage: opts[2].imageDataUrl,
    optionCAudio: opts[2].audioDataUrl,
    optionD: opts[3].text,
    optionDReadAloud: opts[3].readAloud || opts[3].audioDataUrl.length >= 20,
    optionDPronunciation: opts[3].pronunciation,
    optionDImage: opts[3].imageDataUrl,
    optionDAudio: opts[3].audioDataUrl,
    correctIndex: questionType === 'text' ? 0 : params.correctIndex,
  };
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

export async function addQuizQuestionToFirestore(
  params: QuizQuestionInput
): Promise<void> {
  const fields = buildQuizDocFields(params);
  const questionId = `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `quizQuestions/${questionId}`;

  try {
    await setDoc(doc(db, 'quizQuestions', questionId), {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuizQuestionInFirestore(
  params: QuizQuestionInput & { id: string }
): Promise<void> {
  const fields = buildQuizDocFields(params);
  const path = `quizQuestions/${params.id}`;

  try {
    await updateDoc(doc(db, 'quizQuestions', params.id), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuizQuestionFromFirestore(
  id: string
): Promise<void> {
  const path = `quizQuestions/${id}`;
  try {
    await deleteDoc(doc(db, 'quizQuestions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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

export async function resetQuizLeaderboardEntryFromFirestore(
  entryId: string
): Promise<void> {
  const path = `quizLeaderboard/${entryId}`;
  try {
    await deleteDoc(doc(db, 'quizLeaderboard', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetTodayQuizLeaderboardFromFirestore(
  dateKey: string
): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return 0;
  }
  const path = 'quizLeaderboard';
  try {
    const q = query(
      collection(db, path),
      where('dateKey', '==', dateKey),
      limit(50)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return 0;
    }
    const batch = writeBatch(db);
    for (const d of snapshot.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    return snapshot.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
```

---

### 4.8 `src/components/QuizAdminView.tsx`

```tsx
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  ImagePlus,
  Keyboard,
  ListChecks,
  Mic,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  BENGALI_KAR_SIGNS,
  QUIZ_OPTION_LABELS,
  createEmptyQuizOption,
  extractAnswerTilesFromAnswer,
  getQuizAnswerWordSlots,
  hasOptionPronunciation,
  hasQuestionPronunciation,
  parseAnswerTilesInput,
  sanitizeAnswerTilesList,
  type QuizLeaderboardEntry,
  type QuizOptionIndex,
  type QuizOptionItem,
  type QuizQuestionInput,
  type QuizQuestionItem,
  type QuizQuestionType,
} from '../types/quiz';
import { toBengaliDigits } from '../utils/bengali';
import { playQuizPronunciation, stopQuizAudio } from '../utils/quizAudio';
import {
  MAX_OPTION_AUDIO_CHARS,
  MAX_OPTION_IMAGE_CHARS,
  MAX_QUESTION_AUDIO_CHARS,
  MAX_QUESTION_IMAGE_CHARS,
  compressQuizImage,
  encodeQuizAudioBlob,
  pickQuizAudioMimeType,
} from '../utils/quizMedia';

interface QuizAdminViewProps {
  questions: QuizQuestionItem[];
  todayLeaderboardEntries: QuizLeaderboardEntry[];
  todayDateKey: string;
  onAddQuestion: (params: QuizQuestionInput) => Promise<void>;
  onUpdateQuestion: (params: QuizQuestionInput & { id: string }) => Promise<void>;
  onDeleteQuestion: (id: string) => Promise<void>;
  onResetAllTodayPlays: () => Promise<void>;
  onResetSingleUserPlay: (entryId: string) => Promise<void>;
}

type RecordTarget = 'question' | QuizOptionIndex | null;
type QuestionCategory = 'mcq_text' | 'mcq_image' | 'text_tile';
type AdminTab = QuestionCategory | 'saved';
type SavedFilter = 'all' | QuestionCategory;

function createDefaultOptions(): [
  QuizOptionItem,
  QuizOptionItem,
  QuizOptionItem,
  QuizOptionItem,
] {
  return [
    createEmptyQuizOption(),
    createEmptyQuizOption(),
    createEmptyQuizOption(),
    createEmptyQuizOption(),
  ];
}

function getQuestionCategory(item: QuizQuestionItem): QuestionCategory {
  if (item.questionType === 'text') return 'text_tile';
  const hasOptionImage = item.options.some(
    (opt) => opt.imageDataUrl.length >= 20
  );
  return hasOptionImage ? 'mcq_image' : 'mcq_text';
}

function getCategoryLabel(category: QuestionCategory): string {
  if (category === 'mcq_text') return 'প্রশ্ন দেখে উত্তর';
  if (category === 'mcq_image') return 'ছবি সিলেক্ট';
  return 'লিখা';
}

export default function QuizAdminView({
  questions,
  todayLeaderboardEntries,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  onResetAllTodayPlays,
  onResetSingleUserPlay,
}: QuizAdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('mcq_text');
  const [savedFilter, setSavedFilter] = useState<SavedFilter>('all');
  const [showPlayersList, setShowPlayersList] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [answerTiles, setAnswerTiles] = useState<string[]>([]);
  const [tileInputText, setTileInputText] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [questionReadAloud, setQuestionReadAloud] = useState(true);
  const [questionPronunciation, setQuestionPronunciation] = useState('');
  const [questionImage, setQuestionImage] = useState('');
  const [questionAudio, setQuestionAudio] = useState('');

  const [options, setOptions] = useState<
    [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem]
  >(createDefaultOptions);
  const [correctIndex, setCorrectIndex] = useState<QuizOptionIndex>(0);

  const [recordingTarget, setRecordingTarget] = useState<RecordTarget>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isConfirmingResetAll, setIsConfirmingResetAll] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const activeTargetRef = useRef<RecordTarget>(null);

  const stopActiveRecorder = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    audioChunksRef.current = [];
    activeTargetRef.current = null;
    setRecordingTarget(null);
  };

  useEffect(() => {
    return () => {
      stopActiveRecorder();
      stopQuizAudio();
    };
  }, []);

  const resetForm = () => {
    stopActiveRecorder();
    stopQuizAudio();
    setEditingId(null);
    setExpectedAnswer('');
    setAnswerTiles([]);
    setTileInputText('');
    setQuestionText('');
    setQuestionReadAloud(true);
    setQuestionPronunciation('');
    setQuestionImage('');
    setQuestionAudio('');
    setOptions(createDefaultOptions());
    setCorrectIndex(0);
  };

  const handleTabChange = (tab: AdminTab) => {
    if (recordingTarget !== null) {
      stopActiveRecorder();
    }
    if (editingId && tab !== 'saved') {
      resetForm();
    }
    setActiveTab(tab);
    setFeedback(null);
  };

  const updateOption = (
    index: QuizOptionIndex,
    patch: Partial<QuizOptionItem>
  ) => {
    setOptions((prev) => {
      const next = [...prev] as [
        QuizOptionItem,
        QuizOptionItem,
        QuizOptionItem,
        QuizOptionItem,
      ];
      next[index] = { ...next[index], ...patch };
      return next;
    });
    if (feedback) setFeedback(null);
  };

  const handleStartEdit = (item: QuizQuestionItem) => {
    stopActiveRecorder();
    stopQuizAudio();
    const category = getQuestionCategory(item);
    setEditingId(item.id);
    setActiveTab(category);
    setExpectedAnswer(item.expectedAnswer);
    setAnswerTiles(
      item.answerTiles.length > 0
        ? [...item.answerTiles]
        : item.questionType === 'text'
          ? extractAnswerTilesFromAnswer(item.expectedAnswer)
          : []
    );
    setTileInputText('');
    setQuestionText(item.question);
    setQuestionReadAloud(item.questionReadAloud);
    setQuestionPronunciation(item.questionPronunciation);
    setQuestionImage(item.questionImage);
    setQuestionAudio(item.questionAudio);
    setOptions(
      item.options.map((opt) => ({ ...opt })) as [
        QuizOptionItem,
        QuizOptionItem,
        QuizOptionItem,
        QuizOptionItem,
      ]
    );
    setCorrectIndex(item.correctIndex);
    setFeedback(null);
  };

  const handleQuestionImageUpload = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const dataUrl = await compressQuizImage(
        file,
        720,
        MAX_QUESTION_IMAGE_CHARS
      );
      setQuestionImage(dataUrl);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি যোগ করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleOptionImageUpload = async (
    index: QuizOptionIndex,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const dataUrl = await compressQuizImage(
        file,
        480,
        MAX_OPTION_IMAGE_CHARS
      );
      updateOption(index, { imageDataUrl: dataUrl });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'অপশনের ছবি যোগ করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleAudioFileUpload = async (
    target: 'question' | QuizOptionIndex,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const maxChars =
      target === 'question' ? MAX_QUESTION_AUDIO_CHARS : MAX_OPTION_AUDIO_CHARS;

    setIsBusy(true);
    setFeedback(null);
    try {
      const dataUrl = await encodeQuizAudioBlob(file, maxChars);
      if (target === 'question') {
        setQuestionAudio(dataUrl);
        setQuestionReadAloud(true);
      } else {
        updateOption(target, { audioDataUrl: dataUrl, readAloud: true });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'অডিও যোগ করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleRecording = async (target: 'question' | QuizOptionIndex) => {
    if (recordingTarget === target) {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
      return;
    }

    if (recordingTarget !== null) {
      stopActiveRecorder();
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setFeedback({
        type: 'error',
        message: 'এই ব্রাউজারে রেকর্ড করা যাচ্ছে না।',
      });
      return;
    }

    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickQuizAudioMimeType();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24000,
      });

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      activeTargetRef.current = target;
      setRecordingTarget(target);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalTarget = activeTargetRef.current;
        const blob = new Blob(audioChunksRef.current, {
          type: mimeType || 'audio/webm',
        });

        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        audioChunksRef.current = [];
        activeTargetRef.current = null;
        setRecordingTarget(null);

        if (blob.size < 200 || finalTarget === null) return;

        const maxChars =
          finalTarget === 'question'
            ? MAX_QUESTION_AUDIO_CHARS
            : MAX_OPTION_AUDIO_CHARS;

        void encodeQuizAudioBlob(blob, maxChars)
          .then((dataUrl) => {
            if (finalTarget === 'question') {
              setQuestionAudio(dataUrl);
              setQuestionReadAloud(true);
            } else {
              updateOption(finalTarget, {
                audioDataUrl: dataUrl,
                readAloud: true,
              });
            }
          })
          .catch((err) => {
            setFeedback({
              type: 'error',
              message:
                err instanceof Error
                  ? err.message
                  : 'ভয়েস সংরক্ষণ করা যায়নি।',
            });
          });
      };

      recorder.start();
    } catch {
      stopActiveRecorder();
      setFeedback({
        type: 'error',
        message: 'মাইক্রোফোনের অনুমতি পাওয়া যায়নি।',
      });
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (activeTab === 'saved') return;

    if (recordingTarget !== null) {
      setFeedback({
        type: 'error',
        message: 'আগে চলমান রেকর্ডিং বন্ধ করুন।',
      });
      return;
    }

    const cleanQuestion = questionText.trim();
    if (!cleanQuestion && questionImage.length < 20) {
      setFeedback({
        type: 'error',
        message: 'প্রশ্ন লিখুন অথবা ছবি দিন।',
      });
      return;
    }

    const mappedQuestionType: QuizQuestionType =
      activeTab === 'text_tile' ? 'text' : 'mcq';

    const cleanExpectedAnswer = expectedAnswer.trim();
    const effectiveAnswerTiles =
      mappedQuestionType === 'text'
        ? answerTiles.length > 0
          ? sanitizeAnswerTilesList(answerTiles)
          : extractAnswerTilesFromAnswer(cleanExpectedAnswer)
        : [];

    if (activeTab === 'text_tile') {
      if (!cleanExpectedAnswer) {
        setFeedback({
          type: 'error',
          message: 'সঠিক উত্তরটি লিখুন।',
        });
        return;
      }
      const requiredTokens = getQuizAnswerWordSlots(
        cleanExpectedAnswer,
        effectiveAnswerTiles
      ).flat();
      const tileSet = new Set(
        effectiveAnswerTiles.map((t) => t.normalize('NFC').toLowerCase())
      );
      const missingTokens = requiredTokens.filter(
        (tok) => !tileSet.has(tok.normalize('NFC').toLowerCase())
      );
      if (missingTokens.length > 0) {
        setFeedback({
          type: 'error',
          message: `বাকি থাকা বর্ণ যোগ করুন: ${Array.from(new Set(missingTokens)).join(', ')}`,
        });
        return;
      }
    } else if (activeTab === 'mcq_image') {
      for (let i = 0; i < 4; i++) {
        if (options[i].imageDataUrl.length < 20) {
          setFeedback({
            type: 'error',
            message: `অপশন ${QUIZ_OPTION_LABELS[i]}-তে ছবি দিন।`,
          });
          return;
        }
      }
    } else {
      for (let i = 0; i < 4; i++) {
        if (!options[i].text.trim()) {
          setFeedback({
            type: 'error',
            message: `অপশন ${QUIZ_OPTION_LABELS[i]} লিখুন।`,
          });
          return;
        }
      }
    }

    const payload: QuizQuestionInput = {
      questionType: mappedQuestionType,
      expectedAnswer:
        mappedQuestionType === 'text' ? cleanExpectedAnswer : '',
      answerTiles: effectiveAnswerTiles,
      question: cleanQuestion,
      questionReadAloud: questionReadAloud || questionAudio.length >= 20,
      questionPronunciation: questionPronunciation.trim(),
      questionImage,
      questionAudio,
      options: (mappedQuestionType === 'text'
        ? createDefaultOptions()
        : options.map((opt) => ({
            text: opt.text.trim(),
            readAloud: opt.readAloud || opt.audioDataUrl.length >= 20,
            pronunciation: opt.pronunciation.trim(),
            imageDataUrl: activeTab === 'mcq_text' ? '' : opt.imageDataUrl,
            audioDataUrl: opt.audioDataUrl,
          }))) as [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem],
      correctIndex: mappedQuestionType === 'text' ? 0 : correctIndex,
    };

    const wasEditing = Boolean(editingId);
    setIsBusy(true);
    setFeedback(null);
    try {
      if (editingId) {
        await onUpdateQuestion({ id: editingId, ...payload });
        resetForm();
        setActiveTab('saved');
        setFeedback({ type: 'success', message: 'প্রশ্ন আপডেট হয়েছে।' });
      } else {
        await onAddQuestion(payload);
        resetForm();
        setFeedback({ type: 'success', message: 'প্রশ্ন যোগ হয়েছে।' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : wasEditing
              ? 'আপডেট করা যায়নি।'
              : 'যোগ করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (isBusy) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      await onDeleteQuestion(id);
      if (editingId === id) {
        resetForm();
      }
      setFeedback({ type: 'success', message: 'প্রশ্ন মুছে ফেলা হয়েছে।' });
    } catch {
      setFeedback({ type: 'error', message: 'মুছে ফেলা যায়নি।' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetAllToday = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setResetFeedback(null);
    try {
      await onResetAllTodayPlays();
      setIsConfirmingResetAll(false);
      setShowPlayersList(false);
      setResetFeedback({
        type: 'success',
        message: 'সবাইকে আবার খেলার সুযোগ দেওয়া হয়েছে।',
      });
    } catch {
      setResetFeedback({
        type: 'error',
        message: 'রিসেট করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetOneUser = async (entry: QuizLeaderboardEntry) => {
    if (isBusy) return;
    setIsBusy(true);
    setResetFeedback(null);
    try {
      await onResetSingleUserPlay(entry.id);
      setResetFeedback({
        type: 'success',
        message: `${entry.userName} আবার খেলতে পারবেন।`,
      });
    } catch {
      setResetFeedback({
        type: 'error',
        message: 'রিসেট করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddTileText = () => {
    const parsed = parseAnswerTilesInput(tileInputText);
    if (parsed.length === 0) return;
    setAnswerTiles((prev) => sanitizeAnswerTilesList([...prev, ...parsed]));
    setTileInputText('');
    if (feedback) setFeedback(null);
  };

  const handleToggleKarSign = (sign: string) => {
    setAnswerTiles((prev) => {
      if (prev.includes(sign)) {
        return prev.filter((item) => item !== sign);
      }
      return sanitizeAnswerTilesList([...prev, sign]);
    });
    if (feedback) setFeedback(null);
  };

  const handleExtractTilesFromAnswer = () => {
    const extracted = extractAnswerTilesFromAnswer(expectedAnswer);
    if (extracted.length === 0) return;
    setAnswerTiles((prev) => sanitizeAnswerTilesList([...prev, ...extracted]));
    if (feedback) setFeedback(null);
  };

  const expectedWordSlots = getQuizAnswerWordSlots(expectedAnswer, answerTiles);
  const missingRequiredTiles = (() => {
    if (!expectedAnswer.trim() || answerTiles.length === 0) return [];
    const tileSet = new Set(
      answerTiles.map((t) => t.normalize('NFC').toLowerCase())
    );
    const missing: string[] = [];
    for (const tok of expectedWordSlots.flat()) {
      const key = tok.normalize('NFC').toLowerCase();
      if (!tileSet.has(key) && !missing.includes(tok)) {
        missing.push(tok);
      }
    }
    return missing;
  })();

  const mcqTextCount = questions.filter(
    (q) => getQuestionCategory(q) === 'mcq_text'
  ).length;
  const mcqImageCount = questions.filter(
    (q) => getQuestionCategory(q) === 'mcq_image'
  ).length;
  const textTileCount = questions.filter(
    (q) => getQuestionCategory(q) === 'text_tile'
  ).length;

  const filteredQuestions =
    savedFilter === 'all'
      ? questions
      : questions.filter((q) => getQuestionCategory(q) === savedFilter);

  return (
    <section
      aria-label="কুইজ এডমিন"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-7 flex flex-col gap-5"
    >
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
          কুইজ এডমিন
        </h1>
        <span className="text-xs sm:text-sm font-medium text-slate-500 tabular-nums">
          মোট প্রশ্ন: {toBengaliDigits(questions.length)} টি
        </span>
      </div>

      {/* Compact Daily Reset Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-col gap-2.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 tabular-nums">
            <Users className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <span className="font-medium text-slate-900">
              আজ খেলেছেন: {toBengaliDigits(todayLeaderboardEntries.length)} জন
            </span>
          </div>

          {todayLeaderboardEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPlayersList((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <span>তালিকা</span>
                {showPlayersList ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              {isConfirmingResetAll ? (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleResetAllToday()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>নিশ্চিত</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setIsConfirmingResetAll(false)}
                    className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 cursor-pointer"
                  >
                    বাতিল
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setIsConfirmingResetAll(true);
                    setResetFeedback(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>সবাইকে আবার খেলতে দিন</span>
                </button>
              )}
            </div>
          )}
        </div>

        {showPlayersList && todayLeaderboardEntries.length > 0 && (
          <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden bg-slate-50/40">
            {todayLeaderboardEntries.map((entry) => (
              <div
                key={entry.id}
                className="px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 text-xs">
                  <span className="font-semibold text-slate-900">
                    {entry.userName}
                  </span>
                  <span className="text-slate-500 ml-2 tabular-nums">
                    ({toBengaliDigits(entry.score)} পয়েন্ট)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleResetOneUser(entry)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>রিসেট</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {resetFeedback && (
          <p
            role="status"
            className={`text-xs font-medium ${
              resetFeedback.type === 'success'
                ? 'text-emerald-700'
                : 'text-red-600'
            }`}
          >
            {resetFeedback.message}
          </p>
        )}
      </div>

      {/* 4 Primary Admin Sections */}
      <div
        role="tablist"
        aria-label="কুইজ এডমিন বিভাগ"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-slate-100 border border-slate-200"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mcq_text'}
          onClick={() => handleTabChange('mcq_text')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'mcq_text'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ListChecks className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>প্রশ্ন দেখে উত্তর</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mcq_image'}
          onClick={() => handleTabChange('mcq_image')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'mcq_image'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>ছবি সিলেক্ট</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'text_tile'}
          onClick={() => handleTabChange('text_tile')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'text_tile'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Keyboard className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>লিখা</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'saved'}
          onClick={() => handleTabChange('saved')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'saved'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>জমা প্রশ্ন ({toBengaliDigits(questions.length)})</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'saved' ? (
        /* Saved Questions View */
        <div className="flex flex-col gap-3.5">
          {/* Category Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `সব (${toBengaliDigits(questions.length)})` },
                {
                  key: 'mcq_text',
                  label: `প্রশ্ন দেখে উত্তর (${toBengaliDigits(mcqTextCount)})`,
                },
                {
                  key: 'mcq_image',
                  label: `ছবি সিলেক্ট (${toBengaliDigits(mcqImageCount)})`,
                },
                {
                  key: 'text_tile',
                  label: `লিখা (${toBengaliDigits(textTileCount)})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setSavedFilter(f.key)}
                className={`px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  savedFilter === f.key
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {feedback && (
            <p
              role="status"
              className={`text-xs sm:text-sm font-medium ${
                feedback.type === 'success'
                  ? 'text-emerald-700'
                  : 'text-red-600'
              }`}
            >
              {feedback.message}
            </p>
          )}

          {filteredQuestions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              এখানে কোনো জমা রাখা প্রশ্ন নেই।
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredQuestions.map((item, qIndex) => {
                const category = getQuestionCategory(item);
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-indigo-700">
                            {getCategoryLabel(category)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                            {toBengaliDigits(qIndex + 1)}.{' '}
                            {item.question || 'ছবির প্রশ্ন'}
                          </h3>
                          {hasQuestionPronunciation(item) && (
                            <button
                              type="button"
                              onClick={() =>
                                playQuizPronunciation({
                                  audioDataUrl: item.questionAudio,
                                  readAloud: item.questionReadAloud,
                                  pronunciationText: item.questionPronunciation,
                                  fallbackText: item.question,
                                })
                              }
                              aria-label="প্রশ্ন শুনুন"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-medium cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" aria-hidden="true" />
                              <span>শুনুন</span>
                            </button>
                          )}
                        </div>

                        {item.questionImage && (
                          <img
                            src={item.questionImage}
                            alt="প্রশ্নের ছবি"
                            className="max-h-24 w-fit rounded-lg border border-slate-200 object-contain"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStartEdit(item)}
                          aria-label="এডিট করুন"
                          className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item.id)}
                          aria-label="মুছুন"
                          className="w-9 h-9 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {category === 'text_tile' ? (
                      <div className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 text-xs sm:text-sm text-emerald-950 flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <Check
                            className="w-4 h-4 text-emerald-600 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            উত্তর:{' '}
                            <strong className="font-semibold">
                              {item.expectedAnswer}
                            </strong>
                          </span>
                        </div>
                        {item.answerTiles.length > 0 && (
                          <p className="text-xs text-emerald-900/80 pl-6">
                            বর্ণ: {item.answerTiles.join(' · ')}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {item.options.map((opt, optIdx) => {
                          const isCorrect = item.correctIndex === optIdx;
                          const optSpeak = hasOptionPronunciation(opt);
                          return (
                            <div
                              key={optIdx}
                              className={`px-3 py-2 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${
                                isCorrect
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold shrink-0">
                                  {QUIZ_OPTION_LABELS[optIdx]}.
                                </span>
                                {opt.imageDataUrl && (
                                  <img
                                    src={opt.imageDataUrl}
                                    alt={`অপশন ${QUIZ_OPTION_LABELS[optIdx]}`}
                                    className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0"
                                  />
                                )}
                                <span className="truncate">
                                  {opt.text || 'ছবি'}
                                </span>
                              </div>

                              {optSpeak && (
                                <Volume2
                                  className="w-3.5 h-3.5 text-indigo-600 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Create / Edit Form for the Selected Category */
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              {editingId
                ? `${getCategoryLabel(activeTab)} · পরিবর্তন`
                : getCategoryLabel(activeTab)}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFeedback(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>বাতিল</span>
              </button>
            )}
          </div>

          {/* Question Text, Image & Pronunciation */}
          <div className="flex flex-col gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
              প্রশ্ন
              <textarea
                rows={2}
                maxLength={500}
                value={questionText}
                onChange={(e) => {
                  setQuestionText(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder={
                  activeTab === 'mcq_image'
                    ? 'যেমন: নিচের কোনটি আম?'
                    : 'প্রশ্ন লিখুন...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm sm:text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 resize-y"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{questionImage ? 'ছবি বদল' : 'ছবি'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={isBusy}
                  onChange={(e) => void handleQuestionImageUpload(e)}
                />
              </label>

              <button
                type="button"
                onClick={() => setQuestionReadAloud((prev) => !prev)}
                aria-pressed={questionReadAloud}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  questionReadAloud
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{questionReadAloud ? 'পড়া চালু' : 'পড়া বন্ধ'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleRecording('question')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  recordingTarget === 'question'
                    ? 'border-red-400 bg-red-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {recordingTarget === 'question' ? (
                  <>
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>বন্ধ</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>রেকর্ড</span>
                  </>
                )}
              </button>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>অডিও</span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  disabled={isBusy}
                  onChange={(e) => void handleAudioFileUpload('question', e)}
                />
              </label>
            </div>

            {questionImage && (
              <div className="relative inline-flex w-fit">
                <img
                  src={questionImage}
                  alt="প্রশ্নের ছবি"
                  className="max-h-36 rounded-xl border border-slate-200 object-contain bg-white"
                />
                <button
                  type="button"
                  onClick={() => setQuestionImage('')}
                  aria-label="প্রশ্নের ছবি সরান"
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {(questionReadAloud || questionAudio) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={300}
                  value={questionPronunciation}
                  onChange={(e) => setQuestionPronunciation(e.target.value)}
                  placeholder="ভিন্ন উচ্চারণ (ঐচ্ছিক)"
                  className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() =>
                    playQuizPronunciation({
                      audioDataUrl: questionAudio,
                      readAloud: questionReadAloud,
                      pronunciationText: questionPronunciation,
                      fallbackText: questionText,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-800 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>শুনুন</span>
                </button>
                {questionAudio && (
                  <button
                    type="button"
                    onClick={() => setQuestionAudio('')}
                    className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>মুছুন</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {activeTab === 'text_tile' ? (
            /* Mode 3: লিখা (Tile Answer Builder) */
            <div className="flex flex-col gap-4 p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
                সঠিক উত্তর
                <input
                  type="text"
                  maxLength={200}
                  value={expectedAnswer}
                  onChange={(e) => {
                    setExpectedAnswer(e.target.value);
                    if (feedback) setFeedback(null);
                  }}
                  placeholder="যেমন: ঢাকা বা সোনার বাংলা"
                  className="w-full h-11 px-3.5 rounded-xl border border-emerald-300 bg-white text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              {expectedWordSlots.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-[11px] font-medium text-emerald-900 tabular-nums">
                    দাগ ({expectedWordSlots.map((w) => toBengaliDigits(w.length)).join(' + ')}):
                  </span>
                  {expectedWordSlots.map((chars, wordIdx) => (
                    <div key={wordIdx} className="flex items-center gap-1">
                      {chars.map((_, chIdx) => (
                        <span
                          key={chIdx}
                          className="w-4 h-4 rounded-t bg-white border-b-2 border-emerald-600 inline-block"
                        />
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-emerald-200/80 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">
                    বর্ণ ও কারচিহ্ন
                  </span>
                  {expectedAnswer.trim() && (
                    <button
                      type="button"
                      onClick={handleExtractTilesFromAnswer}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>উত্তর থেকে আনুন</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={tileInputText}
                    onChange={(e) => setTileInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTileText();
                      }
                    }}
                    placeholder="যেমন: ক, খ, া, ি"
                    className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddTileText}
                    className="inline-flex items-center gap-1 px-4 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>যোগ</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {BENGALI_KAR_SIGNS.map((sign) => {
                    const isAdded = answerTiles.includes(sign);
                    return (
                      <button
                        key={sign}
                        type="button"
                        onClick={() => handleToggleKarSign(sign)}
                        aria-pressed={isAdded}
                        className={`w-9 h-9 rounded-lg border text-base font-bold flex items-center justify-center transition-colors cursor-pointer ${
                          isAdded
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        {sign}
                      </button>
                    );
                  })}
                </div>

                {answerTiles.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                        নির্বাচিত ({toBengaliDigits(answerTiles.length)}টি)
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnswerTiles([])}
                        className="text-[11px] font-medium text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        সব মুছুন
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {answerTiles.map((tile) => (
                        <span
                          key={tile}
                          className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900"
                        >
                          <span>{tile}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAnswerTiles((prev) =>
                                prev.filter((item) => item !== tile)
                              )
                            }
                            aria-label={`${tile} সরান`}
                            className="w-5 h-5 rounded hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {missingRequiredTiles.length > 0 && (
                  <div className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <span>
                      বাকি বর্ণ: <strong>{missingRequiredTiles.join(', ')}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleExtractTilesFromAnswer}
                      className="font-semibold text-amber-950 underline cursor-pointer"
                    >
                      যোগ করুন
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'mcq_image' ? (
            /* Mode 2: ছবি সিলেক্ট (4 Image Options) */
            <div className="flex flex-col gap-3">
              <span className="text-xs sm:text-sm font-medium text-slate-700">
                ৪টি ছবি অপশন (সঠিকটিতে টিক দিন)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {([0, 1, 2, 3] as QuizOptionIndex[]).map((idx) => {
                  const opt = options[idx];
                  const isCorrect = correctIndex === idx;
                  const isRecordingThis = recordingTarget === idx;
                  const isReadEnabled =
                    opt.readAloud || opt.audioDataUrl.length >= 20;

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col gap-2.5 p-3 rounded-xl border transition-colors ${
                        isCorrect
                          ? 'border-emerald-500 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCorrectIndex(idx)}
                          aria-pressed={isCorrect}
                          aria-label={`অপশন ${QUIZ_OPTION_LABELS[idx]} সঠিক`}
                          className={`w-9 h-9 rounded-lg text-sm font-bold shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                            isCorrect
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {isCorrect ? (
                            <Check className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            QUIZ_OPTION_LABELS[idx]
                          )}
                        </button>

                        <input
                          type="text"
                          maxLength={200}
                          value={opt.text}
                          onChange={(e) =>
                            updateOption(idx, { text: e.target.value })
                          }
                          placeholder={`নাম ${QUIZ_OPTION_LABELS[idx]} (ঐচ্ছিক)`}
                          className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>

                      {opt.imageDataUrl ? (
                        <div className="relative flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2">
                          <img
                            src={opt.imageDataUrl}
                            alt={`অপশন ${QUIZ_OPTION_LABELS[idx]} ছবি`}
                            className="max-h-28 w-auto rounded-lg object-contain"
                          />
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                            <label className="px-2 py-1 rounded-md bg-slate-900/85 text-white text-[10px] font-semibold cursor-pointer">
                              বদল
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isBusy}
                                onChange={(e) =>
                                  void handleOptionImageUpload(idx, e)
                                }
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                updateOption(idx, { imageDataUrl: '' })
                              }
                              aria-label="ছবি সরান"
                              className="w-6 h-6 rounded-md bg-red-600 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="min-h-[84px] rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 flex flex-col items-center justify-center gap-1 text-xs font-medium text-slate-600 cursor-pointer transition-colors">
                          <ImagePlus
                            className="w-5 h-5 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>ছবি যোগ করুন</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isBusy}
                            onChange={(e) => void handleOptionImageUpload(idx, e)}
                          />
                        </label>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateOption(idx, { readAloud: !opt.readAloud })
                          }
                          aria-pressed={isReadEnabled}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                            isReadEnabled
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Volume2 className="w-3 h-3" aria-hidden="true" />
                          <span>{isReadEnabled ? 'পড়া চালু' : 'পড়া'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleRecording(idx)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                            isRecordingThis
                              ? 'border-red-400 bg-red-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {isRecordingThis ? (
                            <>
                              <Square className="w-3 h-3" aria-hidden="true" />
                              <span>বন্ধ</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3 h-3" aria-hidden="true" />
                              <span>রেকর্ড</span>
                            </>
                          )}
                        </button>
                      </div>

                      {isReadEnabled && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={200}
                            value={opt.pronunciation}
                            onChange={(e) =>
                              updateOption(idx, {
                                pronunciation: e.target.value,
                              })
                            }
                            placeholder="উচ্চারণ (ঐচ্ছিক)"
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              playQuizPronunciation({
                                audioDataUrl: opt.audioDataUrl,
                                readAloud: opt.readAloud,
                                pronunciationText: opt.pronunciation,
                                fallbackText: opt.text,
                              })
                            }
                            aria-label={`অপশন ${QUIZ_OPTION_LABELS[idx]} শুনুন`}
                            className="w-8 h-8 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          {opt.audioDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateOption(idx, { audioDataUrl: '' })
                              }
                              aria-label="অডিও মুছুন"
                              className="w-8 h-8 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Mode 1: প্রশ্ন দেখে উত্তর (4 Text Options) */
            <div className="flex flex-col gap-3">
              <span className="text-xs sm:text-sm font-medium text-slate-700">
                ৪টি অপশন (সঠিকটিতে টিক দিন)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {([0, 1, 2, 3] as QuizOptionIndex[]).map((idx) => {
                  const opt = options[idx];
                  const isCorrect = correctIndex === idx;
                  const isRecordingThis = recordingTarget === idx;
                  const isReadEnabled =
                    opt.readAloud || opt.audioDataUrl.length >= 20;

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col gap-2.5 p-3 rounded-xl border transition-colors ${
                        isCorrect
                          ? 'border-emerald-500 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCorrectIndex(idx)}
                          aria-pressed={isCorrect}
                          aria-label={`অপশন ${QUIZ_OPTION_LABELS[idx]} সঠিক`}
                          className={`w-9 h-9 rounded-lg text-sm font-bold shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                            isCorrect
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {isCorrect ? (
                            <Check className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            QUIZ_OPTION_LABELS[idx]
                          )}
                        </button>

                        <input
                          type="text"
                          maxLength={200}
                          value={opt.text}
                          onChange={(e) =>
                            updateOption(idx, { text: e.target.value })
                          }
                          placeholder={`অপশন ${QUIZ_OPTION_LABELS[idx]}`}
                          className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateOption(idx, { readAloud: !opt.readAloud })
                          }
                          aria-pressed={isReadEnabled}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                            isReadEnabled
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Volume2 className="w-3 h-3" aria-hidden="true" />
                          <span>{isReadEnabled ? 'পড়া চালু' : 'পড়া'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleRecording(idx)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                            isRecordingThis
                              ? 'border-red-400 bg-red-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {isRecordingThis ? (
                            <>
                              <Square className="w-3 h-3" aria-hidden="true" />
                              <span>বন্ধ</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3 h-3" aria-hidden="true" />
                              <span>রেকর্ড</span>
                            </>
                          )}
                        </button>
                      </div>

                      {isReadEnabled && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={200}
                            value={opt.pronunciation}
                            onChange={(e) =>
                              updateOption(idx, {
                                pronunciation: e.target.value,
                              })
                            }
                            placeholder="উচ্চারণ (ঐচ্ছিক)"
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              playQuizPronunciation({
                                audioDataUrl: opt.audioDataUrl,
                                readAloud: opt.readAloud,
                                pronunciationText: opt.pronunciation,
                                fallbackText: opt.text,
                              })
                            }
                            aria-label={`অপশন ${QUIZ_OPTION_LABELS[idx]} শুনুন`}
                            className="w-8 h-8 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          {opt.audioDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateOption(idx, { audioDataUrl: '' })
                              }
                              aria-label="অডিও মুছুন"
                              className="w-8 h-8 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {feedback && (
            <p
              role="status"
              className={`text-xs sm:text-sm font-medium ${
                feedback.type === 'success'
                  ? 'text-emerald-700'
                  : 'text-red-600'
              }`}
            >
              {feedback.message}
            </p>
          )}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {editingId ? (
                <Save className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{editingId ? 'আপডেট করুন' : 'যোগ করুন'}</span>
            </button>
          </div>
        </form>
      )}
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

    function isValidQuizQuestion(data) {
      return data.keys().hasAll([
          'question', 'optionA', 'optionB', 'optionC', 'optionD',
          'correctIndex', 'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'questionType', 'expectedAnswer', 'answerTiles',
          'question', 'questionReadAloud', 'questionPronunciation', 'questionImage', 'questionAudio',
          'optionA', 'optionAReadAloud', 'optionAPronunciation', 'optionAImage', 'optionAAudio',
          'optionB', 'optionBReadAloud', 'optionBPronunciation', 'optionBImage', 'optionBAudio',
          'optionC', 'optionCReadAloud', 'optionCPronunciation', 'optionCImage', 'optionCAudio',
          'optionD', 'optionDReadAloud', 'optionDPronunciation', 'optionDImage', 'optionDAudio',
          'correctIndex', 'createdAt', 'updatedAt'
        ]) &&
        (!('questionType' in data) || (data.questionType is string && data.questionType in ['mcq', 'text'])) &&
        (!('expectedAnswer' in data) || (data.expectedAnswer is string && data.expectedAnswer.size() <= 200)) &&
        (!('answerTiles' in data) || (data.answerTiles is list && data.answerTiles.size() <= 40 && (data.answerTiles.size() == 0 || (data.answerTiles[0] is string && data.answerTiles[0].size() <= 16)))) &&
        data.question is string && data.question.size() <= 500 &&
        (!('questionReadAloud' in data) || data.questionReadAloud is bool) &&
        (!('questionPronunciation' in data) || (data.questionPronunciation is string && data.questionPronunciation.size() <= 300)) &&
        (!('questionImage' in data) || (data.questionImage is string && data.questionImage.size() <= 160000)) &&
        (!('questionAudio' in data) || (data.questionAudio is string && data.questionAudio.size() <= 110000)) &&
        (data.question.size() >= 1 || ('questionImage' in data && data.questionImage.size() >= 20)) &&
        data.optionA is string && data.optionA.size() <= 200 &&
        (!('optionAReadAloud' in data) || data.optionAReadAloud is bool) &&
        (!('optionAPronunciation' in data) || (data.optionAPronunciation is string && data.optionAPronunciation.size() <= 200)) &&
        (!('optionAImage' in data) || (data.optionAImage is string && data.optionAImage.size() <= 110000)) &&
        (!('optionAAudio' in data) || (data.optionAAudio is string && data.optionAAudio.size() <= 85000)) &&
        data.optionB is string && data.optionB.size() <= 200 &&
        (!('optionBReadAloud' in data) || data.optionBReadAloud is bool) &&
        (!('optionBPronunciation' in data) || (data.optionBPronunciation is string && data.optionBPronunciation.size() <= 200)) &&
        (!('optionBImage' in data) || (data.optionBImage is string && data.optionBImage.size() <= 110000)) &&
        (!('optionBAudio' in data) || (data.optionBAudio is string && data.optionBAudio.size() <= 85000)) &&
        data.optionC is string && data.optionC.size() <= 200 &&
        (!('optionCReadAloud' in data) || data.optionCReadAloud is bool) &&
        (!('optionCPronunciation' in data) || (data.optionCPronunciation is string && data.optionCPronunciation.size() <= 200)) &&
        (!('optionCImage' in data) || (data.optionCImage is string && data.optionCImage.size() <= 110000)) &&
        (!('optionCAudio' in data) || (data.optionCAudio is string && data.optionCAudio.size() <= 85000)) &&
        data.optionD is string && data.optionD.size() <= 200 &&
        (!('optionDReadAloud' in data) || data.optionDReadAloud is bool) &&
        (!('optionDPronunciation' in data) || (data.optionDPronunciation is string && data.optionDPronunciation.size() <= 200)) &&
        (!('optionDImage' in data) || (data.optionDImage is string && data.optionDImage.size() <= 110000)) &&
        (!('optionDAudio' in data) || (data.optionDAudio is string && data.optionDAudio.size() <= 85000)) &&
        (
          ('questionType' in data && data.questionType == 'text' && 'expectedAnswer' in data && data.expectedAnswer.size() >= 1) ||
          (
            (!('questionType' in data) || data.questionType == 'mcq') &&
            (data.optionA.size() >= 1 || ('optionAImage' in data && data.optionAImage.size() >= 20)) &&
            (data.optionB.size() >= 1 || ('optionBImage' in data && data.optionBImage.size() >= 20)) &&
            (data.optionC.size() >= 1 || ('optionCImage' in data && data.optionCImage.size() >= 20)) &&
            (data.optionD.size() >= 1 || ('optionDImage' in data && data.optionDImage.size() >= 20))
          )
        ) &&
        data.correctIndex is number && data.correctIndex in [0, 1, 2, 3] &&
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
      allow create: if isValidId(questionId) &&
        isValidQuizQuestion(incoming()) &&
        incoming().createdAt == request.time &&
        incoming().updatedAt == request.time;
      allow update: if isValidId(questionId) &&
        isValidQuizQuestion(incoming()) &&
        incoming().createdAt == existing().createdAt &&
        incoming().updatedAt == request.time &&
        incoming().diff(existing()).affectedKeys().hasOnly([
          'questionType', 'expectedAnswer', 'answerTiles',
          'question', 'questionReadAloud', 'questionPronunciation', 'questionImage', 'questionAudio',
          'optionA', 'optionAReadAloud', 'optionAPronunciation', 'optionAImage', 'optionAAudio',
          'optionB', 'optionBReadAloud', 'optionBPronunciation', 'optionBImage', 'optionBAudio',
          'optionC', 'optionCReadAloud', 'optionCPronunciation', 'optionCImage', 'optionCAudio',
          'optionD', 'optionDReadAloud', 'optionDPronunciation', 'optionDImage', 'optionDAudio',
          'correctIndex', 'updatedAt'
        ]);
      allow delete: if isValidId(questionId);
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

## 6. Launcher Button & Host App Wiring (`AdminPanel` / `App.tsx`)

### 6.1 Admin Panel `"কুইজ গেইম"` Button JSX

Place inside your Admin Dashboard button grid:

```tsx
import { Trophy } from 'lucide-react';

<button
  type="button"
  onClick={() => onOpenQuizAdmin()}
  className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
>
  <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
    <Trophy className="w-9 h-9" aria-hidden="true" />
  </span>
  <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
    কুইজ গেইম
  </span>
</button>
```

### 6.2 Host State & Subscriptions Snippet

```tsx
import { useEffect, useState } from 'react';
import QuizAdminView from './components/QuizAdminView';
import {
  addQuizQuestionToFirestore,
  deleteQuizQuestionFromFirestore,
  resetQuizLeaderboardEntryFromFirestore,
  resetTodayQuizLeaderboardFromFirestore,
  subscribeQuizQuestions,
  subscribeTodayQuizLeaderboard,
  updateQuizQuestionInFirestore,
} from './services/quizFirestoreService';
import {
  getDhakaDateKey,
  type QuizLeaderboardEntry,
  type QuizQuestionItem,
} from './types/quiz';

// Inside your root/Admin component:
const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
const [todayDateKey, setTodayDateKey] = useState<string>(() => getDhakaDateKey());
const [quizLeaderboard, setQuizLeaderboard] = useState<QuizLeaderboardEntry[]>([]);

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
  const unsubLeaderboard = subscribeTodayQuizLeaderboard(
    todayDateKey,
    setQuizLeaderboard,
    console.error
  );
  return () => {
    unsubQuestions();
    unsubLeaderboard();
  };
}, [todayDateKey]);

// Render when the Admin "কুইজ গেইম" button is active:
<QuizAdminView
  questions={quizQuestions}
  todayLeaderboardEntries={quizLeaderboard}
  todayDateKey={todayDateKey}
  onAddQuestion={addQuizQuestionToFirestore}
  onUpdateQuestion={updateQuizQuestionInFirestore}
  onDeleteQuestion={deleteQuizQuestionFromFirestore}
  onResetAllTodayPlays={async () => {
    await resetTodayQuizLeaderboardFromFirestore(todayDateKey);
  }}
  onResetSingleUserPlay={resetQuizLeaderboardEntryFromFirestore}
/>
```
