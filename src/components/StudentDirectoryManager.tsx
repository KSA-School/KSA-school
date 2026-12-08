import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  ClipboardList,
  KeyRound,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CLASS_OPTIONS,
  type ClassOption,
  type DirectoryEntry,
  type MarksheetPermissions,
  type UserAccess,
  type UserAccessButtons,
} from '../types/directory';
import { compareDirectoryEntriesById } from '../utils/bengali';
import { compressAvatarImage } from '../utils/chatMedia';
import AccessManagerView from './AccessManagerView';

type ClassFilter = 'সব' | ClassOption;
type StatusSection = 'pending' | 'approved';

interface StudentDirectoryManagerProps {
  entries: DirectoryEntry[];
  onAddEntry: (
    entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>
  ) => Promise<void>;
  onUpdateEntry: (entry: DirectoryEntry) => Promise<void>;
  onApproveEntries: (entries: DirectoryEntry[]) => Promise<void>;
  onCancelEntries: (ids: string[]) => Promise<void>;
  canManageAccess?: boolean;
  userAccessList?: UserAccess[];
  onSaveAccess?: (params: {
    entry: DirectoryEntry;
    buttons: UserAccessButtons;
    marksheetPermissions: MarksheetPermissions;
  }) => Promise<void>;
  onDeleteAccess?: (accessId: string) => Promise<void>;
}

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'ক';
}

