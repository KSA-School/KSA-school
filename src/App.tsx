/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, GraduationCap, Loader2, Menu, X } from 'lucide-react';
import AdminPanel, { type AdminSubPage } from './components/AdminPanel';
import AiChatPage from './components/AiChatPage';
import BookDistributionNoticeModal, {
  isBookDistributionNoticeActive,
} from './components/BookDistributionNoticeModal';
import ChatView from './components/ChatView';
import ContactPage from './components/ContactPage';
import FloatingBottomNav, {
  type BottomNavKey,
} from './components/FloatingBottomNav';
import { OfflineIndicator } from './components/PWAInstallButton';
import PWAInstallGate, { readPwaGateBypass } from './components/PWAInstallGate';
import PhoneAuthModal from './components/PhoneAuthModal';
import PhotoPostsView from './components/PhotoPostsView';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  fetchCurrentSession,
  logoutSession,
  type AuthSession,
} from './services/authService';
import QuizPlayView from './components/QuizPlayView';
import StudentPanel from './components/StudentPanel';
import TempVoiceNumberTool from './components/TempVoiceNumberTool';
import UserSettingsView from './components/UserSettingsView';
import {
  addDirectoryEntryToFirestore,
  addGalleryImagesToFirestore,
  addQuizQuestionToFirestore,
  approveDirectoryEntriesInFirestore,
  cancelDirectoryEntriesInFirestore,
  createPhotoPostInFirestore,
  createVideoPostInFirestore,
  deletePhotoPostFromFirestore,
  deleteQuizQuestionFromFirestore,
  deleteVideoPostFromFirestore,
  incrementPhotoPostShareInFirestore,
  incrementVideoPostShareInFirestore,
  removeGalleryImageFromFirestore,
  resetQuizLeaderboardEntryFromFirestore,
  resetTodayQuizLeaderboardFromFirestore,
  saveAiHomeConfigToFirestore,
  saveMarksheetToFirestore,
  saveUserProfileToFirestore,
  fetchContacts,
  fetchGalleryImages,
  fetchQuizQuestions,
  subscribeAiHomeConfig,
  subscribeDirectoryEntries,
  subscribeMarksheets,
  subscribePhotoPosts,
  subscribeTodayQuizLeaderboard,
  subscribeUserProfiles,
  subscribeVideoPosts,
  submitQuizLeaderboardScore,
  togglePhotoPostLikeInFirestore,
  toggleVideoPostLikeInFirestore,
  updateDirectoryEntryInFirestore,
  updateQuizQuestionInFirestore,
} from './services/firestoreService';
import {
  DEFAULT_AI_HOME_CONFIG,
  type AiHomeConfig,
} from './types/ai';
import {
  USER_PROFILE_SLOTS,
  createDefaultUserProfiles,
  type ClassOption,
  type ContactEntry,
  type DirectoryEntry,
  type Marksheet,
  type StudentClassOption,
  type SubjectMarks,
  type UserProfile,
  type UserProfileSlotId,
} from './types/directory';
import type { GalleryImage } from './types/gallery';
import type { PhotoPost, VideoPost } from './types/posts';
import {
  getDhakaDateKey,
  type QuizLeaderboardEntry,
  type QuizQuestionInput,
  type QuizQuestionItem,
} from './types/quiz';

type PageView =
  | 'student'
  | 'admin'
  | 'contact'
  | 'student-quiz'
  | 'student-posts'
  | 'student-settings'
  | 'ai-chat';

const ACTIVE_USER_STORAGE_KEY = 'ksa_active_user_slot';

function readStoredActiveUserId(): UserProfileSlotId {
  try {
    const raw = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (USER_PROFILE_SLOTS.some((s) => s.id === raw)) {
      return raw as UserProfileSlotId;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'user-1';
}

async function enterAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
  };
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
    }
  } catch {
    // Browsers may block fullscreen outside direct user gestures or in restricted iframes
  }
}

async function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  if (!doc.fullscreenElement && !doc.webkitFullscreenElement) return;
  try {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore fullscreen exit errors
  }
}

const KSA_BOOT_SPLASH_MS = 2600;

function KsaBootSplash() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="কুড়িঘর শিশু একাডেমী লোড হচ্ছে"
      className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white flex flex-col items-center justify-center px-6 py-10 select-none"
    >
      <div className="flex flex-col items-center text-center gap-5 max-w-xs">
        <div className="relative">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] bg-white p-2.5 shadow-[0_24px_60px_-10px_rgba(16,185,129,0.45)] ring-1 ring-white/25 flex items-center justify-center">
            <img
              src="/pwa-192x192.png"
              alt="KSA - কুড়িঘর শিশু একাডেমী"
              draggable={false}
              className="w-full h-full object-contain rounded-2xl"
            />
          </div>
          <span className="-bottom-2.5 left-1/2 -translate-x-1/2 absolute px-2.5 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[11px] font-extrabold tracking-widest uppercase shadow-md">
            KSA
          </span>
        </div>

        <div className="space-y-1.5 pt-1">
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
            কুড়িঘর শিশু একাডেমী
          </h1>
          <p className="text-xs sm:text-sm text-emerald-200/80 tracking-wide">
            কুড়িঘর, নবীনগর, ব্রাহ্মণবাড়িয়া
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300/90 pt-2">
          <Loader2
            className="w-4 h-4 animate-spin text-emerald-400"
            aria-hidden="true"
          />
          <span>অ্যাপ চালু হচ্ছে...</span>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const pwa = usePWAInstall();
  const [showBootSplash, setShowBootSplash] = useState<boolean>(true);
  const [gateBypassed, setGateBypassed] = useState<boolean>(() =>
    readPwaGateBypass()
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowBootSplash(false);
    }, KSA_BOOT_SPLASH_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  if (showBootSplash) {
    return <KsaBootSplash />;
  }

  if (!pwa.isStandalone && !gateBypassed) {
    return (
      <PWAInstallGate
        pwa={pwa}
        onBypass={() => {
          setGateBypassed(true);
          void enterAppFullscreen();
        }}
      />
    );
  }

  return <SchoolApp />;
}

