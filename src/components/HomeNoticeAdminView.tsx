import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  Eye,
  Loader2,
  Megaphone,
  RotateCcw,
  X,
} from 'lucide-react';
import BookDistributionNoticeModal from './BookDistributionNoticeModal';
import {
  DEFAULT_HOME_NOTICE_CONFIG,
  HOME_NOTICE_BANNER_MAX_LEN,
  HOME_NOTICE_BODY_MAX_LEN,
  HOME_NOTICE_SUBTITLE_MAX_LEN,
  HOME_NOTICE_TITLE_MAX_LEN,
  formatDhakaDateTimeLabel,
  getDhakaDateTimeKey,
  getHomeNoticeScheduleStatus,
  sanitizeHomeNoticeConfig,
  type HomeNoticeConfig,
} from '../types/homeNotice';
import { isNetworkOrOfflineError } from '../firebase';

interface HomeNoticeAdminViewProps {
  config: HomeNoticeConfig;
  onSaveConfig: (next: HomeNoticeConfig) => Promise<void>;
}

const STATUS_META = {
  active: {
    label: 'এখন হোম পেজে দেখা যাচ্ছে',
    className: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    dotClass: 'bg-emerald-600',
  },
  scheduled: {
    label: 'নির্ধারিত সময়ে শুরু হবে',
    className: 'bg-sky-50 border-sky-200 text-sky-800',
    dotClass: 'bg-sky-600',
  },
  expired: {
    label: 'মেয়াদ শেষ হয়েছে',
    className: 'bg-amber-50 border-amber-200 text-amber-800',
    dotClass: 'bg-amber-600',
  },
  disabled: {
    label: 'এখন বন্ধ রাখা আছে',
    className: 'bg-slate-100 border-slate-200 text-slate-700',
    dotClass: 'bg-slate-400',
  },
} as const;

