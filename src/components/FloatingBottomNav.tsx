import { useEffect, useRef, useState } from 'react';
import {
  Home,
  ImagePlus,
  Newspaper,
  Phone,
  Settings,
  Trophy,
  UserCircle2,
  Video,
} from 'lucide-react';
import {
  getUserProfileDisplayName,
  type UserProfile,
} from '../types/directory';

export type BottomNavMode = 'home' | 'posts';
export type BottomNavKey =
  | 'home'
  | 'contact'
  | 'posts'
  | 'settings'
  | 'quiz'
  | 'videos'
  | 'upload'
  | 'profile';

interface ScrollSignal {
  dir: 'up' | 'down';
  ts: number;
}

interface FloatingBottomNavProps {
  mode: BottomNavMode;
  activeKey: BottomNavKey | null;
  activeUser: UserProfile;
  isDarkTheme?: boolean;
  forceHidden?: boolean;
  resetToken?: string;
  scrollSignal?: ScrollSignal | null;
  onSelectHome: () => void;
  onSelectContact: () => void;
  onSelectPosts: () => void;
  onSelectSettings: () => void;
  onSelectQuiz: () => void;
  onSelectVideos: () => void;
  onSelectUpload: () => void;
  onSelectProfile: () => void;
}

const IDLE_REVEAL_DELAY_MS = 2000;

const INDEX_TRANSFORM_CLASSES = [
  'translate-x-0',
  'translate-x-full',
  'translate-x-[200%]',
  'translate-x-[300%]',
  'translate-x-[400%]',
] as const;

