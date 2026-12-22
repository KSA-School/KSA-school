export const CLASS_OPTIONS = [
  'শিক্ষক',
  'প্লে',
  'নার্সারী',
  'প্রথম',
  'দ্বিতীয়',
  'তৃতীয়',
  'চতুর্থ',
  'পঞ্চম',
] as const;

export type ClassOption = (typeof CLASS_OPTIONS)[number];

export type DirectoryStatus = 'pending' | 'applied' | 'approved';

export interface DirectoryEntry {
  id: string;
  name: string;
  roll: string;
  memberId: string;
  className: ClassOption;
  fatherName: string;
  motherName: string;
  mobile: string;
  mobileNormalized?: string;
  gmail: string;
  photoDataUrl: string;
  approved: boolean;
  status?: DirectoryStatus;
  createdBy: string;
  createdAt: number;
}

export interface ContactEntry {
  id: string;
  name: string;
  roll: string;
  memberId: string;
  className: ClassOption;
  mobile: string;
  gmail: string;
  photoDataUrl: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  contactId: string;
  contactName: string;
  contactMemberId: string;
  participantUid: string;
  participantName: string;
  participantEmail: string;
  lastMessagePreview: string;
  createdAt: number;
  updatedAt: number;
}

export type ChatMessageType = 'text' | 'image' | 'voice';

export const STUDENT_CLASS_OPTIONS = [
  'প্লে',
  'নার্সারী',
  'প্রথম',
  'দ্বিতীয়',
  'তৃতীয়',
  'চতুর্থ',
  'পঞ্চম',
] as const;

export type StudentClassOption = (typeof STUDENT_CLASS_OPTIONS)[number];

export const MARKSHEET_SUBJECTS = [
  { key: 'bangla', label: 'বাংলা' },
  { key: 'english', label: 'ইংরেজি' },
  { key: 'math', label: 'গণিত' },
  { key: 'social', label: 'সমাজ' },
  { key: 'science', label: 'বিজ্ঞান' },
  { key: 'religion', label: 'ধর্ম' },
  { key: 'grammarBn', label: 'ব্যাকরণ' },
  { key: 'grammarEn', label: 'গ্রামার' },
  { key: 'drawing', label: 'চিত্রাংকন' },
] as const;

export type SubjectKey = (typeof MARKSHEET_SUBJECTS)[number]['key'];

export type SubjectMarks = Record<SubjectKey, number>;

export interface Marksheet {
  studentId: string;
  className: StudentClassOption;
  marks: SubjectMarks;
  total: number;
  hasMarks: boolean;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
}

export const ACCESS_BUTTON_OPTIONS = [
  { key: 'addStudent', label: 'শিক্ষার্থী যোগ' },
  { key: 'contact', label: 'যোগাযোগ' },
  { key: 'uploadImage', label: 'ছবি আপলোড' },
  { key: 'marksheet', label: 'মার্কশীট' },
] as const;

export type AccessButtonKey = (typeof ACCESS_BUTTON_OPTIONS)[number]['key'];

export type UserAccessButtons = Record<AccessButtonKey, boolean>;

export type MarksheetPermissions = Partial<Record<StudentClassOption, SubjectKey[]>>;

export interface UserAccess {
  accessId: string;
  studentId: string;
  email: string;
  studentName: string;
  memberId: string;
  roll: string;
  className: ClassOption;
  photoDataUrl: string;
  buttons: UserAccessButtons;
  marksheetPermissions: MarksheetPermissions;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: 'admin' | 'user';
  type: ChatMessageType;
  text: string;
  mediaDataUrl: string;
  durationSec: number;
  createdAt: number;
}

export const USER_PROFILE_SLOTS = [
  { id: 'user-1', slotNumber: 1, defaultLabel: 'ব্যবহারকারী ১', shortLabel: '১' },
  { id: 'user-2', slotNumber: 2, defaultLabel: 'ব্যবহারকারী ২', shortLabel: '২' },
  { id: 'user-3', slotNumber: 3, defaultLabel: 'ব্যবহারকারী ৩', shortLabel: '৩' },
  { id: 'user-4', slotNumber: 4, defaultLabel: 'ব্যবহারকারী ৪', shortLabel: '৪' },
  { id: 'user-5', slotNumber: 5, defaultLabel: 'ব্যবহারকারী ৫', shortLabel: '৫' },
] as const;

export type UserProfileSlotId = (typeof USER_PROFILE_SLOTS)[number]['id'];

export interface UserProfile {
  id: UserProfileSlotId;
  slotNumber: 1 | 2 | 3 | 4 | 5;
  name: string;
  roll: string;
  className: ClassOption | '';
  memberId: string;
  mobile: string;
  fatherName: string;
  motherName: string;
  photoDataUrl: string;
  createdAt: number;
  updatedAt: number;
}

export function createDefaultUserProfiles(): UserProfile[] {
  return USER_PROFILE_SLOTS.map((slot) => ({
    id: slot.id,
    slotNumber: slot.slotNumber,
    name: '',
    roll: '',
    className: '',
    memberId: '',
    mobile: '',
    fatherName: '',
    motherName: '',
    photoDataUrl: '',
    createdAt: 0,
    updatedAt: 0,
  }));
}

export function getUserProfileDisplayName(profile: UserProfile): string {
  const clean = profile.name.trim();
  if (clean) return clean;
  const slot = USER_PROFILE_SLOTS.find((s) => s.id === profile.id);
  return slot ? slot.defaultLabel : 'ব্যবহারকারী';
}

