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
