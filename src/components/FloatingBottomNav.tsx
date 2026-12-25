import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  ImagePlus,
  LayoutGrid,
  Newspaper,
  Phone,
  Settings,
  Sparkles,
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
  | 'ai'
  | 'settings'
  | 'quiz'
  | 'videos'
  | 'upload'
  | 'profile';

interface ScrollSignal {
  dir: 'up' | 'down';
  ts: number;
}

interface NavItemConfig {
  key: BottomNavKey;
  label: string;
  onClick: () => void;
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
  onSelectAi: () => void;
  onSelectSettings?: () => void;
  onSelectQuiz: () => void;
  onSelectVideos: () => void;
  onSelectUpload: () => void;
  onSelectProfile?: () => void;
}

const IDLE_REVEAL_DELAY_MS = 2000;

const NON_KEYBOARD_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

function isTextInputElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    return true;
  }
  if (el instanceof HTMLInputElement) {
    return !NON_KEYBOARD_INPUT_TYPES.has((el.type || 'text').toLowerCase());
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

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
  onSelectAi,
  onSelectSettings,
  onSelectQuiz,
  onSelectVideos,
  onSelectUpload,
  onSelectProfile,
}: FloatingBottomNavProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false);
  const [middlePage, setMiddlePage] = useState(0);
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

  // Auto-hide bottom nav while typing in any input so it never covers focused fields
  useEffect(() => {
    const syncFocusState = () => {
      setIsKeyboardFocused(isTextInputElement(document.activeElement));
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (isTextInputElement(event.target as Element | null)) {
        setIsKeyboardFocused(true);
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(syncFocusState, 60);
    };

    syncFocusState();
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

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

  const middlePages = useMemo<NavItemConfig[][]>(() => {
    if (mode === 'posts') {
      const secondGroup: NavItemConfig[] = [
        { key: 'upload', label: 'আপলোড', onClick: onSelectUpload },
      ];
      if (onSelectProfile) {
        secondGroup.push({
          key: 'profile',
          label: 'প্রোফাইল',
          onClick: onSelectProfile,
        });
      }
      return [
        [
          { key: 'posts', label: 'পোস্ট', onClick: onSelectPosts },
          { key: 'videos', label: 'ভিডিও', onClick: onSelectVideos },
        ],
        secondGroup,
      ];
    }

    const pages: NavItemConfig[][] = [
      [
        { key: 'contact', label: 'যোগাযোগ', onClick: onSelectContact },
        { key: 'posts', label: 'পোস্ট', onClick: onSelectPosts },
      ],
      [
        { key: 'ai', label: 'AI', onClick: onSelectAi },
        { key: 'quiz', label: 'কুইজ', onClick: onSelectQuiz },
      ],
    ];
    if (onSelectSettings) {
      pages.push([
        { key: 'settings', label: 'সেটিংস', onClick: onSelectSettings },
      ]);
    }
    return pages;
  }, [
    mode,
    onSelectAi,
    onSelectContact,
    onSelectPosts,
    onSelectProfile,
    onSelectQuiz,
    onSelectSettings,
    onSelectUpload,
    onSelectVideos,
  ]);

  // Keep middle page synchronized if active page belongs to another middle group
  useEffect(() => {
    if (!activeKey || activeKey === 'home') {
      setMiddlePage(0);
      return;
    }
    const foundIdx = middlePages.findIndex((group) =>
      group.some((item) => item.key === activeKey)
    );
    if (foundIdx >= 0) {
      setMiddlePage(foundIdx);
    }
  }, [activeKey, mode, middlePages]);

  const safeMiddlePage =
    middlePages.length > 0 ? middlePage % middlePages.length : 0;
  const visibleMiddleItems = middlePages[safeMiddlePage] ?? [];

  const showBar = isVisible && !forceHidden && !isKeyboardFocused;
  const userPhoto =
    activeUser.photoDataUrl.trim() && !avatarBroken
      ? activeUser.photoDataUrl.trim()
      : '';
  const userName = getUserProfileDisplayName(activeUser);

  const renderIcon = (key: BottomNavKey, isActive: boolean) => {
    const iconCls = `w-[19px] h-[19px] shrink-0 transition-transform duration-200 ${
      isActive ? 'scale-105' : ''
    }`;
    const stroke = isActive ? 2.25 : 1.9;

    switch (key) {
      case 'home':
        return <Home className={iconCls} strokeWidth={stroke} aria-hidden="true" />;
      case 'contact':
        return <Phone className={iconCls} strokeWidth={stroke} aria-hidden="true" />;
      case 'posts':
        return (
          <Newspaper className={iconCls} strokeWidth={stroke} aria-hidden="true" />
        );
      case 'ai':
        return (
          <Sparkles className={iconCls} strokeWidth={stroke} aria-hidden="true" />
        );
      case 'settings':
        return (
          <Settings className={iconCls} strokeWidth={stroke} aria-hidden="true" />
        );
      case 'quiz':
        return <Trophy className={iconCls} strokeWidth={stroke} aria-hidden="true" />;
      case 'videos':
        return <Video className={iconCls} strokeWidth={stroke} aria-hidden="true" />;
      case 'upload':
        return (
          <ImagePlus className={iconCls} strokeWidth={stroke} aria-hidden="true" />
        );
      case 'profile':
        return userPhoto ? (
          <img
            src={userPhoto}
            alt={userName}
            onError={() => setAvatarBroken(true)}
            className={`w-5 h-5 rounded-full object-cover shrink-0 transition-transform duration-200 ${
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
          <UserCircle2 className={iconCls} strokeWidth={stroke} aria-hidden="true" />
        );
    }
  };

  const renderNavButton = (item: NavItemConfig) => {
    const isActive = activeKey === item.key;

    const stateClasses = isActive
      ? isDarkTheme
        ? 'bg-white text-slate-950 shadow-[0_6px_18px_-4px_rgba(255,255,255,0.32)]'
        : 'bg-slate-900 text-white shadow-[0_8px_18px_-4px_rgba(15,23,42,0.45)]'
      : isDarkTheme
        ? 'text-white/75 hover:text-white hover:bg-white/10'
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
        className={`min-h-[50px] w-full px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
          isDarkTheme
            ? 'focus-visible:ring-white/70'
            : 'focus-visible:ring-slate-900/40'
        } ${stateClasses}`}
      >
        {renderIcon(item.key, isActive)}
        <span className="text-[10px] font-semibold leading-none truncate max-w-full">
          {item.label}
        </span>
      </button>
    );
  };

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
            : 'bg-white/92 border border-white ring-1 ring-slate-900/10 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.28),0_4px_14px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]'
        }`}
      >
        <div className="grid grid-cols-4 items-center gap-1">
          {/* Left Anchor: Home */}
          {renderNavButton({
            key: 'home',
            label: 'হোম',
            onClick: onSelectHome,
          })}

          {/* Middle 2 Swappable Slots */}
          <div
            key={`${mode}-${safeMiddlePage}`}
            className={`col-span-2 animate-nav-middle-swap ${
              visibleMiddleItems.length === 1
                ? 'flex justify-center'
                : 'grid grid-cols-2 gap-1'
            }`}
          >
            {visibleMiddleItems.length === 1 ? (
              <div className="w-1/2 px-0.5">
                {renderNavButton(visibleMiddleItems[0])}
              </div>
            ) : (
              visibleMiddleItems.map((item) => renderNavButton(item))
            )}
          </div>

          {/* Right Corner Anchor: More / Cycle Middle Buttons */}
          <button
            type="button"
            onClick={() =>
              setMiddlePage((prev) =>
                middlePages.length > 0 ? (prev + 1) % middlePages.length : 0
              )
            }
            aria-label="আরো বাটন দেখুন"
            title="আরো বাটন"
            className={`min-h-[50px] w-full px-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
              isDarkTheme
                ? 'text-white/80 hover:text-white hover:bg-white/10 focus-visible:ring-white/70'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-900/5 focus-visible:ring-slate-900/40'
            }`}
          >
            <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />
            <span className="text-[10px] font-semibold leading-none">আরো</span>
            {middlePages.length > 1 && (
              <span className="flex items-center gap-0.5 pt-0.5" aria-hidden="true">
                {middlePages.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1 rounded-full transition-all duration-200 ${
                      idx === safeMiddlePage
                        ? isDarkTheme
                          ? 'w-2.5 bg-white'
                          : 'w-2.5 bg-slate-900'
                        : isDarkTheme
                          ? 'w-1 bg-white/35'
                          : 'w-1 bg-slate-300'
                    }`}
                  />
                ))}
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}
