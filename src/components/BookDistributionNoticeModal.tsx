import { useEffect } from 'react';
import { Megaphone, X } from 'lucide-react';
import {
  DEFAULT_HOME_NOTICE_CONFIG,
  type HomeNoticeConfig,
} from '../types/homeNotice';

interface BookDistributionNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  notice?: HomeNoticeConfig;
}

export default function BookDistributionNoticeModal({
  isOpen,
  onClose,
  notice = DEFAULT_HOME_NOTICE_CONFIG,
}: BookDistributionNoticeModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const title = notice.title.trim() || DEFAULT_HOME_NOTICE_CONFIG.title;
  const subtitle = notice.subtitle.trim();
  const paragraphs = (notice.body.trim() || DEFAULT_HOME_NOTICE_CONFIG.body)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="home-notice-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-xs animate-comment-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[86dvh]">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
              <Megaphone className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2
                id="home-notice-modal-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-white break-words"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs sm:text-sm font-medium text-slate-200 leading-snug break-words">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বার্তা বন্ধ করুন"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Notice Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6 space-y-4 text-sm text-slate-800 leading-relaxed">
          {paragraphs.map((paragraph, index) => (
            <p
              key={index}
              className="whitespace-pre-line break-words text-[14px] sm:text-[15px]"
            >
              {paragraph}
            </p>
          ))}
        </div>

        {/* Footer Action */}
        <div className="px-5 py-3.5 sm:px-6 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
}

