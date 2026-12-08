import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  LogIn,
  LogOut,
  Search,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CLASS_OPTIONS,
  type ClassOption,
  type ContactEntry,
  type StudentDirectoryIndexItem,
} from '../types/directory';
import { compareDirectoryEntriesById } from '../utils/bengali';
import PhoneVerificationPage from './PhoneVerificationPage';

interface LoginFlowPageProps {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  authError: string | null;
  directoryIndex: StudentDirectoryIndexItem[];
  contacts: ContactEntry[];
  selectedClass: ClassOption | null;
  onSelectClass: (cls: ClassOption | null) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClaimId: (entryId: string) => Promise<void>;
  phoneVerified: boolean;
  onPhoneVerified: () => Promise<void>;
  onGoHome: () => void;
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

export default function LoginFlowPage({
  authReady,
  user,
  isAdmin,
  authError,
  directoryIndex,
  contacts,
  selectedClass,
  onSelectClass,
  onSignIn,
  onSignOut,
  onClaimId,
  phoneVerified,
  onPhoneVerified,
  onGoHome,
}: LoginFlowPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  const mergedAll = useMemo(() => {
    const map = new Map<string, StudentDirectoryIndexItem>();

    for (const c of contacts) {
      map.set(c.id, {
        id: c.id,
        name: c.name,
        roll: c.roll,
        memberId: c.memberId,
        className: c.className,
        photoDataUrl: c.photoDataUrl,
        approved: true,
        isClaimed: Boolean(c.gmail.trim()),
        updatedAt: c.createdAt,
      });
    }

    for (const item of directoryIndex) {
      map.set(item.id, item);
    }

    return Array.from(map.values());
  }, [contacts, directoryIndex]);

  const countByClass = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cls of CLASS_OPTIONS) {
      counts[cls] = 0;
    }
    for (const item of mergedAll) {
      counts[item.className] = (counts[item.className] ?? 0) + 1;
    }
    return counts;
  }, [mergedAll]);

  const classEntries = useMemo(() => {
    if (!selectedClass) return [];
    const q = searchQuery.trim().toLowerCase();
    return mergedAll
      .filter((item) => item.className === selectedClass)
      .filter((item) => {
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.memberId.toLowerCase().includes(q) ||
          item.roll.toLowerCase().includes(q)
        );
      })
      .sort(compareDirectoryEntriesById);
  }, [mergedAll, selectedClass, searchQuery]);

  const handleSelectEntry = async (entryId: string) => {
    setClaimError(null);
    setClaimingId(entryId);
    try {
      await onClaimId(entryId);
    } catch (err: unknown) {
      setClaimError(
        err instanceof Error
          ? err.message
          : 'আইডি নির্বাচন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setClaimingId(null);
    }
  };

  if (!authReady) {
    return (
      <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-16 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-500">যাচাই করা হচ্ছে...</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section
        aria-label="লগইন"
        className="w-full max-w-md mx-auto px-4 sm:px-6 py-14 flex flex-col items-center"
      >
        <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
            <LogIn className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-semibold text-slate-900">লগইন</h1>
            <p className="text-sm text-slate-600">
              আপনার অ্যাকাউন্টে প্রবেশ করতে Google দিয়ে লগইন করুন।
            </p>
          </div>
          {authError && (
            <p className="text-xs font-medium text-red-600">{authError}</p>
          )}
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Google দিয়ে লগইন করুন</span>
          </button>
        </div>
      </section>
    );
  }

  if (!user.phoneNumber && !phoneVerified) {
    return <PhoneVerificationPage user={user} onVerified={onPhoneVerified} />;
  }

  return (
    <section className="w-full max-w-md mx-auto px-4 sm:px-6 py-16 flex items-center justify-center">
      <p className="text-sm font-medium text-slate-500">প্রোফাইল লোড হচ্ছে...</p>
    </section>
  );

  if (selectedClass === null) {
    return (
      <section
        aria-label="শ্রেণি নির্বাচন"
        className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6"
      >
        <div className="flex flex-col gap-1.5 text-center sm:text-left">
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">
            শ্রেণি নির্বাচন করুন
          </h1>
          <p className="text-sm text-slate-600">
            আপনার শ্রেণি অথবা শিক্ষক বিভাগ নির্বাচন করে নিজের আইডি খুঁজে নিন।
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
          {CLASS_OPTIONS.map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => {
                setClaimError(null);
                setSearchQuery('');
                onSelectClass(cls);
              }}
              className="bg-white border border-slate-200/90 hover:border-slate-400 rounded-2xl p-4 sm:p-5 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.12)] transition-all flex items-center justify-between gap-2 text-left cursor-pointer min-h-[72px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <div className="min-w-0">
                <span className="block text-base sm:text-lg font-semibold text-slate-900 truncate">
                  {cls}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5 tabular-nums">
                  {countByClass[cls] ?? 0} জন
                </span>
              </div>
              <ChevronRight
                className="w-4 h-4 text-slate-400 shrink-0"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 pt-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              হোম পেইজে যান
            </button>
          )}
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>লগআউট</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="আইডি নির্বাচন"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">
            {selectedClass}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            তালিকা থেকে আপনার আইডি নির্বাচন করুন।
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setClaimError(null);
            setSearchQuery('');
            onSelectClass(null);
          }}
          className="px-4 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer whitespace-nowrap"
        >
          শ্রেণি পরিবর্তন
        </button>
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="নাম, আইডি বা রোল দিয়ে খুঁজুন..."
          className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
        />
      </div>

      {claimError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs sm:text-sm font-medium"
        >
          {claimError}
        </div>
      )}

      {classEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-2.5 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <Users className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-slate-500">
            এই শ্রেণিতে কোনো আইডি পাওয়া যায়নি
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {classEntries.map((entry) => {
            const isSelecting = claimingId === entry.id;
            return (
              <article
                key={entry.id}
                className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] hover:border-slate-300 transition-all flex items-center justify-between gap-3.5"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {entry.photoDataUrl ? (
                    <img
                      src={entry.photoDataUrl}
                      alt={entry.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-12 h-12 rounded-full bg-slate-900 text-white font-semibold text-lg flex items-center justify-center shrink-0"
                    >
                      {getInitial(entry.name)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate leading-snug">
                      {entry.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                      <span className="font-medium text-slate-700">
                        আইডি: {entry.memberId || '—'}
                      </span>
                      {entry.roll && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>রোল: {entry.roll}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{entry.approved ? 'অনুমোদিত' : 'পূরণকৃত'}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={claimingId !== null}
                  onClick={() => void handleSelectEntry(entry.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shrink-0 transition-transform active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isSelecting ? 'অপেক্ষা করুন...' : 'নির্বাচন করুন'}</span>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
