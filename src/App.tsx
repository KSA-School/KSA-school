/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, GraduationCap, LogOut, Menu, X } from 'lucide-react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import AdminPanel, { type AdminSubPage } from './components/AdminPanel';
import ChatView from './components/ChatView';
import ContactPage from './components/ContactPage';
import GalleryUploadView from './components/GalleryUploadView';
import LoginFlowPage from './components/LoginFlowPage';
import MarksheetManager from './components/MarksheetManager';
import { OfflineIndicator } from './components/PWAInstallButton';
import StudentDirectoryManager from './components/StudentDirectoryManager';
import StudentPanel from './components/StudentPanel';
import { auth, googleProvider } from './firebase';
import {
  addDirectoryEntryToFirestore,
  addGalleryImagesToFirestore,
  approveDirectoryEntriesInFirestore,
  cancelDirectoryEntriesInFirestore,
  checkUserIsAdmin,
  claimStudentDirectoryEntry,
  createStudentProfileFromPhone,
  deleteUserAccessFromFirestore,
  getOwnDirectoryEntry,
  removeGalleryImageFromFirestore,
  saveMarksheetToFirestore,
  saveOtpSettingsToFirestore,
  saveUserAccessToFirestore,
  subscribeAllUserAccess,
  subscribeContacts,
  subscribeDirectoryEntries,
  subscribeGalleryImages,
  subscribeMarksheets,
  subscribeOtpSettings,
  subscribeOwnUserAccess,
  subscribeStudentDirectoryIndex,
  subscribeStudentProfile,
  syncMissingDirectoryIndexDocs,
  updateDirectoryEntryInFirestore,
  verifyStudentOtpInFirestore,
} from './services/firestoreService';
import {
  STUDENT_CLASS_OPTIONS,
  type ClassOption,
  type ContactEntry,
  type DirectoryEntry,
  type Marksheet,
  type MarksheetPermissions,
  type OtpSettings,
  type StudentClassOption,
  type StudentDirectoryIndexItem,
  type StudentProfile,
  type SubjectMarks,
  type UserAccess,
  type UserAccessButtons,
} from './types/directory';
import type { GalleryImage } from './types/gallery';
import { emailToAccessId } from './utils/bengali';

type PageView =
  | 'student'
  | 'login'
  | 'admin'
  | 'contact'
  | 'delegated-students'
  | 'delegated-upload'
  | 'delegated-marksheet';

