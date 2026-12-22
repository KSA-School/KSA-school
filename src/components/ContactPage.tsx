import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCheck,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Phone,
  Pin,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  STUDENT_CLASS_OPTIONS,
  type ContactEntry,
  type StudentClassOption,
} from '../types/directory';
import {
  compareDirectoryEntriesById,
  normalizePhoneToE164,
  toBengaliDigits,
  toEnglishDigits,
} from '../utils/bengali';

type ContactTab = 'all' | 'teacher' | 'student';
type SortMode = 'id' | 'name';

interface ContactPageProps {
  contacts: ContactEntry[];
  onOpenChat: (contact: ContactEntry) => void;
}

const ADMIN_CONTACT_CARD: ContactEntry = {
  id: 'admin-master-contact',
  name: 'এডমিন (প্রধান কার্যালয়)',
  roll: '',
  memberId: 'admin',
  className: 'শিক্ষক',
  mobile: '01312234266',
  gmail: 'h2097909@gmail.com',
  photoDataUrl: '/pwa-192x192.png',
  createdAt: 0,
};

const AVATAR_COLORS = [
  'bg-[#008069] text-white',
  'bg-[#1f7aec] text-white',
  'bg-[#7f66ff] text-white',
  'bg-[#e06c38] text-white',
  'bg-[#c23b72] text-white',
  'bg-[#008ea8] text-white',
] as const;

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getTelHref(mobile: string): string | null {
  const e164 = normalizePhoneToE164(mobile);
  if (e164) return `tel:${e164}`;
  const digits = toEnglishDigits(mobile).replace(/\D/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
}

function getSmsHref(mobile: string): string | null {
  const e164 = normalizePhoneToE164(mobile);
  if (e164) return `sms:${e164}`;
  const digits = toEnglishDigits(mobile).replace(/\D/g, '');
  return digits.length >= 6 ? `sms:${digits}` : null;
}

function getWhatsAppHref(mobile: string): string | null {
  const e164 = normalizePhoneToE164(mobile);
  if (!e164) return null;
  const digits = e164.replace(/\D/g, '');
  return digits.length >= 10 ? `https://wa.me/${digits}` : null;
}

function isSafeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function WhatsAppAvatar({
  src,
  name,
  seed,
  sizeClass = 'w-12 h-12 text-lg',
  isAdmin = false,
}: {
  src: string;
  name: string;
  seed: string;
  sizeClass?: string;
  isAdmin?: boolean;
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (src && !broken) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-[#dfe5e7] ${
          isAdmin ? 'ring-1 ring-[#008069]/25' : ''
        }`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full font-semibold flex items-center justify-center shrink-0 ${
        isAdmin ? 'bg-[#008069] text-white' : pickAvatarColor(seed)
      }`}
    >
      {getInitial(name)}
    </div>
  );
}

