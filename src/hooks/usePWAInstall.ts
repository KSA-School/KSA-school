import { useCallback, useEffect, useRef, useState } from 'react';

export const APP_PUBLIC_URL = 'https://kurighar-shishu-academy.pages.dev';
const INSTALLED_STORAGE_KEY = 'ksa_pwa_installed_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface RelatedApplication {
  platform?: string;
  url?: string;
  id?: string;
}

type NavigatorWithPWA = Navigator & {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<RelatedApplication[]>;
};

export type PWAInstallStatus = 'idle' | 'installing' | 'installed';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
  };
  const nav = window.navigator as NavigatorWithPWA;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    Boolean(doc.fullscreenElement || doc.webkitFullscreenElement) ||
    nav.standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    detectStandalone()
  );
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => {
    if (detectStandalone()) return true;
    try {
      return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installStatus, setInstallStatus] = useState<PWAInstallStatus>(() => {
    if (detectStandalone()) return 'installed';
    try {
      return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1'
        ? 'installed'
        : 'idle';
    } catch {
      return 'idle';
    }
  });
  const [isIOS] = useState<boolean>(() => detectIOS());
  const installFallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const fullscreenQuery = window.matchMedia('(display-mode: fullscreen)');

    const syncDisplayMode = () => {
      if (detectStandalone()) {
        setIsStandalone(true);
        setIsAppInstalled(true);
        setInstallStatus('installed');
      }
    };

    syncDisplayMode();
    standaloneQuery.addEventListener('change', syncDisplayMode);
    fullscreenQuery.addEventListener('change', syncDisplayMode);
    document.addEventListener('fullscreenchange', syncDisplayMode);

    const nav = window.navigator as NavigatorWithPWA;
    if (typeof nav.getInstalledRelatedApps === 'function') {
      void nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setIsAppInstalled(true);
            setInstallStatus('installed');
            try {
              window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
            } catch {
              // ignore storage failures
            }
          }
        })
        .catch(() => {
          // ignore unsupported origins
        });
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!detectStandalone()) {
        setIsAppInstalled(false);
        setInstallStatus('idle');
        try {
          window.localStorage.removeItem(INSTALLED_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
    };

    const handleAppInstalled = () => {
      if (installFallbackTimerRef.current !== null) {
        window.clearTimeout(installFallbackTimerRef.current);
        installFallbackTimerRef.current = null;
      }
      setDeferredPrompt(null);
      setIsAppInstalled(true);
      setInstallStatus('installed');
      try {
        window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      if (installFallbackTimerRef.current !== null) {
        window.clearTimeout(installFallbackTimerRef.current);
      }
      standaloneQuery.removeEventListener('change', syncDisplayMode);
      fullscreenQuery.removeEventListener('change', syncDisplayMode);
      document.removeEventListener('fullscreenchange', syncDisplayMode);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<{
    started: boolean;
    needsManualGuide: boolean;
  }> => {
    if (!deferredPrompt) {
      return { started: false, needsManualGuide: true };
    }

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setInstallStatus('installing');
      installFallbackTimerRef.current = window.setTimeout(() => {
        installFallbackTimerRef.current = null;
        setIsAppInstalled(true);
        setInstallStatus('installed');
        try {
          window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
        } catch {
          // ignore
        }
      }, 30000);
      return { started: true, needsManualGuide: false };
    }

    return { started: false, needsManualGuide: false };
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isStandalone,
    isAppInstalled,
    installStatus,
    isIOS,
    install,
  };
}

export type PWAInstallState = ReturnType<typeof usePWAInstall>;

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
