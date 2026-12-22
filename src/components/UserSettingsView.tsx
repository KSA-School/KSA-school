import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, Save, User, X } from 'lucide-react';
import {
  CLASS_OPTIONS,
  getUserProfileDisplayName,
  type ClassOption,
  type UserProfile,
  type UserProfileSlotId,
} from '../types/directory';
import { toBengaliDigits } from '../utils/bengali';
import { compressAvatarImage } from '../utils/chatMedia';

interface UserSettingsViewProps {
  profiles: UserProfile[];
  activeUserId: UserProfileSlotId;
  onSelectUser: (id: UserProfileSlotId) => void;
  onSaveProfile: (params: {
    id: UserProfileSlotId;
    name: string;
    roll: string;
    className: ClassOption | '';
    memberId: string;
    mobile: string;
    fatherName: string;
    motherName: string;
    photoDataUrl: string;
  }) => Promise<void>;
}

const SLOT_BADGE_COLORS = [
  'bg-sky-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
] as const;

export default function UserSettingsView({
  profiles,
  activeUserId,
  onSelectUser,
  onSaveProfile,
}: UserSettingsViewProps) {
  const selectedProfile =
    profiles.find((p) => p.id === activeUserId) ?? profiles[0];

  const [name, setName] = useState(selectedProfile?.name ?? '');
  const [roll, setRoll] = useState(selectedProfile?.roll ?? '');
  const [className, setClassName] = useState<ClassOption | ''>(
    selectedProfile?.className ?? ''
  );
  const [memberId, setMemberId] = useState(selectedProfile?.memberId ?? '');
  const [mobile, setMobile] = useState(selectedProfile?.mobile ?? '');
  const [fatherName, setFatherName] = useState(
    selectedProfile?.fatherName ?? ''
  );
  const [motherName, setMotherName] = useState(
    selectedProfile?.motherName ?? ''
  );
  const [photoDataUrl, setPhotoDataUrl] = useState(
    selectedProfile?.photoDataUrl ?? ''
  );
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!selectedProfile) return;
    setName(selectedProfile.name);
    setRoll(selectedProfile.roll);
    setClassName(selectedProfile.className);
    setMemberId(selectedProfile.memberId);
    setMobile(selectedProfile.mobile);
    setFatherName(selectedProfile.fatherName);
    setMotherName(selectedProfile.motherName);
    setPhotoDataUrl(selectedProfile.photoDataUrl);
  }, [
    selectedProfile?.id,
    selectedProfile?.updatedAt,
    selectedProfile?.name,
    selectedProfile?.roll,
    selectedProfile?.className,
    selectedProfile?.memberId,
    selectedProfile?.mobile,
    selectedProfile?.fatherName,
    selectedProfile?.motherName,
    selectedProfile?.photoDataUrl,
  ]);

  const handlePhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const compressed = await compressAvatarImage(file, 192);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি নির্বাচন করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedProfile || isBusy) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      await onSaveProfile({
        id: selectedProfile.id,
        name,
        roll,
        className,
        memberId,
        mobile,
        fatherName,
        motherName,
        photoDataUrl,
      });
      setFeedback({
        type: 'success',
        message: 'ব্যবহারকারীর তথ্য সংরক্ষণ করা হয়েছে।',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'তথ্য সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setIsBusy(false);
    }
  };

  if (!selectedProfile) return null;

  return (
    <section
      aria-label="সেটিংস"
      className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
          সেটিংস
        </h1>
        <span className="text-xs sm:text-sm font-medium text-slate-500">
          সক্রিয়: {getUserProfileDisplayName(selectedProfile)}
        </span>
      </div>

      {/* 5 User Switcher inside Settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-xs">
        <p className="text-xs font-medium text-slate-500 mb-2.5 px-1">
          ব্যবহারকারী নির্বাচন করুন (১ – ৫)
        </p>
        <div className="grid grid-cols-5 gap-2">
          {profiles.map((profile, idx) => {
            const isSelected = profile.id === selectedProfile.id;
            const label = getUserProfileDisplayName(profile);
            const badgeColor =
              SLOT_BADGE_COLORS[idx % SLOT_BADGE_COLORS.length];

            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => {
                  onSelectUser(profile.id);
                  setFeedback(null);
                }}
                aria-pressed={isSelected}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {profile.photoDataUrl ? (
                  <img
                    src={profile.photoDataUrl}
                    alt={label}
                    className="w-8 h-8 rounded-full object-cover border border-white/40 shrink-0"
                  />
                ) : (
                  <span
                    className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-white text-slate-900' : badgeColor
                    }`}
                  >
                    {profile.name.trim()
                      ? profile.name.trim().charAt(0)
                      : toBengaliDigits(profile.slotNumber)}
                  </span>
                )}
                <span className="text-[11px] font-semibold truncate max-w-full">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* User Info Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]"
      >
        <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-100">
          <div className="relative">
            {photoDataUrl ? (
              <img
                src={photoDataUrl}
                alt="প্রোফাইল ছবি"
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-50"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-500 border border-slate-200 flex items-center justify-center">
                <User className="w-7 h-7" aria-hidden="true" />
              </div>
            )}

            {photoDataUrl && (
              <button
                type="button"
                onClick={() => setPhotoDataUrl('')}
                aria-label="ছবি সরান"
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-slate-900">
              ব্যবহারকারী {toBengaliDigits(selectedProfile.slotNumber)} এর তথ্য
            </span>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 w-fit cursor-pointer">
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{photoDataUrl ? 'ছবি পরিবর্তন' : 'ছবি যোগ করুন'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={isBusy}
                onChange={(e) => void handlePhotoUpload(e)}
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            নাম
            <input
              type="text"
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="ব্যবহারকারীর নাম লিখুন"
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            রোল
            <input
              type="text"
              maxLength={30}
              value={roll}
              onChange={(e) => {
                setRoll(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="রোল নম্বর লিখুন"
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            শ্রেণি
            <select
              value={className}
              onChange={(e) => {
                setClassName(e.target.value as ClassOption | '');
                if (feedback) setFeedback(null);
              }}
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="">নির্বাচন করুন</option>
              {CLASS_OPTIONS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            আইডি নম্বর
            <input
              type="text"
              maxLength={40}
              value={memberId}
              onChange={(e) => {
                setMemberId(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="আইডি নম্বর (ঐচ্ছিক)"
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            মোবাইল নম্বর
            <input
              type="tel"
              maxLength={30}
              value={mobile}
              onChange={(e) => {
                setMobile(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="০১XXXXXXXXX"
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
            পিতার নাম
            <input
              type="text"
              maxLength={100}
              value={fatherName}
              onChange={(e) => {
                setFatherName(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="পিতার নাম (ঐচ্ছিক)"
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800 sm:col-span-2">
            মাতার নাম
            <input
              type="text"
              maxLength={100}
              value={motherName}
              onChange={(e) => {
                setMotherName(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="মাতার নাম (ঐচ্ছিক)"
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </label>
        </div>

        {feedback && (
          <div
            role="status"
            className={`inline-flex items-center gap-2 text-xs sm:text-sm font-medium ${
              feedback.type === 'success' ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {feedback.type === 'success' && (
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="flex items-center justify-end pt-1">
          <button
            type="submit"
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>সংরক্ষণ করুন</span>
          </button>
        </div>
      </form>
    </section>
  );
}
