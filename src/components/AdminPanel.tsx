import { Suspense, lazy } from 'react';
import {
  FileSpreadsheet,
  Gauge,
  GraduationCap,
  ImagePlus,
  KeyRound,
  Loader2,
  LogOut,
  Megaphone,
  Mic,
  Phone,
  Sparkles,
  Trophy,
  UserPlus,
} from 'lucide-react';
import type {
  DirectoryEntry,
  Marksheet,
  StudentClassOption,
  SubjectMarks,
  UserProfile,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import type { PhotoPost, VideoPost } from '../types/posts';
import type {
  QuizLeaderboardEntry,
  QuizQuestionInput,
  QuizQuestionItem,
} from '../types/quiz';
import type { AiHomeConfig } from '../types/ai';
import type { HomeNoticeConfig } from '../types/homeNotice';
// Lazy-load each admin sub-view so opening the dashboard stays lightweight
const AiConfigAdminView = lazy(() => import('./AiConfigAdminView'));
const GalleryUploadView = lazy(() => import('./GalleryUploadView'));
const HomeNoticeAdminView = lazy(() => import('./HomeNoticeAdminView'));
const MarksheetManager = lazy(() => import('./MarksheetManager'));
const QuizAdminView = lazy(() => import('./QuizAdminView'));
const QuotaLimitsView = lazy(() => import('./QuotaLimitsView'));
const StudentDirectoryManager = lazy(() => import('./StudentDirectoryManager'));
const WhatsAppCodeAdminView = lazy(() => import('./WhatsAppCodeAdminView'));

function AdminSubPageFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex-1 min-h-[260px] bg-[#F8FAFC] flex flex-col items-center justify-center gap-3 text-slate-600 px-4 py-12"
    >
      <Loader2
        className="w-6 h-6 animate-spin text-slate-800"
        aria-hidden="true"
      />
      <span className="text-sm font-medium">{label} লোড হচ্ছে...</span>
    </div>
  );
}

export type AdminSubPage =
  | 'dashboard'
  | 'upload'
  | 'students'
  | 'marksheet'
  | 'quiz'
  | 'limits'
  | 'ai-config'
  | 'home-notice'
  | 'whatsapp-code';

