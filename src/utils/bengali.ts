import {
  MARKSHEET_SUBJECTS,
  type DirectoryEntry,
  type Marksheet,
  type SubjectMarks,
  type UserAccessButtons,
} from '../types/directory';

export function emailToAccessId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
}

export function createEmptyAccessButtons(): UserAccessButtons {
  return {
    addStudent: false,
    contact: false,
    uploadImage: false,
    marksheet: false,
  };
}

const EN_TO_BN: Record<string, string> = {
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

const BN_TO_EN: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => EN_TO_BN[digit] ?? digit);
}

export function toEnglishDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => BN_TO_EN[digit] ?? digit);
}

export function normalizeBengaliMarkInput(raw: string): string {
  const en = toEnglishDigits(raw);
  let cleaned = '';
  let hasDot = false;

  for (const ch of en) {
    if (ch >= '0' && ch <= '9') {
      cleaned += ch;
    } else if (ch === '.' && !hasDot) {
      hasDot = true;
      cleaned += cleaned.length === 0 ? '0.' : '.';
    }
  }

  if (!cleaned) return '';

  const num = Number(cleaned);
  if (!Number.isNaN(num) && num > 1000) {
    return toBengaliDigits('1000');
  }

  return toBengaliDigits(cleaned);
}

export function parseBengaliMarkValue(raw: string): number {
  const en = toEnglishDigits(raw).trim();
  if (!en) return -1;
  const parsed = Number(en);
  if (!Number.isFinite(parsed) || parsed < 0) return -1;
  return Math.min(1000, Math.round(parsed * 100) / 100);
}

export function formatMarkForInput(val: number): string {
  if (val < 0 || !Number.isFinite(val)) return '';
  return toBengaliDigits(val);
}

export function createEmptySubjectMarks(): SubjectMarks {
  return {
    bangla: -1,
    english: -1,
    math: -1,
    social: -1,
    science: -1,
    religion: -1,
    grammarBn: -1,
    grammarEn: -1,
    drawing: -1,
  };
}

export function calculateMarksSummary(marks: SubjectMarks): {
  total: number;
  hasMarks: boolean;
} {
  let total = 0;
  let hasMarks = false;
  for (const subject of MARKSHEET_SUBJECTS) {
    const val = marks[subject.key];
    if (typeof val === 'number' && val >= 0) {
      hasMarks = true;
      total += val;
    }
  }
  return {
    total: Math.round(total * 100) / 100,
    hasMarks,
  };
}

export function compareDirectoryEntriesById(
  a: { memberId: string; roll: string; createdAt?: number },
  b: { memberId: string; roll: string; createdAt?: number }
): number {
  const aId = toEnglishDigits(a.memberId.trim());
  const bId = toEnglishDigits(b.memberId.trim());

  if (aId && !bId) return -1;
  if (!aId && bId) return 1;

  if (aId && bId) {
    const idCmp = aId.localeCompare(bId, 'en', {
      numeric: true,
      sensitivity: 'base',
    });
    if (idCmp !== 0) return idCmp;
  }

  const aRoll = toEnglishDigits(a.roll.trim());
  const bRoll = toEnglishDigits(b.roll.trim());
  if (aRoll && !bRoll) return -1;
  if (!aRoll && bRoll) return 1;
  if (aRoll && bRoll) {
    const rollCmp = aRoll.localeCompare(bRoll, 'en', {
      numeric: true,
      sensitivity: 'base',
    });
    if (rollCmp !== 0) return rollCmp;
  }

  return (a.createdAt ?? 0) - (b.createdAt ?? 0);
}

export function normalizeOtpInput(raw: string): string {
  return toEnglishDigits(raw).replace(/\D/g, '').slice(0, 6);
}

export function normalizePhoneToE164(raw: string): string {
  const en = toEnglishDigits(raw).trim();
  if (!en) return '';
  const stripped = en.replace(/[^+\d]/g, '');
  const digits = stripped.replace(/\D/g, '');
  if (!digits) return '';

  if (stripped.startsWith('+')) {
    if (digits.startsWith('8801') && digits.length === 13) {
      return `+${digits}`;
    }
    if (digits.length >= 8 && digits.length <= 15) {
      return `+${digits}`;
    }
    return '';
  }

  if (digits.startsWith('8801') && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `+88${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `+880${digits}`;
  }
  if (digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function toLocalBangladeshiPhone(e164: string): string {
  const normalized = normalizePhoneToE164(e164);
  if (normalized.startsWith('+880') && normalized.length === 14) {
    return normalized.slice(3);
  }
  return normalized || e164.trim();
}

export function computeClassRanks(
  classStudents: DirectoryEntry[],
  marksheetsByStudentId: Record<string, Marksheet>,
  liveOverride?: { studentId: string; total: number; hasMarks: boolean }
): Record<string, number | null> {
  const scores = classStudents.map((student) => {
    if (liveOverride && student.id === liveOverride.studentId) {
      return {
        id: student.id,
        total: liveOverride.total,
        hasMarks: liveOverride.hasMarks,
      };
    }
    const sheet = marksheetsByStudentId[student.id];
    if (!sheet || !sheet.hasMarks) {
      return { id: student.id, total: 0, hasMarks: false };
    }
    return {
      id: student.id,
      total: sheet.total,
      hasMarks: true,
    };
  });

  const gradedTotals = scores.filter((s) => s.hasMarks).map((s) => s.total);
  const ranks: Record<string, number | null> = {};

  for (const item of scores) {
    if (!item.hasMarks) {
      ranks[item.id] = null;
      continue;
    }
    let higherCount = 0;
    for (const otherTotal of gradedTotals) {
      if (otherTotal > item.total) {
        higherCount += 1;
      }
    }
    ranks[item.id] = higherCount + 1;
  }

  return ranks;
}