export default function FloatingBottomNav({
  mode,
  activeKey,
  activeUser,
  isDarkTheme = false,
  forceHidden = false,
  resetToken = '',
  scrollSignal = null,
  onSelectHome,
  onSelectContact,
  onSelectPosts,
  onSelectSettings,
  onSelectQuiz,
  onSelectVideos,
  onSelectUpload,
  onSelectProfile,
}: FloatingBottomNavProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [avatarBroken, setAvatarBroken] = useState(false);

  const lastScrollYRef = useRef<number>(0);
  const idleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setAvatarBroken(false);
  }, [activeUser.id, activeUser.photoDataUrl]);

  const clearIdleTimer = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const scheduleIdleReveal = () => {
    clearIdleTimer();
    idleTimerRef.current = window.setTimeout(() => {
      setIsVisible(true);
      idleTimerRef.current = null;
    }, IDLE_REVEAL_DELAY_MS);
  };

  // Reset visibility when navigating between pages/tabs
  useEffect(() => {
    clearIdleTimer();
    lastScrollYRef.current = window.scrollY;
    setIsVisible(true);
  }, [resetToken]);

  // Listen to window scroll for standard scrolling pages (Posts, Home, Profile)
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY <= 16) {
        clearIdleTimer();
        lastScrollYRef.current = currentY;
        setIsVisible(true);
        return;
      }

      const delta = currentY - lastScrollYRef.current;
      if (Math.abs(delta) >= 6) {
        if (delta > 0) {
          setIsVisible(false);
        } else {
          setIsVisible(true);
        }
        lastScrollYRef.current = currentY;
      }

      scheduleIdleReveal();
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      clearIdleTimer();
    };
  }, []);

  // React to inner container scroll signals (e.g., full-screen video feed)
  useEffect(() => {
    if (!scrollSignal) return;
    if (scrollSignal.dir === 'down') {
      setIsVisible(false);
    } else {
      setIsVisible(true);
    }
    scheduleIdleReveal();
  }, [scrollSignal]);

  const showBar = isVisible && !forceHidden;
  const userPhoto =
    activeUser.photoDataUrl.trim() && !avatarBroken
      ? activeUser.photoDataUrl.trim()
      : '';
  const userName = getUserProfileDisplayName(activeUser);

  const items: Array<{
    key: BottomNavKey;
    label: string;
    onClick: () => void;
  }> =
    mode === 'home'
      ? [
          { key: 'home', label: 'হোম', onClick: onSelectHome },
          { key: 'contact', label: 'যোগাযোগ', onClick: onSelectContact },
          { key: 'posts', label: 'পোস্ট', onClick: onSelectPosts },
          { key: 'settings', label: 'সেটিংস', onClick: onSelectSettings },
          { key: 'quiz', label: 'কুইজ গেইম', onClick: onSelectQuiz },
        ]
      : [
          { key: 'home', label: 'হোম', onClick: onSelectHome },
          { key: 'posts', label: 'পোস্ট', onClick: onSelectPosts },
          { key: 'videos', label: 'ভিডিও', onClick: onSelectVideos },
          { key: 'upload', label: 'ছবি আপলোড', onClick: onSelectUpload },
          { key: 'profile', label: 'প্রোফাইল', onClick: onSelectProfile },
        ];

  const activeIndex = activeKey
    ? items.findIndex((item) => item.key === activeKey)
    : -1;

  return (
    <div
      className={`fixed bottom-3 pb-[env(safe-area-inset-bottom)] inset-x-3 z-[55] flex justify-center pointer-events-none transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        showBar
          ? 'translate-y-0 opacity-100'
          : 'translate-y-[140%] opacity-0'
      }`}
    >
      <nav
        aria-label="দ্রুত নেভিগেশন"
        className={`pointer-events-auto w-full max-w-[336px] sm:max-w-[368px] p-1.5 rounded-full backdrop-blur-xl transition-colors duration-300 ${
          isDarkTheme
            ? 'bg-zinc-950/82 border border-white/15 ring-1 ring-black/45 shadow-[0_18px_42px_-10px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.1)]'
            : 'bg-white/90 border border-white ring-1 ring-slate-900/10 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.28),0_4px_14px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]'
        }`}
      >
        <div className="relative grid grid-cols-5 items-center">
          {/* Smooth sliding elevated pill behind active destination */}
          {activeIndex >= 0 && (
            <div
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 w-1/5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                INDEX_TRANSFORM_CLASSES[activeIndex] ?? 'translate-x-0'
              } ${
                isDarkTheme
                  ? 'bg-white shadow-[0_6px_18px_-4px_rgba(255,255,255,0.32)]'
                  : 'bg-slate-900 shadow-[0_8px_18px_-4px_rgba(15,23,42,0.45)]'
              }`}
            />
          )}

          {items.map((item) => {
            const isActive = activeKey === item.key;

            const stateClasses = isActive
              ? isDarkTheme
                ? 'text-slate-950'
                : 'text-white'
              : isDarkTheme
                ? 'text-white/70 hover:text-white hover:bg-white/10'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/5';

            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                aria-label={item.label}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                data-nav-home={item.key === 'home' ? 'true' : undefined}
                className={`relative z-10 min-h-[48px] w-full rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                  isDarkTheme
                    ? 'focus-visible:ring-white/70'
                    : 'focus-visible:ring-slate-900/40'
                } ${stateClasses}`}
              >
                {item.key === 'home' && (
                  <Home
                    className={`w-[21px] h-[21px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'contact' && (
                  <Phone
                    className={`w-[20px] h-[20px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'posts' && (
                  <Newspaper
                    className={`w-[21px] h-[21px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'settings' && (
                  <Settings
                    className={`w-[21px] h-[21px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'quiz' && (
                  <Trophy
                    className={`w-[20px] h-[20px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'videos' && (
                  <Video
                    className={`w-[21px] h-[21px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'upload' && (
                  <ImagePlus
                    className={`w-[21px] h-[21px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.25 : 1.9}
                    aria-hidden="true"
                  />
                )}
                {item.key === 'profile' &&
                  (userPhoto ? (
                    <img
                      src={userPhoto}
                      alt={userName}
                      onError={() => setAvatarBroken(true)}
                      className={`w-6 h-6 rounded-full object-cover shrink-0 transition-transform duration-200 ${
                        isActive
                          ? isDarkTheme
                            ? 'ring-2 ring-slate-950 scale-105'
                            : 'ring-2 ring-white scale-105'
                          : isDarkTheme
                            ? 'ring-1 ring-white/45'
                            : 'ring-1 ring-slate-300'
                      }`}
                    />
                  ) : (
                    <UserCircle2
                      className={`w-[22px] h-[22px] shrink-0 transition-transform duration-200 ${
                        isActive ? 'scale-105' : ''
                      }`}
                      strokeWidth={isActive ? 2.25 : 1.9}
                      aria-hidden="true"
                    />
                  ))}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