interface AdminPanelProps {
  subPage: AdminSubPage;
  onChangeSubPage: (page: AdminSubPage) => void;
  images: GalleryImage[];
  onAddImages: (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
  activeUser: UserProfile;
  photoPosts: PhotoPost[];
  videoPosts: VideoPost[];
  onCreatePost: (params: {
    authorId: string;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    caption: string;
    imageDataUrl: string;
  }) => Promise<string>;
  onDeletePost: (postId: string) => Promise<void>;
  onCreateVideo: (params: {
    authorId: string;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    title: string;
    youtubeUrl: string;
  }) => Promise<string>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  directoryEntries: DirectoryEntry[];
  onAddDirectoryEntry: (
    entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>
  ) => Promise<void>;
  onUpdateDirectoryEntry: (entry: DirectoryEntry) => Promise<void>;
  onApproveDirectoryEntries: (entries: DirectoryEntry[]) => Promise<void>;
  onCancelDirectoryEntries: (ids: string[]) => Promise<void>;
  marksheets: Record<string, Marksheet>;
  marksheetClass: StudentClassOption;
  onSelectMarksheetClass: (cls: StudentClassOption) => void;
  marksheetStudentId: string | null;
  onSelectMarksheetStudentId: (id: string | null) => void;
  onSaveMarksheet: (params: {
    studentId: string;
    className: StudentClassOption;
    marks: SubjectMarks;
  }) => Promise<void>;
  quizQuestions: QuizQuestionItem[];
  todayLeaderboardEntries: QuizLeaderboardEntry[];
  todayDateKey: string;
  onAddQuizQuestion: (params: QuizQuestionInput) => Promise<void>;
  onUpdateQuizQuestion: (
    params: QuizQuestionInput & { id: string }
  ) => Promise<void>;
  onDeleteQuizQuestion: (id: string) => Promise<void>;
  onResetAllTodayPlays: () => Promise<void>;
  onResetSingleUserPlay: (entryId: string) => Promise<void>;
  onOpenStudentPanel: () => void;
  onOpenContact: () => void;
  onOpenVoiceTool: () => void;
  aiHomeConfig: AiHomeConfig;
  onSaveAiHomeConfig: (config: AiHomeConfig) => Promise<void>;
  homeNoticeConfig: HomeNoticeConfig;
  onSaveHomeNoticeConfig: (config: HomeNoticeConfig) => Promise<void>;
  adminEmail?: string | null;
  onAdminLogout?: () => void;
}

export default function AdminPanel({
  subPage,
  onChangeSubPage,
  images,
  onAddImages,
  onRemoveImage,
  activeUser,
  photoPosts,
  videoPosts,
  onCreatePost,
  onDeletePost,
  onCreateVideo,
  onDeleteVideo,
  directoryEntries,
  onAddDirectoryEntry,
  onUpdateDirectoryEntry,
  onApproveDirectoryEntries,
  onCancelDirectoryEntries,
  marksheets,
  marksheetClass,
  onSelectMarksheetClass,
  marksheetStudentId,
  onSelectMarksheetStudentId,
  onSaveMarksheet,
  quizQuestions,
  todayLeaderboardEntries,
  todayDateKey,
  onAddQuizQuestion,
  onUpdateQuizQuestion,
  onDeleteQuizQuestion,
  onResetAllTodayPlays,
  onResetSingleUserPlay,
  onOpenStudentPanel,
  onOpenContact,
  onOpenVoiceTool,
  aiHomeConfig,
  onSaveAiHomeConfig,
  homeNoticeConfig,
  onSaveHomeNoticeConfig,
  adminEmail,
  onAdminLogout,
}: AdminPanelProps) {
  if (subPage === 'upload') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="গ্যালারি ও পোস্ট" />}>
        <GalleryUploadView
          images={images}
          onAddImages={onAddImages}
          onRemoveImage={onRemoveImage}
          activeUser={activeUser}
          photoPosts={photoPosts}
          videoPosts={videoPosts}
          onCreatePost={onCreatePost}
          onDeletePost={onDeletePost}
          onCreateVideo={onCreateVideo}
          onDeleteVideo={onDeleteVideo}
        />
      </Suspense>
    );
  }

  if (subPage === 'students') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="শিক্ষার্থী তালিকা" />}>
        <StudentDirectoryManager
          entries={directoryEntries}
          onAddEntry={onAddDirectoryEntry}
          onUpdateEntry={onUpdateDirectoryEntry}
          onApproveEntries={onApproveDirectoryEntries}
          onCancelEntries={onCancelDirectoryEntries}
        />
      </Suspense>
    );
  }

  if (subPage === 'marksheet') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="মার্কশীট" />}>
        <MarksheetManager
          entries={directoryEntries}
          marksheets={marksheets}
          selectedClass={marksheetClass}
          onSelectClass={onSelectMarksheetClass}
          selectedStudentId={marksheetStudentId}
          onSelectStudentId={onSelectMarksheetStudentId}
          onSaveMarksheet={onSaveMarksheet}
        />
      </Suspense>
    );
  }

  if (subPage === 'quiz') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="কুইজ এডমিন" />}>
        <QuizAdminView
          questions={quizQuestions}
          todayLeaderboardEntries={todayLeaderboardEntries}
          todayDateKey={todayDateKey}
          onAddQuestion={onAddQuizQuestion}
          onUpdateQuestion={onUpdateQuizQuestion}
          onDeleteQuestion={onDeleteQuizQuestion}
          onResetAllTodayPlays={onResetAllTodayPlays}
          onResetSingleUserPlay={onResetSingleUserPlay}
        />
      </Suspense>
    );
  }

  if (subPage === 'limits') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="সীমা ও ব্যবহার" />}>
        <QuotaLimitsView />
      </Suspense>
    );
  }

  if (subPage === 'ai-config') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="AI সেটিংস" />}>
        <AiConfigAdminView
          config={aiHomeConfig}
          onSaveConfig={onSaveAiHomeConfig}
        />
      </Suspense>
    );
  }

  if (subPage === 'home-notice') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="হোম বার্তা" />}>
        <HomeNoticeAdminView
          config={homeNoticeConfig}
          onSaveConfig={onSaveHomeNoticeConfig}
        />
      </Suspense>
    );
  }

  if (subPage === 'whatsapp-code') {
    return (
      <Suspense fallback={<AdminSubPageFallback label="WhatsApp কোড" />}>
        <WhatsAppCodeAdminView />
      </Suspense>
    );
  }

  return (
    <section
      aria-label="এডমিন প্যানেল"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-center sm:text-left">
            এডমিনকে স্বাগতম
          </h1>
          {adminEmail && (
            <p className="text-xs font-medium text-slate-500 text-center sm:text-left mt-1">
              {adminEmail}
            </p>
          )}
        </div>
        {onAdminLogout && (
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex items-center justify-center gap-2 self-center sm:self-auto h-10 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>লগআউট</span>
          </button>
        )}
      </div>

      {/* Group 1: Students & Results */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 px-1">
          শিক্ষার্থী ও রেজাল্ট
        </h2>
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => onChangeSubPage('students')}
            className="group flex flex-col items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <UserPlus className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 text-center leading-snug">
              শিক্ষার্থী যোগ
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectMarksheetClass('প্লে');
              onSelectMarksheetStudentId(null);
              onChangeSubPage('marksheet');
            }}
            className="group flex flex-col items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <FileSpreadsheet className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 text-center leading-snug">
              মার্কশীট
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenVoiceTool}
            className="group flex flex-col items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-amber-500 to-orange-700 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <Mic className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 text-center leading-snug">
              ভয়েস নম্বর
            </span>
          </button>
        </div>
      </div>

      {/* Group 2: Content & Engagement */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 px-1">
          কনটেন্ট ও যোগাযোগ
        </h2>
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => onChangeSubPage('upload')}
            className="group flex flex-col items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <ImagePlus className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 text-center leading-snug">
              গ্যালারি ও পোস্ট
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('quiz')}
            className="group flex flex-col items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <Trophy className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 text-center leading-snug">
              কুইজ গেইম
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenContact}
            className="group flex flex-col items-center gap-2.5 p-2.5 sm:p-3 rounded-2xl hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <Phone className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 text-center leading-snug">
              যোগাযোগ
            </span>
          </button>
        </div>
      </div>

      {/* Group 3: System */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 px-1">
          সিস্টেম
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onChangeSubPage('home-notice')}
            className="group flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer text-left"
          >
            <span className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-700 text-white shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
              <Megaphone className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 leading-snug">
              হোম বার্তা
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('ai-config')}
            className="group flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer text-left"
          >
            <span className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-800 text-white shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
              <Sparkles className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 leading-snug">
              AI সেটিংস
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('limits')}
            className="group flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer text-left"
          >
            <span className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-800 text-white shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
              <Gauge className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 leading-snug">
              সীমা ও ব্যবহার
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('whatsapp-code')}
            className="group flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer text-left"
          >
            <span className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-[#25D366] to-[#128C7E] text-white shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
              <KeyRound className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 leading-snug">
              WhatsApp কোড
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenStudentPanel}
            className="group flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer text-left"
          >
            <span className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
              <GraduationCap className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 leading-snug">
              শিক্ষার্থী প্যানেল
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
