import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  buildWhatsAppVerifyMessage,
  decryptCodeToText,
  encryptTextToCode,
  fetchServerWhatsAppKeyStatus,
  parseCompactStudentCode,
  requestServerDecryptWhatsAppCode,
} from '../utils/whatsappCode';

export default function WhatsAppCodeAdminView() {
  const [serverKeyStatus, setServerKeyStatus] = useState<
    'loading' | 'configured' | 'missing' | 'unavailable'
  >('loading');

  const [plainText, setPlainText] = useState('');
  const [codeText, setCodeText] = useState('');
  const [customKey, setCustomKey] = useState('');
  const [showCustomKey, setShowCustomKey] = useState(false);
  const [toolBusy, setToolBusy] = useState(false);
  const [toolMsg, setToolMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const user = auth.currentUser;
        if (!user) {
          if (active) setServerKeyStatus('unavailable');
          return;
        }
        const idToken = await user.getIdToken();
        const result = await fetchServerWhatsAppKeyStatus(idToken);
        if (!active) return;
        if (!result) {
          setServerKeyStatus('unavailable');
        } else {
          setServerKeyStatus(result.configured ? 'configured' : 'missing');
        }
      } catch {
        if (active) setServerKeyStatus('unavailable');
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const parsedPreview = parseCompactStudentCode(plainText);

  const handleServerDecrypt = async () => {
    setToolMsg(null);
    if (!codeText.trim()) {
      setToolMsg('WhatsApp থেকে আসা কোড বা পুরো মেসেজ বসান।');
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setToolMsg('ডিকোড করতে অ্যাডমিন হিসেবে Google লগইন করুন।');
      return;
    }
    setToolBusy(true);
    try {
      const idToken = await user.getIdToken();
      const result = await requestServerDecryptWhatsAppCode(codeText, idToken);
      setPlainText(result.text);
    } catch (err) {
      setToolMsg(
        err instanceof Error
          ? err.message
          : 'লেখা বের করা যায়নি — কোড বা সার্ভারের key মিলছে না।'
      );
    } finally {
      setToolBusy(false);
    }
  };

  const handleToCode = async () => {
    setToolMsg(null);
    setCopiedCode(false);
    if (!plainText || !customKey.trim()) {
      setToolMsg('লোকাল টেস্টের জন্য লেখা আর কাস্টম key দুটোই দিন।');
      return;
    }
    setToolBusy(true);
    try {
      const encoded = await encryptTextToCode(plainText, customKey);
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
    if (!codeText.trim()) {
      setToolMsg('কোড অথবা পুরো WhatsApp মেসেজ এখানে বসান।');
      return;
    }
    if (!customKey.trim()) {
      await handleServerDecrypt();
      return;
    }
    setToolBusy(true);
    try {
      const decoded = await decryptCodeToText(codeText, customKey);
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
          নিরাপত্তার জন্য গোপন key এখন সার্ভারে সংরক্ষিত থাকে। ব্রাউজার বা Firestore থেকে কেউ এটি দেখতে পারবে না।
        </p>
      </div>

      {/* Server Key Status Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-3">
        <div className="flex items-start gap-3">
          <span
            className={`w-10 h-10 rounded-xl ring-1 flex items-center justify-center shrink-0 ${
              serverKeyStatus === 'configured'
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                : 'bg-amber-50 text-amber-700 ring-amber-200/80'
            }`}
          >
            {serverKeyStatus === 'configured' ? (
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            ) : (
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {serverKeyStatus === 'loading' && 'সার্ভার key যাচাই হচ্ছে...'}
              {serverKeyStatus === 'configured' &&
                'সার্ভার-সাইড গোপন key সক্রিয় আছে'}
              {serverKeyStatus === 'missing' &&
                'সার্ভারে WHATSAPP_CODE_KEY এখনো সেট করা হয়নি'}
              {serverKeyStatus === 'unavailable' &&
                'সার্ভার key স্ট্যাটাস এখন পড়া যায়নি'}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              আপনার হোস্টিং Secrets / Environment Variables-এ{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono">
                WHATSAPP_CODE_KEY
              </code>{' '}
              সেট করুন। ব্যবহারকারী WhatsApp-এ Hi পাঠানোর সময় সার্ভার নিজেই তথ্য এনক্রিপ্ট করে দেবে।
            </p>
          </div>
        </div>
      </div>

      {/* Text <-> Code Converter / Decoder */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            লেখা ↔ কোড
          </h2>
          <p className="text-xs text-slate-500">
            WhatsApp-এ আসা পুরো মেসেজ বা কোড নিচে বসিয়ে{' '}
            <strong className="text-slate-700">লেখা বের কর</strong> বাটনে চাপ
            দিন (কাস্টম key খালি রাখলে সার্ভারের key দিয়েই ডিকোড হবে)।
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
            placeholder="আসল লেখা এখানে দেখাবে (যেমন: nপলাশr6c3mn01712345678)"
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
                    <span>কপি হয়েছে</span>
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
          <span className="text-xs font-semibold text-slate-700">
            কাস্টম Key (ঐচ্ছিক — শুধু লোকাল টেস্টের জন্য)
          </span>
          <div className="relative">
            <input
              type={showCustomKey ? 'text' : 'password'}
              value={customKey}
              onChange={(e) => {
                setCustomKey(e.target.value);
                setToolMsg(null);
              }}
              placeholder="খালি রাখলে সার্ভারের key ব্যবহৃত হবে"
              className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-800"
            />
            <button
              type="button"
              onClick={() => setShowCustomKey((prev) => !prev)}
              aria-label={showCustomKey ? 'Key লুকান' : 'Key দেখুন'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-200/70 cursor-pointer"
            >
              {showCustomKey ? (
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
            className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 break-words"
          >
            {toolMsg}
          </p>
        )}

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            disabled={toolBusy}
            onClick={() => void handleToText()}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            {toolBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Unlock className="w-4 h-4" aria-hidden="true" />
            )}
            <span>লেখা বের কর</span>
          </button>
          <button
            type="button"
            disabled={toolBusy}
            onClick={() => void handleToCode()}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>কোডে রূপান্তর</span>
          </button>
        </div>
      </div>
    </section>
  );
}
