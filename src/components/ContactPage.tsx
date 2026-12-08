import { useState } from 'react';
import { MessageCircle, Users } from 'lucide-react';
import type { ContactEntry } from '../types/directory';

type ContactTab = 'teacher' | 'student';

interface ContactPageProps {
  contacts: ContactEntry[];
  userEmail?: string | null;
  isAdmin?: boolean;
  onOpenChat: (contact: ContactEntry) => void;
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

export default function ContactPage({
  contacts,
  userEmail,
  isAdmin,
  onOpenChat,
}: ContactPageProps) {
  const [activeTab, setActiveTab] = useState<ContactTab>('teacher');

  const normalizedUserEmail = (userEmail || '').trim().toLowerCase();

  const adminContactCard: ContactEntry = {
    id: 'admin-master-contact',
    name: 'এডমিন',
    roll: '',
    memberId: 'admin',
    className: 'শিক্ষক',
    mobile: '01312234266',
    gmail: 'h2097909@gmail.com',
    photoDataUrl: '/pwa-192x192.png',
    createdAt: 0,
  };

  const allTeachers = [
    adminContactCard,
    ...contacts.filter((c) => c.className === 'শিক্ষক'),
  ];
  const allStudents = contacts.filter((c) => c.className !== 'শিক্ষক');

  const filteredTeachers = allTeachers.filter((entry) => {
    if (isAdmin) return true;
    if (entry.id === 'admin-master-contact') return true;
    if (
      normalizedUserEmail &&
      entry.gmail.trim().toLowerCase() === normalizedUserEmail
    ) {
      return false;
    }
    return true;
  });

  const filteredStudents = allStudents.filter((entry) => {
    if (isAdmin) return true;
    if (
      normalizedUserEmail &&
      entry.gmail.trim().toLowerCase() === normalizedUserEmail
    ) {
      return false;
    }
    return true;
  });

  const visibleEntries =
    activeTab === 'teacher' ? filteredTeachers : filteredStudents;

  return (
    <section
      aria-label="যোগাযোগ"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">
          যোগাযোগ
        </h1>

        <div
          role="tablist"
          aria-label="যোগাযোগের ধরন"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'teacher'}
            onClick={() => setActiveTab('teacher')}
            className={`px-5 py-2 min-h-[40px] text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
              activeTab === 'teacher'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            শিক্ষক
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'student'}
            onClick={() => setActiveTab('student')}
            className={`px-5 py-2 min-h-[40px] text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
              activeTab === 'student'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            শিক্ষার্থী
          </button>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-2.5 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <Users className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-slate-500">
            {activeTab === 'teacher'
              ? 'কোনো অনুমোদিত শিক্ষকের তথ্য নেই'
              : 'কোনো অনুমোদিত শিক্ষার্থীর তথ্য নেই'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleEntries.map((entry) => (
            <article
              key={entry.id}
              className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] hover:border-slate-300 hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.12)] transition-all flex items-center justify-between gap-3.5"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                {entry.photoDataUrl ? (
                  <img
                    src={entry.photoDataUrl}
                    alt={entry.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-12 h-12 rounded-full bg-slate-900 text-white font-semibold text-lg flex items-center justify-center shrink-0"
                  >
                    {getInitial(entry.name)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate leading-snug">
                    {entry.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                    <button
                      type="button"
                      onClick={() => onOpenChat(entry)}
                      className="font-medium text-slate-700 hover:text-slate-900 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded"
                    >
                      আইডি: {entry.memberId || '—'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>শ্রেণি: {entry.className}</span>
                    {entry.roll && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>রোল: {entry.roll}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenChat(entry)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shrink-0 transition-transform active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>মেসেজ</span>
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