function SchoolApp() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<PageView>('student');
  const [contactReturnTo, setContactReturnTo] = useState<'student' | 'admin'>(
    'student'
  );
  const [aiReturnTo, setAiReturnTo] = useState<PageView>('student');
  const [activeChatContact, setActiveChatContact] =
    useState<ContactEntry | null>(null);
  const [adminSubPage, setAdminSubPage] = useState<AdminSubPage>('dashboard');
  const [marksheetClass, setMarksheetClass] =
    useState<StudentClassOption>('প্লে');
  const [marksheetStudentId, setMarksheetStudentId] = useState<string | null>(
    null
  );
  const [feedTab, setFeedTab] = useState<'posts' | 'videos'>('posts');
  const [photoUploadTrigger, setPhotoUploadTrigger] = useState<number>(0);
  const [scrollSignal, setScrollSignal] = useState<{
    dir: 'up' | 'down';
    ts: number;
  } | null>(null);
  const [isFeedOverlayOpen, setIsFeedOverlayOpen] = useState<boolean>(false);
  const [voiceToolOpen, setVoiceToolOpen] = useState<boolean>(false);
  // Session token is kept strictly in React memory (never persisted to localStorage).
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalReason, setAuthModalReason] = useState<string>('');
  const pendingAuthActionRef = useRef<(() => void) | null>(null);

  const lastSessionCheckRef = useRef<number>(0);
  const authSessionRef = useRef<AuthSession | null>(authSession);
  authSessionRef.current = authSession;

  const verifyActiveSession = useCallback(
    async (token?: string, force = false) => {
      const now = Date.now();
      if (!force && now - lastSessionCheckRef.current < 4000) return;
      lastSessionCheckRef.current = now;

      const result = await fetchCurrentSession(token);
      if (result.status === 'valid') {
        setAuthSession((prev) =>
          prev
            ? { token: prev.token, user: result.user }
            : { token: '', user: result.user }
        );
        return;
      }
      if (result.status === 'invalid' && authSessionRef.current) {
        setAuthSession(null);
        setActiveChatContact(null);
        setActivePage((curr) =>
          curr === 'admin' ||
          curr === 'student-quiz' ||
          curr === 'student-posts' ||
          curr === 'student-settings'
            ? 'student'
            : curr
        );
        if (result.code === 'SESSION_REPLACED') {
          setAuthModalReason('অন্য ডিভাইসে এই নম্বর দিয়ে লগইন করা হয়েছে');
          setAuthModalOpen(true);
        }
      }
    },
    []
  );

  const requireAuth = useCallback(
    (reasonLabel: string, action: () => void) => {
      if (authSession) {
        action();
        void verifyActiveSession(authSession.token);
        return;
      }
      pendingAuthActionRef.current = action;
      setAuthModalReason(reasonLabel);
      setMenuOpen(false);
      setAuthModalOpen(true);
    },
    [authSession, verifyActiveSession]
  );

  const handleAuthSuccess = useCallback((session: AuthSession) => {
    lastSessionCheckRef.current = Date.now();
    setAuthSession(session);
    setAuthModalOpen(false);
    const pending = pendingAuthActionRef.current;
    pendingAuthActionRef.current = null;
    setAuthModalReason('');
    if (pending) {
      pending();
    }
  }, []);

  useEffect(() => {
    void verifyActiveSession(undefined, true);
  }, [verifyActiveSession]);

  useEffect(() => {
    if (!authSession) return;
    const token = authSession.token;
    const recheck = () => {
      if (document.visibilityState === 'hidden') return;
      void verifyActiveSession(token);
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    const timer = window.setInterval(recheck, 30000);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
      window.clearInterval(timer);
    };
  }, [authSession, verifyActiveSession]);

  const fullscreenPausedByHomeRef = useRef<boolean>(false);

  useEffect(() => {
    void enterAppFullscreen();

    const handleFirstUserGesture = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest('[data-nav-home]')) {
        return;
      }
      if (fullscreenPausedByHomeRef.current) {
        return;
      }
      void enterAppFullscreen();
    };

    window.addEventListener('click', handleFirstUserGesture);
    return () => {
      window.removeEventListener('click', handleFirstUserGesture);
    };
  }, []);

  // Global mobile keyboard handling: keep visualViewport height variables synced
  // and scroll any focused text field comfortably above the on-screen keyboard.
  useEffect(() => {
    const NON_TEXT_INPUTS = new Set([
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

    const isEditableField = (el: Element | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        return true;
      }
      if (el instanceof HTMLInputElement) {
        return !NON_TEXT_INPUTS.has((el.type || 'text').toLowerCase());
      }
      return el.isContentEditable;
    };

    const timerIds: number[] = [];
    const scheduleTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timerIds.push(id);
    };

    const scrollFocusedIntoView = () => {
      const activeEl = document.activeElement;
      if (!isEditableField(activeEl)) return;
      activeEl.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: 'smooth',
      });
    };

    const syncViewportVars = () => {
      const rootStyle = document.documentElement.style;
      const vv = window.visualViewport;
      if (!vv) {
        rootStyle.setProperty('--app-vvh', '100dvh');
        rootStyle.setProperty('--app-keyboard-inset', '0px');
        return;
      }

      const vvh = Math.max(240, Math.round(vv.height));
      const layoutHeight = window.innerHeight || document.documentElement.clientHeight;
      const rawInset = Math.round(layoutHeight - vv.height - vv.offsetTop);
      const keyboardInset = rawInset > 40 ? rawInset : 0;

      rootStyle.setProperty('--app-vvh', `${vvh}px`);
      rootStyle.setProperty('--app-keyboard-inset', `${keyboardInset}px`);
      rootStyle.setProperty(
        '--app-bottom-space',
        isEditableField(document.activeElement) ? '12px' : '92px'
      );

      if (keyboardInset > 40 && isEditableField(document.activeElement)) {
        window.requestAnimationFrame(scrollFocusedIntoView);
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!isEditableField(event.target as Element | null)) return;
      document.documentElement.style.setProperty('--app-bottom-space', '12px');
      scheduleTimer(scrollFocusedIntoView, 110);
      scheduleTimer(scrollFocusedIntoView, 290);
    };

    const handleFocusOut = () => {
      scheduleTimer(syncViewportVars, 80);
    };

    syncViewportVars();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewportVars);
    vv?.addEventListener('scroll', syncViewportVars);
    window.addEventListener('resize', syncViewportVars);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      timerIds.forEach((id) => window.clearTimeout(id));
      vv?.removeEventListener('resize', syncViewportVars);
      vv?.removeEventListener('scroll', syncViewportVars);
      window.removeEventListener('resize', syncViewportVars);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.documentElement.style.setProperty('--app-keyboard-inset', '0px');
      document.documentElement.style.setProperty('--app-bottom-space', '92px');
    };
  }, []);

  const handleLogout = useCallback(() => {
    const token = authSession?.token;
    setAuthSession(null);
    pendingAuthActionRef.current = null;
    setMenuOpen(false);
    setActiveChatContact(null);
    setActivePage('student');
    void logoutSession(token);
  }, [authSession?.token]);

  const [pageSlideDir, setPageSlideDir] = useState<'left' | 'right' | null>(
    null
  );
  const pageSlideTimerRef = useRef<number | null>(null);

  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [directoryEntries, setDirectoryEntries] = useState<DirectoryEntry[]>([]);
  const [marksheets, setMarksheets] = useState<Record<string, Marksheet>>({});
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [todayDateKey, setTodayDateKey] = useState<string>(() =>
    getDhakaDateKey()
  );
  const [bookNoticeDismissed, setBookNoticeDismissed] = useState<boolean>(false);
  const isBookNoticeActive = isBookDistributionNoticeActive(todayDateKey);
  const showBookNoticeModal =
    isBookNoticeActive &&
    activePage === 'student' &&
    !bookNoticeDismissed &&
    !authModalOpen;
  const [quizLeaderboard, setQuizLeaderboard] = useState<
    QuizLeaderboardEntry[]
  >([]);
  const [photoPosts, setPhotoPosts] = useState<PhotoPost[]>([]);
  const [videoPosts, setVideoPosts] = useState<VideoPost[]>([]);
  const [aiHomeConfig, setAiHomeConfig] = useState<AiHomeConfig>(
    DEFAULT_AI_HOME_CONFIG
  );
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>(() =>
    createDefaultUserProfiles()
  );
  const [activeUserId, setActiveUserId] = useState<UserProfileSlotId>(() =>
    readStoredActiveUserId()
  );
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const menuContainerRef = useRef<HTMLDivElement>(null);

  if (runtimeError) {
    throw runtimeError;
  }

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

  // Track which data slices have been visited so heavy collections never load on startup
  // and switching back between visited tabs reuses the active live listener instead of re-fetching.
  const needsGallery =
    activePage === 'student' ||
    (activePage === 'admin' && adminSubPage === 'upload');
  const needsContacts = activePage === 'contact';
  const needsDirectory =
    activePage === 'admin' &&
    (adminSubPage === 'students' || adminSubPage === 'marksheet');
  const needsMarksheets =
    activePage === 'admin' && adminSubPage === 'marksheet';
  const needsQuiz =
    activePage === 'student-quiz' ||
    (activePage === 'admin' && adminSubPage === 'quiz');
  const needsPhotoPosts =
    (activePage === 'student-posts' && feedTab === 'posts') ||
    (activePage === 'admin' && adminSubPage === 'upload');
  const needsVideoPosts =
    (activePage === 'student-posts' && feedTab === 'videos') ||
    (activePage === 'admin' && adminSubPage === 'upload');
  const needsAiConfig =
    activePage === 'ai-chat' ||
    (activePage === 'admin' && adminSubPage === 'ai-config');

  const [loadedSlices, setLoadedSlices] = useState({
    gallery: true,
    contacts: false,
    directory: false,
    marksheets: false,
    quiz: false,
    photoPosts: false,
    videoPosts: false,
    aiConfig: false,
  });

  useEffect(() => {
    setLoadedSlices((prev) => {
      const next = {
        gallery: prev.gallery || needsGallery,
        contacts: prev.contacts || needsContacts,
        directory: prev.directory || needsDirectory,
        marksheets: prev.marksheets || needsMarksheets,
        quiz: prev.quiz || needsQuiz,
        photoPosts: prev.photoPosts || needsPhotoPosts,
        videoPosts: prev.videoPosts || needsVideoPosts,
        aiConfig: prev.aiConfig || needsAiConfig,
      };
      if (
        next.gallery === prev.gallery &&
        next.contacts === prev.contacts &&
        next.directory === prev.directory &&
        next.marksheets === prev.marksheets &&
        next.quiz === prev.quiz &&
        next.photoPosts === prev.photoPosts &&
        next.videoPosts === prev.videoPosts &&
        next.aiConfig === prev.aiConfig
      ) {
        return prev;
      }
      return next;
    });
  }, [
    needsGallery,
    needsContacts,
    needsDirectory,
    needsMarksheets,
    needsQuiz,
    needsPhotoPosts,
    needsVideoPosts,
    needsAiConfig,
  ]);

  // Tiny core listener (5 profile docs) always active for active-user identity & avatars
  useEffect(() => {
    const unsubUserProfiles = subscribeUserProfiles(
      setUserProfiles,
      setRuntimeError
    );
    return () => unsubUserProfiles();
  }, []);

  useEffect(() => {
    if (!loadedSlices.gallery) return;
    let active = true;
    fetchGalleryImages()
      .then((items) => {
        if (active) setGalleryImages(items);
      })
      .catch((err) => {
        if (active) {
          setRuntimeError(err instanceof Error ? err : new Error(String(err)));
        }
      });
    return () => {
      active = false;
    };
  }, [loadedSlices.gallery]);

  useEffect(() => {
    if (!loadedSlices.contacts) return;
    let active = true;
    fetchContacts()
      .then((items) => {
        if (active) setContacts(items);
      })
      .catch((err) => {
        if (active) {
          setRuntimeError(err instanceof Error ? err : new Error(String(err)));
        }
      });
    return () => {
      active = false;
    };
  }, [loadedSlices.contacts]);

  useEffect(() => {
    if (!loadedSlices.directory) return;
    return subscribeDirectoryEntries(setDirectoryEntries, setRuntimeError);
  }, [loadedSlices.directory]);

  useEffect(() => {
    if (!loadedSlices.marksheets) return;
    return subscribeMarksheets(setMarksheets, setRuntimeError);
  }, [loadedSlices.marksheets]);

  useEffect(() => {
    if (!loadedSlices.quiz) return;
    let active = true;
    fetchQuizQuestions()
      .then((items) => {
        if (active) setQuizQuestions(items);
      })
      .catch((err) => {
        if (active) {
          setRuntimeError(err instanceof Error ? err : new Error(String(err)));
        }
      });
    return () => {
      active = false;
    };
  }, [loadedSlices.quiz]);

  useEffect(() => {
    if (!loadedSlices.quiz) return;
    return subscribeTodayQuizLeaderboard(
      todayDateKey,
      setQuizLeaderboard,
      setRuntimeError
    );
  }, [loadedSlices.quiz, todayDateKey]);

  useEffect(() => {
    if (!loadedSlices.photoPosts) return;
    return subscribePhotoPosts(setPhotoPosts, setRuntimeError);
  }, [loadedSlices.photoPosts]);

  useEffect(() => {
    if (!loadedSlices.videoPosts) return;
    return subscribeVideoPosts(setVideoPosts, setRuntimeError);
  }, [loadedSlices.videoPosts]);

  useEffect(() => {
    if (!loadedSlices.aiConfig) return;
    return subscribeAiHomeConfig(setAiHomeConfig, setRuntimeError);
  }, [loadedSlices.aiConfig]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const canGoBack = activePage !== 'student';
  const isOnHomePage = !canGoBack;

  const triggerPageSlide = useCallback((dir: 'left' | 'right') => {
    if (pageSlideTimerRef.current !== null) {
      window.clearTimeout(pageSlideTimerRef.current);
    }
    setPageSlideDir(null);
    window.requestAnimationFrame(() => {
      setPageSlideDir(dir);
      pageSlideTimerRef.current = window.setTimeout(() => {
        setPageSlideDir(null);
        pageSlideTimerRef.current = null;
      }, 300);
    });
  }, []);

  const getCurrentSwipeIndex = useCallback((): number => {
    if (activePage === 'student-posts') {
      return feedTab === 'videos' ? 1 : 0;
    }
    if (activePage === 'student-settings') {
      return 2;
    }
    return -1;
  }, [activePage, feedTab]);

  const getPageLabel = (page: PageView): string => {
    if (page === 'admin') return 'এডমিন প্যানেল';
    if (page === 'student-quiz') return 'কুইজ গেইম';
    if (page === 'student-posts') return 'ছবি ও ভিডিও পোস্ট';
    if (page === 'student-settings') return 'প্রোফাইল ও সেটিংস';
    return '';
  };

  const navigateToRaw = (page: PageView) => {
    setActivePage(page);
    setActiveChatContact(null);
    if (page !== 'student-posts') {
      setIsFeedOverlayOpen(false);
      setPhotoUploadTrigger(0);
    }
    if (page === 'admin') {
      setAdminSubPage('dashboard');
      setMarksheetClass('প্লে');
      setMarksheetStudentId(null);
    }
    setMenuOpen(false);
  };

  const navigateTo = (page: PageView) => {
    if (page !== 'student') {
      fullscreenPausedByHomeRef.current = false;
      void enterAppFullscreen();
    }
    if (
      page === 'admin' ||
      page === 'student-quiz' ||
      page === 'student-posts' ||
      page === 'student-settings'
    ) {
      requireAuth(getPageLabel(page), () => navigateToRaw(page));
      return;
    }
    navigateToRaw(page);
  };

  const handleFeedScroll = useCallback((dir: 'up' | 'down') => {
    setScrollSignal({ dir, ts: Date.now() });
  }, []);

  const handleOverlayChange = useCallback((isOpen: boolean) => {
    setIsFeedOverlayOpen(isOpen);
  }, []);

  const handleOpenHomeTab = useCallback(() => {
    fullscreenPausedByHomeRef.current = true;
    void exitAppFullscreen();
    setPhotoUploadTrigger(0);
    setIsFeedOverlayOpen(false);
    setActiveChatContact(null);
    setActivePage('student');
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenPostsTab = useCallback(() => {
    fullscreenPausedByHomeRef.current = false;
    void enterAppFullscreen();
    requireAuth('পোস্ট পেজ', () => {
      const currIdx = getCurrentSwipeIndex();
      if (currIdx > 0) {
        triggerPageSlide('left');
      }
      setPhotoUploadTrigger(0);
      setFeedTab('posts');
      setActivePage('student-posts');
      setActiveChatContact(null);
      setMenuOpen(false);
      if (currIdx === 0) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }, [getCurrentSwipeIndex, requireAuth, triggerPageSlide]);

  const handleOpenVideosTab = useCallback(() => {
    fullscreenPausedByHomeRef.current = false;
    void enterAppFullscreen();
    requireAuth('ভিডিও রিলস', () => {
      const currIdx = getCurrentSwipeIndex();
      if (currIdx !== -1 && currIdx !== 1) {
        triggerPageSlide(currIdx < 1 ? 'right' : 'left');
      }
      setPhotoUploadTrigger(0);
      setFeedTab('videos');
      setActivePage('student-posts');
      setActiveChatContact(null);
      setMenuOpen(false);
    });
  }, [getCurrentSwipeIndex, requireAuth, triggerPageSlide]);

  const handleOpenPhotoUpload = useCallback(() => {
    fullscreenPausedByHomeRef.current = false;
    void enterAppFullscreen();
    requireAuth('ছবি আপলোড', () => {
      if (activePage !== 'student-posts') {
        setFeedTab('posts');
      }
      setActivePage('student-posts');
      setActiveChatContact(null);
      setMenuOpen(false);
      setPhotoUploadTrigger((prev) => prev + 1);
    });
  }, [activePage, requireAuth]);

  const handleOpenProfilePage = useCallback(() => {
    fullscreenPausedByHomeRef.current = false;
    void enterAppFullscreen();
    requireAuth('প্রোফাইল ও সেটিংস', () => {
      const currIdx = getCurrentSwipeIndex();
      if (currIdx !== -1 && currIdx < 2) {
        triggerPageSlide('right');
      }
      setPhotoUploadTrigger(0);
      setFeedTab('posts');
      setIsFeedOverlayOpen(false);
      setActivePage('student-settings');
      setActiveChatContact(null);
      setMenuOpen(false);
    });
  }, [getCurrentSwipeIndex, requireAuth, triggerPageSlide]);

  // Full-screen horizontal swipe navigation: পোস্ট ↔ ভিডিও ↔ প্রোফাইল
  useEffect(() => {
    const currentIdx = getCurrentSwipeIndex();
    if (currentIdx === -1 || isFeedOverlayOpen || menuOpen) {
      return;
    }

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let ignoreSwipe = false;

    const shouldIgnoreTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="slider"], [data-no-page-swipe]'
        )
      ) {
        return true;
      }

      let el: Element | null = target;
      while (el && el !== document.body) {
        const style = window.getComputedStyle(el);
        const overflowX = style.overflowX;
        if (
          (overflowX === 'auto' || overflowX === 'scroll') &&
          el.scrollWidth > el.clientWidth + 4
        ) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        ignoreSwipe = true;
        return;
      }
      ignoreSwipe = shouldIgnoreTarget(event.target);
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      startTime = Date.now();
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (ignoreSwipe || event.changedTouches.length === 0) return;
      const elapsed = Date.now() - startTime;
      if (elapsed > 750) return;

      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) < 65 || Math.abs(dx) <= Math.abs(dy) * 1.65) {
        return;
      }

      if (dx < 0) {
        // Swipe left -> next page
        if (currentIdx === 0) {
          handleOpenVideosTab();
        } else if (currentIdx === 1) {
          handleOpenProfilePage();
        }
      } else {
        // Swipe right -> previous page
        if (currentIdx === 2) {
          handleOpenVideosTab();
        } else if (currentIdx === 1) {
          handleOpenPostsTab();
        }
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [
    getCurrentSwipeIndex,
    isFeedOverlayOpen,
    menuOpen,
    handleOpenPostsTab,
    handleOpenVideosTab,
    handleOpenProfilePage,
  ]);

  useEffect(() => {
    return () => {
      if (pageSlideTimerRef.current !== null) {
        window.clearTimeout(pageSlideTimerRef.current);
      }
    };
  }, []);

  const openContactFrom = (origin: 'student' | 'admin') => {
    fullscreenPausedByHomeRef.current = false;
    void enterAppFullscreen();
    setContactReturnTo(origin);
    setActiveChatContact(null);
    setActivePage('contact');
    setMenuOpen(false);
  };

  const openAiChat = useCallback(() => {
    fullscreenPausedByHomeRef.current = false;
    void enterAppFullscreen();
    setAiReturnTo((prevReturn) =>
      activePage === 'ai-chat' ? prevReturn : activePage
    );
    setActiveChatContact(null);
    setIsFeedOverlayOpen(false);
    setActivePage('ai-chat');
    setMenuOpen(false);
  }, [activePage]);

  const handleHeaderLeftClick = () => {
    setMenuOpen(false);
    if (!canGoBack) return;
    if (activePage === 'ai-chat') {
      setActivePage(aiReturnTo === 'ai-chat' ? 'student' : aiReturnTo);
      return;
    }
    if (activePage === 'contact') {
      if (activeChatContact) {
        setActiveChatContact(null);
      } else {
        setActivePage(contactReturnTo);
      }
      return;
    }
    if (
      activePage === 'student-quiz' ||
      activePage === 'student-posts' ||
      activePage === 'student-settings'
    ) {
      setActivePage('student');
      return;
    }
    if (activePage === 'admin') {
      if (adminSubPage === 'marksheet') {
        if (marksheetStudentId !== null) {
          setMarksheetStudentId(null);
        } else {
          setAdminSubPage('dashboard');
        }
        return;
      }
      if (adminSubPage !== 'dashboard') {
        setAdminSubPage('dashboard');
      } else {
        setActivePage('student');
      }
    }
  };

  const handleAddImages = async (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => {
    await addGalleryImagesToFirestore(newImages);
    const items = await fetchGalleryImages();
    setGalleryImages(items);
  };

  const handleRemoveImage = async (id: string) => {
    await removeGalleryImageFromFirestore(id);
    setGalleryImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleAddDirectoryEntry = async (
    entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>
  ) => {
    await addDirectoryEntryToFirestore(entry);
  };

  const handleUpdateDirectoryEntry = async (entry: DirectoryEntry) => {
    await updateDirectoryEntryInFirestore(entry);
    if (loadedSlices.contacts && entry.approved) {
      const items = await fetchContacts();
      setContacts(items);
    }
  };

  const handleApproveDirectoryEntries = async (entries: DirectoryEntry[]) => {
    await approveDirectoryEntriesInFirestore(entries);
    if (loadedSlices.contacts) {
      const items = await fetchContacts();
      setContacts(items);
    }
  };

  const handleCancelDirectoryEntries = async (ids: string[]) => {
    await cancelDirectoryEntriesInFirestore(ids);
    if (loadedSlices.contacts) {
      const idSet = new Set(ids);
      setContacts((prev) => prev.filter((c) => !idSet.has(c.id)));
    }
  };

  const handleSaveMarksheet = async (params: {
    studentId: string;
    className: StudentClassOption;
    marks: SubjectMarks;
  }) => {
    await saveMarksheetToFirestore(params);
  };

  const handleAddQuizQuestion = async (params: QuizQuestionInput) => {
    await addQuizQuestionToFirestore(params);
    const items = await fetchQuizQuestions();
    setQuizQuestions(items);
  };

  const handleUpdateQuizQuestion = async (
    params: QuizQuestionInput & { id: string }
  ) => {
    await updateQuizQuestionInFirestore(params);
    const items = await fetchQuizQuestions();
    setQuizQuestions(items);
  };

  const handleDeleteQuizQuestion = async (id: string) => {
    await deleteQuizQuestionFromFirestore(id);
    setQuizQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleResetAllTodayPlays = async () => {
    await resetTodayQuizLeaderboardFromFirestore(todayDateKey);
  };

  const handleResetSingleUserPlay = async (entryId: string) => {
    await resetQuizLeaderboardEntryFromFirestore(entryId);
  };

  const handleSelectUser = (id: UserProfileSlotId) => {
    setActiveUserId(id);
    try {
      window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, id);
    } catch {
      // Ignore storage write errors
    }
  };

  const handleSaveUserProfile = async (params: {
    id: UserProfileSlotId;
    name: string;
    roll: string;
    className: ClassOption | '';
    memberId: string;
    mobile: string;
    fatherName: string;
    motherName: string;
    photoDataUrl: string;
  }) => {
    await saveUserProfileToFirestore(params);
  };

  const activeUserProfile =
    userProfiles.find((p) => p.id === activeUserId) ?? userProfiles[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900 pb-[var(--app-keyboard-inset,0px)]">
      <div className="sticky top-0 z-40 w-full px-3 pt-3 sm:px-6 sm:pt-4 pointer-events-none">
        <header className="pointer-events-auto max-w-5xl mx-auto bg-white border border-slate-200/90 rounded-2xl shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14),0_4px_10px_-2px_rgba(15,23,42,0.06)]">
          <div className="px-3 sm:px-5 h-16 sm:h-[72px] grid grid-cols-[44px_1fr_44px] items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={handleHeaderLeftClick}
              aria-label={isOnHomePage ? 'কুড়িঘর শিশু একাডেমী' : 'ফিরে যান'}
              className={`flex items-center justify-center w-11 h-11 rounded-xl bg-slate-900 text-white shrink-0 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${
                isOnHomePage
                  ? 'cursor-default'
                  : 'cursor-pointer hover:bg-slate-800'
              }`}
            >
              {isOnHomePage ? (
                <GraduationCap className="w-5 h-5" aria-hidden="true" />
              ) : (
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <span className="text-xl sm:text-2xl md:text-[26px] font-bold tracking-tight text-slate-900 text-center whitespace-nowrap truncate">
              কুড়িঘর শিশু একাডেমী
            </span>

            <div className="relative justify-self-end shrink-0" ref={menuContainerRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="মেনু"
                className="flex items-center justify-center w-11 h-11 rounded-xl text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
              >
                {menuOpen ? (
                  <X className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <Menu className="w-6 h-6" aria-hidden="true" />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="প্রধান মেনু"
                  className="absolute right-0 mt-3 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => navigateTo('admin')}
                    className={`w-full text-left px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activePage === 'admin'
                        ? 'bg-slate-100 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    এডমিন
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => navigateTo('student')}
                    className={`w-full text-left px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activePage === 'student'
                        ? 'bg-slate-100 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    শিক্ষার্থী
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  {authSession ? (
                    <>
                      <div className="px-4 py-1.5 text-[11px] text-slate-500 tabular-nums truncate">
                        {authSession.user.phoneE164.startsWith('+880')
                          ? authSession.user.phoneE164.slice(3)
                          : authSession.user.phoneE164}
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        লগআউট
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        pendingAuthActionRef.current = null;
                        setAuthModalReason('');
                        setAuthModalOpen(true);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      লগইন
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
      </div>

      <main
        className={`flex-1 w-full flex flex-col ${
          pageSlideDir === 'right'
            ? 'animate-page-from-right'
            : pageSlideDir === 'left'
              ? 'animate-page-from-left'
              : ''
        }`}
      >
        {activePage === 'student' && (
          <StudentPanel
            images={galleryImages}
            onOpenContact={() => openContactFrom('student')}
            onOpenQuiz={() => navigateTo('student-quiz')}
            onOpenPosts={() => navigateTo('student-posts')}
            onOpenSettings={() => navigateTo('student-settings')}
            onOpenAi={openAiChat}
            onOpenBookNotice={
              isBookNoticeActive ? () => setBookNoticeDismissed(false) : undefined
            }
          />
        )}
        {activePage === 'ai-chat' && (
          <AiChatPage activeUser={activeUserProfile} homeConfig={aiHomeConfig} />
        )}
        {activePage === 'student-quiz' && (
          <div className="flex-1 w-full pb-24">
            <QuizPlayView
              key={activeUserProfile.id}
              questions={quizQuestions}
              activeUser={activeUserProfile}
              profiles={userProfiles}
              leaderboardEntries={quizLeaderboard}
              todayDateKey={todayDateKey}
              onSubmitLeaderboardScore={submitQuizLeaderboardScore}
            />
          </div>
        )}
        {activePage === 'student-posts' && (
          <PhotoPostsView
            posts={photoPosts}
            videos={videoPosts}
            activeUser={activeUserProfile}
            profiles={userProfiles}
            onCreatePost={createPhotoPostInFirestore}
            onToggleLike={togglePhotoPostLikeInFirestore}
            onSharePost={incrementPhotoPostShareInFirestore}
            onDeletePost={deletePhotoPostFromFirestore}
            onCreateVideo={createVideoPostInFirestore}
            onToggleVideoLike={toggleVideoPostLikeInFirestore}
            onShareVideo={incrementVideoPostShareInFirestore}
            onDeleteVideo={deleteVideoPostFromFirestore}
            onError={setRuntimeError}
            activeTab={feedTab}
            onChangeTab={setFeedTab}
            photoUploadTrigger={photoUploadTrigger}
            onFeedScroll={handleFeedScroll}
            onOverlayChange={handleOverlayChange}
          />
        )}
        {activePage === 'student-settings' && (
          <div className="flex-1 w-full pb-24">
            <UserSettingsView
              profiles={userProfiles}
              activeUserId={activeUserId}
              onSaveProfile={handleSaveUserProfile}
            />
          </div>
        )}
        {activePage === 'admin' && (
          <div className="flex-1 w-full pb-24">
            <AdminPanel
              subPage={adminSubPage}
              onChangeSubPage={setAdminSubPage}
              images={galleryImages}
              onAddImages={handleAddImages}
              onRemoveImage={handleRemoveImage}
              activeUser={activeUserProfile}
              profiles={userProfiles}
              activeUserId={activeUserId}
              onSelectUser={handleSelectUser}
              photoPosts={photoPosts}
              videoPosts={videoPosts}
              onCreatePost={createPhotoPostInFirestore}
              onDeletePost={deletePhotoPostFromFirestore}
              onCreateVideo={createVideoPostInFirestore}
              onDeleteVideo={deleteVideoPostFromFirestore}
              directoryEntries={directoryEntries}
              onAddDirectoryEntry={handleAddDirectoryEntry}
              onUpdateDirectoryEntry={handleUpdateDirectoryEntry}
              onApproveDirectoryEntries={handleApproveDirectoryEntries}
              onCancelDirectoryEntries={handleCancelDirectoryEntries}
              marksheets={marksheets}
              marksheetClass={marksheetClass}
              onSelectMarksheetClass={setMarksheetClass}
              marksheetStudentId={marksheetStudentId}
              onSelectMarksheetStudentId={setMarksheetStudentId}
              onSaveMarksheet={handleSaveMarksheet}
              quizQuestions={quizQuestions}
              todayLeaderboardEntries={quizLeaderboard}
              todayDateKey={todayDateKey}
              onAddQuizQuestion={handleAddQuizQuestion}
              onUpdateQuizQuestion={handleUpdateQuizQuestion}
              onDeleteQuizQuestion={handleDeleteQuizQuestion}
              onResetAllTodayPlays={handleResetAllTodayPlays}
              onResetSingleUserPlay={handleResetSingleUserPlay}
              aiHomeConfig={aiHomeConfig}
              onSaveAiHomeConfig={saveAiHomeConfigToFirestore}
              onOpenStudentPanel={() => navigateTo('student')}
              onOpenContact={() => openContactFrom('admin')}
              onOpenVoiceTool={() => setVoiceToolOpen(true)}
            />
          </div>
        )}
        {activePage === 'contact' &&
          (activeChatContact ? (
            <ChatView
              key={`${activeChatContact.id}-${activeUserProfile.id}-${contactReturnTo}`}
              contact={activeChatContact}
              isAdmin={contactReturnTo === 'admin'}
              activeUser={activeUserProfile}
              onError={setRuntimeError}
            />
          ) : (
            <ContactPage
              contacts={contacts}
              onOpenChat={(contact) =>
                requireAuth('মেসেজ পাঠাতে', () => setActiveChatContact(contact))
              }
            />
          ))}
      </main>
      <FloatingBottomNav
        mode={activePage === 'student-posts' ? 'posts' : 'home'}
        activeKey={
          activePage === 'student-posts'
            ? ((feedTab === 'videos' ? 'videos' : 'posts') as BottomNavKey)
            : activePage === 'ai-chat'
              ? 'ai'
              : activePage === 'student-settings'
                ? 'settings'
                : activePage === 'student-quiz'
                  ? 'quiz'
                  : activePage === 'contact'
                    ? 'contact'
                    : activePage === 'admin'
                      ? null
                      : 'home'
        }
        activeUser={activeUserProfile}
        isDarkTheme={activePage === 'student-posts' && feedTab === 'videos'}
        forceHidden={isFeedOverlayOpen}
        resetToken={`${activePage}-${feedTab}-${activeChatContact?.id ?? ''}-${adminSubPage}`}
        scrollSignal={scrollSignal}
        onSelectHome={handleOpenHomeTab}
        onSelectContact={() => openContactFrom('student')}
        onSelectPosts={handleOpenPostsTab}
        onSelectAi={openAiChat}
        onSelectSettings={handleOpenProfilePage}
        onSelectQuiz={() => navigateTo('student-quiz')}
        onSelectVideos={handleOpenVideosTab}
        onSelectUpload={handleOpenPhotoUpload}
        onSelectProfile={handleOpenProfilePage}
      />
      <OfflineIndicator />
      <TempVoiceNumberTool
        isOpen={voiceToolOpen}
        onClose={() => setVoiceToolOpen(false)}
      />
      <PhoneAuthModal
        isOpen={authModalOpen}
        reasonLabel={authModalReason}
        onClose={() => {
          setAuthModalOpen(false);
          pendingAuthActionRef.current = null;
          setAuthModalReason('');
        }}
        onSuccess={handleAuthSuccess}
      />
      {isBookNoticeActive && (
        <BookDistributionNoticeModal
          isOpen={showBookNoticeModal}
          onClose={() => setBookNoticeDismissed(true)}
        />
      )}
    </div>
  );
}
