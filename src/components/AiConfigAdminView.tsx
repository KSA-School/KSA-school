import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AI_HOME_MAX_PROMPTS,
  AI_HOME_PROMPT_MAX_LEN,
  AI_HOME_SUBTITLE_MAX_LEN,
  AI_HOME_TITLE_MAX_LEN,
  DEFAULT_AI_HOME_CONFIG,
  sanitizeAiHomeConfig,
  type AiHomeConfig,
} from '../types/ai';
import { toBengaliDigits } from '../utils/bengali';

interface AiConfigAdminViewProps {
  config: AiHomeConfig;
  onSaveConfig: (next: AiHomeConfig) => Promise<void>;
}

export default function AiConfigAdminView({
  config,
  onSaveConfig,
}: AiConfigAdminViewProps) {
  const [welcomeTitle, setWelcomeTitle] = useState(config.welcomeTitle);
  const [welcomeSubtitle, setWelcomeSubtitle] = useState(
    config.welcomeSubtitle
  );
  const [prompts, setPrompts] = useState<string[]>(config.starterPrompts);
  const [newPrompt, setNewPrompt] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setWelcomeTitle(config.welcomeTitle);
    setWelcomeSubtitle(config.welcomeSubtitle);
    setPrompts(config.starterPrompts);
  }, [config]);

  const handleAddPrompt = () => {
    const clean = newPrompt.trim().slice(0, AI_HOME_PROMPT_MAX_LEN);
    if (!clean || prompts.length >= AI_HOME_MAX_PROMPTS) return;
    setPrompts((prev) => [...prev, clean]);
    setNewPrompt('');
  };

  const handleUpdatePrompt = (index: number, value: string) => {
    const nextVal = value.slice(0, AI_HOME_PROMPT_MAX_LEN);
    setPrompts((prev) => prev.map((item, i) => (i === index ? nextVal : item)));
  };

  const handleRemovePrompt = (index: number) => {
    setPrompts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRestoreDefaults = () => {
    setWelcomeTitle(DEFAULT_AI_HOME_CONFIG.welcomeTitle);
    setWelcomeSubtitle(DEFAULT_AI_HOME_CONFIG.welcomeSubtitle);
    setPrompts([...DEFAULT_AI_HOME_CONFIG.starterPrompts]);
    setSavedNotice(false);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving) return;

    const clean = sanitizeAiHomeConfig({
      welcomeTitle,
      welcomeSubtitle,
      starterPrompts: prompts,
    });

    setIsSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      await onSaveConfig(clean);
      setWelcomeTitle(clean.welcomeTitle);
      setWelcomeSubtitle(clean.welcomeSubtitle);
      setPrompts(clean.starterPrompts);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="AI হোম স্কিন সেটিংস"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-800 text-white flex items-center justify-center shadow-xs shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              AI হোম স্ক্রিন সেটিংস
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              AI চ্যাট খোলার সময় ডিফল্ট লেখা ও প্রশ্নগুলো এখান থেকে ঠিক করুন
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRestoreDefaults}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 text-slate-500" aria-hidden="true" />
          <span>ডিফল্ট ফিরিয়ে আনুন</span>
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-5"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="ai-welcome-title"
            className="block text-sm font-semibold text-slate-900"
          >
            স্বাগতম শিরোনাম
          </label>
          <input
            id="ai-welcome-title"
            type="text"
            value={welcomeTitle}
            onChange={(e) => setWelcomeTitle(e.target.value)}
            maxLength={AI_HOME_TITLE_MAX_LEN}
            required
            placeholder="যেমন: কেমন সাহায্য করতে পারি?"
            className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="ai-welcome-subtitle"
            className="block text-sm font-semibold text-slate-900"
          >
            স্বাগতম লেখা / বিবরণ
          </label>
          <textarea
            id="ai-welcome-subtitle"
            rows={2}
            value={welcomeSubtitle}
            onChange={(e) => setWelcomeSubtitle(e.target.value)}
            maxLength={AI_HOME_SUBTITLE_MAX_LEN}
            placeholder="সংক্ষিপ্ত পরিচিতি বা নির্দেশনা লিখুন..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 resize-y focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                ডিফল্ট প্রশ্নসমূহ
              </h2>
              <p className="text-xs text-slate-500">
                সর্বোচ্চ {toBengaliDigits(AI_HOME_MAX_PROMPTS)}টি প্রশ্ন বাটন হিসেবে দেখানো হবে
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {toBengaliDigits(prompts.length)} /{' '}
              {toBengaliDigits(AI_HOME_MAX_PROMPTS)}
            </span>
          </div>

          {prompts.length > 0 && (
            <div className="space-y-2">
              {prompts.map((promptText, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 text-center text-xs font-semibold text-slate-400 tabular-nums shrink-0">
                    {toBengaliDigits(idx + 1)}.
                  </span>
                  <input
                    type="text"
                    value={promptText}
                    onChange={(e) => handleUpdatePrompt(idx, e.target.value)}
                    maxLength={AI_HOME_PROMPT_MAX_LEN}
                    placeholder="প্রশ্ন লিখুন..."
                    className="flex-1 min-w-0 h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePrompt(idx)}
                    aria-label={`প্রশ্ন ${idx + 1} মুছে ফেলুন`}
                    className="w-11 h-11 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {prompts.length < AI_HOME_MAX_PROMPTS && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPrompt();
                  }
                }}
                maxLength={AI_HOME_PROMPT_MAX_LEN}
                placeholder="নতুন ডিফল্ট প্রশ্ন যোগ করুন..."
                className="flex-1 min-w-0 h-11 rounded-xl border border-dashed border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
              />
              <button
                type="button"
                onClick={handleAddPrompt}
                disabled={!newPrompt.trim()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-900 text-xs sm:text-sm font-semibold shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>যোগ করুন</span>
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="text-xs sm:text-sm font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700">
              <Check className="w-4 h-4" aria-hidden="true" />
              সংরক্ষিত হয়েছে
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
    </section>
  );
}
