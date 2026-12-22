import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { toBengaliDigits } from '../utils/bengali';

const INITIAL_MS = 5 * 60 * 1000;
const RING_RADIUS = 23;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function ResultCountdownBanner() {
  const [remainingMs, setRemainingMs] = useState(INITIAL_MS);
  const endTimeRef = useRef<number>(Date.now() + INITIAL_MS);
  const lastTenthsRef = useRef<number>(0);

  useEffect(() => {
    endTimeRef.current = Date.now() + INITIAL_MS;
    lastTenthsRef.current = 0;

    let frameId = 0;
    const tick = () => {
      const nextRemaining = Math.max(0, endTimeRef.current - Date.now());
      // Update state whenever the displayed tenth-of-a-second digit changes (or at 0)
      const nextTenthsBucket = Math.floor(nextRemaining / 100);
      if (nextRemaining === 0 || nextTenthsBucket !== lastTenthsRef.current) {
        lastTenthsRef.current = nextTenthsBucket;
        setRemainingMs(nextRemaining);
      }
      if (nextRemaining > 0) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  const isComplete = remainingMs === 0;
  const totalSeconds = Math.floor(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((remainingMs % 1000) / 100);

  const minutesText = toBengaliDigits(String(minutes).padStart(2, '0'));
  const secondsText = toBengaliDigits(String(seconds).padStart(2, '0'));
  const tenthsText = toBengaliDigits(tenths);

  const progress = Math.min(1, Math.max(0, (INITIAL_MS - remainingMs) / INITIAL_MS));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative overflow-hidden w-full max-w-[780px] rounded-3xl border px-4 py-4 sm:px-6 sm:py-5 transition-colors duration-500 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5 ${
        isComplete
          ? 'bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 border-emerald-400/30 text-white shadow-[0_20px_48px_-14px_rgba(6,78,59,0.48),inset_0_1px_0_rgba(255,255,255,0.18)]'
          : 'bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 border-white/12 text-white shadow-[0_22px_50px_-14px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]'
      }`}
    >
      {/* Subtle Ambient Corner Glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full blur-3xl opacity-35 ${
          isComplete ? 'bg-emerald-400' : 'bg-indigo-500'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-14 -left-10 w-40 h-40 rounded-full blur-3xl opacity-25 ${
          isComplete ? 'bg-teal-300' : 'bg-amber-400'
        }`}
      />

      {/* Left: Progress Ring Icon + Status Text */}
      <div className="relative z-10 flex items-center gap-3.5 sm:gap-4 min-w-0">
        {isComplete ? (
          <span className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md text-emerald-200 shadow-inner flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
          </span>
        ) : (
          <div className="relative w-13 h-13 sm:w-14 sm:h-14 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 56 56"
              className="w-13 h-13 sm:w-14 sm:h-14 -rotate-90 drop-shadow-[0_0_8px_rgba(251,191,36,0.28)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="ksaCountdownRing"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#818cf8" />
                </linearGradient>
              </defs>
              <circle
                cx="28"
                cy="28"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="3.5"
              />
              <circle
                cx="28"
                cy="28"
                r={RING_RADIUS}
                fill="none"
                stroke="url(#ksaCountdownRing)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <Clock
              className="w-5 h-5 text-amber-300 absolute"
              aria-hidden="true"
            />
          </div>
        )}

        <div className="min-w-0">
          <p className="text-base sm:text-lg font-bold tracking-tight text-white leading-snug">
            {isComplete
              ? 'এখন আপনার ফলাফল দেখতে পারবেন'
              : 'ফলাফল দেখতে অপেক্ষা করুন...'}
          </p>
        </div>
      </div>

      {/* Right: Premium Segmented Countdown Tiles or Visual Ready Button */}
      <div className="relative z-10 flex items-center justify-center sm:justify-end shrink-0">
        {isComplete ? (
          <button
            type="button"
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-white hover:bg-emerald-50 active:scale-[0.98] text-emerald-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_-6px_rgba(0,0,0,0.35)] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>ফলাফল দেখুন</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <div className="flex items-start gap-1.5 sm:gap-2">
            {/* Minutes */}
            <div className="flex flex-col items-center gap-1">
              <div className="w-13 h-13 sm:w-15 sm:h-15 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center justify-center">
                <span className="text-2xl sm:text-[28px] font-bold tracking-wide tabular-nums leading-none text-white">
                  {minutesText}
                </span>
              </div>
              <span className="text-[10px] font-medium text-white/60">
                মিনিট
              </span>
            </div>

            <span
              aria-hidden="true"
              className="text-xl sm:text-2xl font-bold text-white/40 h-13 sm:h-15 flex items-center leading-none select-none"
            >
              :
            </span>

            {/* Seconds */}
            <div className="flex flex-col items-center gap-1">
              <div className="w-13 h-13 sm:w-15 sm:h-15 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center justify-center">
                <span className="text-2xl sm:text-[28px] font-bold tracking-wide tabular-nums leading-none text-white">
                  {secondsText}
                </span>
              </div>
              <span className="text-[10px] font-medium text-white/60">
                সেকেন্ড
              </span>
            </div>

            <span
              aria-hidden="true"
              className="text-xl sm:text-2xl font-bold text-amber-300/85 h-13 sm:h-15 flex items-end pb-2.5 leading-none select-none"
            >
              .
            </span>

            {/* Fast-ticking single sub-second digit */}
            <div className="flex flex-col items-center gap-1">
              <div className="w-10 h-13 sm:w-12 sm:h-15 rounded-2xl bg-amber-400/15 border border-amber-300/35 backdrop-blur-md shadow-[0_0_16px_-4px_rgba(251,191,36,0.4),inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center justify-center">
                <span className="text-2xl sm:text-[28px] font-bold tabular-nums leading-none text-amber-300">
                  {tenthsText}
                </span>
              </div>
              <span className="text-[10px] font-medium text-amber-200/70">
                মিলি
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
