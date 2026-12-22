import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Loader2,
  Share,
  WifiOff,
  X,
} from 'lucide-react';
import {
  APP_PUBLIC_URL,
  useOnlineStatus,
  usePWAInstall,
} from '../hooks/usePWAInstall';

export function PWAInstallFloatingButton() {
  const { isStandalone, isAppInstalled, installStatus, isIOS, install } =
    usePWAInstall();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStandalone || isAppInstalled || installStatus === 'installing' || isCollapsed) {
      return;
    }

    const handleAnywherePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        containerRef.current.contains(event.target as Node)
      ) {
        return;
      }
      setIsCollapsed(true);
    };

    document.addEventListener('pointerdown', handleAnywherePointerDown, {
      capture: true,
    });

    return () => {
      document.removeEventListener('pointerdown', handleAnywherePointerDown, {
        capture: true,
      });
    };
  }, [isStandalone, isAppInstalled, installStatus, isCollapsed]);

  // Never show install/open prompt when already running inside the installed standalone PWA
  if (isStandalone) {
    return null;
  }

  const handleInstallClick = async () => {
    const result = await install();
    if (result.needsManualGuide) {
      setShowManualGuide(true);
    }
  };

  // Install finished: show "এপ ওপেন করুন" pointing to the app URL
  if (isAppInstalled || installStatus === 'installed') {
    return (
      <div
        ref={containerRef}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40"
      >
        <a
          href={APP_PUBLIC_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2.5 h-12 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-[0_12px_28px_-6px_rgba(15,23,42,0.35)] ring-1 ring-black/10 transition-transform active:scale-95 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>এপ ওপেন করুন</span>
        </a>
      </div>
    );
  }

  // Browser is currently installing the PWA
  if (installStatus === 'installing') {
    return (
      <div
        ref={containerRef}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40"
      >
        <div
          role="status"
          className="inline-flex items-center justify-center gap-2.5 h-12 px-5 rounded-2xl bg-slate-900 text-white text-sm font-semibold shadow-[0_12px_28px_-6px_rgba(15,23,42,0.3)] whitespace-nowrap"
        >
          <Loader2
            className="w-4 h-4 shrink-0 animate-spin"
            aria-hidden="true"
          />
          <span>ইন্সটল হচ্ছে...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        ref={containerRef}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40"
      >
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          aria-label="ইন্সট্রল করুন"
          className={`inline-flex items-center justify-center h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-[0_12px_28px_-6px_rgba(15,23,42,0.35)] ring-1 ring-black/10 transition-all duration-300 ease-out active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${
            isCollapsed ? 'w-12 px-0 gap-0' : 'px-5 gap-2.5'
          }`}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span
            className={`overflow-hidden transition-all duration-300 ease-out ${
              isCollapsed ? 'max-w-0 opacity-0' : 'max-w-[140px] opacity-100'
            }`}
          >
            ইন্সট্রল করুন
          </span>
        </button>
      </div>

      {showManualGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="কুড়িঘর শিশু একাডেমী"
                  className="w-11 h-11 rounded-xl border border-slate-200 object-contain bg-white shrink-0"
                />
                <div>
                  <h2
                    id="pwa-guide-title"
                    className="text-base font-semibold text-slate-900"
                  >
                    অ্যাপ ইন্সটল করুন
                  </h2>
                  <p className="text-xs text-slate-500">
                    কুড়িঘর শিশু একাডেমী
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowManualGuide(false)}
                aria-label="বন্ধ করুন"
                className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-sm text-slate-700 leading-relaxed flex flex-col gap-2">
                <p>
                  ১. Safari ব্রাউজারের নিচে{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Share className="w-3.5 h-3.5" aria-hidden="true" />
                    Share
                  </span>{' '}
                  বাটনে ট্যাপ করুন।
                </p>
                <p>
                  ২. নিচে স্ক্রল করে{' '}
                  <strong className="text-slate-900">
                    Add to Home Screen
                  </strong>{' '}
                  নির্বাচন করুন।
                </p>
              </div>
            ) : (
              <div className="text-sm text-slate-700 leading-relaxed flex flex-col gap-2">
                <p>
                  ১. ব্রাউজারের উপরের মেনু (<strong>⋮</strong>) খুলুন এবং{' '}
                  <strong className="text-slate-900">Install app</strong> বা{' '}
                  <strong className="text-slate-900">
                    Add to Home screen
                  </strong>{' '}
                  ট্যাপ করুন।
                </p>
                <p className="text-xs text-slate-500">
                  অথবা সরাসরি{' '}
                  <a
                    href={APP_PUBLIC_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-slate-800 underline"
                  >
                    kurighar-shishu-academy.pages.dev
                  </a>{' '}
                  ব্রাউজারে খুলে ইন্সটল করুন।
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowManualGuide(false)}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              ঠিক আছে
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>অফলাইন মোড — সংরক্ষিত তথ্য দেখানো হচ্ছে</span>
    </div>
  );
}
