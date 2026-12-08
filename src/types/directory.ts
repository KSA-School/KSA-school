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

export interface DirectoryEntry {
  id: string;
  name: string;
  roll: string;
  memberId: string;
  className: ClassOption;
  fatherName: string;
  motherName: string;
  mobile: string;
  gmail: string;
  photoDataUrl: string;
  approved: boolean;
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

export interface StudentDirectoryIndexItem {
  id: string;
  name: string;
  roll: string;
  memberId: string;
  className: ClassOption;
  photoDataUrl: string;
  approved: boolean;
  isClaimed: boolean;
  updatedAt: number;
}

export interface OtpSettings {
  otpCode: string;
  updatedBy: string;
  updatedAt: number;
}

export interface StudentProfile {
  uid: string;
  studentId: string;
  email: string;
  otpVerified: boolean;
  submittedOtp: string;
  createdAt: number;
  updatedAt: number;
}
