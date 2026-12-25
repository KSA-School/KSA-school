import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  buildCompactStudentCode,
  buildWhatsAppVerifyMessage,
  encryptTextToCode,
} from '../utils/whatsappCode';

export const WHATSAPP_VERIFY_NUMBER = '8801772074735';
export const WHATSAPP_VERIFY_LOCAL_LABEL = '01772074735';

interface WhatsAppStudentPayload {
  phoneE164: string;
  name?: string;
  roll?: string;
  className?: string;
}

interface WhatsAppVerificationModalProps {
  isOpen: boolean;
  studentData?: WhatsAppStudentPayload | null;
  encryptionKey: string;
  isKeyLoaded?: boolean;
  onConfirmSent: () => void;
}

export default function WhatsAppVerificationModal({
  isOpen,
  studentData,
  encryptionKey,
  isKeyLoaded = true,
  onConfirmSent,
}: WhatsAppVerificationModalProps) {
  const [encryptedCode, setEncryptedCode] = useState('');
  const [isPreparing, setIsPreparing] = useState(false);
  const [keyWaitTimedOut, setKeyWaitTimedOut] = useState(false);

  const phoneE164 = studentData?.phoneE164 ?? '';
  const name = studentData?.name ?? '';
  const roll = studentData?.roll ?? '';
  const className = studentData?.className ?? '';
  const cleanKey = encryptionKey.trim();

  useEffect(() => {
    if (!isOpen || isKeyLoaded) {
      setKeyWaitTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setKeyWaitTimedOut(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isOpen, isKeyLoaded]);

  useEffect(() => {
    if (!isOpen || !phoneE164) {
      setEncryptedCode('');
      setIsPreparing(false);
      return;
    }

    if (!isKeyLoaded && !keyWaitTimedOut) {
      setIsPreparing(true);
      return;
    }

    if (!cleanKey) {
      setEncryptedCode('');
      setIsPreparing(false);
      return;
    }

    let cancelled = false;
    setIsPreparing(true);
    const compact = buildCompactStudentCode({
      name,
      roll,
      className,
      mobile: phoneE164,
    });

    void encryptTextToCode(compact, cleanKey)
      .then((code) => {
        if (!cancelled) {
          setEncryptedCode(code);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEncryptedCode('');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsPreparing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, phoneE164, name, roll, className, cleanKey, isKeyLoaded, keyWaitTimedOut]);

  if (!isOpen) return null;

  const message = buildWhatsAppVerifyMessage(encryptedCode);
  const whatsappUrl = `https://wa.me/${WHATSAPP_VERIFY_NUMBER}?text=${encodeURIComponent(
    message
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-verify-title"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[4px]"
    >
      <div className="w-full max-w-[350px] bg-white rounded-3xl border border-slate-200/90 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.32)] overflow-hidden p-6 sm:p-7 flex flex-col items-center text-center gap-5">
        <span className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
        </span>

        <div className="space-y-1.5">
          <h2
            id="whatsapp-verify-title"
            className="text-xl font-bold tracking-tight text-slate-900"
          >
            ভেরিফাই হয়ে গেছে
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            নিচের WhatsApp আইকনে ক্লিক করে <strong className="text-slate-900">Hi</strong> পাঠান।
          </p>
        </div>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={isPreparing}
          onClick={(e) => {
            if (isPreparing) {
              e.preventDefault();
              return;
            }
            onConfirmSent();
          }}
          className={`group w-full flex flex-col items-center gap-2 rounded-2xl bg-[#25D366] hover:bg-[#1fb858] active:scale-[0.98] text-white py-4 px-5 shadow-[0_10px_24px_-8px_rgba(37,211,102,0.65)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#128C7E] focus-visible:ring-offset-2 ${
            isPreparing ? 'opacity-80 cursor-wait' : 'cursor-pointer'
          }`}
        >
          <span className="inline-flex items-center justify-center gap-2.5">
            {isPreparing ? (
              <Loader2 className="w-7 h-7 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-8 h-8 shrink-0"
                aria-hidden="true"
              >
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.87 9.87 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 1.8c2.16 0 4.2.84 5.73 2.37a8.06 8.06 0 0 1 2.38 5.74c0 4.46-3.64 8.11-8.11 8.11a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.07.8.82-2.99-.19-.31a8.06 8.06 0 0 1-1.24-4.3c0-4.47 3.64-8.11 8.11-8.11Zm-3.13 4.2c-.18 0-.47.07-.72.34-.25.27-.95.93-.95 2.27s.97 2.63 1.11 2.81c.13.18 1.9 2.91 4.62 4.08.65.28 1.15.44 1.54.57.65.2 1.24.18 1.71.11.52-.08 1.6-.66 1.83-1.29.22-.63.22-1.18.16-1.29-.07-.11-.25-.18-.52-.31s-1.6-.79-1.85-.88-.43-.13-.61.14-.7.88-.86 1.06-.32.2-.59.07a7.44 7.44 0 0 1-2.19-1.35 8.19 8.19 0 0 1-1.51-1.88c-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.47.13-.16.18-.27.27-.45.09-.18.04-.34-.02-.47-.07-.14-.61-1.47-.83-2.01-.22-.53-.44-.46-.61-.47h-.52Z" />
              </svg>
            )}
            <span className="text-2xl font-bold tracking-wide">
              {isPreparing ? 'প্রস্তুত হচ্ছে...' : 'Hi'}
            </span>
          </span>
          <span className="text-xs font-medium text-white/90 tabular-nums">
            {WHATSAPP_VERIFY_LOCAL_LABEL}
          </span>
        </a>

        <p className="text-xs text-slate-500 leading-relaxed">
          WhatsApp-এ সেন্ড করলেই আপনি সবকিছু দেখতে পারবেন।
        </p>
      </div>
    </div>
  );
}