export default function StudentDirectoryManager({
  entries,
  onAddEntry,
  onUpdateEntry,
  onApproveEntries,
  onCancelEntries,
  canManageAccess = false,
  userAccessList = [],
  onSaveAccess,
  onDeleteAccess,
}: StudentDirectoryManagerProps) {
  const [statusSection, setStatusSection] = useState<StatusSection>('pending');
  const [selectedClass, setSelectedClass] = useState<ClassFilter>('সব');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DirectoryEntry | null>(null);

  const [name, setName] = useState('');
  const [roll, setRoll] = useState('');
  const [memberId, setMemberId] = useState('');
  const [className, setClassName] = useState<ClassOption>('প্লে');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [mobile, setMobile] = useState('');
  const [gmail, setGmail] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [accessView, setAccessView] = useState<{
    mode: 'list' | 'edit';
    entry: DirectoryEntry | null;
  } | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const sectionEntries = entries.filter((item) =>
    statusSection === 'approved' ? item.approved : !item.approved
  );

  const filteredEntries = (
    selectedClass === 'সব'
      ? [...sectionEntries]
      : sectionEntries.filter((item) => item.className === selectedClass)
  ).sort(compareDirectoryEntriesById);

  const visibleIds = filteredEntries.map((item) => item.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const resetForm = () => {
    setName('');
    setRoll('');
    setMemberId('');
    setClassName('প্লে');
    setFatherName('');
    setMotherName('');
    setMobile('');
    setGmail('');
    setPhotoDataUrl('');
    setEditingEntry(null);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const handleOpenAddForm = () => {
    resetForm();
    setNotice(null);
    setShowForm(true);
  };

  const handleOpenEditForm = () => {
    const selectedVisible = filteredEntries.filter((item) =>
      selectedIds.includes(item.id)
    );
    if (selectedVisible.length === 0) {
      setNotice('এডিট করতে তালিকা থেকে একটি আইডি নির্বাচন করুন।');
      return;
    }
    if (selectedVisible.length > 1) {
      setNotice('একসাথে শুধুমাত্র একটি আইডি এডিট করা যাবে।');
      return;
    }

    const target = selectedVisible[0];
    setEditingEntry(target);
    setName(target.name);
    setRoll(target.roll);
    setMemberId(target.memberId);
    setClassName(target.className);
    setFatherName(target.fatherName);
    setMotherName(target.motherName);
    setMobile(target.mobile);
    setGmail(target.gmail);
    setPhotoDataUrl(target.photoDataUrl || '');
    setNotice(null);
    setShowForm(true);
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice('শুধুমাত্র ইমেজ ফাইল নির্বাচন করুন।');
      return;
    }

    const compactMobile = mobile.replace(/[\s()-]/g, '');
    const normalizedMobile =
      compactMobile.startsWith('01') && compactMobile.length === 11
        ? `+880${compactMobile.slice(1)}`
        : compactMobile;
    const phoneId = normalizedMobile.replace(/\D/g, '');
    if (false) {
      setNotice('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }

    setIsBusy(true);
    setNotice(null);
    try {
      const compressed = await compressAvatarImage(file, 256);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : 'প্রোফাইল ছবি প্রক্রিয়াকরণ হয়নি।'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    const compactMobile = mobile.replace(/[\s()-]/g, '');
    const normalizedMobile = compactMobile.startsWith('01') && compactMobile.length === 11
      ? `+880${compactMobile.slice(1)}`
      : compactMobile;
    const phoneId = normalizedMobile.replace(/\D/g, '');
    event.preventDefault();
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedMobile)) {
      setNotice('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    if (!name.trim()) {
      setNotice('অনুগ্রহ করে নাম লিখুন।');
      return;
    }

    setIsBusy(true);
    setNotice(null);
    try {
      if (editingEntry) {
        await onUpdateEntry({
          ...editingEntry,
          name: name.trim().slice(0, 100),
          roll: roll.trim().slice(0, 30),
          memberId: phoneId,
          className,
          fatherName: fatherName.trim().slice(0, 100),
          motherName: motherName.trim().slice(0, 100),
          mobile: normalizedMobile,
          gmail: gmail.trim().slice(0, 120),
          photoDataUrl,
        });
        setSelectedIds((prev) => prev.filter((id) => id !== editingEntry.id));
        resetForm();
        setShowForm(false);
        setNotice('তথ্য আপডেট হয়েছে।');
      } else {
        await onAddEntry({
          id: phoneId,
          name: name.trim().slice(0, 100),
          roll: roll.trim().slice(0, 30),
          memberId: phoneId,
          className,
          fatherName: fatherName.trim().slice(0, 100),
          motherName: motherName.trim().slice(0, 100),
          mobile: normalizedMobile,
          gmail: gmail.trim().slice(0, 120),
          photoDataUrl,
        });
        resetForm();
        setShowForm(false);
        setStatusSection('pending');
        setNotice('তথ্য পূরণকৃত তালিকায় যুক্ত হয়েছে।');
      }
    } catch {
      setNotice('তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setIsBusy(false);
    }
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApproveButtonClick = async () => {
    const selectedVisible = filteredEntries.filter((item) =>
      selectedIds.includes(item.id)
    );

    // No ID selected -> switch to Approved section
    if (selectedVisible.length === 0) {
      setSelectedIds([]);
      setStatusSection('approved');
      setNotice(null);
      return;
    }

    const pendingTargets = selectedVisible.filter((item) => !item.approved);
    if (pendingTargets.length === 0) {
      setSelectedIds([]);
      setStatusSection('approved');
      return;
    }

    setIsBusy(true);
    setNotice(null);
    try {
      await onApproveEntries(pendingTargets);
      setSelectedIds((prev) =>
        prev.filter((id) => !pendingTargets.some((t) => t.id === id))
      );
      setNotice('নির্বাচিত আইডি অনুমোদিত হয়েছে।');
    } catch {
      setNotice('অনুমোদন করা যায়নি।');
    } finally {
      setIsBusy(false);
    }
  };

  const handleBulkCancel = async () => {
    const targets = selectedIds.filter((id) => visibleIds.includes(id));
    if (targets.length === 0) {
      setNotice('বাতিলের জন্য তালিকা থেকে নির্বাচন করুন।');
      return;
    }
    setIsBusy(true);
    setNotice(null);
    try {
      await onCancelEntries(targets);
      setSelectedIds((prev) => prev.filter((id) => !targets.includes(id)));
      setNotice('নির্বাচিত তথ্য অ্যাপ থেকে মুছে ফেলা হয়েছে।');
    } catch {
      setNotice('মুছে ফেলা যায়নি।');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSwitchToFilled = () => {
    setSelectedIds([]);
    setStatusSection('pending');
    setNotice(null);
  };

  const handleOpenAccess = () => {
    if (!canManageAccess || !onSaveAccess || !onDeleteAccess) return;
    const selectedVisible = filteredEntries.filter((item) =>
      selectedIds.includes(item.id)
    );
    if (selectedVisible.length === 0) {
      setNotice(null);
      setAccessView({ mode: 'list', entry: null });
      return;
    }
    if (selectedVisible.length > 1) {
      setNotice('একসাথে শুধুমাত্র একটি আইডির এক্সেস নির্ধারণ করা যাবে।');
      return;
    }
    const target = selectedVisible[0];
    if (!target.gmail.trim()) {
      setNotice('এক্সেস দিতে আগে এডিট করে এই আইডিতে জিমেইল যোগ করুন।');
      return;
    }
    setNotice(null);
    setAccessView({ mode: 'edit', entry: target });
  };

  if (accessView && canManageAccess && onSaveAccess && onDeleteAccess) {
    return (
      <AccessManagerView
        mode={accessView.mode}
        initialEntry={accessView.entry}
        entries={entries}
        userAccessList={userAccessList}
        onSaveAccess={onSaveAccess}
        onDeleteAccess={onDeleteAccess}
        onClose={() => setAccessView(null)}
      />
    );
  }

  return (
    <section
      aria-label="শিক্ষার্থী ব্যবস্থাপনা"
      className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
          {statusSection === 'pending' ? 'পূরণকৃত তালিকা' : 'অনুমোদিত তালিকা'}
        </h1>
        {notice && (
          <p role="status" className="text-xs sm:text-sm font-medium text-slate-700">
            {notice}
          </p>
        )}
      </div>

      {/* Top Action Row: অনুমোদন, বাতিল, পূরণকৃত, যোগ করুন, এডিট */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleApproveButtonClick()}
          className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
            statusSection === 'approved' && selectedIds.length === 0
              ? 'bg-emerald-700 text-white ring-2 ring-emerald-700 ring-offset-2'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
          } disabled:opacity-60`}
        >
          <Check className="w-4 h-4" aria-hidden="true" />
          অনুমোদন
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleBulkCancel()}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          বাতিল
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleSwitchToFilled}
          className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
            statusSection === 'pending'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <ClipboardList className="w-4 h-4" aria-hidden="true" />
          পূরণকৃত
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleOpenAddForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          যোগ করুন
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleOpenEditForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 hover:text-slate-900 disabled:opacity-60 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
          এডিট
        </button>

        {canManageAccess && (
          <button
            type="button"
            disabled={isBusy}
            onClick={handleOpenAccess}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 hover:text-slate-900 disabled:opacity-60 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            এক্সেস
          </button>
        )}
      </div>

      {/* Add / Edit Form (shown when clicking যোগ করুন or এডিট) */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              {editingEntry ? 'তথ্য পরিবর্তন করুন' : 'নতুন তথ্য যোগ করুন'}
            </h2>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              aria-label="বন্ধ করুন"
              className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Profile Photo Picker */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt="প্রোফাইল ছবি"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-6 h-6 text-slate-400" aria-hidden="true" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoChange(e)}
                className="hidden"
                aria-label="প্রোফাইল ছবি নির্বাচন করুন"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => photoInputRef.current?.click()}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                প্রোফাইল ছবি যোগ করুন
              </button>
              {photoDataUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl('')}
                  className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  ছবি সরান
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              নাম
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="নাম"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              রোল
              <input
                type="text"
                maxLength={30}
                value={roll}
                onChange={(e) => setRoll(e.target.value)}
                placeholder="রোল"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              আইডি
              <input
                type="text"
                maxLength={40}
                value={memberId}
                readOnly
                placeholder="আইডি"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              শ্রেণি
              <select
                value={className}
                onChange={(e) => setClassName(e.target.value as ClassOption)}
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {CLASS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              পিতার নাম
              <input
                type="text"
                maxLength={100}
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                placeholder="পিতার নাম"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              মাতার নাম
              <input
                type="text"
                maxLength={100}
                value={motherName}
                onChange={(e) => setMotherName(e.target.value)}
                placeholder="মাতার নাম"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              মোবাইল
              <input
                type="tel"
                maxLength={30}
                value={mobile}
                readOnly={Boolean(editingEntry)}
                onChange={(e) => {
                  setMobile(e.target.value);
                }}
                placeholder="মোবাইল"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              জিমেইল
              <input
                type="email"
                maxLength={120}
                value={gmail}
                onChange={(e) => setGmail(e.target.value)}
                placeholder="example@gmail.com"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              যোগ করুন
            </button>
          </div>
        </form>
      )}

      {/* Class Filter Row */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white border border-slate-200 rounded-xl"
        role="tablist"
        aria-label="শ্রেণি ফিল্টার"
      >
        {(['সব', ...CLASS_OPTIONS] as ClassFilter[]).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={selectedClass === item}
            onClick={() => setSelectedClass(item)}
            className={`px-3.5 py-2 min-h-[38px] text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
              selectedClass === item
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* Long Horizontal Table (without per-row অনুমোদন / বাতিল) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-3 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="সব নির্বাচন"
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3 whitespace-nowrap">ছবি</th>
                <th className="py-3 px-3 whitespace-nowrap">নাম</th>
                <th className="py-3 px-3 whitespace-nowrap">রোল</th>
                <th className="py-3 px-3 whitespace-nowrap">আইডি</th>
                <th className="py-3 px-3 whitespace-nowrap">শ্রেণি</th>
                <th className="py-3 px-3 whitespace-nowrap">পিতার নাম</th>
                <th className="py-3 px-3 whitespace-nowrap">মাতার নাম</th>
                <th className="py-3 px-3 whitespace-nowrap">মোবাইল</th>
                <th className="py-3 px-3 whitespace-nowrap">জিমেইল</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-800">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="py-8 px-4 text-center text-sm text-slate-500"
                  >
                    কোনো তথ্য নেই
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(entry.id)}
                        onChange={() => toggleRowSelection(entry.id)}
                        aria-label={`${entry.name} নির্বাচন`}
                        className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      {entry.photoDataUrl ? (
                        <img
                          src={entry.photoDataUrl}
                          alt={entry.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border border-slate-200"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center"
                        >
                          {getInitial(entry.name)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {entry.name}
                    </td>
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                      {entry.roll || '—'}
                    </td>
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                      {entry.memberId || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {entry.className}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {entry.fatherName || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {entry.motherName || '—'}
                    </td>
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                      {entry.mobile || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {entry.gmail || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
