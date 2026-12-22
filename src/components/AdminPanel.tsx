import {
  FileSpreadsheet,
  Gauge,
  GraduationCap,
  ImagePlus,
  Mic,
  Phone,
  Timer,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  getUserProfileDisplayName,
  type DirectoryEntry,
  type Marksheet,
  type StudentClassOption,
  type SubjectMarks,
  type UserProfile,
  type UserProfileSlotId,
} from '../types/directory';
import { toBengaliDigits } from '../utils/bengali';
import type { GalleryImage } from '../types/gallery';
import type { PhotoPost, VideoPost } from '../types/posts';
import type {
  QuizLeaderboardEntry,
  QuizQuestionInput,
  QuizQuestionItem,
} from '../types/quiz';
import GalleryUploadView from './GalleryUploadView';
import MarksheetManager from './MarksheetManager';
import QuizAdminView from './QuizAdminView';
import QuotaLimitsView from './QuotaLimitsView';
import StudentDirectoryManager from './StudentDirectoryManager';

export type AdminSubPage =
  | 'dashboard'
  | 'upload'
  | 'students'
  | 'marksheet'
  | 'quiz'
  | 'limits';

interface AdminPanelProps {
  subPage: AdminSubPage;
  onChangeSubPage: (page: AdminSubPage) => void;
  images: GalleryImage[];
  onAddImages: (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
  activeUser: UserProfile;
  profiles: UserProfile[];
  activeUserId: UserProfileSlotId;
  onSelectUser: (id: UserProfileSlotId) => void;
  photoPosts: PhotoPost[];
  videoPosts: VideoPost[];
  onCreatePost: (params: {
    authorId: UserProfileSlotId;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    caption: string;
    imageDataUrl: string;
  }) => Promise<string>;
  onDeletePost: (postId: string) => Promise<void>;
  onCreateVideo: (params: {
    authorId: UserProfileSlotId;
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
  showCountdownBanner: boolean;
  onToggleCountdownBanner: () => void;
}

export default function AdminPanel({
  subPage,
  onChangeSubPage,
  images,
  onAddImages,
  onRemoveImage,
  activeUser,
  profiles,
  activeUserId,
  onSelectUser,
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
  showCountdownBanner,
  onToggleCountdownBanner,
}: AdminPanelProps) {
  if (subPage === 'upload') {
    return (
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
    );
  }

  if (subPage === 'students') {
    return (
      <StudentDirectoryManager
        entries={directoryEntries}
        onAddEntry={onAddDirectoryEntry}
        onUpdateEntry={onUpdateDirectoryEntry}
        onApproveEntries={onApproveDirectoryEntries}
        onCancelEntries={onCancelDirectoryEntries}
      />
    );
  }

  if (subPage === 'marksheet') {
    return (
      <MarksheetManager
        entries={directoryEntries}
        marksheets={marksheets}
        selectedClass={marksheetClass}
        onSelectClass={onSelectMarksheetClass}
        selectedStudentId={marksheetStudentId}
        onSelectStudentId={onSelectMarksheetStudentId}
        onSaveMarksheet={onSaveMarksheet}
      />
    );
  }

  if (subPage === 'quiz') {
    return (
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
    );
  }

  if (subPage === 'limits') {
    return <QuotaLimitsView />;
  }

  return (
    <section
      aria-label="এডমিন প্যানেল"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6"
    >
      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-center">
        এডমিনকে স্বাগতম
      </h1>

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
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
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

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 shrink-0 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Timer className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 leading-snug">
                রেজাল্ট কাউন্টডাউন ব্যানার
              </div>
              <div className="text-[11px] text-slate-500">
                হোম পেজে ডেমো টাইমারটি {showCountdownBanner ? 'দেখানো হচ্ছে' : 'লুকানো আছে'}
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showCountdownBanner}
            onClick={onToggleCountdownBanner}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
              showCountdownBanner ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                showCountdownBanner ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Admin-only User Preview / Test Switcher */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 shrink-0 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Users className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 leading-snug">
                  ইউজার প্রিভিউ / টেস্ট মোড
                </div>
                <div className="text-[11px] text-slate-500">
                  শুধু এডমিনের জন্য — সিলেক্ট করে অন্য ইউজারের সুবিধা চেক করুন
                </div>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg px-2.5 py-1 tabular-nums">
              {getUserProfileDisplayName(activeUser)}
              {activeUser.roll ? ` · রোল ${activeUser.roll}` : ''}
              {activeUser.className ? ` · ${activeUser.className}` : ''}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {profiles.map((profile, idx) => {
              const isActive = profile.id === activeUserId;
              const displayName = getUserProfileDisplayName(profile);
              const avatarColors = [
                'bg-sky-600 text-white',
                'bg-emerald-600 text-white',
                'bg-violet-600 text-white',
                'bg-amber-600 text-white',
                'bg-rose-600 text-white',
              ];
              const avatarStyle = avatarColors[idx % avatarColors.length];
              const avatarLetter = profile.name.trim()
                ? profile.name.trim().charAt(0)
                : toBengaliDigits(profile.slotNumber);

              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onSelectUser(profile.id)}
                  aria-pressed={isActive}
                  aria-label={`${displayName} হিসেবে টেস্ট করুন`}
                  className={`flex flex-col items-center justify-center gap-1 px-1 py-2 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                    isActive
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  {profile.photoDataUrl ? (
                    <img
                      src={profile.photoDataUrl}
                      alt={displayName}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-white/40 shrink-0"
                    />
                  ) : (
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-white text-slate-900' : avatarStyle
                      }`}
                    >
                      {avatarLetter}
                    </span>
                  )}

                  <span className="text-[11px] font-semibold truncate max-w-full leading-tight">
                    {displayName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