export default function ContactPage({
  contacts,
  onOpenChat,
}: ContactPageProps) {
  const [activeTab, setActiveTab] = useState<ContactTab>('all');
  const [selectedClass, setSelectedClass] = useState<StudentClassOption | 'all'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('id');
  const [selectedContact, setSelectedContact] = useState<ContactEntry | null>(
    null
  );
  const [copiedField, setCopiedField] = useState<'mobile' | 'email' | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selectedContact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedContact(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedContact]);

  useEffect(() => {
    setCopiedField(null);
  }, [selectedContact]);

  const teachers = useMemo(() => {
    const list = contacts
      .filter((c) => c.className === 'শিক্ষক')
      .slice()
      .sort((a, b) =>
        sortMode === 'name'
          ? a.name.localeCompare(b.name, 'bn')
          : compareDirectoryEntriesById(a, b)
      );
    return [ADMIN_CONTACT_CARD, ...list];
  }, [contacts, sortMode]);

  const students = useMemo(() => {
    return contacts
      .filter((c) => c.className !== 'শিক্ষক')
      .slice()
      .sort((a, b) =>
        sortMode === 'name'
          ? a.name.localeCompare(b.name, 'bn')
          : compareDirectoryEntriesById(a, b)
      );
  }, [contacts, sortMode]);

  const availableStudentClasses = useMemo(() => {
    const present = new Set(students.map((s) => s.className));
    return STUDENT_CLASS_OPTIONS.filter((cls) => present.has(cls));
  }, [students]);

  const normalizedQuery = useMemo(
    () => toEnglishDigits(searchQuery).trim().toLowerCase(),
    [searchQuery]
  );

  const matchesSearch = (entry: ContactEntry): boolean => {
    if (!normalizedQuery) return true;
    const haystack = toEnglishDigits(
      `${entry.name} ${entry.memberId} ${entry.roll} ${entry.className} ${entry.mobile} ${entry.gmail}`
    ).toLowerCase();
    return haystack.includes(normalizedQuery);
  };

  const filteredEntries = useMemo(() => {
    let base: ContactEntry[] = [];
    if (activeTab === 'all') {
      base = [...teachers, ...students];
    } else if (activeTab === 'teacher') {
      base = teachers;
    } else {
      base =
        selectedClass === 'all'
          ? students
          : students.filter((s) => s.className === selectedClass);
    }
    return base.filter(matchesSearch);
  }, [activeTab, teachers, students, selectedClass, normalizedQuery]);

  const handleCopy = async (text: string, field: 'mobile' | 'email') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedClass('all');
  };

  const hasActiveFilter =
    Boolean(normalizedQuery) ||
    (activeTab === 'student' && selectedClass !== 'all');

  const totalCount = teachers.length + students.length;

  return (
    <section
      aria-label="যোগাযোগ"
      className="flex-1 w-full bg-white flex flex-col min-h-[calc(100vh-64px)] pb-24"
    >
      <div className="w-full max-w-3xl mx-auto flex-1 flex flex-col">
        {/* WhatsApp-style Top Title Bar */}
        <div className="sticky top-0 z-20 bg-white pt-3 pb-2 px-4 sm:px-5 border-b border-[#e9edef]">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h1 className="text-[22px] sm:text-2xl font-bold tracking-tight text-[#008069]">
              যোগাযোগ
            </h1>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setSortMode((prev) => (prev === 'id' ? 'name' : 'id'))
                }
                title={
                  sortMode === 'id'
                    ? 'নাম অনুযায়ী সাজান'
                    : 'আইডি/রোল অনুযায়ী সাজান'
                }
                aria-label={
                  sortMode === 'id'
                    ? 'নাম অনুযায়ী সাজান'
                    : 'আইডি/রোল অনুযায়ী সাজান'
                }
                className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-full text-xs font-medium text-[#54656f] hover:bg-[#f0f2f5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
              >
                <ArrowUpDown className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {sortMode === 'id' ? 'আইডি/রোল' : 'নাম'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => searchInputRef.current?.focus()}
                aria-label="খুঁজুন"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#54656f] hover:bg-[#f0f2f5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
              >
                <Search className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* WhatsApp Rounded Search Pill */}
          <div className="relative mb-2.5">
            <Search
              className="w-[17px] h-[17px] text-[#54656f] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="খুঁজুন — নাম, মোবাইল, আইডি বা রোল..."
              aria-label="যোগাযোগ খুঁজুন"
              className="w-full h-[42px] rounded-full bg-[#f0f2f5] pl-11 pr-10 text-[14.5px] text-[#111b21] placeholder:text-[#667781] focus:outline-none focus:ring-2 focus:ring-[#008069]/30 transition-shadow"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="খোঁজা মুছে ফেলুন"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#54656f] hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* WhatsApp Filter Chips */}
          <div
            role="tablist"
            aria-label="যোগাযোগের ধরন"
            className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {(
              [
                { key: 'all', label: `সবাই`, count: totalCount },
                { key: 'teacher', label: `শিক্ষক`, count: teachers.length },
                { key: 'student', label: `শিক্ষার্থী`, count: students.length },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.key);
                    if (tab.key !== 'student') {
                      setSelectedClass('all');
                    }
                  }}
                  className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] ${
                    active
                      ? 'bg-[#d8fdd2] text-[#008069] font-semibold'
                      : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e5e8eb]'
                  }`}
                >
                  {tab.label} {toBengaliDigits(tab.count)}
                </button>
              );
            })}

            {activeTab === 'student' &&
              availableStudentClasses.map((cls) => {
                const active = selectedClass === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() =>
                      setSelectedClass((prev) => (prev === cls ? 'all' : cls))
                    }
                    className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] ${
                      active
                        ? 'bg-[#008069] text-white border-[#008069]'
                        : 'bg-white text-[#54656f] border-[#d1d7db] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
          </div>
        </div>

        {/* WhatsApp Chat-List Style Contacts */}
        {filteredEntries.length === 0 ? (
          <div className="flex-1 px-6 py-16 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-16 h-16 rounded-full bg-[#f0f2f5] text-[#8696a0] flex items-center justify-center">
              <Users className="w-8 h-8" aria-hidden="true" />
            </div>
            <p className="text-[15px] font-medium text-[#3b4a54]">
              {hasActiveFilter
                ? 'খোঁজার সাথে মিলছে এমন কোনো যোগাযোগ পাওয়া যায়নি'
                : activeTab === 'teacher'
                  ? 'কোনো অনুমোদিত শিক্ষকের তথ্য নেই'
                  : 'কোনো অনুমোদিত শিক্ষার্থীর তথ্য নেই'}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-full bg-[#008069] px-5 py-2 text-xs font-semibold text-white hover:bg-[#017561] transition-colors cursor-pointer"
              >
                ফিল্টার মুছে ফেলুন
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#e9edef] bg-white">
            {filteredEntries.map((entry) => {
              const isAdmin = entry.id === ADMIN_CONTACT_CARD.id;
              const telHref = entry.mobile ? getTelHref(entry.mobile) : null;

              const subtitleParts: string[] = [];
              if (entry.roll) subtitleParts.push(`রোল ${entry.roll}`);
              if (entry.memberId && !isAdmin) {
                subtitleParts.push(`আইডি ${entry.memberId}`);
              }
              if (entry.mobile) subtitleParts.push(entry.mobile);
              const subtitleText = subtitleParts.join(' · ') || entry.className;

              return (
                <li
                  key={entry.id}
                  className={`flex items-center gap-3 px-4 sm:px-5 py-3 transition-colors ${
                    isAdmin
                      ? 'bg-[#f7faf8] hover:bg-[#eff6f1]'
                      : 'hover:bg-[#f5f6f6]'
                  }`}
                >
                  {/* Tap Avatar → WhatsApp-style Contact Info */}
                  <button
                    type="button"
                    onClick={() => setSelectedContact(entry)}
                    aria-label={`${entry.name}-এর বিস্তারিত তথ্য দেখুন`}
                    className="rounded-full shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
                  >
                    <WhatsAppAvatar
                      src={entry.photoDataUrl}
                      name={entry.name}
                      seed={entry.id}
                      isAdmin={isAdmin}
                    />
                  </button>

                  {/* Tap Row → Open Chat (just like WhatsApp!) */}
                  <button
                    type="button"
                    onClick={() => onOpenChat(entry)}
                    className="flex-1 min-w-0 text-left py-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] rounded-lg"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[16px] font-medium text-[#111b21] truncate leading-snug">
                        {entry.name}
                      </span>
                      <span
                        className={`text-[11.5px] shrink-0 tabular-nums ${
                          isAdmin
                            ? 'text-[#008069] font-medium'
                            : 'text-[#667781]'
                        }`}
                      >
                        {isAdmin ? 'প্রধান' : entry.className}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 text-[13.5px] text-[#667781]">
                        {isAdmin && (
                          <CheckCheck
                            className="w-4 h-4 text-[#53bdeb] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate tabular-nums">
                          {subtitleText}
                        </span>
                      </div>

                      {isAdmin && (
                        <Pin
                          className="w-3.5 h-3.5 text-[#8696a0] shrink-0 rotate-45"
                          aria-label="পিন করা যোগাযোগ"
                        />
                      )}
                    </div>
                  </button>

                  {/* Quick Call Icon on right */}
                  {telHref && (
                    <a
                      href={telHref}
                      aria-label={`${entry.name}-কে কল করুন`}
                      title="কল করুন"
                      className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-[#008069] hover:bg-[#d8fdd2]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
                    >
                      <Phone className="w-[19px] h-[19px]" aria-hidden="true" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Quiet WhatsApp-style Bottom Notice */}
        {filteredEntries.length > 0 && (
          <p className="text-center text-[11.5px] text-[#667781] px-4 py-5 border-t border-[#e9edef]">
            কথোপকথন শুরু করতে নামের ওপর ক্লিক করুন · বিস্তারিত ও WhatsApp-এর জন্য ছবিতে চাপুন
          </p>
        )}
      </div>

      {/* WhatsApp Signature Floating Action Button */}
      <button
        type="button"
        onClick={() => onOpenChat(ADMIN_CONTACT_CARD)}
        aria-label="এডমিনকে নতুন মেসেজ দিন"
        title="এডমিনকে মেসেজ দিন"
        className="fixed bottom-6 right-5 z-30 w-14 h-14 rounded-2xl bg-[#1daa61] hover:bg-[#199957] text-white shadow-[0_6px_18px_rgba(29,170,97,0.4)] flex items-center justify-center transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#008069]"
      >
        <MessageSquarePlus className="w-6 h-6" aria-hidden="true" />
      </button>

      {/* WhatsApp-style Contact Info Modal */}
      {selectedContact && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedContact.name} বিস্তারিত তথ্য`}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[1px]"
          onClick={() => setSelectedContact(null)}
        >
          <div
            className="w-full sm:max-w-sm bg-[#f0f2f5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top White Profile Section */}
            <div className="relative bg-white px-6 pt-7 pb-5 flex flex-col items-center text-center shadow-xs">
              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                aria-label="বন্ধ করুন"
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center text-[#54656f] hover:bg-[#f0f2f5] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>

              <WhatsAppAvatar
                src={selectedContact.photoDataUrl}
                name={selectedContact.name}
                seed={selectedContact.id}
                sizeClass="w-24 h-24 text-3xl"
                isAdmin={selectedContact.id === ADMIN_CONTACT_CARD.id}
              />

              <h2 className="text-[20px] font-semibold text-[#111b21] mt-3 leading-snug">
                {selectedContact.name}
              </h2>

              {selectedContact.mobile && (
                <p className="text-[14.5px] text-[#54656f] mt-0.5 tabular-nums">
                  {selectedContact.mobile}
                </p>
              )}

              <p className="text-xs text-[#667781] mt-1 tabular-nums">
                {selectedContact.className}
                {selectedContact.roll ? ` · রোল ${selectedContact.roll}` : ''}
                {selectedContact.memberId
                  ? ` · আইডি ${selectedContact.memberId}`
                  : ''}
              </p>

              {/* WhatsApp Quick Action Icon Tiles */}
              <div className="w-full grid grid-cols-4 gap-2 mt-5">
                {selectedContact.mobile && getTelHref(selectedContact.mobile) && (
                  <a
                    href={getTelHref(selectedContact.mobile)!}
                    className="flex flex-col items-center gap-1.5 rounded-2xl py-2.5 border border-[#e9edef] hover:bg-[#f5f6f6] text-[#008069] transition-colors"
                  >
                    <Phone className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[11.5px] font-medium text-[#111b21]">
                      কল
                    </span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const target = selectedContact;
                    setSelectedContact(null);
                    onOpenChat(target);
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-2xl py-2.5 border border-[#e9edef] hover:bg-[#f5f6f6] text-[#008069] transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11.5px] font-medium text-[#111b21]">
                    মেসেজ
                  </span>
                </button>

                {selectedContact.mobile &&
                  getWhatsAppHref(selectedContact.mobile) && (
                    <a
                      href={getWhatsAppHref(selectedContact.mobile)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col items-center gap-1.5 rounded-2xl py-2.5 border border-[#e9edef] hover:bg-[#f5f6f6] text-[#1daa61] transition-colors"
                    >
                      <MessageSquare className="w-5 h-5" aria-hidden="true" />
                      <span className="text-[11.5px] font-medium text-[#111b21]">
                        WhatsApp
                      </span>
                    </a>
                  )}

                {selectedContact.mobile && getSmsHref(selectedContact.mobile) && (
                  <a
                    href={getSmsHref(selectedContact.mobile)!}
                    className="flex flex-col items-center gap-1.5 rounded-2xl py-2.5 border border-[#e9edef] hover:bg-[#f5f6f6] text-[#008069] transition-colors"
                  >
                    <MessageSquare className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[11.5px] font-medium text-[#111b21]">
                      SMS
                    </span>
                  </a>
                )}
              </div>
            </div>

            {/* Info Cards Section */}
            <div className="p-3 space-y-2.5">
              {selectedContact.mobile && (
                <div className="bg-white rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11.5px] text-[#667781]">
                      মোবাইল নম্বর
                    </div>
                    <div className="text-[15px] font-medium text-[#111b21] tabular-nums">
                      {selectedContact.mobile}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(selectedContact.mobile, 'mobile')}
                    aria-label="মোবাইল নম্বর কপি করুন"
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#008069] hover:bg-[#d8fdd2]/60 cursor-pointer shrink-0"
                  >
                    {copiedField === 'mobile' ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>কপি</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {selectedContact.gmail && isSafeEmail(selectedContact.gmail) && (
                <div className="bg-white rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11.5px] text-[#667781]">ইমেইল</div>
                    <div className="text-[14px] font-medium text-[#111b21] truncate">
                      {selectedContact.gmail}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedContact.gmail, 'email')}
                      aria-label="ইমেইল কপি করুন"
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#54656f] hover:bg-[#f0f2f5] cursor-pointer"
                    >
                      {copiedField === 'email' ? (
                        <Check className="w-4 h-4 text-[#008069]" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                    <a
                      href={`mailto:${selectedContact.gmail.trim()}`}
                      aria-label="ইমেইল পাঠান"
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#008069] hover:bg-[#d8fdd2]/60"
                    >
                      <Mail className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
