import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Camera, Image as ImageIcon, Phone, Settings, Trophy } from 'lucide-react';
import {
  getUserProfileDisplayName,
  type UserProfile,
  type UserProfileSlotId,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import { toBengaliDigits } from '../utils/bengali';
import { PWAInstallFloatingButton } from './PWAInstallButton';
import ResultCountdownBanner from './ResultCountdownBanner';

interface StudentPanelProps {
  images: GalleryImage[];
  profiles: UserProfile[];
  activeUserId: UserProfileSlotId;
  showCountdownBanner?: boolean;
  onSelectUser: (id: UserProfileSlotId) => void;
  onOpenContact: () => void;
  onOpenQuiz: () => void;
  onOpenPosts: () => void;
  onOpenSettings: () => void;
}

const SLOT_AVATAR_STYLES = [
  'bg-sky-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
] as const;

export default function StudentPanel({
  images,
  profiles,
  activeUserId,
  showCountdownBanner = true,
  onSelectUser,
  onOpenContact,
  onOpenQuiz,
  onOpenPosts,
  onOpenSettings,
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

  const activeProfile =
    profiles.find((p) => p.id === activeUserId) ?? profiles[0];

  return (
    <section
      aria-label="শিক্ষার্থী প্যানেল"
      className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 flex flex-col items-center gap-5 sm:gap-6"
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

      {/* Demo Result Countdown Timer Banner */}
      {showCountdownBanner && <ResultCountdownBanner />}

      {/* Home Page Action Buttons — Balanced 2x2 on mobile, 4-in-a-row on desktop */}
      <div className="w-full max-w-[560px] grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenContact}
          className="group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Phone className="w-7 h-7" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            যোগাযোগ
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenQuiz}
          className="group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Trophy className="w-7 h-7" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            কুইজ গেইম
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenPosts}
          className="group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Camera className="w-7 h-7" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            ছবি পোস্ট
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Settings className="w-7 h-7" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            সেটিংস
          </span>
        </button>
      </div>

      {/* Compact 5 User Selector */}
      <div className="mt-auto w-full max-w-[780px] bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
          <span className="text-[11px] font-semibold text-slate-500">
            ব্যবহারকারী নির্বাচন
          </span>
          {activeProfile && (
            <span className="text-[11px] font-semibold text-slate-800 tabular-nums">
              {getUserProfileDisplayName(activeProfile)}
              {activeProfile.roll ? ` · রোল ${activeProfile.roll}` : ''}
              {activeProfile.className ? ` · ${activeProfile.className}` : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {profiles.map((profile, idx) => {
            const isActive = profile.id === activeUserId;
            const displayName = getUserProfileDisplayName(profile);
            const avatarStyle =
              SLOT_AVATAR_STYLES[idx % SLOT_AVATAR_STYLES.length];
            const avatarLetter = profile.name.trim()
              ? profile.name.trim().charAt(0)
              : toBengaliDigits(profile.slotNumber);

            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => onSelectUser(profile.id)}
                aria-pressed={isActive}
                aria-label={`${displayName} হিসেবে ব্যবহার করুন`}
                className={`flex flex-col items-center justify-center gap-1 px-1 py-2 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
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

      <PWAInstallFloatingButton />
    </section>
  );
}
