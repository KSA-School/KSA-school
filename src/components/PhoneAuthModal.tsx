import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  checkPhoneStatus,
  loginWithPassword,
  sendPhoneOtp,
  setAccountPassword,
  verifyPhoneOtp,
  type AuthSession,
} from '../services/authService';
import { toBengaliDigits, toEnglishDigits } from '../utils/bengali';

type AuthStep = 'phone' | 'otp' | 'set-password' | 'password';

interface PhoneAuthModalProps {
  isOpen: boolean;
  reasonLabel?: string;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

export default function PhoneAuthModal({
  isOpen,
  reasonLabel,
  onClose,
  onSuccess,
}: PhoneAuthModalProps) {
  const [step, setStep] = useState<AuthStep>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isResetFlow, setIsResetFlow] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setStep('phone');
      setOtpInput('');
      setSetupToken('');
      setPasswordInput('');
      setConfirmPasswordInput('');
      setShowPassword(false);
      setIsResetFlow(false);
      setCooldownSec(0);
      setIsSubmitting(false);
      setErrorMsg(null);
      setInfoMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  if (!isOpen) return null;

  const displayPhone = normalizedPhone.startsWith('+880')
    ? normalizedPhone.slice(3)
    : normalizedPhone || phoneInput.trim();

  const handlePhoneSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleaned = toEnglishDigits(phoneInput).trim();
    if (!cleaned) {
      setErrorMsg('আপনার মোবাইল নম্বর দিন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const status = await checkPhoneStatus(cleaned);
      setNormalizedPhone(status.phoneE164);

      if (status.hasPassword) {
        // Returning user: go straight to password without sending OTP.
        setPasswordInput('');
        setIsResetFlow(false);
        setStep('password');
        return;
      }

      // First-time user: send OTP via TextBee.
      const otpRes = await sendPhoneOtp(status.phoneE164);
      setCooldownSec(otpRes.cooldownSec);
      setOtpInput('');
      setIsResetFlow(false);
      setInfoMsg('আপনার নম্বরে ৬ সংখ্যার OTP কোড পাঠানো হয়েছে।');
      setStep('otp');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'যাচাই করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSec > 0 || isSubmitting) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      const otpRes = await sendPhoneOtp(normalizedPhone || phoneInput);
      setCooldownSec(otpRes.cooldownSec);
      setInfoMsg('নতুন OTP কোড পাঠানো হয়েছে।');
    } catch (err) {
      const e = err as Error & { retryAfterSec?: number };
      if (typeof e.retryAfterSec === 'number') {
        setCooldownSec(e.retryAfterSec);
      }
      setErrorMsg(e.message || 'OTP পাঠানো যায়নি।');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      const otpRes = await sendPhoneOtp(normalizedPhone || phoneInput);
      setCooldownSec(otpRes.cooldownSec);
      setOtpInput('');
      setIsResetFlow(true);
      setInfoMsg('নতুন পাসওয়ার্ড সেট করতে আপনার নম্বরে OTP পাঠানো হয়েছে।');
      setStep('otp');
    } catch (err) {
      const e = err as Error & { retryAfterSec?: number };
      if (typeof e.retryAfterSec === 'number') {
        setCooldownSec(e.retryAfterSec);
      }
      setErrorMsg(e.message || 'OTP পাঠানো যায়নি।');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const code = toEnglishDigits(otpInput).replace(/\D/g, '');
    if (code.length !== 6) {
      setErrorMsg('৬ সংখ্যার সঠিক OTP কোড দিন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await verifyPhoneOtp(normalizedPhone, code);
      setSetupToken(result.setupToken);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setShowPassword(false);
      setInfoMsg(
        isResetFlow
          ? 'OTP যাচাই হয়েছে। এবার নতুন পাসওয়ার্ড সেভ করুন।'
          : 'OTP যাচাই হয়েছে। পরেরবার লগইনের জন্য একটি পাসওয়ার্ড সেভ করুন।'
      );
      setStep('set-password');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'OTP যাচাই করা যায়নি।'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (passwordInput.length < 4) {
      setErrorMsg('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের দিন।');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setErrorMsg('দুইবার দেওয়া পাসওয়ার্ড একই হয়নি।');
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await setAccountPassword(setupToken, passwordInput);
      onSuccess(session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'পাসওয়ার্ড সেভ করা যায়নি।'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!passwordInput) {
      setErrorMsg('আপনার পাসওয়ার্ড দিন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await loginWithPassword(normalizedPhone, passwordInput);
      onSuccess(session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'পাসওয়ার্ডটি সঠিক নয়। আবার সঠিক পাসওয়ার্ড দিন।'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const goBackToPhone = () => {
    setStep('phone');
    setErrorMsg(null);
    setInfoMsg(null);
    setOtpInput('');
    setPasswordInput('');
    setConfirmPasswordInput('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="লগইন"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-br from-slate-900 to-slate-800 px-6 pt-6 pb-5 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          {step !== 'phone' && (
            <button
              type="button"
              onClick={goBackToPhone}
              aria-label="নম্বর পরিবর্তন করুন"
              className="absolute top-3.5 left-3.5 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <div className="flex flex-col items-center text-center gap-2 pt-1">
            <span className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30 flex items-center justify-center">
              {step === 'phone' && <Phone className="w-6 h-6" aria-hidden="true" />}
              {step === 'otp' && <ShieldCheck className="w-6 h-6" aria-hidden="true" />}
              {step === 'set-password' && <KeyRound className="w-6 h-6" aria-hidden="true" />}
              {step === 'password' && <Lock className="w-6 h-6" aria-hidden="true" />}
            </span>

            <h2 className="text-lg font-bold tracking-tight">
              {step === 'phone' && 'লগইন করুন'}
              {step === 'otp' && 'OTP যাচাই করুন'}
              {step === 'set-password' && 'পাসওয়ার্ড সেভ করুন'}
              {step === 'password' && 'পাসওয়ার্ড দিন'}
            </h2>

            <p className="text-xs text-slate-300 leading-relaxed">
              {step === 'phone' &&
                (reasonLabel
                  ? `${reasonLabel} ব্যবহার করতে আপনার মোবাইল নম্বর দিন`
                  : 'আপনার মোবাইল নম্বর দিয়ে লগইন করুন')}
              {step === 'otp' && `${displayPhone} নম্বরে OTP পাঠানো হয়েছে`}
              {step === 'set-password' &&
                `${displayPhone} · পরেরবার এই পাসওয়ার্ড দিয়েই লগইন করবেন`}
              {step === 'password' &&
                `${displayPhone} · OTP ছাড়াই আপনার পাসওয়ার্ড দিয়ে প্রবেশ করুন`}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {infoMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed">
              {infoMsg}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {step === 'phone' && (
            <form onSubmit={handlePhoneSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  মোবাইল নম্বর
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-600 tabular-nums"
                />
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>এগিয়ে যান</span>
              </button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  ৬ সংখ্যার OTP কোড
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) =>
                    setOtpInput(
                      toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6)
                    )
                  }
                  placeholder="••••••"
                  className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-center text-xl font-bold tracking-[0.4em] text-slate-900 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 tabular-nums"
                />
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>OTP যাচাই করুন</span>
              </button>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <button
                  type="button"
                  onClick={goBackToPhone}
                  className="hover:text-slate-900 font-medium cursor-pointer"
                >
                  নম্বর বদলান
                </button>
                <button
                  type="button"
                  disabled={cooldownSec > 0 || isSubmitting}
                  onClick={() => void handleResendOtp()}
                  className="font-semibold text-emerald-700 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                >
                  {cooldownSec > 0
                    ? `আবার পাঠান (${toBengaliDigits(cooldownSec)} সে.)`
                    : 'আবার OTP পাঠান'}
                </button>
              </div>
            </form>
          )}

          {step === 'set-password' && (
            <form onSubmit={handleSetPasswordSubmit} className="space-y-3.5">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  নতুন পাসওয়ার্ড
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoFocus
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="কমপক্ষে ৪ অক্ষর"
                    className="w-full h-12 rounded-xl border border-slate-300 pl-3.5 pr-11 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  আবার পাসওয়ার্ড দিন
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="একই পাসওয়ার্ড আবার লিখুন"
                  className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                />
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>পাসওয়ার্ড সেভ ও প্রবেশ</span>
              </button>
            </form>
          )}

          {step === 'password' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  আপনার পাসওয়ার্ড
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoFocus
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="পাসওয়ার্ড লিখুন"
                    className="w-full h-12 rounded-xl border border-slate-300 pl-3.5 pr-11 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>লগইন করুন</span>
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={goBackToPhone}
                  className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
                >
                  অন্য নম্বর
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleForgotPassword()}
                  className="text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                >
                  পাসওয়ার্ড ভুলে গেছেন?
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
