import {
  FileSpreadsheet,
  GraduationCap,
  ImagePlus,
  KeyRound,
  LogIn,
  LogOut,
  Phone,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DirectoryEntry,
  Marksheet,
  MarksheetPermissions,
  OtpSettings,
  StudentClassOption,
  SubjectMarks,
  UserAccess,
  UserAccessButtons,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import AdminOtpView from './AdminOtpView';
import GalleryUploadView from './GalleryUploadView';
import MarksheetManager from './MarksheetManager';
import StudentDirectoryManager from './StudentDirectoryManager';

export type AdminSubPage = 'dashboard' | 'upload' | 'students' | 'marksheet' | 'otp';

interface AdminPanelProps {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  subPage: AdminSubPage;
  onChangeSubPage: (page: AdminSubPage) => void;
  images: GalleryImage[];
  onAddImages: (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
  directoryEntries: DirectoryEntry[];
  onAddDirectoryEntry: (
    entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>
  ) => Promise<void>;
  onUpdateDirectoryEntry: (entry: DirectoryEntry) => Promise<void>;
  onApproveDirectoryEntries: (entries: DirectoryEntry[]) => Promise<void>;
  onCancelDirectoryEntries: (ids: string[]) => Promise<void>;
  userAccessList: UserAccess[];
  onSaveAccess: (params: {
    entry: DirectoryEntry;
    buttons: UserAccessButtons;
    marksheetPermissions: MarksheetPermissions;
  }) => Promise<void>;
  onDeleteAccess: (accessId: string) => Promise<void>;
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
  otpSettings: OtpSettings | null;
  onSaveOtp: (otpCode: string) => Promise<string>;
  onOpenStudentPanel: () => void;
  onOpenContact: () => void;
}

export default function AdminPanel({
  authReady,
  user,
  isAdmin,
  authError,
  onSignIn,
  onSignOut,
  subPage,
  onChangeSubPage,
  images,
  onAddImages,
  onRemoveImage,
  directoryEntries,
  onAddDirectoryEntry,
  onUpdateDirectoryEntry,
  onApproveDirectoryEntries,
  onCancelDirectoryEntries,
  userAccessList,
  onSaveAccess,
  onDeleteAccess,
  marksheets,
  marksheetClass,
  onSelectMarksheetClass,
  marksheetStudentId,
  onSelectMarksheetStudentId,
  onSaveMarksheet,
  otpSettings,
  onSaveOtp,
  onOpenStudentPanel,
  onOpenContact,
}: AdminPanelProps) {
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
        aria-label="এডমিন লগইন"
        className="w-full max-w-md mx-auto px-4 sm:px-6 py-14 flex flex-col items-center"
      >
        <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <h1 className="text-2xl font-semibold text-slate-900">
            এডমিন লগইন
          </h1>
          <p className="text-sm text-slate-600">
            এডমিন প্যানেল ব্যবহার করতে আপনার অনুমোদিত Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।
          </p>
          {authError && (
            <p className="text-xs font-medium text-red-600">{authError}</p>
          )}
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Google দিয়ে লগইন করুন
          </button>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section
        aria-label="অনুমতি নেই"
        className="w-full max-w-md mx-auto px-4 sm:px-6 py-14 flex flex-col items-center"
      >
        <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">
            এডমিন অনুমতি নেই
          </h1>
          <p className="text-sm text-slate-600">
            {user.email} অ্যাকাউন্টে এডমিন অ্যাক্সেস নেই।
          </p>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            লগআউট করুন
          </button>
        </div>
      </section>
    );
  }

  if (subPage === 'upload') {
    return (
      <GalleryUploadView
        images={images}
        onAddImages={onAddImages}
        onRemoveImage={onRemoveImage}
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
        canManageAccess={true}
        userAccessList={userAccessList}
        onSaveAccess={onSaveAccess}
        onDeleteAccess={onDeleteAccess}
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

  if (subPage === 'otp') {
    return <AdminOtpView otpSettings={otpSettings} onSaveOtp={onSaveOtp} />;
  }

  return (
    <section
      aria-label="এডমিন প্যানেল"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col items-center gap-10"
    >
      <div className="flex flex-col items-center gap-3">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 text-center">
          এডমিনকে স্বাগতম
        </h1>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          লগআউট ({user.email})
        </button>
      </div>

      <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-8">
        <button
          type="button"
          onClick={() => onChangeSubPage('upload')}
          className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <ImagePlus className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            ছবি আপলোড
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSubPage('students')}
          className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <UserPlus className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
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
          className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <FileSpreadsheet className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            মার্কশীট
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenContact}
          className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Phone className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            যোগাযোগ
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSubPage('otp')}
          className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <KeyRound className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            ওটিপি সেট
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenStudentPanel}
          className="group flex flex-col items-center gap-3 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <GraduationCap className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            শিক্ষার্থী প্যানেল
          </span>
        </button>
      </div>
    </section>
  );
}
