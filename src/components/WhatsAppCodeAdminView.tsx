import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  WHATSAPP_CODE_KEY_MAX_LEN,
  type WhatsAppCodeConfig,
} from '../types/whatsappCode';
import {
  buildWhatsAppVerifyMessage,
  decryptCodeToText,
  encryptTextToCode,
  parseCompactStudentCode,
} from '../utils/whatsappCode';
import { isNetworkOrOfflineError } from '../firebase';

interface WhatsAppCodeAdminViewProps {
  config: WhatsAppCodeConfig;
  isLoaded?: boolean;
  onSaveConfig: (next: WhatsAppCodeConfig) => Promise<void>;
}

export default function WhatsAppCodeAdminView({
  config,
  isLoaded = true,
  onSaveConfig,
}: WhatsAppCodeAdminViewProps) {
  const [savedKey, setSavedKey] = useState(config.encryptionKey);
  const [hasEditedKey, setHasEditedKey] = useState(false);
  const [showSavedKey, setShowSavedKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [plainText, setPlainText] = useState('');
  const [codeText, setCodeText] = useState('');
  const [toolKey, setToolKey] = useState(config.encryptionKey);
  const [showToolKey, setShowToolKey] = useState(false);
  const [toolBusy, setToolBusy] = useState(false);
  const [toolMsg, setToolMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!hasEditedKey) {
      setSavedKey(config.encryptionKey);
    }
    setToolKey((prev) => prev || config.encryptionKey);
  }, [config.encryptionKey, hasEditedKey]);

  const parsedPreview = parseCompactStudentCode(plainText);

  const handleSaveKey = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);
    const trimmed = savedKey.trim().slice(0, WHATSAPP_CODE_KEY_MAX_LEN);
    setIsSaving(true);
    try {
      await onSaveConfig({ encryptionKey: trimmed });
      setHasEditedKey(false);
      setToolKey(trimmed);
      setSaveSuccess(true);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        setSaveError('ইন্টারনেট সংযোগ নেই। পরে আবার চেষ্টা করুন।');
      } else {
        setSaveError('Key সংরক্ষণ করা যায়নি। দয়া করে আবার চেষ্টা করুন।');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToCode = async () => {
    setToolMsg(null);
    setCopiedCode(false);
    if (!plainText || !toolKey.trim()) {
      setToolMsg('লেখা আর key দুটোই দিন।');
      return;
    }
    setToolBusy(true);
    try {
      const encoded = await encryptTextToCode(plainText, toolKey);
      setCodeText(encoded);
    } catch (err) {
      setToolMsg(
        err instanceof Error ? err.message : 'কোডে রূপান্তর করা যায়নি।'
      );
    } finally {
      setToolBusy(false);
    }
  };

  const handleToText = async () => {
    setToolMsg(null);
    if (!codeText.trim() || !toolKey.trim()) {
      setToolMsg('কোড আর key দুটোই দিন।');
      return;
    }
    setToolBusy(true);
    try {
      const decoded = await decryptCodeToText(codeText, toolKey);
      setPlainText(decoded);
    } catch {
      setToolMsg('লেখা বের করা যায়নি — key বা কোড ভুল হতে পারে।');
    } finally {
      setToolBusy(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!codeText.trim()) return;
    try {
      await navigator.clipboard.writeText(
        buildWhatsAppVerifyMessage(codeText.trim())
      );
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setToolMsg('কপি করা যায়নি।');
    }
  };

  return (
    <section
      aria-label="WhatsApp কোড"
      className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-8 pb-28 space-y-6"
    >
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          WhatsApp কোড ও ডিকোডার
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          ব্যবহারকারীর নাম, রোল, শ্রেণি ও মোবাইল নম্বর সংক্ষিপ্ত করে গোপন key দিয়ে কোড বানিয়ে WhatsApp-এ পাঠানো হয়।
        </p>
      </div>

      {/* Saved Key Settings */}
      <form
        onSubmit={(e) => void handleSaveKey(e)}
        className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              গোপন Key সেট করুন
            </h2>
            <p className="text-xs text-slate-500">
              {!isLoaded
                ? 'বর্তমান key লোড হচ্ছে...'
                : config.encryptionKey
                  ? 'একটি key সেট করা আছে — চাইলে পরিবর্তন করতে পারবেন।'
                  : 'এখনো কোনো key সেট করা হয়নি।'}
            </p>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">গোপন Key</span>
          <div className="relative">
            <input
              type={showSavedKey ? 'text' : 'password'}
              maxLength={WHATSAPP_CODE_KEY_MAX_LEN}
              value={savedKey}
              onChange={(e) => {
                setSavedKey(e.target.value);
                setHasEditedKey(true);
                setSaveSuccess(false);
                setSaveError(null);
              }}
              placeholder="আপনার গোপন key লিখুন"
              className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
            <button
              type="button"
              onClick={() => setShowSavedKey((prev) => !prev)}
              aria-label={showSavedKey ? 'Key লুকান' : 'Key দেখুন'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-200/70 cursor-pointer"
            >
              {showSavedKey ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </label>

        {saveError && (
          <p
            role="alert"
            className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2 break-words"
          >
            {saveError}
          </p>
        )}

        {saveSuccess && (
          <p
            role="status"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>Key সংরক্ষণ করা হয়েছে।</span>
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving || !isLoaded}
            className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            {isSaving && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>Key সংরক্ষণ করুন</span>
          </button>
        </div>
      </form>

      {/* Text <-> Code Converter / Decoder */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            লেখা ↔ কোড
          </h2>
          <p className="text-xs text-slate-500">
            WhatsApp-এ আসা পুরো মেসেজ বা শুধু কোড নিচে বসিয়ে <strong className="text-slate-700">লেখা বের কর</strong> বাটনে চাপ দিন।
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">লেখা</span>
          <textarea
            rows={3}
            value={plainText}
            onChange={(e) => {
              setPlainText(e.target.value);
              setToolMsg(null);
            }}
            placeholder="আসল লেখা এখানে লিখুন (যেমন: nপলাশr6c3mn01712345678)"
            className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-800"
          />
        </label>

        {parsedPreview && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <div>
              <span className="text-emerald-700 font-medium">নাম: </span>
              <span className="text-slate-900 font-bold">
                {parsedPreview.name || '—'}
              </span>
            </div>
            <div>
              <span className="text-emerald-700 font-medium">রোল: </span>
              <span className="text-slate-900 font-bold tabular-nums">
                {parsedPreview.roll || '—'}
              </span>
            </div>
            <div>
              <span className="text-emerald-700 font-medium">শ্রেণি: </span>
              <span className="text-slate-900 font-bold">
                {parsedPreview.className || '—'}
              </span>
            </div>
            <div>
              <span className="text-emerald-700 font-medium">মোবাইল: </span>
              <span className="text-slate-900 font-bold tabular-nums">
                {parsedPreview.mobile || '—'}
              </span>
            </div>
          </div>
        )}

        <label className="block space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">কোড</span>
            {codeText.trim() && (
              <button
                type="button"
                onClick={() => void handleCopyMessage()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>কপি হয়েছে</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp মেসেজ কপি</span>
                  </>
                )}
              </button>
            )}
          </div>
          <textarea
            rows={3}
            value={codeText}
            onChange={(e) => {
              setCodeText(e.target.value);
              setToolMsg(null);
            }}
            placeholder="কোড অথবা পুরো WhatsApp মেসেজ এখানে বসান"
            className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-800"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700">Key</span>
          <div className="relative">
            <input
              type={showToolKey ? 'text' : 'password'}
              value={toolKey}
              onChange={(e) => {
                setToolKey(e.target.value);
                setToolMsg(null);
              }}
              placeholder="গোপন key"
              className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-800"
            />
            <button
              type="button"
              onClick={() => setShowToolKey((prev) => !prev)}
              aria-label={showToolKey ? 'Key লুকান' : 'Key দেখুন'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-200/70 cursor-pointer"
            >
              {showToolKey ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </label>

        {toolMsg && (
          <p
            role="alert"
            className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2"
          >
            {toolMsg}
          </p>
        )}

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            disabled={toolBusy}
            onClick={() => void handleToCode()}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>কোডে রূপান্তর</span>
          </button>
          <button
            type="button"
            disabled={toolBusy}
            onClick={() => void handleToText()}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            <Unlock className="w-4 h-4" aria-hidden="true" />
            <span>লেখা বের কর</span>
          </button>
        </div>
      </div>
    </section>
  );
}
