import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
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
  showMobileNumbers?: boolean;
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

const AVATAR_TONES = [
  'bg-slate-800 text-white',
  'bg-emerald-700 text-white',
  'bg-sky-700 text-white',
  'bg-indigo-700 text-white',
  'bg-amber-700 text-white',
  'bg-teal-700 text-white',
] as const;

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

function pickAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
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

function ContactAvatar({
  src,
  name,
  seed,
  sizeClass = 'w-11 h-11 text-base',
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
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-100 ring-1 ${
          isAdmin ? 'ring-emerald-600/30' : 'ring-slate-200'
        }`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full font-semibold flex items-center justify-center shrink-0 ${
        isAdmin ? 'bg-slate-900 text-white' : pickAvatarTone(seed)
      }`}
    >
      {getInitial(name)}
    </div>
  );
}

interface ContactRowProps {
  entry: ContactEntry;
  showMobileNumbers: boolean;
  onSelectDetails: (entry: ContactEntry) => void;
  onOpenChat: (entry: ContactEntry) => void;
}

function ContactRow({
  entry,
  showMobileNumbers,
  onSelectDetails,
  onOpenChat,
}: ContactRowProps) {
  const isAdmin = entry.id === ADMIN_CONTACT_CARD.id;
  const telHref =
    showMobileNumbers && entry.mobile ? getTelHref(entry.mobile) : null;

  const metaParts: string[] = [];
  if (showMobileNumbers && entry.mobile) metaParts.push(entry.mobile);
  if (entry.roll) metaParts.push(`রোল ${entry.roll}`);
  if (entry.memberId && !isAdmin) metaParts.push(`আইডি ${entry.memberId}`);
  const subtitleText = metaParts.join(' · ') || entry.className;

  return (
    <li className="flex items-center gap-2 sm:gap-3 px-3.5 sm:px-5 py-3 hover:bg-slate-50/90 transition-colors">
      <button
        type="button"
        onClick={() => onSelectDetails(entry)}
        className="flex-1 min-w-0 flex items-center gap-3.5 text-left py-0.5 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
      >
        <ContactAvatar
          src={entry.photoDataUrl}
          name={entry.name}
          seed={entry.id}
          isAdmin={isAdmin}
        />

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold text-slate-900 truncate leading-snug">
              {entry.name}
            </span>
            <span
              className={`text-xs shrink-0 ${
                isAdmin ? 'text-emerald-700 font-medium' : 'text-slate-500'
              }`}
            >
              {isAdmin ? 'প্রধান কার্যালয়' : entry.className}
            </span>
          </div>

          <p className="text-[13px] text-slate-500 truncate tabular-nums mt-0.5">
            {subtitleText}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onOpenChat(entry)}
          aria-label={`${entry.name}-কে মেসেজ পাঠান`}
          title="মেসেজ"
          className="w-11 h-11 rounded-xl flex items-center justify-center bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <MessageCircle className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>

        {telHref && (
          <a
            href={telHref}
            aria-label={`${entry.name}-কে কল করুন`}
            title="কল করুন"
            className="w-11 h-11 rounded-xl flex items-center justify-center bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <Phone className="w-[18px] h-[18px]" aria-hidden="true" />
          </a>
        )}
      </div>
    </li>
  );
}

