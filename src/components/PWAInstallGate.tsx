import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Share,
  Smartphone,
  WifiOff,
  Zap,
} from 'lucide-react';
import { APP_PUBLIC_URL, type PWAInstallState } from '../hooks/usePWAInstall';
import { toBengaliDigits } from '../utils/bengali';

const TRIPLE_TAP_WINDOW_MS = 900;
const GATE_BYPASS_SESSION_KEY = 'ksa_pwa_gate_bypass_v1';
const INSTALL_WAIT_ACTUAL_MS = 30000;
const INSTALL_WAIT_DISPLAY_SECONDS = 30;

const PROGRESS_WIDTH_CLASSES = [
  'w-0',
  'w-[10%]',
  'w-[20%]',
  'w-[30%]',
  'w-[40%]',
  'w-[50%]',
  'w-[60%]',
  'w-[70%]',
  'w-[80%]',
  'w-[90%]',
  'w-full',
] as const;

const CODE_RAIN_CHARS =
  '01{}[]()<>/=+-*#@$;:&_KSA0123456789ABCDEF';

function FallingCodeRain() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fontSize = 15;
    let width = 0;
    let height = 0;
    let drops: number[] = [];
    let speeds: number[] = [];

    const setupGrid = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const columns = Math.max(12, Math.floor(width / fontSize));
      const rowsCount = Math.ceil(height / fontSize);
      drops = Array.from({ length: columns }, () =>
        Math.floor(Math.random() * -rowsCount)
      );
      speeds = Array.from({ length: columns }, () =>
        0.75 + Math.random() * 0.85
      );

      ctx.fillStyle = 'rgba(2, 6, 23, 1)';
      ctx.fillRect(0, 0, width, height);
    };

    setupGrid();
    window.addEventListener('resize', setupGrid);

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const drawStep = () => {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.16)';
      ctx.fillRect(0, 0, width, height);

      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

      for (let i = 0; i < drops.length; i += 1) {
        const yIdx = Math.floor(drops[i]);
        const x = i * fontSize;
        const y = yIdx * fontSize;

        if (y >= 0 && y <= height + fontSize) {
          const ch =
            CODE_RAIN_CHARS[Math.floor(Math.random() * CODE_RAIN_CHARS.length)];
          const isBrightLead = Math.random() > 0.25;
          ctx.fillStyle = isBrightLead ? '#a7f3d0' : '#34d399';
          ctx.fillText(ch, x, y);

          if (y - fontSize >= 0) {
            const trailChar =
              CODE_RAIN_CHARS[
                Math.floor(Math.random() * CODE_RAIN_CHARS.length)
              ];
            ctx.fillStyle = 'rgba(16, 185, 129, 0.72)';
            ctx.fillText(trailChar, x, y - fontSize);
          }
        }

        drops[i] += speeds[i];
        if (drops[i] * fontSize > height && Math.random() > 0.94) {
          drops[i] = Math.floor(Math.random() * -14);
        }
      }
    };

    if (reducedMotion) {
      for (let n = 0; n < 35; n += 1) {
        drawStep();
      }
      return () => {
        window.removeEventListener('resize', setupGrid);
      };
    }

    let rafId = 0;
    let lastFrameTime = 0;
    const frameInterval = 42;

    const tick = (now: number) => {
      if (now - lastFrameTime >= frameInterval) {
        lastFrameTime = now;
        drawStep();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', setupGrid);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none opacity-85"
    />
  );
}

