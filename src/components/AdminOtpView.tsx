import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, RefreshCw, Save } from 'lucide-react';
import type { OtpSettings } from '../types/directory';

interface AdminOtpViewProps {
  otpSettings: OtpSettings | null;
  onSaveOtp: (otpCode: string) => Promise<string>;
}

function generateFourDigitOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export default function AdminOtpView({
  otpSettings,
  onSaveOtp,
}: AdminOtpViewProps) {
  const [otpInput, setOtpInput] = useState(otpSettings?.otpCode ?? '');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (otpSettings?.otpCode !== undefined) {
      setOtpInput(otpSettings.otpCode);
    }
  }, [otpSettings?.otpCode]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const saved = await onSaveOtp(otpInput);
      setOtpInput(saved);
      setStatusMessage('ওটিপি সফলভাবে সংরক্ষণ করা হয়েছে।');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ওটিপি সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyOtp = async () => {
    if (!otpSettings?.otpCode) return;
    try {
      await navigator.clipboard.writeText(otpSettings.otpCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      aria-label="ওটিপি সেটিংস"
      className="w-full max-w-lg mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6"
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">
          ওটিপি সেটিংস
        </h1>
        <p className="text-sm text-slate-600">
          ব্যবহারকারীরা WhatsApp-এ তথ্য পাঠানোর পর এখানে সেট করা ওটিপি দিয়ে
          যাচাই করবে।
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] flex flex-col gap-5">
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-slate-500">
                বর্তমান সক্রিয় ওটিপি
              </span>
              <span className="block text-xl font-bold tracking-wider text-slate-900 tabular-nums truncate">
                {otpSettings?.otpCode || 'সেট করা নেই'}
              </span>
            </div>
          </div>

          {otpSettings?.otpCode && (
            <button
              type="button"
              onClick={() => void handleCopyOtp()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>কপি হয়েছে</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>কপি</span>
                </>
              )}
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="admin-otp-input"
              className="text-xs font-semibold text-slate-700"
            >
              ওটিপি কোড লিখুন
            </label>
            <div className="flex items-center gap-2">
              <input
                id="admin-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={20}
                value={otpInput}
                onChange={(e) => {
                  setOtpInput(e.target.value);
                  setStatusMessage(null);
                  setErrorMsg(null);
                }}
                placeholder="যেমন: 1234"
                className="flex-1 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  setOtpInput(generateFourDigitOtp());
                  setStatusMessage(null);
                  setErrorMsg(null);
                }}
                title="নতুন কোড তৈরি করুন"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>নতুন কোড</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errorMsg}
            </p>
          )}
          {statusMessage && (
            <p role="status" className="text-xs font-medium text-emerald-700">
              {statusMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'ওটিপি সংরক্ষণ করুন'}</span>
          </button>
        </form>
      </div>
    </section>
  );
}