export default function ContactPage({
  contacts,
  showMobileNumbers = false,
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
    const mobilePart = showMobileNumbers ? entry.mobile : '';
    const haystack = toEnglishDigits(
      `${entry.name} ${entry.memberId} ${entry.roll} ${entry.className} ${mobilePart} ${entry.gmail}`
    ).toLowerCase();
    return haystack.includes(normalizedQuery);
  };

  const filteredTeachers = useMemo(
    () => teachers.filter(matchesSearch),
    [teachers, normalizedQuery, showMobileNumbers]
  );

  const filteredStudents = useMemo(() => {
    const scoped =
      activeTab === 'student' && selectedClass !== 'all'
        ? students.filter((s) => s.className === selectedClass)
        : students;
    return scoped.filter(matchesSearch);
  }, [activeTab, students, selectedClass, normalizedQuery, showMobileNumbers]);

  const visibleEntries = useMemo(() => {
    if (activeTab === 'teacher') return filteredTeachers;
    if (activeTab === 'student') return filteredStudents;
    return [...filteredTeachers, ...filteredStudents];
  }, [activeTab, filteredTeachers, filteredStudents]);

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

  const showGroupedSections =
    activeTab === 'all' &&
    filteredTeachers.length > 0 &&
    filteredStudents.length > 0;

  return (
    <section
      aria-label="যোগাযোগ"
      className="flex-1 w-full bg-[#F8FAFC] px-3 sm:px-6 pt-4 sm:pt-6 pb-28"
    >
      <div className="w-full max-w-3xl mx-auto space-y-4">
        {/* Clean Page Header */}
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              যোগাযোগ
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
              মোট {toBengaliDigits(totalCount)} জন · শিক্ষক{' '}
              {toBengaliDigits(teachers.length)} · শিক্ষার্থী{' '}
              {toBengaliDigits(students.length)}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setSortMode((prev) => (prev === 'id' ? 'name' : 'id'))
            }
            aria-label={
              sortMode === 'id'
                ? 'নাম অনুযায়ী সাজান'
                : 'আইডি ও রোল অনুযায়ী সাজান'
            }
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer shrink-0 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <ArrowUpDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span>{sortMode === 'id' ? 'আইডি/রোল' : 'নাম'}</span>
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="w-[18px] h-[18px] text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                showMobileNumbers
                  ? 'নাম, মোবাইল নম্বর, আইডি বা রোল দিয়ে খুঁজুন...'
                  : 'নাম, আইডি বা রোল দিয়ে খুঁজুন...'
              }
              aria-label="যোগাযোগ খুঁজুন"
              className="w-full h-11 rounded-xl bg-white border border-slate-200/90 shadow-xs pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="খোঁজা মুছে ফেলুন"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div
              role="tablist"
              aria-label="যোগাযোগের ধরন"
              className="flex-1 grid grid-cols-3 p-1 rounded-xl bg-slate-200/75"
            >
              {(
                [
                  { key: 'all', label: 'সবাই', count: totalCount },
                  { key: 'teacher', label: 'শিক্ষক', count: teachers.length },
                  { key: 'student', label: 'শিক্ষার্থী', count: students.length },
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
                    className={`min-h-[40px] px-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                      active
                        ? 'bg-white text-slate-900 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label} ({toBengaliDigits(tab.count)})
                  </button>
                );
              })}
            </div>

            {activeTab === 'student' && availableStudentClasses.length > 0 && (
              <select
                aria-label="শ্রেণি অনুযায়ী ফিল্টার"
                value={selectedClass}
                onChange={(e) =>
                  setSelectedClass(e.target.value as StudentClassOption | 'all')
                }
                className="h-12 sm:h-12 sm:w-44 rounded-xl bg-white border border-slate-200/90 px-3.5 text-sm font-medium text-slate-700 shadow-xs focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10 cursor-pointer"
              >
                <option value="all">সকল শ্রেণি</option>
                {availableStudentClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Contact Directory List */}
        {visibleEntries.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs px-6 py-14 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <Users className="w-7 h-7" aria-hidden="true" />
            </div>
            <p className="text-sm sm:text-base font-medium text-slate-700">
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
                className="mt-1 min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                ফিল্টার মুছে ফেলুন
              </button>
            )}
          </div>
        ) : showGroupedSections ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="px-1 text-xs font-semibold text-slate-500">
                শিক্ষক ও প্রধান কার্যালয় ({toBengaliDigits(filteredTeachers.length)})
              </h2>
              <ul className="bg-white rounded-2xl border border-slate-200/90 shadow-xs divide-y divide-slate-100 overflow-hidden">
                {filteredTeachers.map((entry) => (
                  <ContactRow
                    key={entry.id}
                    entry={entry}
                    showMobileNumbers={showMobileNumbers}
                    onSelectDetails={setSelectedContact}
                    onOpenChat={onOpenChat}
                  />
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <h2 className="px-1 text-xs font-semibold text-slate-500">
                শিক্ষার্থী ({toBengaliDigits(filteredStudents.length)})
              </h2>
              <ul className="bg-white rounded-2xl border border-slate-200/90 shadow-xs divide-y divide-slate-100 overflow-hidden">
                {filteredStudents.map((entry) => (
                  <ContactRow
                    key={entry.id}
                    entry={entry}
                    showMobileNumbers={showMobileNumbers}
                    onSelectDetails={setSelectedContact}
                    onOpenChat={onOpenChat}
                  />
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <ul className="bg-white rounded-2xl border border-slate-200/90 shadow-xs divide-y divide-slate-100 overflow-hidden">
            {visibleEntries.map((entry) => (
              <ContactRow
                key={entry.id}
                entry={entry}
                showMobileNumbers={showMobileNumbers}
                onSelectDetails={setSelectedContact}
                onOpenChat={onOpenChat}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Contact Details Sheet / Modal */}
      {selectedContact && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedContact.name} বিস্তারিত তথ্য`}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setSelectedContact(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Sheet Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
              <span className="w-10 h-1 rounded-full bg-slate-200" />
            </div>

            <div className="relative px-5 pt-4 sm:pt-6 pb-5 flex flex-col items-center text-center border-b border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                aria-label="বন্ধ করুন"
                className="absolute top-3 right-3 w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>

              <ContactAvatar
                src={selectedContact.photoDataUrl}
                name={selectedContact.name}
                seed={selectedContact.id}
                sizeClass="w-20 h-20 text-2xl"
                isAdmin={selectedContact.id === ADMIN_CONTACT_CARD.id}
              />

              <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-3 leading-snug px-6">
                {selectedContact.name}
              </h2>

              <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                {selectedContact.id === ADMIN_CONTACT_CARD.id
                  ? 'প্রধান কার্যালয়'
                  : selectedContact.className}
                {selectedContact.roll ? ` · রোল ${selectedContact.roll}` : ''}
                {selectedContact.memberId &&
                selectedContact.id !== ADMIN_CONTACT_CARD.id
                  ? ` · আইডি ${selectedContact.memberId}`
                  : ''}
              </p>

              {/* Quick Actions */}
              <div className="w-full grid grid-flow-col auto-cols-fr gap-2 mt-5">
                {showMobileNumbers &&
                  selectedContact.mobile &&
                  getTelHref(selectedContact.mobile) && (
                    <a
                      href={getTelHref(selectedContact.mobile)!}
                      className="flex flex-col items-center justify-center gap-1.5 min-h-[60px] rounded-xl border border-slate-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-700 transition-colors"
                    >
                      <Phone className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="text-xs font-semibold text-slate-900">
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
                  className="flex flex-col items-center justify-center gap-1.5 min-h-[60px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-900">
                    মেসেজ
                  </span>
                </button>

                {showMobileNumbers &&
                  selectedContact.mobile &&
                  getWhatsAppHref(selectedContact.mobile) && (
                    <a
                      href={getWhatsAppHref(selectedContact.mobile)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col items-center justify-center gap-1.5 min-h-[60px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-emerald-600 transition-colors"
                    >
                      <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="text-xs font-semibold text-slate-900">
                        WhatsApp
                      </span>
                    </a>
                  )}

                {showMobileNumbers &&
                  selectedContact.mobile &&
                  getSmsHref(selectedContact.mobile) && (
                    <a
                      href={getSmsHref(selectedContact.mobile)!}
                      className="flex flex-col items-center justify-center gap-1.5 min-h-[60px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
                    >
                      <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="text-xs font-semibold text-slate-900">
                        SMS
                      </span>
                    </a>
                  )}
              </div>
            </div>

            {/* Structured Contact Details */}
            {((showMobileNumbers && selectedContact.mobile) ||
              (selectedContact.gmail && isSafeEmail(selectedContact.gmail))) && (
              <div className="p-4 sm:p-5 bg-slate-50/70 space-y-2.5 overflow-y-auto">
                <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {showMobileNumbers && selectedContact.mobile && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500">
                          মোবাইল নম্বর
                        </div>
                        <div className="text-sm sm:text-[15px] font-semibold text-slate-900 tabular-nums mt-0.5">
                          {selectedContact.mobile}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedContact.mobile, 'mobile')}
                        aria-label="মোবাইল নম্বর কপি করুন"
                        className="inline-flex items-center gap-1.5 min-h-[40px] rounded-lg px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 transition-colors cursor-pointer shrink-0"
                      >
                        {copiedField === 'mobile' ? (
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
                    </div>
                  )}

                  {selectedContact.gmail && isSafeEmail(selectedContact.gmail) && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500">ইমেইল</div>
                        <div className="text-sm font-medium text-slate-900 truncate mt-0.5">
                          {selectedContact.gmail}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedContact.gmail, 'email')}
                          aria-label="ইমেইল কপি করুন"
                          className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          {copiedField === 'email' ? (
                            <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                        <a
                          href={`mailto:${selectedContact.gmail.trim()}`}
                          aria-label="ইমেইল পাঠান"
                          className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-700 bg-slate-100 hover:bg-slate-200/80 transition-colors"
                        >
                          <Mail className="w-4 h-4" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