export default function HomeNoticeAdminView({
  config,
  onSaveConfig,
}: HomeNoticeAdminViewProps) {
  const [enabled, setEnabled] = useState(config.enabled);
  const [title, setTitle] = useState(config.title);
  const [subtitle, setSubtitle] = useState(config.subtitle);
  const [bannerText, setBannerText] = useState(config.bannerText);
  const [body, setBody] = useState(config.body);
  const [startAt, setStartAt] = useState(config.startAt);
  const [endAt, setEndAt] = useState(config.endAt);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowKey, setNowKey] = useState(() => getDhakaDateTimeKey());

  useEffect(() => {
    setEnabled(config.enabled);
    setTitle(config.title);
    setSubtitle(config.subtitle);
    setBannerText(config.bannerText);
    setBody(config.body);
    setStartAt(config.startAt);
    setEndAt(config.endAt);
  }, [config]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowKey(getDhakaDateTimeKey());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const draftConfig: HomeNoticeConfig = sanitizeHomeNoticeConfig({
    enabled,
    title: title || DEFAULT_HOME_NOTICE_CONFIG.title,
    subtitle,
    bannerText,
    body: body || DEFAULT_HOME_NOTICE_CONFIG.body,
    startAt,
    endAt,
  });

  const liveStatus = getHomeNoticeScheduleStatus(
    {
      enabled,
      title,
      subtitle,
      bannerText,
      body,
      startAt,
      endAt,
    },
    nowKey
  );
  const statusInfo = STATUS_META[liveStatus];

  const handleRestoreDefault = () => {
    setEnabled(DEFAULT_HOME_NOTICE_CONFIG.enabled);
    setTitle(DEFAULT_HOME_NOTICE_CONFIG.title);
    setSubtitle(DEFAULT_HOME_NOTICE_CONFIG.subtitle);
    setBannerText(DEFAULT_HOME_NOTICE_CONFIG.bannerText);
    setBody(DEFAULT_HOME_NOTICE_CONFIG.body);
    setStartAt(DEFAULT_HOME_NOTICE_CONFIG.startAt);
    setEndAt(DEFAULT_HOME_NOTICE_CONFIG.endAt);
    setSavedNotice(false);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving) return;

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle) {
      setErrorMsg('বার্তার শিরোনাম লিখুন।');
      return;
    }
    if (!trimmedBody) {
      setErrorMsg('মূল বার্তার লেখা লিখুন।');
      return;
    }
    if (startAt && endAt && endAt < startAt) {
      setErrorMsg('শেষ হওয়ার সময় শুরুর সময়ের আগে হতে পারবে না।');
      return;
    }

    const clean = sanitizeHomeNoticeConfig({
      enabled,
      title: trimmedTitle,
      subtitle,
      bannerText,
      body: trimmedBody,
      startAt,
      endAt,
    });

    setIsSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      await onSaveConfig(clean);
      setEnabled(clean.enabled);
      setTitle(clean.title);
      setSubtitle(clean.subtitle);
      setBannerText(clean.bannerText);
      setBody(clean.body);
      setStartAt(clean.startAt);
      setEndAt(clean.endAt);
      setNowKey(getDhakaDateTimeKey());
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2800);
    } catch (err) {
      setErrorMsg(
        isNetworkOrOfflineError(err)
          ? 'ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে আবার সেভ করুন।'
          : err instanceof Error
            ? err.message
            : 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="হোম পেজ বার্তা সেটিংস"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-700 text-white flex items-center justify-center shadow-xs shrink-0">
            <Megaphone className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              হোম বার্তা সেটিংস
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              হোম পেজে কোন বার্তা কখন দেখাবে ও কখন শেষ হবে তা ঠিক করুন
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <span>প্রিভিউ</span>
          </button>

          <button
            type="button"
            onClick={handleRestoreDefault}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span>২৪ তারিখের বার্তা</span>
          </button>
        </div>
      </div>

      {/* Live Status Banner */}
      <div
        role="status"
        aria-live="polite"
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold ${statusInfo.className}`}
      >
        <span className="inline-flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusInfo.dotClass}`}
            aria-hidden="true"
          />
          <span>{statusInfo.label}</span>
        </span>
        <span className="text-[11px] sm:text-xs font-medium opacity-85">
          বাংলাদেশ সময় (Asia/Dhaka)
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-5"
      >
        {/* Enable/Disable Toggle */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-slate-50/70 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              বার্তা চালু রাখুন
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              বন্ধ থাকলে নির্ধারিত সময় হলেও হোম পেজে বার্তা দেখাবে না
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="বার্তা চালু বা বন্ধ করুন"
            onClick={() => setEnabled((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${
              enabled ? 'bg-slate-900' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Schedule Section */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <CalendarClock
              className="w-4 h-4 text-slate-600 shrink-0"
              aria-hidden="true"
            />
            <h2>দেখানোর সময়সূচি (ঐচ্ছিক)</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="home-notice-start"
                  className="text-xs sm:text-sm font-medium text-slate-700"
                >
                  কখন শুরু হবে
                </label>
                {startAt && (
                  <button
                    type="button"
                    onClick={() => setStartAt('')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    মুছুন
                  </button>
                )}
              </div>
              <input
                id="home-notice-start"
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
              />
              <p className="text-[11px] text-slate-500">
                {startAt
                  ? formatDhakaDateTimeLabel(startAt)
                  : 'খালি রাখলে এখন থেকেই দেখাবে'}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="home-notice-end"
                  className="text-xs sm:text-sm font-medium text-slate-700"
                >
                  কখন শেষ হবে
                </label>
                {endAt && (
                  <button
                    type="button"
                    onClick={() => setEndAt('')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    মুছুন
                  </button>
                )}
              </div>
              <input
                id="home-notice-end"
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
              />
              <p className="text-[11px] text-slate-500">
                {endAt
                  ? formatDhakaDateTimeLabel(endAt)
                  : 'খালি রাখলে বন্ধ না করা পর্যন্ত দেখাবে'}
              </p>
            </div>
          </div>
        </div>

        {/* Text Fields */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <label
              htmlFor="home-notice-title"
              className="block text-sm font-semibold text-slate-900"
            >
              শিরোনাম
            </label>
            <input
              id="home-notice-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={HOME_NOTICE_TITLE_MAX_LEN}
              required
              placeholder="যেমন: নতুন বই বিতরণ ২০২৭"
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="home-notice-subtitle"
              className="block text-sm font-semibold text-slate-900"
            >
              উপ-শিরোনাম (ঐচ্ছিক)
            </label>
            <input
              id="home-notice-subtitle"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              maxLength={HOME_NOTICE_SUBTITLE_MAX_LEN}
              placeholder="যেমন: কুড়িঘর শিশু একাডেমী"
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="home-notice-banner"
              className="block text-sm font-semibold text-slate-900"
            >
              হোম পেজ কার্ডের লেখা
            </label>
            <input
              id="home-notice-banner"
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              maxLength={HOME_NOTICE_BANNER_MAX_LEN}
              placeholder="খালি রাখলে শিরোনামটিই দেখাবে"
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="home-notice-body"
                className="block text-sm font-semibold text-slate-900"
              >
                মূল বার্তা
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {body.length} / {HOME_NOTICE_BODY_MAX_LEN}
              </span>
            </div>
            <textarea
              id="home-notice-body"
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={HOME_NOTICE_BODY_MAX_LEN}
              required
              placeholder="শিক্ষার্থী ও অভিভাবকদের জন্য সম্পূর্ণ বার্তা এখানে লিখুন..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-sm text-slate-900 leading-relaxed resize-y focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
            />
            <p className="text-[11px] text-slate-500">
              নতুন অনুচ্ছেদ করতে ফাঁকা লাইন দিন — পপআপে সেভাবেই সুন্দর করে সাজানো থাকবে।
            </p>
          </div>
        </div>

        {errorMsg && (
          <p className="text-xs sm:text-sm font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 break-words [overflow-wrap:anywhere]">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700">
              <Check className="w-4 h-4" aria-hidden="true" />
              সংরক্ষিত হয়েছে
            </span>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {isSaving && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>সেভ করুন</span>
          </button>
        </div>
      </form>

      <BookDistributionNoticeModal
        isOpen={isPreviewOpen}
        notice={draftConfig}
        onClose={() => setIsPreviewOpen(false)}
      />
    </section>
  );
}
