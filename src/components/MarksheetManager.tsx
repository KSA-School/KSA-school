import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, ChevronRight, FileSpreadsheet, Save, Users } from 'lucide-react';
import {
  MARKSHEET_SUBJECTS,
  STUDENT_CLASS_OPTIONS,
  type DirectoryEntry,
  type Marksheet,
  type MarksheetPermissions,
  type StudentClassOption,
  type SubjectKey,
  type SubjectMarks,
} from '../types/directory';
import {
  calculateMarksSummary,
  compareDirectoryEntriesById,
  computeClassRanks,
  createEmptySubjectMarks,
  formatMarkForInput,
  normalizeBengaliMarkInput,
  parseBengaliMarkValue,
  toBengaliDigits,
} from '../utils/bengali';

interface MarksheetManagerProps {
  entries: DirectoryEntry[];
  marksheets: Record<string, Marksheet>;
  selectedClass: StudentClassOption;
  onSelectClass: (cls: StudentClassOption) => void;
  selectedStudentId: string | null;
  onSelectStudentId: (id: string | null) => void;
  marksheetPermissions?: MarksheetPermissions;
  onSaveMarksheet: (params: {
    studentId: string;
    className: StudentClassOption;
    marks: SubjectMarks;
  }) => Promise<void>;
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

function buildInitialDrafts(sheet?: Marksheet): Record<SubjectKey, string> {
  const drafts = {} as Record<SubjectKey, string>;
  for (const subject of MARKSHEET_SUBJECTS) {
    const val = sheet ? sheet.marks[subject.key] : -1;
    drafts[subject.key] = formatMarkForInput(val);
  }
  return drafts;
}

export default function MarksheetManager({
  entries,
  marksheets,
  selectedClass,
  onSelectClass,
  selectedStudentId,
  onSelectStudentId,
  marksheetPermissions,
  onSaveMarksheet,
}: MarksheetManagerProps) {
  const [draftInputs, setDraftInputs] = useState<Record<SubjectKey, string>>(() =>
    buildInitialDrafts()
  );
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const isRestrictedMode = marksheetPermissions !== undefined;

  const allowedClasses: StudentClassOption[] = useMemo(() => {
    if (!marksheetPermissions) {
      return [...STUDENT_CLASS_OPTIONS];
    }
    return STUDENT_CLASS_OPTIONS.filter(
      (cls) => (marksheetPermissions[cls]?.length ?? 0) > 0
    );
  }, [marksheetPermissions]);

  const effectiveSelectedClass: StudentClassOption = useMemo(() => {
    if (allowedClasses.includes(selectedClass)) {
      return selectedClass;
    }
    return allowedClasses[0] ?? selectedClass;
  }, [allowedClasses, selectedClass]);

  const selectedStudent = useMemo(
    () =>
      selectedStudentId
        ? entries.find((item) => item.id === selectedStudentId) ?? null
        : null,
    [entries, selectedStudentId]
  );

  const activeClass: StudentClassOption = useMemo(() => {
    if (
      selectedStudent &&
      (STUDENT_CLASS_OPTIONS as readonly string[]).includes(
        selectedStudent.className
      )
    ) {
      return selectedStudent.className as StudentClassOption;
    }
    return effectiveSelectedClass;
  }, [selectedStudent, effectiveSelectedClass]);

  const canAccessSelectedStudent = useMemo(() => {
    if (!selectedStudent) return false;
    if (!isRestrictedMode) return true;
    return allowedClasses.includes(activeClass);
  }, [selectedStudent, isRestrictedMode, allowedClasses, activeClass]);

  const visibleSubjects = useMemo(() => {
    if (!marksheetPermissions) {
      return [...MARKSHEET_SUBJECTS];
    }
    const allowedSet = new Set(marksheetPermissions[activeClass] ?? []);
    return MARKSHEET_SUBJECTS.filter((subj) => allowedSet.has(subj.key));
  }, [marksheetPermissions, activeClass]);

  const visibleSubjectKeySet = useMemo(
    () => new Set<SubjectKey>(visibleSubjects.map((s) => s.key)),
    [visibleSubjects]
  );

  const classStudents = useMemo(() => {
    if (isRestrictedMode && !allowedClasses.includes(activeClass)) {
      return [];
    }
    return entries
      .filter(
        (entry) =>
          entry.className === activeClass &&
          !(!entry.approved && entry.status === 'applied')
      )
      .sort(compareDirectoryEntriesById);
  }, [entries, activeClass, isRestrictedMode, allowedClasses]);

  const savedClassRanks = useMemo(
    () => computeClassRanks(classStudents, marksheets),
    [classStudents, marksheets]
  );

  useEffect(() => {
    if (selectedStudent) {
      setDraftInputs(buildInitialDrafts(marksheets[selectedStudent.id]));
      setFeedback(null);
    }
  }, [selectedStudent, marksheets]);

  const mergedDraftMarks: SubjectMarks = useMemo(() => {
    const existingSheet = selectedStudent ? marksheets[selectedStudent.id] : undefined;
    const result = createEmptySubjectMarks();
    for (const subject of MARKSHEET_SUBJECTS) {
      if (visibleSubjectKeySet.has(subject.key)) {
        result[subject.key] = parseBengaliMarkValue(draftInputs[subject.key] ?? '');
      } else {
        result[subject.key] = existingSheet ? existingSheet.marks[subject.key] : -1;
      }
    }
    return result;
  }, [draftInputs, selectedStudent, marksheets, visibleSubjectKeySet]);

  const visibleOnlySummary = useMemo(() => {
    const visibleMarks = createEmptySubjectMarks();
    for (const subject of visibleSubjects) {
      visibleMarks[subject.key] = parseBengaliMarkValue(
        draftInputs[subject.key] ?? ''
      );
    }
    return calculateMarksSummary(visibleMarks);
  }, [draftInputs, visibleSubjects]);

  const mergedSummary = useMemo(
    () => calculateMarksSummary(mergedDraftMarks),
    [mergedDraftMarks]
  );

  const liveRanks = useMemo(() => {
    if (!selectedStudent) return {};
    return computeClassRanks(classStudents, marksheets, {
      studentId: selectedStudent.id,
      total: mergedSummary.total,
      hasMarks: mergedSummary.hasMarks,
    });
  }, [classStudents, marksheets, selectedStudent, mergedSummary]);

  const handleMarkChange = (key: SubjectKey, rawValue: string) => {
    const normalized = normalizeBengaliMarkInput(rawValue);
    setDraftInputs((prev) => ({
      ...prev,
      [key]: normalized,
    }));
    if (feedback) setFeedback(null);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedStudent || isSaving || visibleSubjects.length === 0) return;

    setIsSaving(true);
    setFeedback(null);
    try {
      await onSaveMarksheet({
        studentId: selectedStudent.id,
        className: activeClass,
        marks: mergedDraftMarks,
      });
      setFeedback({
        type: 'success',
        message: 'মার্কশীট সংরক্ষণ করা হয়েছে।',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'মার্কশীট সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Detail View: Individual Student Marksheet Page
  if (selectedStudent && canAccessSelectedStudent) {
    const liveRank = liveRanks[selectedStudent.id] ?? null;

    return (
      <section
        aria-label="শিক্ষার্থীর মার্কশীট"
        className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
      >
        {/* Top Row: Profile Photo, ID, Name, Roll in one wrapping row */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="flex items-center gap-3 shrink-0">
              {selectedStudent.photoDataUrl ? (
                <img
                  src={selectedStudent.photoDataUrl}
                  alt={selectedStudent.name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-11 h-11 rounded-full bg-slate-900 text-white font-semibold text-base flex items-center justify-center shrink-0"
                >
                  {getInitial(selectedStudent.name)}
                </div>
              )}

              <div>
                <span className="block text-xs text-slate-500">আইডি</span>
                <span className="block text-base font-semibold text-slate-900 tabular-nums">
                  {selectedStudent.memberId
                    ? toBengaliDigits(selectedStudent.memberId)
                    : '—'}
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <span className="block text-xs text-slate-500">নাম</span>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900">
                {selectedStudent.name}
              </h1>
            </div>

            <div className="shrink-0">
              <span className="block text-xs text-slate-500">রোল</span>
              <span className="block text-base font-semibold text-slate-900 tabular-nums">
                {selectedStudent.roll
                  ? toBengaliDigits(selectedStudent.roll)
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Subject & Marks Sheet (Centered Subjects and Numbers) */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]"
        >
          <div className="grid grid-cols-2 bg-slate-50 border-b border-slate-200 px-5 py-3 text-xs sm:text-sm font-semibold text-slate-600 text-center">
            <span>বিষয়</span>
            <span>নম্বর</span>
          </div>

          <div className="divide-y divide-slate-100">
            {visibleSubjects.map((subject) => (
              <div
                key={subject.key}
                className="grid grid-cols-2 items-center gap-4 px-5 py-3"
              >
                <label
                  htmlFor={`mark-${subject.key}`}
                  className="text-sm sm:text-base font-medium text-slate-900 text-center cursor-pointer"
                >
                  {subject.label}
                </label>

                <div className="flex justify-center">
                  <input
                    id={`mark-${subject.key}`}
                    type="text"
                    inputMode="decimal"
                    lang="bn"
                    value={draftInputs[subject.key] ?? ''}
                    onChange={(e) => handleMarkChange(subject.key, e.target.value)}
                    placeholder="০"
                    aria-label={`${subject.label} নম্বর`}
                    className="w-full max-w-[160px] h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-center text-base font-semibold text-slate-900 tabular-nums placeholder:text-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Auto Total & Computed Class Merit Rank */}
          <div className="bg-slate-50 border-t border-slate-200 px-5 py-4 flex flex-col gap-2.5">
            <div className="grid grid-cols-2 items-center text-base font-semibold text-slate-900 text-center">
              <span>মোট নম্বর</span>
              <span className="text-lg tabular-nums">
                {visibleOnlySummary.hasMarks
                  ? toBengaliDigits(visibleOnlySummary.total)
                  : '০'}
              </span>
            </div>

            <div className="grid grid-cols-2 items-center text-sm font-semibold text-slate-700 text-center">
              <span>মেধাস্থান</span>
              <span className="text-base text-slate-900 tabular-nums">
                {liveRank !== null ? toBengaliDigits(liveRank) : '—'}
              </span>
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`px-5 py-3 border-t text-sm font-medium flex items-center justify-center gap-2 ${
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

          <div className="px-5 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{isSaving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </form>
      </section>
    );
  }

  // Direct Student Cards List with Class Tabs
  return (
    <section
      aria-label="মার্কশীট"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
    >
      <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">
        মার্কশীট
      </h1>

      {allowedClasses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-2.5">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <FileSpreadsheet className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-slate-500">
            কোনো শ্রেণি বা বিষয়ের এক্সেস দেওয়া হয়নি
          </p>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="শ্রেণি নির্বাচন"
            className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white border border-slate-200 rounded-xl"
          >
            {allowedClasses.map((cls) => (
              <button
                key={cls}
                type="button"
                role="tab"
                aria-selected={effectiveSelectedClass === cls}
                onClick={() => onSelectClass(cls)}
                className={`px-3.5 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  effectiveSelectedClass === cls
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>

          {classStudents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-2.5">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                <Users className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-slate-500">
                কোনো শিক্ষার্থী নেই
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {classStudents.map((student) => {
                const sheet = marksheets[student.id];
                const rank = savedClassRanks[student.id] ?? null;

                return (
                  <article
                    key={student.id}
                    className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] hover:border-slate-300 hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.12)] transition-all flex items-center justify-between gap-3.5"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      {student.photoDataUrl ? (
                        <img
                          src={student.photoDataUrl}
                          alt={student.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="w-12 h-12 rounded-full bg-slate-900 text-white font-semibold text-lg flex items-center justify-center shrink-0"
                        >
                          {getInitial(student.name)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate leading-snug">
                          {student.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                          <button
                            type="button"
                            onClick={() => onSelectStudentId(student.id)}
                            className="font-semibold text-slate-800 hover:text-slate-950 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded"
                          >
                            আইডি: {student.memberId ? toBengaliDigits(student.memberId) : '—'}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span>
                            রোল: {student.roll ? toBengaliDigits(student.roll) : '—'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">
                            মোট:{' '}
                            {sheet?.hasMarks
                              ? toBengaliDigits(sheet.total)
                              : '—'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">
                            মেধাস্থান:{' '}
                            {rank !== null ? toBengaliDigits(rank) : '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectStudentId(student.id)}
                      aria-label={`${student.name} এর মার্কশীট দেখুন`}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shrink-0 transition-transform active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                    >
                      <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">নম্বর</span>
                      <ChevronRight className="w-4 h-4 sm:hidden" aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
