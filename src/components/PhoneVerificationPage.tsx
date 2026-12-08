import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, LoaderCircle, Phone, RefreshCw } from 'lucide-react';
import {
  linkWithPhoneNumber,
  RecaptchaVerifier,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';

interface PhoneVerificationPageProps {
  user: User;
  onVerified: () => Promise<void>;
}

function normalizePhone(value: string): string {
  const compact = value.replace(/[\s()-]/g, '');
  if (compact.startsWith('01') && compact.length === 11) {
    return `+880${compact.slice(1)}`;
  }
  return compact;
}

function formatTime(seconds: number): string {
  return `০${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function PhoneVerificationPage({
  user,
  onVerified,
}: PhoneVerificationPageProps) {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  const createRecaptcha = () => {
    recaptchaRef.current?.clear();
    recaptchaRef.current = new RecaptchaVerifier(auth, 'phone-recaptcha', {
      size: 'normal',
      callback: () => undefined,
      'expired-callback': () => setError('reCAPTCHA-এর মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।'),
    });
    return recaptchaRef.current;
  };

  const handleSendOtp = async (event?: FormEvent) => {
    event?.preventDefault();
    setError(null);
    const normalized = normalizePhone(phone);
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
      setError('সঠিক নম্বর লিখুন। বাংলাদেশি নম্বর হলে 01XXXXXXXXX লিখতে পারেন।');
      return;
    }
    if (secondsLeft > 0) return;
    setBusy(true);
    try {
      const result = await linkWithPhoneNumber(user, normalized, createRecaptcha());
      setConfirmation(result);
      setSecondsLeft(60);
      setOtp('');
    } catch (err: unknown) {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const messageByCode: Record<string, string> = {
        'auth/credential-already-in-use': 'এই নম্বরটি অন্য একটি account-এর সঙ্গে যুক্ত আছে।',
        'auth/operation-not-allowed': 'Firebase-এ Phone চালু আছে কি না, SMS region policy এবং billing account যাচাই করুন।',
        'auth/captcha-check-failed': 'reCAPTCHA যাচাই হয়নি। উপরের challenge সম্পূর্ণ করুন।',
        'auth/invalid-app-credential': 'এই domain-এর জন্য Firebase phone authentication অনুমোদিত নয়।',
      };
      setError(
        messageByCode[code] ??
          'OTP পাঠানো যায়নি। reCAPTCHA সম্পূর্ণ করে নম্বরটি আবার চেষ্টা করুন.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!confirmation || !/^\d{6}$/.test(otp.trim())) {
      setError('৬ সংখ্যার OTP লিখুন।');
      return;
    }
    setBusy(true);
    try {
      await confirmation.confirm(otp.trim());
    } catch {
      setError('OTP সঠিক নয় অথবা মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।');
      setBusy(false);
      return;
    }
    try {
      await onVerified();
    } catch (verificationError: unknown) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : 'এই নম্বরের জন্য কোনো অনুমোদিত profile পাওয়া যায়নি।'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="w-full max-w-md mx-auto px-4 sm:px-6 py-14 flex flex-col items-center">
      <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex flex-col gap-5">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
            {confirmation ? <KeyRound className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">মোবাইল নম্বর যাচাই</h1>
          <p className="text-sm text-slate-600">
            {confirmation
              ? 'আপনার নম্বরে পাঠানো ৬ সংখ্যার OTP লিখুন।'
              : 'Google login সম্পূর্ণ করতে আপনার মোবাইল নম্বর দিন।'}
          </p>
        </div>

        {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}

        {confirmation ? (
          <form onSubmit={handleVerify} className="flex flex-col gap-3">
            <input
              autoFocus
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
              placeholder="OTP লিখুন"
              className="w-full px-4 py-3 min-h-[48px] rounded-xl border border-slate-200 text-center text-lg tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold">
              {busy && <LoaderCircle className="w-4 h-4 animate-spin" />}
              OTP যাচাই করুন
            </button>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{secondsLeft > 0 ? `${formatTime(secondsLeft)} পরে আবার পাঠানো যাবে` : 'OTP পাননি?'}</span>
              <button type="button" disabled={secondsLeft > 0 || busy} onClick={() => void handleSendOtp()} className="inline-flex items-center gap-1 text-slate-700 font-semibold disabled:opacity-40">
                <RefreshCw className="w-3.5 h-3.5" /> আবার পাঠান
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={(event) => void handleSendOtp(event)} className="flex flex-col gap-3">
            <input
              autoFocus
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full px-4 py-3 min-h-[48px] rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold">
              {busy && <LoaderCircle className="w-4 h-4 animate-spin" />}
              OTP পাঠান
            </button>
          </form>
        )}
        <div id="phone-recaptcha" />
      </div>
    </section>
  );
}
