import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  BookOpen,
  Camera,
  ChevronRight,
  Image as ImageIcon,
  Phone,
  Settings,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { GalleryImage } from '../types/gallery';
import { PWAInstallFloatingButton } from './PWAInstallButton';

interface StudentPanelProps {
  images: GalleryImage[];
  onOpenContact: () => void;
  onOpenQuiz: () => void;
  onOpenPosts: () => void;
  onOpenSettings?: () => void;
  onOpenAi: () => void;
  onOpenBookNotice?: () => void;
  noticeBannerText?: string;
}

export default function StudentPanel({
  images,
  onOpenContact,
  onOpenQuiz,
  onOpenPosts,
  onOpenSettings,
  onOpenAi,
  onOpenBookNotice,
  noticeBannerText,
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

  return (
    <section
      aria-label="শিক্ষার্থী প্যানেল"
      className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 flex flex-col items-center gap-5 sm:gap-6"
    >
      {onOpenBookNotice && (
        <button
          type="button"
          onClick={onOpenBookNotice}
          className="w-full max-w-[780px] bg-white border border-slate-200/90 hover:border-slate-300 rounded-2xl px-4 py-3 shadow-xs hover:shadow-sm flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <div className="flex items-center gap-3 min-w-0 text-left">
            <span className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block text-sm font-bold text-slate-900 truncate">
                {noticeBannerText?.trim() || 'নতুন বার্তা দেখুন'}
              </span>
              <span className="block text-xs text-slate-500 truncate mt-0.5">
                গুরুত্বপূর্ণ বার্তা দেখতে ট্যাপ করুন
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </button>
      )}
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

      {/* Home Page Action Buttons — Uniform Icon Tiles */}
      <div className="w-full max-w-[600px] flex flex-wrap justify-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenContact}
          className="w-[104px] sm:w-[102px] group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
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
          className="w-[104px] sm:w-[102px] group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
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
          className="w-[104px] sm:w-[102px] group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Camera className="w-7 h-7" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            ছবি পোস্ট
          </span>
        </button>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-[104px] sm:w-[102px] group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <Settings className="w-7 h-7" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              সেটিংস
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAi}
          className="w-[104px] sm:w-[102px] group flex flex-col items-center gap-2 p-2.5 sm:p-3 rounded-2xl hover:bg-white/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
        >
          <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[20px] bg-gradient-to-br from-violet-600 to-indigo-800 text-white shadow-md ring-1 ring-black/10 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
            <Sparkles className="w-7 h-7" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            AI চ্যাট
          </span>
        </button>
      </div>

      <PWAInstallFloatingButton />
    </section>
  );
}
