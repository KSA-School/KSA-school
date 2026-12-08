import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ACCESS_BUTTON_OPTIONS,
  CLASS_OPTIONS,
  MARKSHEET_SUBJECTS,
  STUDENT_CLASS_OPTIONS,
  type ChatMessage,
  type ChatMessageType,
  type ClassOption,
  type ContactEntry,
  type Conversation,
  type DirectoryEntry,
  type Marksheet,
  type MarksheetPermissions,
  type OtpSettings,
  type StudentClassOption,
  type StudentDirectoryIndexItem,
  type StudentProfile,
  type SubjectKey,
  type SubjectMarks,
  type UserAccess,
  type UserAccessButtons,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import {
  calculateMarksSummary,
  createEmptyAccessButtons,
  createEmptySubjectMarks,
  emailToAccessId,
  normalizeOtpInput,
} from '../utils/bengali';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function isValidClassName(value: unknown): value is ClassOption {
  return (
    typeof value === 'string' &&
    (CLASS_OPTIONS as readonly string[]).includes(value)
  );
}

function isValidStudentClassName(value: unknown): value is StudentClassOption {
  return (
    typeof value === 'string' &&
    (STUDENT_CLASS_OPTIONS as readonly string[]).includes(value)
  );
}

export async function checkUserIsAdmin(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email === ADMIN_EMAIL) return true;
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('permission')
    ) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeGalleryImages(
  onData: (images: GalleryImage[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'galleryImages';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(30)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: GalleryImage[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: typeof data.name === 'string' ? data.name : '',
          dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : '',
          createdAt: toMillis(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAt - a.createdAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeContacts(
  onData: (contacts: ContactEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'contacts';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ContactEntry[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (!isValidClassName(data.className)) continue;
        items.push({
          id: d.id,
          name: typeof data.name === 'string' ? data.name : '',
          roll: typeof data.roll === 'string' ? data.roll : '',
          memberId: typeof data.memberId === 'string' ? data.memberId : '',
          className: data.className,
          mobile: typeof data.mobile === 'string' ? data.mobile : '',
          gmail: typeof data.gmail === 'string' ? data.gmail : '',
          photoDataUrl:
            typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
          createdAt: toMillis(data.createdAt),
        });
      }
      items.sort((a, b) => b.createdAt - a.createdAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeDirectoryEntries(
  onData: (entries: DirectoryEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'directoryEntries';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DirectoryEntry[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (!isValidClassName(data.className)) continue;
        items.push({
          id: d.id,
          name: typeof data.name === 'string' ? data.name : '',
          roll: typeof data.roll === 'string' ? data.roll : '',
          memberId: typeof data.memberId === 'string' ? data.memberId : '',
          className: data.className,
          fatherName: typeof data.fatherName === 'string' ? data.fatherName : '',
          motherName: typeof data.motherName === 'string' ? data.motherName : '',
          mobile: typeof data.mobile === 'string' ? data.mobile : '',
          gmail: typeof data.gmail === 'string' ? data.gmail : '',
          photoDataUrl:
            typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
          approved: Boolean(data.approved),
          createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
          createdAt: toMillis(data.createdAt),
        });
      }
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addGalleryImagesToFirestore(
  images: Array<{ id: string; name: string; dataUrl: string }>,
  uid: string
): Promise<void> {
  const path = 'galleryImages';
  try {
    const batch = writeBatch(db);
    for (const img of images) {
      const safeName = (img.name.trim() || 'image.jpg').slice(0, 120);
      if (img.dataUrl.length < 20 || img.dataUrl.length > 750000) {
        throw new Error('ছবির আকার সীমার বাইরে।');
      }
      batch.set(doc(db, path, img.id), {
        name: safeName,
        dataUrl: img.dataUrl,
        uploadedBy: uid,
        isPublic: true,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeGalleryImageFromFirestore(id: string): Promise<void> {
  const path = `galleryImages/${id}`;
  try {
    await deleteDoc(doc(db, 'galleryImages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildDirectoryIndexPayload(entry: {
  name: string;
  roll: string;
  memberId: string;
  className: ClassOption;
  photoDataUrl: string;
  gmail: string;
  approved: boolean;
}) {
  const safePhoto =
    entry.photoDataUrl && entry.photoDataUrl.length <= 150000
      ? entry.photoDataUrl
      : '';
  return {
    name: entry.name.trim().slice(0, 100),
    roll: entry.roll.trim().slice(0, 30),
    memberId: entry.memberId.trim().slice(0, 40),
    className: entry.className,
    photoDataUrl: safePhoto,
    approved: Boolean(entry.approved),
    isClaimed: entry.gmail.trim().length > 0,
    isPublicIndex: true,
    updatedAt: serverTimestamp(),
  };
}

export async function addDirectoryEntryToFirestore(
  entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>,
  uid: string
): Promise<void> {
  const path = `directoryEntries/${entry.id}`;
  const cleanName = entry.name.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('নাম আবশ্যক।');
  }
  const safePhoto =
    entry.photoDataUrl && entry.photoDataUrl.length <= 150000
      ? entry.photoDataUrl
      : '';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'directoryEntries', entry.id), {
      name: cleanName,
      roll: entry.roll.trim().slice(0, 30),
      memberId: entry.memberId.trim().slice(0, 40),
      className: entry.className,
      fatherName: entry.fatherName.trim().slice(0, 100),
      motherName: entry.motherName.trim().slice(0, 100),
      mobile: entry.mobile.trim().slice(0, 30),
      gmail: entry.gmail.trim().slice(0, 120),
      photoDataUrl: safePhoto,
      approved: false,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'studentDirectoryIndex', entry.id),
      buildDirectoryIndexPayload({
        name: cleanName,
        roll: entry.roll,
        memberId: entry.memberId,
        className: entry.className,
        photoDataUrl: safePhoto,
        gmail: entry.gmail,
        approved: false,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDirectoryEntryInFirestore(
  entry: DirectoryEntry
): Promise<void> {
  const path = `directoryEntries/${entry.id}`;
  const cleanName = entry.name.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('নাম আবশ্যক।');
  }
  const safePhoto =
    entry.photoDataUrl && entry.photoDataUrl.length <= 150000
      ? entry.photoDataUrl
      : '';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'directoryEntries', entry.id), {
      name: cleanName,
      roll: entry.roll.trim().slice(0, 30),
      memberId: entry.memberId.trim().slice(0, 40),
      className: entry.className,
      fatherName: entry.fatherName.trim().slice(0, 100),
      motherName: entry.motherName.trim().slice(0, 100),
      mobile: entry.mobile.trim().slice(0, 30),
      gmail: entry.gmail.trim().slice(0, 120),
      photoDataUrl: safePhoto,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'studentDirectoryIndex', entry.id),
      buildDirectoryIndexPayload({
        name: cleanName,
        roll: entry.roll,
        memberId: entry.memberId,
        className: entry.className,
        photoDataUrl: safePhoto,
        gmail: entry.gmail,
        approved: entry.approved,
      })
    );
    if (entry.approved) {
      batch.update(doc(db, 'contacts', entry.id), {
        name: cleanName,
        roll: entry.roll.trim().slice(0, 30),
        memberId: entry.memberId.trim().slice(0, 40),
        className: entry.className,
        mobile: entry.mobile.trim().slice(0, 30),
        gmail: entry.gmail.trim().slice(0, 120),
        photoDataUrl: safePhoto,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function approveDirectoryEntriesInFirestore(
  entries: DirectoryEntry[]
): Promise<void> {
  const path = 'directoryEntries';
  if (entries.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const entry of entries) {
      const safePhoto =
        entry.photoDataUrl && entry.photoDataUrl.length <= 150000
          ? entry.photoDataUrl
          : '';
      batch.update(doc(db, 'directoryEntries', entry.id), {
        approved: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'contacts', entry.id), {
        name: entry.name.trim().slice(0, 100),
        roll: entry.roll.trim().slice(0, 30),
        memberId: entry.memberId.trim().slice(0, 40),
        className: entry.className,
        mobile: entry.mobile.trim().slice(0, 30),
        gmail: entry.gmail.trim().slice(0, 120),
        photoDataUrl: safePhoto,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'studentDirectoryIndex', entry.id),
        buildDirectoryIndexPayload({
          name: entry.name,
          roll: entry.roll,
          memberId: entry.memberId,
          className: entry.className,
          photoDataUrl: safePhoto,
          gmail: entry.gmail,
          approved: true,
        })
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelDirectoryEntriesInFirestore(
  ids: string[],
  accessIds: string[] = []
): Promise<void> {
  const path = 'directoryEntries';
  if (ids.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of ids) {
      batch.delete(doc(db, 'directoryEntries', id));
      batch.delete(doc(db, 'contacts', id));
      batch.delete(doc(db, 'marksheets', id));
      batch.delete(doc(db, 'studentDirectoryIndex', id));
    }
    for (const accessId of accessIds) {
      batch.delete(doc(db, 'userAccess', accessId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncMissingDirectoryIndexDocs(
  entries: DirectoryEntry[],
  existingIndexIds: Set<string>
): Promise<void> {
  const missing = entries.filter((entry) => !existingIndexIds.has(entry.id));
  if (missing.length === 0) return;
  const path = 'studentDirectoryIndex';
  try {
    const batch = writeBatch(db);
    for (const entry of missing.slice(0, 150)) {
      batch.set(
        doc(db, 'studentDirectoryIndex', entry.id),
        buildDirectoryIndexPayload(entry)
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeStudentDirectoryIndex(
  onData: (items: StudentDirectoryIndexItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'studentDirectoryIndex';
  const q = query(
    collection(db, path),
    where('isPublicIndex', '==', true),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: StudentDirectoryIndexItem[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (!isValidClassName(data.className)) continue;
        items.push({
          id: d.id,
          name: typeof data.name === 'string' ? data.name : '',
          roll: typeof data.roll === 'string' ? data.roll : '',
          memberId: typeof data.memberId === 'string' ? data.memberId : '',
          className: data.className,
          photoDataUrl:
            typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
          approved: Boolean(data.approved),
          isClaimed: Boolean(data.isClaimed),
          updatedAt: toMillis(data.updatedAt),
        });
      }
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

function sanitizeSubjectMarks(raw: unknown): SubjectMarks {
  const empty = createEmptySubjectMarks();
  if (!raw || typeof raw !== 'object') return empty;
  const record = raw as Record<string, unknown>;
  for (const subject of MARKSHEET_SUBJECTS) {
    const val = record[subject.key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val < 0) {
        empty[subject.key] = -1;
      } else {
        empty[subject.key] = Math.min(1000, Math.round(val * 100) / 100);
      }
    }
  }
  return empty;
}

export function subscribeMarksheets(
  onData: (marksheetsByStudentId: Record<string, Marksheet>) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'marksheets';
  const q = query(collection(db, path), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, Marksheet> = {};
      for (const d of snapshot.docs) {
        const data = d.data();
        if (!isValidStudentClassName(data.className)) continue;
        const marks = sanitizeSubjectMarks(data.marks);
        const computed = calculateMarksSummary(marks);
        map[d.id] = {
          studentId: d.id,
          className: data.className,
          marks,
          total: typeof data.total === 'number' ? data.total : computed.total,
          hasMarks:
            typeof data.hasMarks === 'boolean'
              ? data.hasMarks
              : computed.hasMarks,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      }
      onData(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveMarksheetToFirestore(params: {
  studentId: string;
  className: StudentClassOption;
  marks: SubjectMarks;
  uid: string;
}): Promise<void> {
  const { studentId, className, marks, uid } = params;
  const path = `marksheets/${studentId}`;
  const cleanMarks = sanitizeSubjectMarks(marks);
  const { total, hasMarks } = calculateMarksSummary(cleanMarks);

  try {
    const ref = doc(db, 'marksheets', studentId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        className,
        marks: cleanMarks,
        total,
        hasMarks,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        studentId,
        className,
        marks: cleanMarks,
        total,
        hasMarks,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function buildConversationId(contactId: string, participantUid: string): string {
  return `${contactId}__${participantUid}`;
}

export async function ensureConversationForContact(
  contact: ContactEntry,
  participant: { uid: string; displayName: string | null; email: string | null }
): Promise<string> {
  const convId = buildConversationId(contact.id, participant.uid);
  const path = `conversations/${convId}`;
  try {
    const convRef = doc(db, 'conversations', convId);
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      await setDoc(convRef, {
        contactId: contact.id,
        contactName: contact.name.trim().slice(0, 100) || 'ব্যবহারকারী',
        contactMemberId: contact.memberId.trim().slice(0, 40),
        participantUid: participant.uid,
        participantName: (participant.displayName || participant.email || 'ব্যবহারকারী')
          .trim()
          .slice(0, 100),
        participantEmail: (participant.email || '').trim().slice(0, 120),
        lastMessagePreview: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeContactConversations(
  contactId: string,
  uid: string,
  isAdmin: boolean,
  onData: (conversations: Conversation[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'conversations';
  const q = isAdmin
    ? query(
        collection(db, path),
        where('contactId', '==', contactId),
        limit(50)
      )
    : query(
        collection(db, path),
        where('participantUid', '==', uid),
        limit(50)
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Conversation[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (data.contactId !== contactId) continue;
        items.push({
          id: d.id,
          contactId: typeof data.contactId === 'string' ? data.contactId : '',
          contactName: typeof data.contactName === 'string' ? data.contactName : '',
          contactMemberId:
            typeof data.contactMemberId === 'string' ? data.contactMemberId : '',
          participantUid:
            typeof data.participantUid === 'string' ? data.participantUid : '',
          participantName:
            typeof data.participantName === 'string' ? data.participantName : '',
          participantEmail:
            typeof data.participantEmail === 'string' ? data.participantEmail : '',
          lastMessagePreview:
            typeof data.lastMessagePreview === 'string'
              ? data.lastMessagePreview
              : '',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        });
      }
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeConversationMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        const type: ChatMessageType =
          data.type === 'image' || data.type === 'voice' ? data.type : 'text';
        return {
          id: d.id,
          senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
          senderName:
            typeof data.senderName === 'string' ? data.senderName : 'ব্যবহারকারী',
          senderRole: data.senderRole === 'admin' ? 'admin' : 'user',
          type,
          text: typeof data.text === 'string' ? data.text : '',
          mediaDataUrl:
            typeof data.mediaDataUrl === 'string' ? data.mediaDataUrl : '',
          durationSec:
            typeof data.durationSec === 'number' ? data.durationSec : 0,
          createdAt: toMillis(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function sendChatMessageToFirestore(params: {
  conversationId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'admin' | 'user';
  type: ChatMessageType;
  text: string;
  mediaDataUrl?: string;
  durationSec?: number;
}): Promise<void> {
  const {
    conversationId,
    senderUid,
    senderName,
    senderRole,
    type,
    text,
    mediaDataUrl = '',
    durationSec = 0,
  } = params;
  const msgId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `conversations/${conversationId}/messages/${msgId}`;

  const cleanText = text.trim().slice(0, 2000);
  const cleanName = (senderName.trim() || 'ব্যবহারকারী').slice(0, 100);
  const cleanDuration = Math.min(180, Math.max(0, Math.round(durationSec)));

  if (type === 'text' && !cleanText) return;
  if ((type === 'image' || type === 'voice') && mediaDataUrl.length < 20) {
    throw new Error('মিডিয়া ফাইল পাওয়া যায়নি।');
  }

  const preview =
    type === 'image'
      ? 'ছবি পাঠানো হয়েছে'
      : type === 'voice'
        ? 'ভয়েস মেসেজ'
        : cleanText.slice(0, 120);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), {
      senderUid,
      senderName: cleanName,
      senderRole,
      type,
      text: cleanText,
      mediaDataUrl,
      durationSec: cleanDuration,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', conversationId), {
      lastMessagePreview: preview,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const VALID_SUBJECT_KEYS = new Set<string>(
  MARKSHEET_SUBJECTS.map((s) => s.key)
);

function sanitizeAccessButtons(raw: unknown): UserAccessButtons {
  const base = createEmptyAccessButtons();
  if (!raw || typeof raw !== 'object') return base;
  const rec = raw as Record<string, unknown>;
  for (const opt of ACCESS_BUTTON_OPTIONS) {
    base[opt.key] = Boolean(rec[opt.key]);
  }
  return base;
}

function sanitizeMarksheetPermissions(raw: unknown): MarksheetPermissions {
  const result: MarksheetPermissions = {};
  if (!raw || typeof raw !== 'object') return result;
  const rec = raw as Record<string, unknown>;
  for (const cls of STUDENT_CLASS_OPTIONS) {
    const list = rec[cls];
    if (Array.isArray(list)) {
      const cleanList = Array.from(
        new Set(
          list.filter(
            (item): item is SubjectKey =>
              typeof item === 'string' && VALID_SUBJECT_KEYS.has(item)
          )
        )
      );
      if (cleanList.length > 0) {
        result[cls] = cleanList;
      }
    }
  }
  return result;
}

function parseUserAccessDoc(
  id: string,
  data: Record<string, unknown>
): UserAccess | null {
  if (!isValidClassName(data.className)) return null;
  return {
    accessId: id,
    studentId: typeof data.studentId === 'string' ? data.studentId : '',
    email: typeof data.email === 'string' ? data.email : '',
    studentName: typeof data.studentName === 'string' ? data.studentName : '',
    memberId: typeof data.memberId === 'string' ? data.memberId : '',
    roll: typeof data.roll === 'string' ? data.roll : '',
    className: data.className,
    photoDataUrl:
      typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
    buttons: sanitizeAccessButtons(data.buttons),
    marksheetPermissions: sanitizeMarksheetPermissions(data.marksheetPermissions),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export function subscribeAllUserAccess(
  onData: (items: UserAccess[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'userAccess';
  const q = query(collection(db, path), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: UserAccess[] = [];
      for (const d of snapshot.docs) {
        const parsed = parseUserAccessDoc(d.id, d.data());
        if (parsed) list.push(parsed);
      }
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeOwnUserAccess(
  email: string,
  onData: (access: UserAccess | null) => void,
  onError: (err: Error) => void
): () => void {
  const normalizedEmail = email.trim().toLowerCase();
  const path = 'userAccess';
  const q = query(
    collection(db, path),
    where('email', '==', normalizedEmail),
    limit(5)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.docs.length === 0) {
        onData(null);
        return;
      }
      const d = snapshot.docs[0];
      onData(parseUserAccessDoc(d.id, d.data()));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveUserAccessToFirestore(params: {
  entry: DirectoryEntry;
  buttons: UserAccessButtons;
  marksheetPermissions: MarksheetPermissions;
  uid: string;
}): Promise<void> {
  const { entry, buttons, marksheetPermissions, uid } = params;
  const normalizedEmail = entry.gmail.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length < 3 || normalizedEmail.length > 120) {
    throw new Error('এক্সেস দিতে শিক্ষার্থীর সঠিক জিমেইল থাকতে হবে।');
  }

  const accessId = emailToAccessId(normalizedEmail);
  const path = `userAccess/${accessId}`;
  const cleanButtons = sanitizeAccessButtons(buttons);
  const cleanPerms = cleanButtons.marksheet
    ? sanitizeMarksheetPermissions(marksheetPermissions)
    : {};

  const hasAnyButton = Object.values(cleanButtons).some(Boolean);
  const safePhoto =
    entry.photoDataUrl && entry.photoDataUrl.length <= 150000
      ? entry.photoDataUrl
      : '';

  try {
    const ref = doc(db, 'userAccess', accessId);
    const snap = await getDoc(ref);

    if (!hasAnyButton) {
      if (snap.exists()) {
        await deleteDoc(ref);
      }
      return;
    }

    if (snap.exists()) {
      await updateDoc(ref, {
        studentId: entry.id,
        email: normalizedEmail,
        studentName: entry.name.trim().slice(0, 100),
        memberId: entry.memberId.trim().slice(0, 40),
        roll: entry.roll.trim().slice(0, 30),
        className: entry.className,
        photoDataUrl: safePhoto,
        buttons: cleanButtons,
        marksheetPermissions: cleanPerms,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        accessId,
        studentId: entry.id,
        email: normalizedEmail,
        studentName: entry.name.trim().slice(0, 100),
        memberId: entry.memberId.trim().slice(0, 40),
        roll: entry.roll.trim().slice(0, 30),
        className: entry.className,
        photoDataUrl: safePhoto,
        buttons: cleanButtons,
        marksheetPermissions: cleanPerms,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserAccessFromFirestore(
  accessId: string
): Promise<void> {
  const path = `userAccess/${accessId}`;
  try {
    await deleteDoc(doc(db, 'userAccess', accessId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeStudentProfile(
  uid: string,
  onData: (profile: StudentProfile | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `studentProfiles/${uid}`;
  return onSnapshot(
    doc(db, 'studentProfiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        uid: typeof data.uid === 'string' ? data.uid : uid,
        studentId: typeof data.studentId === 'string' ? data.studentId : '',
        email: typeof data.email === 'string' ? data.email : '',
        otpVerified: Boolean(data.otpVerified),
        submittedOtp:
          typeof data.submittedOtp === 'string' ? data.submittedOtp : '',
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function getOwnDirectoryEntry(
  entryId: string
): Promise<DirectoryEntry | null> {
  const path = `directoryEntries/${entryId}`;
  try {
    const snap = await getDoc(doc(db, 'directoryEntries', entryId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!isValidClassName(data.className)) return null;
    return {
      id: snap.id,
      name: typeof data.name === 'string' ? data.name : '',
      roll: typeof data.roll === 'string' ? data.roll : '',
      memberId: typeof data.memberId === 'string' ? data.memberId : '',
      className: data.className,
      fatherName: typeof data.fatherName === 'string' ? data.fatherName : '',
      motherName: typeof data.motherName === 'string' ? data.motherName : '',
      mobile: typeof data.mobile === 'string' ? data.mobile : '',
      gmail: typeof data.gmail === 'string' ? data.gmail : '',
      photoDataUrl:
        typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
      approved: Boolean(data.approved),
      createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
      createdAt: toMillis(data.createdAt),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('permission')
    ) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createStudentProfileFromPhone(
  uid: string,
  email: string,
  phone: string
): Promise<void> {
  const normalizedPhone = phone.replace(/[\s()-]/g, '');
  const directoryId = normalizedPhone.replace(/\D/g, '');
  const directoryRef = doc(db, 'directoryEntries', directoryId);
  const profileRef = doc(db, 'studentProfiles', uid);
  try {
    const directorySnap = await getDoc(directoryRef);
    if (!directorySnap.exists() || !directorySnap.data().approved) {
      throw new Error('এই নম্বরটি অ্যাডমিনের পূরণকৃত তালিকায় পাওয়া যায়নি।');
    }
    const profileSnap = await getDoc(profileRef);
    if (profileSnap.exists()) {
      await updateDoc(profileRef, {
        studentId: directoryId,
        otpVerified: true,
        submittedOtp: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(profileRef, {
      uid,
      studentId: directoryId,
      email: email.trim().toLowerCase(),
      otpVerified: true,
      submittedOtp: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('অ্যাডমিন')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `studentProfiles/${uid}`);
  }
}

export async function claimStudentDirectoryEntry(params: {
  entryId: string;
  uid: string;
  email: string;
}): Promise<DirectoryEntry> {
  const { entryId, uid, email } = params;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length < 3) {
    throw new Error('সঠিক জিমেইল পাওয়া যায়নি।');
  }

  const dirPath = `directoryEntries/${entryId}`;
  const dirRef = doc(db, 'directoryEntries', entryId);

  try {
    await updateDoc(dirRef, {
      gmail: normalizedEmail,
      approved: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('permission')
    ) {
      throw new Error(
        'এই আইডিটি ইতিমধ্যে অন্য একটি জিমেইল দিয়ে নিবন্ধিত হয়েছে।'
      );
    }
    handleFirestoreError(error, OperationType.UPDATE, dirPath);
  }

  const dirSnap = await getDoc(dirRef);
  if (!dirSnap.exists()) {
    throw new Error('আইডিটি পাওয়া যায়নি।');
  }
  const data = dirSnap.data();
  if (!isValidClassName(data.className)) {
    throw new Error('আইডির শ্রেণি তথ্য সঠিক নয়।');
  }

  const entry: DirectoryEntry = {
    id: dirSnap.id,
    name: typeof data.name === 'string' ? data.name : '',
    roll: typeof data.roll === 'string' ? data.roll : '',
    memberId: typeof data.memberId === 'string' ? data.memberId : '',
    className: data.className,
    fatherName: typeof data.fatherName === 'string' ? data.fatherName : '',
    motherName: typeof data.motherName === 'string' ? data.motherName : '',
    mobile: typeof data.mobile === 'string' ? data.mobile : '',
    gmail: typeof data.gmail === 'string' ? data.gmail : normalizedEmail,
    photoDataUrl:
      typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
    approved: Boolean(data.approved),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: toMillis(data.createdAt),
  };

  try {
    const contactRef = doc(db, 'contacts', entryId);
    const indexRef = doc(db, 'studentDirectoryIndex', entryId);
    const profileRef = doc(db, 'studentProfiles', uid);

    const [contactSnap, indexSnap, profileSnap] = await Promise.all([
      getDoc(contactRef),
      getDoc(indexRef),
      getDoc(profileRef),
    ]);

    const batch = writeBatch(db);
    if (contactSnap.exists()) {
      batch.update(contactRef, {
        gmail: normalizedEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      const safePhoto =
        entry.photoDataUrl && entry.photoDataUrl.length <= 150000
          ? entry.photoDataUrl
          : '';
      batch.set(contactRef, {
        name: entry.name.slice(0, 100),
        roll: entry.roll.slice(0, 30),
        memberId: entry.memberId.slice(0, 40),
        className: entry.className,
        mobile: entry.mobile.slice(0, 30),
        gmail: normalizedEmail,
        photoDataUrl: safePhoto,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (indexSnap.exists()) {
      batch.update(indexRef, {
        approved: true,
        isClaimed: true,
        updatedAt: serverTimestamp(),
      });
    }

    if (profileSnap.exists()) {
      batch.update(profileRef, {
        studentId: entryId,
        otpVerified: false,
        submittedOtp: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(profileRef, {
        uid,
        studentId: entryId,
        email: normalizedEmail,
        otpVerified: false,
        submittedOtp: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return entry;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `studentProfiles/${uid}`);
  }
}

export async function verifyStudentOtpInFirestore(
  uid: string,
  rawOtp: string
): Promise<void> {
  const normalizedOtp = normalizeOtpInput(rawOtp);
  if (!normalizedOtp) {
    throw new Error('অনুগ্রহ করে ওটিপি কোড লিখুন।');
  }
  const path = `studentProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'studentProfiles', uid), {
      otpVerified: true,
      submittedOtp: normalizedOtp,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('permission')
    ) {
      throw new Error(
        'ভুল ওটিপি কোড অথবা এডমিন এখনো ওটিপি সেট করেননি।'
      );
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeOtpSettings(
  onData: (settings: OtpSettings | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'otpSettings/current';
  return onSnapshot(
    doc(db, 'otpSettings', 'current'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        otpCode: typeof data.otpCode === 'string' ? data.otpCode : '',
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
        updatedAt: toMillis(data.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveOtpSettingsToFirestore(
  rawOtp: string,
  uid: string
): Promise<string> {
  const cleanOtp = normalizeOtpInput(rawOtp);
  if (!cleanOtp || cleanOtp.length > 20) {
    throw new Error('অনুগ্রহ করে ১ থেকে ২০ অক্ষরের ওটিপি কোড দিন।');
  }
  const path = 'otpSettings/current';
  try {
    await setDoc(doc(db, 'otpSettings', 'current'), {
      otpCode: cleanOtp,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    return cleanOtp;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

