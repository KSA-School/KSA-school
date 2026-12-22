import { useRef, useState, type PointerEvent } from 'react';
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
import { APP_PUBLIC_URL, usePWAInstall } from '../hooks/usePWAInstall';

const TRIPLE_TAP_WINDOW_MS = 900;
const GATE_BYPASS_SESSION_KEY = 'ksa_pwa_gate_bypass_v1';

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
  onBypass: () => void;
}

export default function PWAInstallGate({ onBypass }: PWAInstallGateProps) {
  const { isAppInstalled, installStatus, isIOS, install } = usePWAInstall();
  const [showManualSteps, setShowManualSteps] = useState(false);
  const tapTimestampsRef = useRef<number[]>([]);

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
    if (result.needsManualGuide) {
      setShowManualSteps(true);
    }
  };

  const installed = isAppInstalled || installStatus === 'installed';
  const installing = installStatus === 'installing';

  return (
    <div
      onPointerDown={handleScreenPointerDown}
      className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white flex flex-col items-center justify-center px-5 py-10 select-none overflow-y-auto"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white/[0.06] border border-white/15 backdrop-blur-xl p-6 sm:p-7 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65)] flex flex-col items-center text-center gap-6">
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
              {installed
                ? 'অ্যাপটি আপনার ফোনে ইন্সটল করা আছে। ব্যবহার করতে নিচের বাটন থেকে অ্যাপটি ওপেন করুন।'
                : 'অ্যাপটি ব্যবহার করতে প্রথমে আপনার ডিভাইসে অ্যাপ আকারে ইন্সটল (ডাউনলোড) করুন।'}
            </p>
          </div>
        </div>

        {/* Highlights */}
        {!installed && (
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
        {installed ? (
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
        ) : installing ? (
          <div
            role="status"
            className="w-full min-h-[50px] rounded-2xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-semibold text-sm inline-flex items-center justify-center gap-2.5"
          >
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>অ্যাপ ইন্সটল হচ্ছে...</span>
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
        {!installed && (showManualSteps || isIOS) && (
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