function formatAuthErrorMessage(code: string): string {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `এই ডোমেইন (${host}) Firebase-এ অনুমোদিত নয়। Firebase Console > Authentication > Settings > Authorized domains-এ এটি যোগ করুন।`;
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপ-আপ ব্লক করেছে। অনুগ্রহ করে পপ-আপ অনুমতি দিন অথবা আবার চেষ্টা করুন।';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'লগইন উইন্ডো বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    default:
      return code
        ? `লগইন করা যায়নি (${code})। অনুগ্রহ করে আবার চেষ্টা করুন।`
        : 'লগইন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<PageView>('login');
  const [contactReturnTo, setContactReturnTo] = useState<'student' | 'admin'>(
    'student'
  );
  const [activeChatContact, setActiveChatContact] =
    useState<ContactEntry | null>(null);
  const [adminSubPage, setAdminSubPage] = useState<AdminSubPage>('dashboard');
  const [marksheetClass, setMarksheetClass] =
    useState<StudentClassOption>('প্লে');
  const [marksheetStudentId, setMarksheetStudentId] = useState<string | null>(
    null
  );
  const [loginSelectedClass, setLoginSelectedClass] =
    useState<ClassOption | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [phoneVerified, setPhoneVerified] = useState(false);

  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [directoryEntries, setDirectoryEntries] = useState<DirectoryEntry[]>([]);
  const [directoryIndex, setDirectoryIndex] = useState<StudentDirectoryIndexItem[]>([]);
  const [directoryIndexLoaded, setDirectoryIndexLoaded] = useState(false);
  const [marksheets, setMarksheets] = useState<Record<string, Marksheet>>({});
  const [allUserAccess, setAllUserAccess] = useState<UserAccess[]>([]);
  const [ownAccess, setOwnAccess] = useState<UserAccess | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [studentProfileLoaded, setStudentProfileLoaded] = useState(false);
  const [claimedDirectoryEntry, setClaimedDirectoryEntry] =
    useState<DirectoryEntry | null>(null);
  const [otpSettings, setOtpSettings] = useState<OtpSettings | null>(null);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const menuContainerRef = useRef<HTMLDivElement>(null);
  const syncedIndexIdsRef = useRef<Set<string>>(new Set());

  if (runtimeError) {
    throw runtimeError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setPhoneVerified(Boolean(nextUser?.phoneNumber));
      if (!nextUser) {
        setIsAdmin(false);
        setAllUserAccess([]);
        setOwnAccess(null);
        setDirectoryEntries([]);
        setDirectoryIndex([]);
        setDirectoryIndexLoaded(false);
        setMarksheets({});
        setStudentProfile(null);
        setStudentProfileLoaded(false);
        setClaimedDirectoryEntry(null);
        setOtpSettings(null);
        syncedIndexIdsRef.current = new Set();
        setAuthReady(true);
        return;
      }

      try {
        if (window.sessionStorage.getItem('ksa_pending_login_flow') === '1') {
          window.sessionStorage.removeItem('ksa_pending_login_flow');
          setActivePage('login');
        }
      } catch {
        // ignore storage errors
      }

      void checkUserIsAdmin(
        nextUser.uid,
        nextUser.email,
        nextUser.emailVerified
      )
        .then((adminFlag) => {
          setIsAdmin(adminFlag);
          setAuthReady(true);
        })
        .catch(() => {
          setIsAdmin(false);
          setAuthReady(true);
        });
    });

    void getRedirectResult(auth).catch((err: unknown) => {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code) {
        setAuthError(formatAuthErrorMessage(code));
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setGalleryImages([]);
      setContacts([]);
      return;
    }

    const unsubImages = subscribeGalleryImages(setGalleryImages, setRuntimeError);
    const unsubContacts = subscribeContacts(setContacts, setRuntimeError);

    return () => {
      unsubImages();
      unsubContacts();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAllUserAccess([]);
      setOtpSettings(null);
      return;
    }

    const unsubAccess = subscribeAllUserAccess(setAllUserAccess, setRuntimeError);
    const unsubOtp = subscribeOtpSettings(setOtpSettings, setRuntimeError);

    return () => {
      unsubAccess();
      unsubOtp();
    };
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (!authReady || !user || !user.email || !user.emailVerified) {
      setOwnAccess(null);
      return;
    }

    return subscribeOwnUserAccess(user.email, setOwnAccess, setRuntimeError);
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setDirectoryIndex([]);
      setDirectoryIndexLoaded(false);
      return;
    }

    return subscribeStudentDirectoryIndex(
      (items) => {
        setDirectoryIndex(items);
        setDirectoryIndexLoaded(true);
      },
      setRuntimeError
    );
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || isAdmin || !user.emailVerified) {
      setStudentProfile(null);
      setStudentProfileLoaded(Boolean(authReady && (!user || isAdmin)));
      setClaimedDirectoryEntry(null);
      return;
    }

    setStudentProfileLoaded(false);
    return subscribeStudentProfile(
      user.uid,
      (profile) => {
        setStudentProfile(profile);
        setStudentProfileLoaded(true);
      },
      setRuntimeError
    );
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (!studentProfile?.studentId || !user || isAdmin) {
      setClaimedDirectoryEntry(null);
      return;
    }
    if (claimedDirectoryEntry?.id === studentProfile.studentId) {
      return;
    }
    let cancelled = false;
    void getOwnDirectoryEntry(studentProfile.studentId)
      .then((entry) => {
        if (!cancelled) {
          setClaimedDirectoryEntry(entry);
        }
      })
      .catch(() => {
        // errors handled by getOwnDirectoryEntry
      });
    return () => {
      cancelled = true;
    };
  }, [studentProfile?.studentId, user, isAdmin, claimedDirectoryEntry?.id]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      isAdmin ||
      !studentProfileLoaded ||
      studentProfile ||
      !user.phoneNumber ||
      !user.email
    ) {
      return;
    }
    void createStudentProfileFromPhone(user.uid, user.email, user.phoneNumber).catch(
      (error: unknown) => {
        setAuthError(error instanceof Error ? error.message : 'প্রোফাইল তৈরি করা যায়নি।');
      }
    );
  }, [authReady, user, isAdmin, studentProfileLoaded, studentProfile]);

  useEffect(() => {
    const canReadDirectory = Boolean(
      authReady &&
        user &&
        (isAdmin || ownAccess?.buttons.addStudent || ownAccess?.buttons.marksheet)
    );
    const canReadMarksheets = Boolean(
      authReady && user && (isAdmin || ownAccess?.buttons.marksheet)
    );

    const unsubDirectory = canReadDirectory
      ? subscribeDirectoryEntries(setDirectoryEntries, setRuntimeError)
      : undefined;
    if (!canReadDirectory) {
      setDirectoryEntries([]);
    }

    const unsubMarksheets = canReadMarksheets
      ? subscribeMarksheets(setMarksheets, setRuntimeError)
      : undefined;
    if (!canReadMarksheets) {
      setMarksheets({});
    }

    return () => {
      unsubDirectory?.();
      unsubMarksheets?.();
    };
  }, [authReady, user, isAdmin, ownAccess]);

  useEffect(() => {
    if (!isAdmin || !directoryIndexLoaded || directoryEntries.length === 0) {
      return;
    }
    const existingIds = new Set<string>(directoryIndex.map((item) => item.id));
    for (const syncedId of syncedIndexIdsRef.current) {
      existingIds.add(syncedId);
    }
    const missing = directoryEntries.filter((entry) => !existingIds.has(entry.id));
    if (missing.length === 0) return;
    for (const entry of missing) {
      syncedIndexIdsRef.current.add(entry.id);
    }
    void syncMissingDirectoryIndexDocs(missing, new Set()).catch((err) => {
      setRuntimeError(err instanceof Error ? err : new Error(String(err)));
    });
  }, [isAdmin, directoryIndexLoaded, directoryEntries, directoryIndex]);

  useEffect(() => {
    if (!authReady) return;
    if (
      activePage === 'delegated-students' &&
      !ownAccess?.buttons.addStudent
    ) {
      setActivePage('student');
    } else if (
      activePage === 'delegated-upload' &&
      !ownAccess?.buttons.uploadImage
    ) {
      setActivePage('student');
    } else if (
      activePage === 'delegated-marksheet' &&
      !ownAccess?.buttons.marksheet
    ) {
      setMarksheetStudentId(null);
      setActivePage('student');
    }
  }, [authReady, activePage, ownAccess]);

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

  const isBootstrapping =
    !authReady || (Boolean(user) && !isAdmin && !studentProfileLoaded);
  const isLoggedInAndVerified = Boolean(
    authReady && user && (isAdmin || studentProfile?.otpVerified)
  );
  const needsIdClaim = Boolean(
    authReady && user && !isAdmin && studentProfileLoaded && !studentProfile
  );
  const needsOtpVerify = Boolean(
    authReady && user && !isAdmin && studentProfile && !studentProfile.otpVerified
  );
  const nextPhoneVerification = Boolean(
    authReady && user && !isAdmin && !user.phoneNumber && !phoneVerified
  );

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setMenuOpen(false);
      setActiveChatContact(null);
      setLoginSelectedClass(null);
      setActivePage('login');
      return;
    }
    if (isAdmin) {
      if (activePage === 'login') {
        setActivePage('admin');
      }
      return;
    }
    if (!studentProfileLoaded) return;
    if (nextPhoneVerification) {
      setMenuOpen(false);
      setActivePage('login');
      return;
    }
    if (!studentProfile) {
      setMenuOpen(false);
      setActiveChatContact(null);
      setActivePage('login');
      return;
    }
    if (!studentProfile.otpVerified) {
      setMenuOpen(false);
      if (activePage !== 'login' && activePage !== 'student') {
        setActivePage('student');
      }
      return;
    }
    if (activePage === 'login') {
      setActivePage('student');
    }
  }, [
    authReady,
    user,
    isAdmin,
    studentProfileLoaded,
    studentProfile,
    activePage,
    nextPhoneVerification,
  ]);

  const showLoginView =
    !isBootstrapping &&
    (!user || nextPhoneVerification || (needsOtpVerify && activePage === 'login'));

  const canGoBack = showLoginView
    ? Boolean(
        user &&
          (loginSelectedClass !== null ||
            (needsOtpVerify && activePage === 'login'))
      )
    : activePage !== 'student';

  const isOnHomePage = !canGoBack;

  const navigateTo = (page: PageView) => {
    setActivePage(page);
    setActiveChatContact(null);
    if (page === 'login') {
      setLoginSelectedClass(null);
    }
    if (page === 'admin') {
      setAdminSubPage('dashboard');
      setMarksheetClass('প্লে');
      setMarksheetStudentId(null);
    }
    setMenuOpen(false);
  };

  const openContactFrom = (origin: 'student' | 'admin') => {
    setContactReturnTo(origin);
    setActiveChatContact(null);
    setActivePage('contact');
    setMenuOpen(false);
  };

  const openDelegatedPage = (
    page: 'addStudent' | 'uploadImage' | 'marksheet'
  ) => {
    setMenuOpen(false);
    setActiveChatContact(null);
    if (page === 'addStudent') {
      setActivePage('delegated-students');
      return;
    }
    if (page === 'uploadImage') {
      setActivePage('delegated-upload');
      return;
    }
    const firstAllowedClass =
      STUDENT_CLASS_OPTIONS.find(
        (cls) => (ownAccess?.marksheetPermissions[cls]?.length ?? 0) > 0
      ) ?? 'প্লে';
    setMarksheetClass(firstAllowedClass);
    setMarksheetStudentId(null);
    setActivePage('delegated-marksheet');
  };

  const handleHeaderLeftClick = () => {
    setMenuOpen(false);
    if (!canGoBack) return;
    if (showLoginView || activePage === 'login') {
      if (loginSelectedClass !== null) {
        setLoginSelectedClass(null);
      } else if (needsOtpVerify) {
        setActivePage('student');
      }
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
    if (activePage === 'delegated-marksheet') {
      if (marksheetStudentId !== null) {
        setMarksheetStudentId(null);
      } else {
        setActivePage('student');
      }
      return;
    }
    if (
      activePage === 'delegated-students' ||
      activePage === 'delegated-upload'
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

  const handleSignIn = async () => {
    setAuthError(null);
    const inIframe = window.self !== window.top;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      nav.standalone === true;
    const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

    const markRedirectIntent = () => {
      if (activePage === 'login') {
        try {
          window.sessionStorage.setItem('ksa_pending_login_flow', '1');
        } catch {
          // ignore storage errors
        }
      }
    };

    if (!inIframe && isStandalone && isIOS) {
      try {
        markRedirectIntent();
        await signInWithRedirect(auth, googleProvider);
      } catch (err: unknown) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        setAuthError(formatAuthErrorMessage(code));
      }
      return;
    }

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';

      const shouldFallbackToRedirect =
        !inIframe &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment' ||
          (isStandalone && code === 'auth/internal-error'));

      if (shouldFallbackToRedirect) {
        try {
          markRedirectIntent();
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          const rCode =
            redirectErr && typeof redirectErr === 'object' && 'code' in redirectErr
              ? String((redirectErr as { code?: unknown }).code ?? '')
              : '';
          setAuthError(formatAuthErrorMessage(rCode));
          return;
        }
      }

      setAuthError(formatAuthErrorMessage(code));
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setMenuOpen(false);
    setActiveChatContact(null);
    setLoginSelectedClass(null);
    await signOut(auth);
    setActivePage('login');
  };

  const handleClaimStudentId = async (entryId: string) => {
    if (!user || !user.email) {
      throw new Error('আগে Google দিয়ে লগইন করুন।');
    }
    const entry = await claimStudentDirectoryEntry({
      entryId,
      uid: user.uid,
      email: user.email,
    });
    setClaimedDirectoryEntry(entry);
    setLoginSelectedClass(null);
    setActivePage('student');
  };

  const handleVerifyOtp = async (otpCode: string) => {
    if (!user) return;
    await verifyStudentOtpInFirestore(user.uid, otpCode);
  };

  const handleSaveOtp = async (otpCode: string) => {
    if (!user) {
      throw new Error('লগইন করা নেই।');
    }
    return saveOtpSettingsToFirestore(otpCode, user.uid);
  };

  const handleAddImages = async (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => {
    if (!user) return;
    await addGalleryImagesToFirestore(newImages, user.uid);
  };

  const handleRemoveImage = async (id: string) => {
    await removeGalleryImageFromFirestore(id);
  };

  const handleAddDirectoryEntry = async (
    entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>
  ) => {
    if (!user) return;
    await addDirectoryEntryToFirestore(entry, user.uid);
  };

  const handleUpdateDirectoryEntry = async (entry: DirectoryEntry) => {
    await updateDirectoryEntryInFirestore(entry);
    if (isAdmin && user) {
      const existingAccess = allUserAccess.find(
        (item) => item.studentId === entry.id
      );
      if (existingAccess) {
        const nextEmail = entry.gmail.trim().toLowerCase();
        const nextAccessId = nextEmail ? emailToAccessId(nextEmail) : '';
        if (nextAccessId && nextAccessId === existingAccess.accessId) {
          await saveUserAccessToFirestore({
            entry,
            buttons: existingAccess.buttons,
            marksheetPermissions: existingAccess.marksheetPermissions,
            uid: user.uid,
          });
        } else {
          await deleteUserAccessFromFirestore(existingAccess.accessId);
          if (nextAccessId && nextEmail.length >= 3) {
            await saveUserAccessToFirestore({
              entry,
              buttons: existingAccess.buttons,
              marksheetPermissions: existingAccess.marksheetPermissions,
              uid: user.uid,
            });
          }
        }
      }
    }
  };

  const handleApproveDirectoryEntries = async (entries: DirectoryEntry[]) => {
    await approveDirectoryEntriesInFirestore(entries);
  };

  const handleCancelDirectoryEntries = async (ids: string[]) => {
    const idSet = new Set(ids);
    const matchingAccessIds = new Set<string>();
    for (const access of allUserAccess) {
      if (idSet.has(access.studentId)) {
        matchingAccessIds.add(access.accessId);
      }
    }
    for (const entry of directoryEntries) {
      if (idSet.has(entry.id) && entry.gmail.trim()) {
        const candidateId = emailToAccessId(entry.gmail);
        if (allUserAccess.some((a) => a.accessId === candidateId)) {
          matchingAccessIds.add(candidateId);
        }
      }
    }
    await cancelDirectoryEntriesInFirestore(ids, Array.from(matchingAccessIds));
  };

  const handleSaveAccess = async (params: {
    entry: DirectoryEntry;
    buttons: UserAccessButtons;
    marksheetPermissions: MarksheetPermissions;
  }) => {
    if (!user) return;
    await saveUserAccessToFirestore({
      ...params,
      uid: user.uid,
    });
  };

  const handleDeleteAccess = async (accessId: string) => {
    await deleteUserAccessFromFirestore(accessId);
  };

  const handleSaveMarksheet = async (params: {
    studentId: string;
    className: StudentClassOption;
    marks: SubjectMarks;
  }) => {
    if (!user) return;
    await saveMarksheetToFirestore({
      ...params,
      uid: user.uid,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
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

            <div
              className="relative justify-self-end shrink-0"
              ref={menuContainerRef}
            >
              {isAdmin ? (
                <>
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
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>লগআউট</span>
                </button>
              )}
            </div>
          </div>
        </header>
      </div>

      <main className="flex-1 w-full flex flex-col">
        {isBootstrapping ? (
          <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-16 flex items-center justify-center">
            <p className="text-sm font-medium text-slate-500">লোড হচ্ছে...</p>
          </section>
        ) : showLoginView ? (
          <LoginFlowPage
            authReady={authReady}
            user={user}
            isAdmin={isAdmin}
            authError={authError}
            directoryIndex={directoryIndex}
            contacts={contacts}
            selectedClass={loginSelectedClass}
            onSelectClass={setLoginSelectedClass}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onClaimId={handleClaimStudentId}
            phoneVerified={phoneVerified}
            onPhoneVerified={async () => {
              if (!user?.phoneNumber || !user.email) {
                throw new Error('Google account-এর তথ্য পাওয়া যায়নি।');
              }
              await createStudentProfileFromPhone(
                user.uid,
                user.email,
                user.phoneNumber
              );
              setPhoneVerified(true);
            }}
            onGoHome={() => navigateTo('student')}
          />
        ) : (
          <>
            {activePage === 'student' && (
              <StudentPanel
                images={galleryImages}
                user={user}
                isAdmin={isAdmin}
                ownAccess={ownAccess}
                studentProfile={studentProfile}
                claimedEntry={claimedDirectoryEntry}
                authError={authError}
                onSignOut={handleSignOut}
                onVerifyOtp={handleVerifyOtp}
                onChangeStudentId={() => navigateTo('login')}
                onOpenContact={() => openContactFrom('student')}
                onOpenDelegatedPage={openDelegatedPage}
              />
            )}
            {activePage === 'delegated-students' &&
              ownAccess?.buttons.addStudent && (
                <StudentDirectoryManager
                  entries={directoryEntries}
                  onAddEntry={handleAddDirectoryEntry}
                  onUpdateEntry={handleUpdateDirectoryEntry}
                  onApproveEntries={handleApproveDirectoryEntries}
                  onCancelEntries={handleCancelDirectoryEntries}
                  canManageAccess={false}
                />
              )}
            {activePage === 'delegated-upload' &&
              ownAccess?.buttons.uploadImage && (
                <GalleryUploadView
                  images={galleryImages}
                  onAddImages={handleAddImages}
                  onRemoveImage={handleRemoveImage}
                />
              )}
            {activePage === 'delegated-marksheet' &&
              ownAccess?.buttons.marksheet && (
                <MarksheetManager
                  entries={directoryEntries}
                  marksheets={marksheets}
                  selectedClass={marksheetClass}
                  onSelectClass={setMarksheetClass}
                  selectedStudentId={marksheetStudentId}
                  onSelectStudentId={setMarksheetStudentId}
                  marksheetPermissions={ownAccess.marksheetPermissions}
                  onSaveMarksheet={handleSaveMarksheet}
                />
              )}
            {activePage === 'admin' && (
              <AdminPanel
                authReady={authReady}
                user={user}
                isAdmin={isAdmin}
                authError={authError}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                subPage={adminSubPage}
                onChangeSubPage={setAdminSubPage}
                images={galleryImages}
                onAddImages={handleAddImages}
                onRemoveImage={handleRemoveImage}
                directoryEntries={directoryEntries}
                onAddDirectoryEntry={handleAddDirectoryEntry}
                onUpdateDirectoryEntry={handleUpdateDirectoryEntry}
                onApproveDirectoryEntries={handleApproveDirectoryEntries}
                onCancelDirectoryEntries={handleCancelDirectoryEntries}
                userAccessList={allUserAccess}
                onSaveAccess={handleSaveAccess}
                onDeleteAccess={handleDeleteAccess}
                marksheets={marksheets}
                marksheetClass={marksheetClass}
                onSelectMarksheetClass={setMarksheetClass}
                marksheetStudentId={marksheetStudentId}
                onSelectMarksheetStudentId={setMarksheetStudentId}
                onSaveMarksheet={handleSaveMarksheet}
                otpSettings={otpSettings}
                onSaveOtp={handleSaveOtp}
                onOpenStudentPanel={() => navigateTo('student')}
                onOpenContact={() => openContactFrom('admin')}
              />
            )}
            {activePage === 'contact' &&
              (activeChatContact ? (
                <ChatView
                  contact={activeChatContact}
                  user={user}
                  isAdmin={isAdmin}
                  authError={authError}
                  onSignIn={handleSignIn}
                  onError={setRuntimeError}
                />
              ) : (
                <ContactPage
                  contacts={contacts}
                  userEmail={user?.email}
                  isAdmin={isAdmin}
                  onOpenChat={(contact) => setActiveChatContact(contact)}
                />
              ))}
          </>
        )}
      </main>
      <OfflineIndicator />
    </div>
  );
}
