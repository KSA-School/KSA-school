import { useState, type FormEvent } from 'react';
import { KeyRound, LogOut, MessageCircle, ShieldCheck } from 'lucide-react';
import type { DirectoryEntry } from '../types/directory';
import { buildWhatsAppOtpUrl } from '../utils/bengali';

interface OtpVerificationModalProps {
  isOpen: boolean;
  entry: DirectoryEntry | null;
  userEmail: string;
  onVerifyOtp: (otpCode: string) => Promise<void>;
  onChangeStudentId: () => void;
  onSignOut: () => Promise<void>;
}

export default function OtpVerificationModal({
  isOpen,
  entry,
  userEmail,
  onVerifyOtp,
  onChangeStudentId,
  onSignOut,
}: OtpVerificationModalProps) {
  const [otpInput, setOtpInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const whatsappUrl = entry ? buildWhatsAppOtpUrl(entry, userEmail) : '#';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!otpInput.trim()) {
      setErrorMsg('অনুগ্রহ করে এডমিনের দেওয়া ওটিপি কোড লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      await onVerifyOtp(otpInput);
      setOtpInput('');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ওটিপি যাচাই করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="otp-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
            <KeyRound className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2
            id="otp-modal-title"
            className="text-xl font-semibold text-slate-900"
          >
            ওটিপি যাচাইকরণ
          </h2>
          {entry ? (
            <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
              {entry.name} · শ্রেণি: {entry.className} · আইডি:{' '}
              {entry.memberId || '—'}
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-slate-500">
              তথ্য লোড হচ্ছে...
            </p>
          )}
        </div>

        {entry && (
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 flex flex-col gap-2.5">
            <p className="text-xs text-slate-600 leading-relaxed">
              নিচের বাটনে ক্লিক করে WhatsApp-এ আপনার সব তথ্য এডমিনকে পাঠান। এরপর
              এডমিনের দেওয়া ওটিপি কোড নিচে বসিয়ে যাচাই করুন।
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ওটিপি পাঠান</span>
            </a>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="student-otp-input"
              className="text-xs font-semibold text-slate-700"
            >
              ওটিপি কোড
            </label>
            <input
              id="student-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={20}
              value={otpInput}
              onChange={(e) => {
                setOtpInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="এডমিনের দেওয়া ওটিপি লিখুন"
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !entry}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{submitting ? 'যাচাই হচ্ছে...' : 'যাচাই করুন'}</span>
          </button>
        </form>

        <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={onChangeStudentId}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 py-1.5 cursor-pointer"
          >
            অন্য আইডি নির্বাচন
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 py-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>লগআউট</span>
          </button>
        </div>
      </div>
    </div>
  );
}
