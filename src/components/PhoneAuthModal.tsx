import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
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
type OtpStatusKind = 'initial' | 'resent' | 'reset';

const CODE_LENGTH = 6;

interface OtpCredentialResult extends Credential {
  code?: string;
}

interface OtpCredentialRequestOptions extends CredentialRequestOptions {
  otp?: {
    transport: Array<'sms'>;
  };
}

interface PhoneAuthModalProps {
  isOpen: boolean;
  reasonLabel?: string;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

interface SixBoxCodeInputProps {
  idPrefix: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  digitsOnly?: boolean;
  masked?: boolean;
  autoFocus?: boolean;
  autoCompleteFirst?: string;
  ariaInvalid?: boolean;
  accent?: 'emerald' | 'slate';
  rightSlot?: React.ReactNode;
}

function normalizeCodeChar(raw: string, digitsOnly: boolean): string {
  const en = toEnglishDigits(raw);
  if (digitsOnly) {
    return en.replace(/\D/g, '');
  }
  return en.replace(/\s+/g, '');
}

function SixBoxCodeInput({
  idPrefix,
  label,
  value,
  onChange,
  digitsOnly = false,
  masked = false,
  autoFocus = false,
  autoCompleteFirst,
  ariaInvalid = false,
  accent = 'emerald',
  rightSlot,
}: SixBoxCodeInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const chars = Array.from({ length: CODE_LENGTH }, (_, idx) => value[idx] ?? '');

  useEffect(() => {
    if (!autoFocus) return;
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [autoFocus]);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(CODE_LENGTH - 1, index));
    const el = inputRefs.current[clamped];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const setCharAt = (index: number, nextRaw: string) => {
    const cleaned = normalizeCodeChar(nextRaw, digitsOnly);

    if (!cleaned) {
      const next = [...chars];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    // Handle multi-character typing / mobile autofill / paste into a single box
    if (cleaned.length > 1) {
      const next = [...chars];
      let cursor = index;
      for (const ch of cleaned) {
        if (cursor >= CODE_LENGTH) break;
        next[cursor] = ch;
        cursor += 1;
      }
      const joined = next.join('');
      onChange(joined);
      focusBox(Math.min(CODE_LENGTH - 1, cursor));
      return;
    }

    const next = [...chars];
    next[index] = cleaned;
    onChange(next.join(''));
    if (index < CODE_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (
    index: number,
    e: KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (chars[index]) {
        const next = [...chars];
        next[index] = '';
        onChange(next.join(''));
        return;
      }
      if (index > 0) {
        const next = [...chars];
        next[index - 1] = '';
        onChange(next.join(''));
        focusBox(index - 1);
      }
      return;
    }

    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
      return;
    }

    if (e.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      e.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index: number, e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = normalizeCodeChar(
      e.clipboardData.getData('text') || '',
      digitsOnly
    );
    if (!pasted) return;
    e.preventDefault();
    const next = [...chars];
    let cursor = pasted.length >= CODE_LENGTH ? 0 : index;
    for (const ch of pasted) {
      if (cursor >= CODE_LENGTH) break;
      next[cursor] = ch;
      cursor += 1;
    }
    onChange(next.join(''));
    focusBox(Math.min(CODE_LENGTH - 1, cursor));
  };

  const focusClass =
    accent === 'slate'
      ? 'focus:border-slate-800 focus:ring-2 focus:ring-slate-900/15'
      : 'focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`${idPrefix}-0`}
          className="text-xs font-semibold text-slate-700"
        >
          {label}
        </label>
        {rightSlot}
      </div>

      <div className="grid grid-cols-6 gap-2" dir="ltr">
        {chars.map((char, index) => {
          const isFilled = char.length > 0;
          return (
            <input
              key={`${idPrefix}-${index}`}
              id={`${idPrefix}-${index}`}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type={masked ? 'password' : 'text'}
              inputMode={digitsOnly ? 'numeric' : 'text'}
              autoComplete={
                index === 0 ? autoCompleteFirst ?? 'off' : 'off'
              }
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-label={`${label} ঘর ${toBengaliDigits(index + 1)}`}
              aria-invalid={ariaInvalid}
              value={char}
              onFocus={(e) => {
                const firstEmpty = chars.findIndex((c) => c === '');
                if (firstEmpty !== -1 && index > firstEmpty) {
                  focusBox(firstEmpty);
                  return;
                }
                e.currentTarget.select();
              }}
              onChange={(e) => setCharAt(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={(e) => handlePaste(index, e)}
              className={`w-full h-12 rounded-xl border text-center text-lg font-bold text-slate-900 transition-all outline-none tabular-nums ${
                isFilled
                  ? 'border-slate-300 bg-slate-50/80'
                  : 'border-slate-200 bg-white'
              } ${focusClass}`}
            />
          );
        })}
      </div>
    </div>
  );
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
  const [otpStatusKind, setOtpStatusKind] = useState<OtpStatusKind | null>(null);
  const [otpListenerKey, setOtpListenerKey] = useState(0);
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
      setOtpStatusKind(null);
      setOtpListenerKey(0);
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
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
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
        setOtpStatusKind(null);
        setStep('password');
        return;
      }

      // First-time user: send OTP via TextBee.
      const otpRes = await sendPhoneOtp(status.phoneE164);
      setCooldownSec(otpRes.cooldownSec);
      setOtpInput('');
      setIsResetFlow(false);
      setOtpStatusKind('initial');
      setOtpListenerKey((prev) => prev + 1);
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
      setOtpInput('');
      setOtpStatusKind('resent');
      setOtpListenerKey((prev) => prev + 1);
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
      setOtpStatusKind('reset');
      setOtpListenerKey((prev) => prev + 1);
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

  const verifyOtpCode = useCallback(
    async (rawCode: string) => {
      const code = toEnglishDigits(rawCode).replace(/\D/g, '').slice(0, CODE_LENGTH);
      if (code.length !== CODE_LENGTH) {
        setErrorMsg('৬ সংখ্যার সঠিক OTP কোড দিন।');
        return;
      }

      setErrorMsg(null);
      setInfoMsg(null);
      setIsSubmitting(true);
      try {
        const result = await verifyPhoneOtp(normalizedPhone, code);
        setSetupToken(result.setupToken);
        setPasswordInput('');
        setConfirmPasswordInput('');
        setShowPassword(false);
        setOtpStatusKind(null);
        setInfoMsg(
          isResetFlow
            ? 'OTP যাচাই হয়েছে। এবার ৬ ঘরের নতুন পাসওয়ার্ড সেভ করুন।'
            : 'OTP যাচাই হয়েছে। পরেরবার লগইনের জন্য ৬ ঘরের পাসওয়ার্ড সেভ করুন।'
        );
        setStep('set-password');
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'OTP যাচাই করা যায়নি।'
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [isResetFlow, normalizedPhone]
  );

  const handleOtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await verifyOtpCode(otpInput);
  };

  // WebOTP API auto-fill (Android Chrome & supported browsers only).
  // Unsupported browsers (such as iOS Safari) silently keep manual input + autoComplete="one-time-code".
  useEffect(() => {
    if (
      !isOpen ||
      step !== 'otp' ||
      !normalizedPhone ||
      typeof window === 'undefined' ||
      !('OTPCredential' in window) ||
      !navigator.credentials ||
      typeof navigator.credentials.get !== 'function'
    ) {
      return;
    }

    const abortController = new AbortController();

    const requestOptions: OtpCredentialRequestOptions = {
      otp: { transport: ['sms'] },
      signal: abortController.signal,
    };

    navigator.credentials
      .get(requestOptions)
      .then((credential) => {
        if (abortController.signal.aborted || !credential) return;
        const otpCredential = credential as OtpCredentialResult;
        const receivedCode =
          typeof otpCredential.code === 'string'
            ? toEnglishDigits(otpCredential.code)
                .replace(/\D/g, '')
                .slice(0, CODE_LENGTH)
            : '';
        if (receivedCode.length === CODE_LENGTH) {
          setOtpInput(receivedCode);
          void verifyOtpCode(receivedCode);
        }
      })
      .catch(() => {
        // Silently ignore AbortError, user dismissal, or unsupported WebOTP states
      });

    return () => {
      abortController.abort();
    };
  }, [isOpen, step, normalizedPhone, otpListenerKey, verifyOtpCode]);

  const handleSetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (passwordInput.length !== CODE_LENGTH) {
      setErrorMsg('৬ ঘরের নতুন পাসওয়ার্ড সম্পূর্ণ লিখুন।');
      return;
    }
    if (confirmPasswordInput.length !== CODE_LENGTH) {
      setErrorMsg('৬ ঘরের পাসওয়ার্ডটি আবার সম্পূর্ণ লিখুন।');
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
    setOtpStatusKind(null);
    setPasswordInput('');
    setConfirmPasswordInput('');
  };

  const otpBannerText =
    otpStatusKind === 'reset'
      ? 'নতুন পাসওয়ার্ডের জন্য পাঠানো হচ্ছে'
      : otpStatusKind === 'resent'
        ? 'নতুন OTP কোড পাঠানো হচ্ছে'
        : 'আপনার নম্বরে OTP পাঠানো হচ্ছে';

  const passwordToggleButton = (
    <button
      type="button"
      onClick={() => setShowPassword((prev) => !prev)}
      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer transition-colors"
    >
      {showPassword ? (
        <>
          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
          <span>লুকান</span>
        </>
      ) : (
        <>
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>দেখুন</span>
        </>
      )}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="লগইন"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 pb-[calc(1rem+var(--app-keyboard-inset,0px))] overflow-y-auto bg-slate-950/45 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] my-auto bg-white rounded-3xl shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)] border border-slate-200/90 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean White Header */}
        <div className="relative bg-white px-6 pt-6 pb-4 border-b border-slate-100">
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          {step !== 'phone' && (
            <button
              type="button"
              onClick={goBackToPhone}
              aria-label="নম্বর পরিবর্তন করুন"
              className="absolute top-3.5 left-3.5 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <div className="flex flex-col items-center text-center gap-2 pt-1">
            <span className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 flex items-center justify-center">
              {step === 'phone' && (
                <Phone className="w-6 h-6" aria-hidden="true" />
              )}
              {step === 'otp' && (
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              )}
              {step === 'set-password' && (
                <KeyRound className="w-6 h-6" aria-hidden="true" />
              )}
              {step === 'password' && (
                <Lock className="w-6 h-6" aria-hidden="true" />
              )}
            </span>

            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {step === 'phone' && 'লগইন করুন'}
              {step === 'otp' && 'OTP যাচাই করুন'}
              {step === 'set-password' && 'নতুন পাসওয়ার্ড দিন'}
              {step === 'password' && 'পাসওয়ার্ড দিন'}
            </h2>

            <p className="text-xs text-slate-500 leading-relaxed max-w-[260px]">
              {step === 'phone' &&
                (reasonLabel
                  ? `${reasonLabel} ব্যবহার করতে আপনার মোবাইল নম্বর দিন`
                  : 'আপনার মোবাইল নম্বর দিয়ে লগইন করুন')}
              {step === 'otp' &&
                (cooldownSec > 0
                  ? `${displayPhone} নম্বরে পাঠানো হচ্ছে · ${toBengaliDigits(cooldownSec)} সে.`
                  : `${displayPhone} নম্বরে আসা ৬ সংখ্যার OTP কোড দিন`)}
              {step === 'set-password' &&
                `${displayPhone} · পরেরবার এই ৬ ঘরের পাসওয়ার্ড দিয়েই লগইন করবেন`}
              {step === 'password' &&
                `${displayPhone} · OTP ছাড়াই আপনার পাসওয়ার্ড দিয়ে প্রবেশ করুন`}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 bg-white space-y-4">
          {step === 'otp' && otpStatusKind && cooldownSec > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3.5 py-2.5 text-xs text-emerald-900"
            >
              <span className="flex items-center gap-2 font-medium min-w-0">
                <Loader2
                  className="w-3.5 h-3.5 shrink-0 animate-spin text-emerald-600"
                  aria-hidden="true"
                />
                <span className="truncate">{otpBannerText}</span>
              </span>
              <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                {toBengaliDigits(cooldownSec)} সে.
              </span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed">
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
                  className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 tabular-nums transition-all"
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
                <span>{isSubmitting ? 'পাঠানো হচ্ছে...' : 'এগিয়ে যান'}</span>
              </button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <SixBoxCodeInput
                idPrefix="auth-otp"
                label="৬ সংখ্যার OTP কোড"
                value={otpInput}
                onChange={setOtpInput}
                digitsOnly
                autoFocus
                autoCompleteFirst="one-time-code"
                ariaInvalid={Boolean(errorMsg)}
              />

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
                  className="font-semibold text-emerald-700 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed tabular-nums"
                >
                  {cooldownSec > 0
                    ? `পাঠানো হচ্ছে (${toBengaliDigits(cooldownSec)} সে.)`
                    : 'আবার OTP পাঠান'}
                </button>
              </div>
            </form>
          )}

          {step === 'set-password' && (
            <form onSubmit={handleSetPasswordSubmit} className="space-y-4">
              <SixBoxCodeInput
                idPrefix="auth-new-pw"
                label="নতুন পাসওয়ার্ড (৬ ঘর)"
                value={passwordInput}
                onChange={setPasswordInput}
                masked={!showPassword}
                autoFocus
                autoCompleteFirst="new-password"
                rightSlot={passwordToggleButton}
              />

              <SixBoxCodeInput
                idPrefix="auth-confirm-pw"
                label="আবার পাসওয়ার্ড দিন (৬ ঘর)"
                value={confirmPasswordInput}
                onChange={setConfirmPasswordInput}
                masked={!showPassword}
                autoCompleteFirst="new-password"
              />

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
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    আপনার পাসওয়ার্ড
                  </span>
                  {passwordToggleButton}
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="পাসওয়ার্ড লিখুন"
                  className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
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
