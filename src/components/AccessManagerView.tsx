import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  KeyRound,
  Pencil,
  Save,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ACCESS_BUTTON_OPTIONS,
  MARKSHEET_SUBJECTS,
  STUDENT_CLASS_OPTIONS,
  type AccessButtonKey,
  type DirectoryEntry,
  type MarksheetPermissions,
  type StudentClassOption,
  type SubjectKey,
  type UserAccess,
  type UserAccessButtons,
} from '../types/directory';
import {
  compareDirectoryEntriesById,
  createEmptyAccessButtons,
  emailToAccessId,
  toBengaliDigits,
} from '../utils/bengali';

type AccessViewStep = 'list' | 'edit' | 'marksheet-scope';

interface AccessManagerViewProps {
  mode: 'list' | 'edit';
  initialEntry: DirectoryEntry | null;
  entries: DirectoryEntry[];
  userAccessList: UserAccess[];
  onSaveAccess: (params: {
    entry: DirectoryEntry;
    buttons: UserAccessButtons;
    marksheetPermissions: MarksheetPermissions;
  }) => Promise<void>;
  onDeleteAccess: (accessId: string) => Promise<void>;
  onClose: () => void;
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

function formatGrantedButtonsText(buttons: UserAccessButtons): string {
  const activeLabels = ACCESS_BUTTON_OPTIONS.filter((opt) => buttons[opt.key]).map(
    (opt) => opt.label
  );
  return activeLabels.length > 0 ? activeLabels.join(' · ') : 'কোনো বাটন নেই';
}

function formatMarksheetScopeSummary(perms: MarksheetPermissions): string {
  const parts: string[] = [];
  for (const cls of STUDENT_CLASS_OPTIONS) {
    const subjs = perms[cls];
    if (subjs && subjs.length > 0) {
      const labels = subjs
        .map((k) => MARKSHEET_SUBJECTS.find((s) => s.key === k)?.label)
        .filter(Boolean);
      parts.push(`${cls} (${labels.join(', ')})`);
    }
  }
  return parts.join(' · ');
}

export default function AccessManagerView({
  mode,
  initialEntry,
  entries,
  userAccessList,
  onSaveAccess,
  onDeleteAccess,
  onClose,
}: AccessManagerViewProps) {
  const findExistingForEntry = (entry: DirectoryEntry | null): UserAccess | undefined => {
    if (!entry) return undefined;
    const byId = userAccessList.find((a) => a.studentId === entry.id);
    if (byId) return byId;
    if (entry.gmail.trim()) {
      const targetAccessId = emailToAccessId(entry.gmail);
      return userAccessList.find((a) => a.accessId === targetAccessId);
    }
    return undefined;
  };

  const initialExisting = findExistingForEntry(initialEntry);

  const [step, setStep] = useState<AccessViewStep>(mode);
  const [targetEntry, setTargetEntry] = useState<DirectoryEntry | null>(
    initialEntry
  );
  const [buttons, setButtons] = useState<UserAccessButtons>(() =>
    initialExisting ? { ...initialExisting.buttons } : createEmptyAccessButtons()
  );
  const [marksheetPermissions, setMarksheetPermissions] =
    useState<MarksheetPermissions>(() =>
      initialExisting ? { ...initialExisting.marksheetPermissions } : {}
    );
  const [activeScopeClass, setActiveScopeClass] =
    useState<StudentClassOption>('প্লে');
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const startEditingAccess = (access: UserAccess) => {
    const liveEntry =
      entries.find((e) => e.id === access.studentId) ??
      ({
        id: access.studentId,
        name: access.studentName,
        roll: access.roll,
        memberId: access.memberId,
        className: access.className,
        fatherName: '',
        motherName: '',
        mobile: '',
        gmail: access.email,
        photoDataUrl: access.photoDataUrl,
        approved: true,
        createdBy: '',
        createdAt: access.createdAt,
      } satisfies DirectoryEntry);

    setTargetEntry(liveEntry);
    setButtons({ ...access.buttons });
    setMarksheetPermissions({ ...access.marksheetPermissions });
    setFeedback(null);
    setStep('edit');
  };

  const handleToggleButton = (key: AccessButtonKey) => {
    setFeedback(null);
    if (key === 'marksheet') {
      const nextVal = !buttons.marksheet;
      setButtons((prev) => ({ ...prev, marksheet: nextVal }));
      if (nextVal) {
        setStep('marksheet-scope');
      }
      return;
    }
    setButtons((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleSubject = (cls: StudentClassOption, subjectKey: SubjectKey) => {
    setMarksheetPermissions((prev) => {
      const current = prev[cls] ?? [];
      const exists = current.includes(subjectKey);
      const nextList = exists
        ? current.filter((k) => k !== subjectKey)
        : [...current, subjectKey];
      const updated = { ...prev };
      if (nextList.length === 0) {
        delete updated[cls];
      } else {
        updated[cls] = nextList;
      }
      return updated;
    });
  };

  const handleToggleAllClassSubjects = (cls: StudentClassOption) => {
    setMarksheetPermissions((prev) => {
      const current = prev[cls] ?? [];
      const allKeys = MARKSHEET_SUBJECTS.map((s) => s.key);
      const updated = { ...prev };
      if (current.length === allKeys.length) {
        delete updated[cls];
      } else {
        updated[cls] = [...allKeys];
      }
      return updated;
    });
  };

  const handleConfirmScope = () => {
    const hasAnySubject = Object.values(marksheetPermissions).some(
      (arr) => Array.isArray(arr) && arr.length > 0
    );
    if (!hasAnySubject) {
      setFeedback({
        type: 'error',
        message: 'কমপক্ষে একটি শ্রেণির একটি বিষয় নির্বাচন করুন।',
      });
      return;
    }
    setFeedback(null);
    setStep('edit');
  };

  const handleSave = async () => {
    if (!targetEntry || isBusy) return;
    if (!targetEntry.gmail.trim()) {
      setFeedback({
        type: 'error',
        message: 'এক্সেস দিতে শিক্ষার্থীর জিমেইল থাকা আবশ্যক।',
      });
      return;
    }
    if (buttons.marksheet) {
      const hasAnySubject = Object.values(marksheetPermissions).some(
        (arr) => Array.isArray(arr) && arr.length > 0
      );
      if (!hasAnySubject) {
        setFeedback({
          type: 'error',
          message: 'মার্কশীট এক্সেসের জন্য কমপক্ষে একটি শ্রেণি ও বিষয় নির্বাচন করুন।',
        });
        return;
      }
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      await onSaveAccess({
        entry: targetEntry,
        buttons,
        marksheetPermissions,
      });
      setFeedback({
        type: 'success',
        message: 'এক্সেস সংরক্ষণ করা হয়েছে।',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'এক্সেস সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevokeAccess = async (accessId: string) => {
    if (isBusy) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      await onDeleteAccess(accessId);
    } catch {
      setFeedback({
        type: 'error',
        message: 'এক্সেস বাতিল করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  // Step 2 Sub-page: Select Class & Subjects for Marksheet Access
  if (step === 'marksheet-scope' && targetEntry) {
    const activeSubjects = marksheetPermissions[activeScopeClass] ?? [];
    const allSelectedInClass =
      activeSubjects.length === MARKSHEET_SUBJECTS.length;

    return (
      <section
        aria-label="মার্কশীট এক্সেস নির্ধারণ"
        className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setStep('edit');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>বাটন তালিকায় ফিরুন</span>
          </button>

          <span className="text-sm font-medium text-slate-600 truncate">
            {targetEntry.name}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              মার্কশীটের শ্রেণি ও বিষয় নির্বাচন
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              যেই শ্রেণির যেই বিষয়গুলোতে এক্সেস দিবেন সেগুলো নির্বাচন করুন।
            </p>
          </div>

          <div
            role="tablist"
            aria-label="শ্রেণি নির্বাচন"
            className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl"
          >
            {STUDENT_CLASS_OPTIONS.map((cls) => {
              const count = (marksheetPermissions[cls] ?? []).length;
              return (
                <button
                  key={cls}
                  type="button"
                  role="tab"
                  aria-selected={activeScopeClass === cls}
                  onClick={() => setActiveScopeClass(cls)}
                  className={`px-3.5 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    activeScopeClass === cls
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span>{cls}</span>
                  {count > 0 && (
                    <span
                      className={`text-xs tabular-nums ${
                        activeScopeClass === cls
                          ? 'text-slate-300'
                          : 'text-slate-500'
                      }`}
                    >
                      ({toBengaliDigits(count)})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
            <span className="text-sm font-semibold text-slate-800">
              {activeScopeClass} শ্রেণির বিষয়সমূহ
            </span>
            <button
              type="button"
              onClick={() => handleToggleAllClassSubjects(activeScopeClass)}
              className="px-3.5 py-1.5 min-h-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {allSelectedInClass ? 'সব বাতিল করুন' : 'সব বিষয় নির্বাচন'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {MARKSHEET_SUBJECTS.map((subject) => {
              const checked = activeSubjects.includes(subject.key);
              return (
                <button
                  key={subject.key}
                  type="button"
                  onClick={() => handleToggleSubject(activeScopeClass, subject.key)}
                  aria-pressed={checked}
                  className={`flex items-center justify-between gap-2 px-4 py-3 min-h-[46px] rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                    checked
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50/70 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>{subject.label}</span>
                  {checked && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {feedback && (
            <p role="status" className="text-xs sm:text-sm font-medium text-red-600">
              {feedback.message}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleConfirmScope}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>নিশ্চিত করুন</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Edit Access Buttons Page (When a specific ID is selected)
  if (step === 'edit' && targetEntry) {
    const scopeSummary = formatMarksheetScopeSummary(marksheetPermissions);

    return (
      <section
        aria-label="এক্সেস নির্ধারণ"
        className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>তালিকায় ফিরুন</span>
          </button>
        </div>

        {/* Target Student Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
          {targetEntry.photoDataUrl ? (
            <img
              src={targetEntry.photoDataUrl}
              alt={targetEntry.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-12 h-12 rounded-full bg-slate-900 text-white font-semibold text-lg flex items-center justify-center shrink-0"
            >
              {getInitial(targetEntry.name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold text-slate-900 truncate">
              {targetEntry.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
              <span>
                আইডি: {targetEntry.memberId ? toBengaliDigits(targetEntry.memberId) : '—'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                রোল: {targetEntry.roll ? toBengaliDigits(targetEntry.roll) : '—'}
              </span>
              <span aria-hidden="true">·</span>
              <span>শ্রেণি: {targetEntry.className}</span>
              {targetEntry.gmail && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{targetEntry.gmail}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* All Available Buttons List */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              হোম পেইজ বাটনের এক্সেস দিন
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              যে বাটনগুলো সচল করবেন সেগুলো এই ব্যবহারকারীর হোম পেইজে প্রদর্শিত হবে।
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {ACCESS_BUTTON_OPTIONS.map((option) => {
              const enabled = buttons[option.key];
              return (
                <div
                  key={option.key}
                  className={`rounded-xl border px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    enabled
                      ? 'bg-slate-50 border-slate-900'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleButton(option.key)}
                    aria-pressed={enabled}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        enabled
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {enabled && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-sm sm:text-base font-semibold text-slate-900">
                        {option.label}
                      </span>
                      {option.key === 'marksheet' && enabled && (
                        <span className="block text-xs text-slate-500 mt-0.5 truncate">
                          {scopeSummary || 'কোনো শ্রেণি ও বিষয় নির্বাচিত হয়নি'}
                        </span>
                      )}
                    </div>
                  </button>

                  {option.key === 'marksheet' && enabled && (
                    <button
                      type="button"
                      onClick={() => setStep('marksheet-scope')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>শ্রেণি ও বিষয়</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {feedback && (
            <div
              role="status"
              className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {feedback.type === 'success' && (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleSave()}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{isBusy ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Granted Access List View (When no ID was selected and admin clicked এক্সেস)
  const sortedAccessList = [...userAccessList].sort((a, b) => {
    const entryA = entries.find((e) => e.id === a.studentId);
    const entryB = entries.find((e) => e.id === b.studentId);
    if (entryA && entryB) {
      return compareDirectoryEntriesById(entryA, entryB);
    }
    return a.studentName.localeCompare(b.studentName);
  });

  return (
    <section
      aria-label="এক্সেস প্রাপ্ত তালিকা"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>ফিরুন</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
            এক্সেস প্রাপ্ত তালিকা
          </h1>
        </div>
        <span className="text-xs sm:text-sm font-medium text-slate-500 tabular-nums">
          মোট {toBengaliDigits(sortedAccessList.length)} জন
        </span>
      </div>

      {feedback && (
        <p role="status" className="text-sm font-medium text-red-600">
          {feedback.message}
        </p>
      )}

      {sortedAccessList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <KeyRound className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-slate-500">
            এখনো কাউকে কোনো বাটনের এক্সেস দেওয়া হয়নি
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {sortedAccessList.map((access) => {
            const live = entries.find((e) => e.id === access.studentId);
            const displayName = live?.name || access.studentName;
            const displayPhoto = live?.photoDataUrl ?? access.photoDataUrl;
            const displayId = live?.memberId ?? access.memberId;
            const displayRoll = live?.roll ?? access.roll;
            const buttonsText = formatGrantedButtonsText(access.buttons);
            const scopeSummary = access.buttons.marksheet
              ? formatMarksheetScopeSummary(access.marksheetPermissions)
              : '';

            return (
              <article
                key={access.accessId}
                className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {displayPhoto ? (
                    <img
                      src={displayPhoto}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-12 h-12 rounded-full bg-slate-900 text-white font-semibold text-lg flex items-center justify-center shrink-0"
                    >
                      {getInitial(displayName)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                      {displayName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                      <span>
                        আইডি: {displayId ? toBengaliDigits(displayId) : '—'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        রোল: {displayRoll ? toBengaliDigits(displayRoll) : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Granted Buttons Info Alongside */}
                <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <span className="block text-xs sm:text-sm font-semibold text-slate-900">
                      {buttonsText}
                    </span>
                    {scopeSummary && (
                      <span className="block text-xs text-slate-500 mt-0.5">
                        {scopeSummary}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => startEditingAccess(access)}
                      aria-label={`${displayName} এর এক্সেস এডিট করুন`}
                      className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRevokeAccess(access.accessId)}
                      aria-label={`${displayName} এর এক্সেস বাতিল করুন`}
                      className="w-10 h-10 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
