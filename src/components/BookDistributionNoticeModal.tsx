import { useEffect } from 'react';
import { BookOpen, Calendar, Sparkles, Users, X } from 'lucide-react';

export const BOOK_DISTRIBUTION_NOTICE_LAST_DATE = '2026-12-24';

export function isBookDistributionNoticeActive(dhakaDateKey: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dhakaDateKey)
    ? dhakaDateKey <= BOOK_DISTRIBUTION_NOTICE_LAST_DATE
    : false;
}

interface BookDistributionNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const INFO_ROWS = [
  { label: 'প্রতিষ্ঠানের নাম', value: 'কুড়িঘর শিশু একাডেমী' },
  { label: 'শিক্ষাবর্ষ', value: '২০২৭' },
  { label: 'বই বিতরণের তারিখ', value: '২৪ ডিসেম্বর ২০২৬' },
  { label: 'বার', value: 'বৃহস্পতিবার' },
  {
    label: 'শ্রেণি',
    value: 'প্লে, নার্সারি, প্রথম, দ্বিতীয়, তৃতীয়, চতুর্থ ও পঞ্চম শ্রেণি।',
  },
  { label: 'বিতরণের স্থান', value: 'বিদ্যালয় প্রাঙ্গণ।' },
] as const;

const GUARDIAN_REQUESTS = [
  'নির্ধারিত তারিখে শিক্ষার্থীর বই সংগ্রহ নিশ্চিত করুন।',
  'বই সংগ্রহের সময় শিক্ষার্থীর শ্রেণি সম্পর্কে নিশ্চিত থাকুন।',
  'বই পাওয়ার পর সব বই ঠিকভাবে বুঝে নিন।',
  'নতুন বইগুলো যত্নসহকারে সংরক্ষণ করুন এবং মলাট লাগানোর ব্যবস্থা করুন।',
] as const;

const BN_LIST_NUMBERS = ['১.', '২.', '৩.', '৪.'] as const;

export default function BookDistributionNoticeModal({
  isOpen,
  onClose,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-notice-title"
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
              <BookOpen className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2
                id="book-notice-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-white"
              >
                নতুন বই বিতরণ ২০২৭
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-200">
                কুড়িঘর শিশু একাডেমী
              </p>
              <p className="text-xs text-slate-300 leading-snug">
                নতুন শিক্ষাবর্ষ, নতুন বই, নতুন উদ্যমে শিক্ষার পথে যাত্রা।
              </p>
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
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6 space-y-5 text-sm text-slate-700 leading-relaxed">
          <div className="space-y-2.5 text-slate-800">
            <p>
              কুড়িঘর শিশু একাডেমীর সকল শিক্ষার্থী ও সম্মানিত অভিভাবকদের অবগতির জন্য জানানো
              যাচ্ছে যে, ২০২৭ শিক্ষাবর্ষের নতুন পাঠ্যবই বিতরণ কার্যক্রম আগামী{' '}
              <strong className="font-semibold text-slate-950">
                ২৪ ডিসেম্বর ২০২৬, রোজ বৃহস্পতিবার
              </strong>{' '}
              অনুষ্ঠিত হবে।
            </p>
            <p>
              এ উপলক্ষে বিদ্যালয়ের প্লে শ্রেণি থেকে পঞ্চম শ্রেণি পর্যন্ত সকল শিক্ষার্থীর জন্য
              নতুন শিক্ষাবর্ষের পাঠ্যবই বিতরণের ব্যবস্থা করা হয়েছে।
            </p>
          </div>

          {/* বই বিতরণের তথ্য */}
          <div className="space-y-2.5 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm sm:text-base pt-2">
              <Calendar className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
              <h3>বই বিতরণের তথ্য</h3>
            </div>
            <dl className="rounded-2xl border border-slate-200/90 bg-slate-50/70 divide-y divide-slate-200/70 overflow-hidden">
              {INFO_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-0.5 sm:gap-3 text-[13px] sm:text-sm"
                >
                  <dt className="font-semibold text-slate-600">{row.label}:</dt>
                  <dd className="text-slate-900 font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* বই বিতরণ সম্পর্কে */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm sm:text-base pt-1">
              <BookOpen className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
              <h3>বই বিতরণ সম্পর্কে</h3>
            </div>
            <p className="text-slate-700">
              নতুন শিক্ষাবর্ষে শিক্ষার্থীদের পাঠদান কার্যক্রম সুন্দরভাবে শুরু করার লক্ষ্যে এই
              বই বিতরণ কার্যক্রমের আয়োজন করা হয়েছে। শিক্ষার্থীরা নিজ নিজ শ্রেণির নির্ধারিত
              পাঠ্যবই সংগ্রহ করতে পারবে।
            </p>
          </div>

          {/* অভিভাবকদের প্রতি বিশেষ অনুরোধ */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm sm:text-base pt-1">
              <Users className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
              <h3>অভিভাবকদের প্রতি বিশেষ অনুরোধ</h3>
            </div>
            <ol className="space-y-1.5">
              {GUARDIAN_REQUESTS.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    {BN_LIST_NUMBERS[idx]}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* নতুন বছরের প্রত্যাশা */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm sm:text-base pt-1">
              <Sparkles className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
              <h3>নতুন বছরের প্রত্যাশা</h3>
            </div>
            <p className="text-slate-700">
              নতুন বইয়ের ঘ্রাণে শুরু হোক নতুন স্বপ্নের পথচলা। প্রতিটি শিশু জ্ঞানের আলোয়
              আলোকিত হোক, এগিয়ে যাক সুন্দর ভবিষ্যতের পথে—এই আমাদের প্রত্যাশা।
            </p>
            <p className="text-slate-800 font-medium pt-1">
              সকল শিক্ষার্থী ও অভিভাবকদের আন্তরিক সহযোগিতা কামনা করছি।
            </p>
          </div>

          {/* Sign-off */}
          <div className="pt-3 border-t border-slate-100 text-xs sm:text-sm text-slate-600 space-y-0.5">
            <p>ধন্যবাদান্তে,</p>
            <p className="font-bold text-slate-900">কর্তৃপক্ষ</p>
            <p className="font-semibold text-slate-800">কুড়িঘর শিশু একাডেমী</p>
            <p>কুড়িঘর, নবীনগর, ব্রাহ্মণবাড়িয়া।</p>
          </div>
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
