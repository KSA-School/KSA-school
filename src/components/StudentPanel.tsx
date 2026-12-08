import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  FileSpreadsheet,
  Image as ImageIcon,
  ImagePlus,
  LogOut,
  Phone,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DirectoryEntry,
  StudentProfile,
  UserAccess,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import OtpVerificationModal from './OtpVerificationModal';
import { PWAInstallFloatingButton } from './PWAInstallButton';

interface StudentPanelProps {
  images: GalleryImage[];
  user: User | null;
  isAdmin: boolean;
  ownAccess: UserAccess | null;
  studentProfile: StudentProfile | null;
  claimedEntry: DirectoryEntry | null;
  authError: string | null;
  onSignOut: () => Promise<void>;
  onVerifyOtp: (otpCode: string) => Promise<void>;
  onChangeStudentId: () => void;
  onOpenContact: () => void;
  onOpenDelegatedPage: (page: 'addStudent' | 'uploadImage' | 'marksheet') => void;
}

export default function StudentPanel({
  images,
  user,
  isAdmin,
  ownAccess,
  studentProfile,
  claimedEntry,
  authError,
  onSignOut,
  onVerifyOtp,
  onChangeStudentId,
  onOpenContact,
  onOpenDelegatedPage,
}: StudentPanelProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
  }>({ active: false, startX: 0, startScrollLeft: 0 });

  const total = images.length;
  const safeIndex = total > 0 ? Math.min(currentIndex, total - 1) : 0;

  const scrollToSlide = (index: number) => {
    const el = scrollRef.current;
    if (!el || total === 0) return;
    const clamped = Math.max(0, Math.min(index, total - 1));
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior: 'smooth',
    });
    setCurrentIndex(clamped);
  };

  useEffect(() => {
    if (total <= 1 || isPaused) return;

    const timer = window.setInterval(() => {
      const el = scrollRef.current;
      if (!el) return;
      const next = (safeIndex + 1) % total;
      el.scrollTo({
        left: next * el.clientWidth,
        behavior: 'smooth',
      });
      setCurrentIndex(next);
    }, 3500);

    return () => window.clearInterval(timer);
  }, [total, isPaused, safeIndex]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0 || total === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(idx, total - 1));
    if (clamped !== currentIndex) {
      setCurrentIndex(clamped);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    setIsPaused(true);
    if (e.pointerType !== 'mouse') return;
    const el = scrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
    el.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - dragStateRef.current.startX;
    el.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      const el = scrollRef.current;
      if (el) {
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {
          // ignore if capture was already released
        }
        if (el.clientWidth > 0) {
          const targetIdx = Math.round(el.scrollLeft / el.clientWidth);
          scrollToSlide(targetIdx);
        }
      }
    }
    setIsPaused(false);
  };

  const showAddStudentBtn = Boolean(ownAccess?.buttons.addStudent);
  const showUploadBtn = Boolean(ownAccess?.buttons.uploadImage);
  const showMarksheetBtn = Boolean(ownAccess?.buttons.marksheet);

  const shouldShowOtpModal = Boolean(
    user && !isAdmin && studentProfile && !studentProfile.otpVerified
  );

  return (
    <section
      aria-label="শিক্ষার্থী প্যানেল"
      className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 flex flex-col items-center gap-8"
    >
      <div
        className="w-full max-w-[780px] aspect-[3/2] bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm relative select-none"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
      >
        {total === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2.5">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <ImageIcon className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-500">কোনো ছবি নেই</p>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              onTouchStart={() => setIsPaused(true)}
              onTouchEnd={() => setIsPaused(false)}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-full flex overflow-x-auto snap-x snap-mandatory scroll-smooth touch-pan-x cursor-grab active:cursor-grabbing bg-slate-100 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map((image, index) => (
                <div
                  key={image.id}
                  className="w-full h-full shrink-0 snap-center snap-always"
                >
                  <img
                    src={image.dataUrl}
                    alt={image.name || `ছবি ${index + 1}`}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover pointer-events-none"
                  />
                </div>
              ))}
            </div>

            {total > 1 && (
              <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/55 via-black/20 to-transparent pt-8 pb-3 px-4 flex items-center justify-between gap-3 pointer-events-none">
                <div
                  className="flex items-center gap-1.5 pointer-events-auto"
                  role="tablist"
                  aria-label="ছবির তালিকা"
                >
                  {images.map((image, index) => (
                    <button
                      key={image.id}
                      type="button"
                      role="tab"
                      aria-selected={index === safeIndex}
                      aria-label={`ছবি ${index + 1}`}
                      onClick={() => scrollToSlide(index)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        index === safeIndex
                          ? 'w-6 bg-white'
                          : 'w-2 bg-white/55 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>

                <span className="text-xs font-medium text-white tabular-nums">
                  {safeIndex + 1} / {total}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-start justify-center gap-5 sm:gap-7">
        {showAddStudentBtn && (
          <button
            type="button"
            onClick={() => onOpenDelegatedPage('addStudent')}
            className="group flex flex-col items-center gap-2.5 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <UserPlus className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              শিক্ষার্থী যোগ
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenContact}
          className="group flex flex-col items-center gap-2.5 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Phone className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            যোগাযোগ
          </span>
        </button>

        {showUploadBtn && (
          <button
            type="button"
            onClick={() => onOpenDelegatedPage('uploadImage')}
            className="group flex flex-col items-center gap-2.5 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <ImagePlus className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              ছবি আপলোড
            </span>
          </button>
        )}

        {showMarksheetBtn && (
          <button
            type="button"
            onClick={() => onOpenDelegatedPage('marksheet')}
            className="group flex flex-col items-center gap-2.5 p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-[22px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <FileSpreadsheet
                className="w-7 h-7 sm:w-8 sm:h-8"
                aria-hidden="true"
              />
            </span>
            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              মার্কশীট
            </span>
          </button>
        )}
      </div>

      <div className="flex flex-col items-center gap-2.5">
        {authError && (
          <p className="text-xs font-medium text-red-600 text-center">
            {authError}
          </p>
        )}
        {user && (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>লগআউট</span>
          </button>
        )}
      </div>

      <OtpVerificationModal
        isOpen={shouldShowOtpModal}
        entry={claimedEntry}
        userEmail={user?.email ?? ''}
        onVerifyOtp={onVerifyOtp}
        onChangeStudentId={onChangeStudentId}
        onSignOut={onSignOut}
      />

      <PWAInstallFloatingButton />
    </section>
  );
}