export function readPwaGateBypass(): boolean {
  try {
    return window.sessionStorage.getItem(GATE_BYPASS_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function writePwaGateBypass(): void {
  try {
    window.sessionStorage.setItem(GATE_BYPASS_SESSION_KEY, '1');
  } catch {
    // Ignore storage failures
  }
}

interface PWAInstallGateProps {
  pwa: PWAInstallState;
  onBypass: () => void;
}

export default function PWAInstallGate({ pwa, onBypass }: PWAInstallGateProps) {
  const { isAppInstalled, installStatus, isIOS, install } = pwa;
  const [showManualSteps, setShowManualSteps] = useState(false);
  const [isCountdownRunning, setIsCountdownRunning] = useState(false);
  const [displaySeconds, setDisplaySeconds] = useState(
    INSTALL_WAIT_DISPLAY_SECONDS
  );
  const tapTimestampsRef = useRef<number[]>([]);
  const countdownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
    };
  }, []);

  const startInstallCountdown = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
    }

    const startMs = Date.now();
    setDisplaySeconds(INSTALL_WAIT_DISPLAY_SECONDS);
    setIsCountdownRunning(true);

    countdownTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startMs;
      const remainingMs = Math.max(0, INSTALL_WAIT_ACTUAL_MS - elapsed);

      if (remainingMs === 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setDisplaySeconds(0);
        setIsCountdownRunning(false);
        return;
      }

      const nextDisplay = Math.min(
        INSTALL_WAIT_DISPLAY_SECONDS,
        Math.ceil(
          (remainingMs / INSTALL_WAIT_ACTUAL_MS) * INSTALL_WAIT_DISPLAY_SECONDS
        )
      );
      setDisplaySeconds(nextDisplay);
    }, 200);
  };

  const handleScreenPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a')) {
      return;
    }

    const now = Date.now();
    const recent = tapTimestampsRef.current.filter(
      (ts) => now - ts <= TRIPLE_TAP_WINDOW_MS
    );
    recent.push(now);

    if (recent.length >= 3) {
      tapTimestampsRef.current = [];
      writePwaGateBypass();
      onBypass();
      return;
    }

    tapTimestampsRef.current = recent;
  };

  const handleInstallClick = async () => {
    const result = await install();
    if (result.started) {
      startInstallCountdown();
      return;
    }
    if (result.needsManualGuide) {
      setShowManualSteps(true);
    }
  };

  const installed = isAppInstalled || installStatus === 'installed';
  const showInstalledPage = installed && !isCountdownRunning;
  const showInstallingCountdown =
    !showInstalledPage &&
    (isCountdownRunning || installStatus === 'installing');
  const progressStep = Math.max(
    0,
    Math.min(
      10,
      Math.round(
        ((INSTALL_WAIT_DISPLAY_SECONDS - displaySeconds) /
          INSTALL_WAIT_DISPLAY_SECONDS) *
          10
      )
    )
  );
  const progressWidthClass = PROGRESS_WIDTH_CLASSES[progressStep] ?? 'w-0';

  return (
    <div
      onPointerDown={handleScreenPointerDown}
      className="relative min-h-app-screen w-full bg-slate-950 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white flex flex-col items-center justify-center px-5 py-10 select-none overflow-y-auto"
    >
      {showInstallingCountdown && <FallingCodeRain />}

      <div
        className={`relative z-10 w-full max-w-sm rounded-3xl border backdrop-blur-xl p-6 sm:p-7 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65)] flex flex-col items-center text-center gap-6 transition-colors ${
          showInstallingCountdown
            ? 'bg-slate-950/80 border-emerald-400/30'
            : 'bg-white/[0.06] border-white/15'
        }`}
      >
        {/* School Emblem & Title */}
        <div className="flex flex-col items-center gap-3.5">
          <div className="w-20 h-20 rounded-[22px] bg-white p-2 shadow-lg ring-1 ring-white/20 flex items-center justify-center">
            <img
              src="/pwa-192x192.png"
              alt="কুড়িঘর শিশু একাডেমী"
              draggable={false}
              className="w-full h-full object-contain rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              কুড়িঘর শিশু একাডেমী
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {showInstalledPage
                ? 'অ্যাপটি আপনার ফোনে ইন্সটল করা আছে। ব্যবহার করতে নিচের বাটন থেকে অ্যাপটি ওপেন করুন।'
                : 'অ্যাপটি ব্যবহার করতে প্রথমে আপনার ডিভাইসে অ্যাপ আকারে ইন্সটল (ডাউনলোড) করুন।'}
            </p>
          </div>
        </div>

        {/* Highlights */}
        {!showInstalledPage && (
          <div className="w-full space-y-2.5 text-left">
            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5">
              <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xs sm:text-sm text-slate-200">
                ব্রাউজার ছাড়াই সরাসরি ও দ্রুত ওপেন হবে
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5">
              <span className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                <WifiOff className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xs sm:text-sm text-slate-200">
                কম ইন্টারনেট বা অফলাইনেও সহজে চলবে
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5">
              <span className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xs sm:text-sm text-slate-200">
                হোম স্ক্রিনে আসল মোবাইল অ্যাপের মতো থাকবে
              </span>
            </div>
          </div>
        )}

        {/* Primary Action */}
        {showInstalledPage ? (
          <div className="w-full space-y-3">
            <div className="flex items-center justify-center gap-2 text-emerald-300 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>ইন্সটল সম্পন্ন হয়েছে</span>
            </div>

            <a
              href={APP_PUBLIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[50px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-[0.98]"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              <span>অ্যাপ ওপেন করুন</span>
            </a>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              অথবা আপনার ফোনের হোম স্ক্রিন থেকে{' '}
              <strong className="text-slate-200">কুড়িঘর শিশু একাডেমী</strong>{' '}
              আইকনে চাপ দিয়ে অ্যাপটি খুলুন।
            </p>
          </div>
        ) : showInstallingCountdown ? (
          <div
            role="status"
            aria-live="polite"
            className="w-full rounded-2xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-3.5 text-emerald-100 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-200">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>অ্যাপ ইন্সটল হচ্ছে...</span>
              </span>
              <span className="inline-flex items-center justify-center rounded-lg bg-emerald-500/25 border border-emerald-400/40 px-2.5 py-0.5 text-sm font-bold text-emerald-200 tabular-nums">
                {toBengaliDigits(displaySeconds)} সেকেন্ড
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full bg-emerald-400 transition-all duration-700 ease-out ${progressWidthClass}`}
              />
            </div>
            <p className="text-[11px] text-emerald-200/80 text-left">
              অনুগ্রহ করে অপেক্ষা করুন, ডাউনলোড ও সেটআপ সম্পন্ন হচ্ছে...
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="w-full min-h-[50px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 shadow-[0_12px_28px_-6px_rgba(16,185,129,0.5)] transition-transform active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Download className="w-5 h-5" aria-hidden="true" />
            <span>অ্যাপ ইন্সটল করুন</span>
          </button>
        )}

        {/* Manual Instructions when browser doesn't expose install prompt */}
        {!showInstalledPage && !showInstallingCountdown && (showManualSteps || isIOS) && (
          <div className="w-full rounded-2xl bg-black/30 border border-white/10 p-4 text-left text-xs text-slate-200 leading-relaxed space-y-2">
            <p className="font-semibold text-white">
              ম্যানুয়ালি ইন্সটল করার নিয়ম:
            </p>
            {isIOS ? (
              <>
                <p>
                  ১. Safari ব্রাউজারের নিচে{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <Share className="w-3.5 h-3.5" aria-hidden="true" />
                    Share
                  </span>{' '}
                  বাটনে ট্যাপ করুন।
                </p>
                <p>
                  ২. নিচে স্ক্রল করে{' '}
                  <strong className="text-white">Add to Home Screen</strong>{' '}
                  নির্বাচন করুন।
                </p>
              </>
            ) : (
              <>
                <p>
                  ১. ব্রাউজারের উপরের ডানদিকের মেনু (<strong>⋮</strong>) খুলুন।
                </p>
                <p>
                  ২. <strong className="text-white">Install app</strong> অথবা{' '}
                  <strong className="text-white">Add to Home screen</strong>{' '}
                  ট্যাপ করে ইন্সটল করুন।
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
