import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isNetworkOrOfflineError,
  OperationType,
  toFirestoreError,
} from '../firebase';

export interface SnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

function handleQuerySnapshotError(params: {
  error: unknown;
  path: string;
  q: Query<DocumentData>;
  hasData: () => boolean;
  onCacheSnapshot: (snapshot: QuerySnapshot<DocumentData>) => void;
  onMeta?: (meta: SnapshotMeta) => void;
  onError: (err: Error) => void;
}) {
  const { error, path, q, hasData, onCacheSnapshot, onMeta, onError } = params;
  const wrapped = toFirestoreError(error, OperationType.LIST, path);

  if (!isNetworkOrOfflineError(error)) {
    onError(wrapped);
    return;
  }

  if (hasData()) {
    onMeta?.({ fromCache: true, hasPendingWrites: false });
    return;
  }

  void getDocsFromCache(q)
    .then((cached) => {
      if (!cached.empty) {
        onCacheSnapshot(cached);
        onMeta?.({ fromCache: true, hasPendingWrites: false });
        return;
      }
      onError(wrapped);
    })
    .catch(() => {
      onError(wrapped);
    });
}

function handleDocSnapshotError(params: {
  error: unknown;
  path: string;
  ref: DocumentReference<DocumentData>;
  hasData: () => boolean;
  onCacheSnapshot: (snapshot: DocumentSnapshot<DocumentData>) => void;
  onMeta?: (meta: SnapshotMeta) => void;
  onError: (err: Error) => void;
}) {
  const { error, path, ref, hasData, onCacheSnapshot, onMeta, onError } = params;
  const wrapped = toFirestoreError(error, OperationType.GET, path);

  if (!isNetworkOrOfflineError(error)) {
    onError(wrapped);
    return;
  }

  if (hasData()) {
    onMeta?.({ fromCache: true, hasPendingWrites: false });
    return;
  }

  void getDocFromCache(ref)
    .then((cached) => {
      if (cached.exists()) {
        onCacheSnapshot(cached);
        onMeta?.({ fromCache: true, hasPendingWrites: false });
        return;
      }
      onError(wrapped);
    })
    .catch(() => {
      onError(wrapped);
    });
}
import {
  CLASS_OPTIONS,
  MARKSHEET_SUBJECTS,
  STUDENT_CLASS_OPTIONS,
  type ChatMessage,
  type ChatMessageType,
  type ClassOption,
  type ContactEntry,
  type Conversation,
  type DirectoryEntry,
  type DirectoryStatus,
  type Marksheet,
  type StudentClassOption,
  type SubjectMarks,
  type UserProfile,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import {
  DEFAULT_AI_HOME_CONFIG,
  sanitizeAiHomeConfig,
  type AiHomeConfig,
} from '../types/ai';
import {
  DEFAULT_HOME_NOTICE_CONFIG,
  sanitizeHomeNoticeConfig,
  type HomeNoticeConfig,
} from '../types/homeNotice';
import {
  DEFAULT_WHATSAPP_CODE_CONFIG,
  sanitizeWhatsAppCodeConfig,
  type WhatsAppCodeConfig,
} from '../types/whatsappCode';
import {
  uploadAudioWithFallback,
  uploadImageWithFallback,
} from '../utils/mediaUpload';
import type { PhotoComment, PhotoPost, VideoComment, VideoPost } from '../types/posts';
import { parseYouTubeUrl } from '../utils/youtube';
import {
  extractAnswerTilesFromAnswer,
  sanitizeAnswerTilesList,
  type QuizLeaderboardEntry,
  type QuizOptionIndex,
  type QuizOptionItem,
  type QuizQuestionInput,
  type QuizQuestionItem,
} from '../types/quiz';
import {
  calculateMarksSummary,
  createEmptySubjectMarks,
  normalizePhoneToE164,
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

function mapGalleryImageDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>
): GalleryImage[] {
  const items: GalleryImage[] = docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      name: typeof data.name === 'string' ? data.name : '',
      dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : '',
      createdAt: toMillis(data.createdAt),
    };
  });
  items.sort((a, b) => b.createdAt - a.createdAt);
  return items;
}

export async function fetchGalleryImages(
  onMeta?: (meta: SnapshotMeta) => void
): Promise<GalleryImage[]> {
  const path = 'galleryImages';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(15)
  );
  try {
    const snapshot = await getDocs(q);
    onMeta?.({
      fromCache: Boolean(snapshot.metadata.fromCache),
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    return mapGalleryImageDocs(snapshot.docs);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      try {
        const cached = await getDocsFromCache(q);
        if (!cached.empty) {
          onMeta?.({ fromCache: true, hasPendingWrites: false });
          return mapGalleryImageDocs(cached.docs);
        }
      } catch {
        // Fall through to structured error
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeGalleryImages(
  onData: (images: GalleryImage[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'galleryImages';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(15)
  );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    onData(mapGalleryImageDocs(snapshot.docs));
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

function mapContactDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>
): ContactEntry[] {
  const items: ContactEntry[] = [];
  for (const d of docs) {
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
  return items;
}

export async function fetchContacts(
  onMeta?: (meta: SnapshotMeta) => void
): Promise<ContactEntry[]> {
  const path = 'contacts';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(200)
  );
  try {
    const snapshot = await getDocs(q);
    onMeta?.({
      fromCache: Boolean(snapshot.metadata.fromCache),
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    return mapContactDocs(snapshot.docs);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      try {
        const cached = await getDocsFromCache(q);
        if (!cached.empty) {
          onMeta?.({ fromCache: true, hasPendingWrites: false });
          return mapContactDocs(cached.docs);
        }
      } catch {
        // Fall through to structured error
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeContacts(
  onData: (contacts: ContactEntry[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'contacts';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(200)
  );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    onData(mapContactDocs(snapshot.docs));
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

function parseDirectoryEntryDoc(
  id: string,
  data: Record<string, unknown>
): DirectoryEntry | null {
  if (!isValidClassName(data.className)) return null;
  const approved = Boolean(data.approved);
  const rawStatus = data.status;
  const status: DirectoryStatus =
    rawStatus === 'pending' || rawStatus === 'applied' || rawStatus === 'approved'
      ? rawStatus
      : approved
        ? 'approved'
        : 'pending';
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    roll: typeof data.roll === 'string' ? data.roll : '',
    memberId: typeof data.memberId === 'string' ? data.memberId : '',
    className: data.className,
    fatherName: typeof data.fatherName === 'string' ? data.fatherName : '',
    motherName: typeof data.motherName === 'string' ? data.motherName : '',
    mobile: typeof data.mobile === 'string' ? data.mobile : '',
    mobileNormalized:
      typeof data.mobileNormalized === 'string' ? data.mobileNormalized : '',
    gmail: typeof data.gmail === 'string' ? data.gmail : '',
    photoDataUrl:
      typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
    approved,
    status,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: toMillis(data.createdAt),
  };
}

export function subscribeDirectoryEntries(
  onData: (entries: DirectoryEntry[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'directoryEntries';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const items: DirectoryEntry[] = [];
    for (const d of snapshot.docs) {
      const parsed = parseDirectoryEntryDoc(d.id, d.data());
      if (parsed) items.push(parsed);
    }
    onData(items);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function addGalleryImagesToFirestore(
  images: Array<{ id: string; name: string; dataUrl: string }>,
  actorId = 'admin'
): Promise<void> {
  const path = 'galleryImages';
  const preparedImages = await Promise.all(
    images.map(async (img) => {
      const safeName = (img.name.trim() || 'image.jpg').slice(0, 120);
      if (img.dataUrl.length < 20 || img.dataUrl.length > 750000) {
        throw new Error('ছবির আকার সীমার বাইরে।');
      }
      const uploadedUrl = await uploadImageWithFallback(
        img.dataUrl,
        'ksa-gallery'
      );
      if (uploadedUrl.length < 20 || uploadedUrl.length > 750000) {
        throw new Error('ছবির আকার সীমার বাইরে।');
      }
      return { id: img.id, name: safeName, dataUrl: uploadedUrl };
    })
  );

  try {
    const batch = writeBatch(db);
    for (const img of preparedImages) {
      batch.set(doc(db, path, img.id), {
        name: img.name,
        dataUrl: img.dataUrl,
        uploadedBy: actorId,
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

export async function addDirectoryEntryToFirestore(
  entry: Omit<DirectoryEntry, 'createdAt' | 'createdBy' | 'approved'>,
  actorId = 'admin'
): Promise<void> {
  const path = `directoryEntries/${entry.id}`;
  const cleanName = entry.name.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('নাম আবশ্যক।');
  }
  const rawPhoto =
    entry.photoDataUrl && entry.photoDataUrl.length <= 150000
      ? entry.photoDataUrl
      : '';
  const safePhoto = rawPhoto
    ? (await uploadImageWithFallback(rawPhoto, 'ksa-avatars')).slice(0, 150000)
    : '';
  const cleanMobile = entry.mobile.trim().slice(0, 30);
  const mobileNormalized = normalizePhoneToE164(cleanMobile).slice(0, 30);
  try {
    await setDoc(doc(db, 'directoryEntries', entry.id), {
      name: cleanName,
      roll: entry.roll.trim().slice(0, 30),
      memberId: entry.memberId.trim().slice(0, 40),
      className: entry.className,
      fatherName: entry.fatherName.trim().slice(0, 100),
      motherName: entry.motherName.trim().slice(0, 100),
      mobile: cleanMobile,
      mobileNormalized,
      gmail: entry.gmail.trim().slice(0, 120),
      photoDataUrl: safePhoto,
      approved: false,
      status: 'pending',
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const inFlightWhatsAppApplications = new Map<string, Promise<void>>();

export function submitWhatsAppApplicationToFirestore(
  rawPhone: string,
  submitted?: {
    name?: string;
    roll?: string;
    className?: ClassOption | '';
  }
): Promise<void> {
  const normalizedMobile = normalizePhoneToE164(rawPhone).slice(0, 30);
  const phoneId = normalizedMobile.replace(/\D/g, '');
  if (!phoneId || !/^\+[1-9]\d{7,14}$/.test(normalizedMobile)) {
    return Promise.resolve();
  }

  const existingPromise = inFlightWhatsAppApplications.get(phoneId);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    const path = `directoryEntries/${phoneId}`;
    const ref = doc(db, 'directoryEntries', phoneId);
    const applyUpdateIfNeeded = async (
      data: Record<string, unknown>
    ): Promise<void> => {
      if (data.approved === true || data.status === 'approved') {
        return;
      }
      const existingMobileNormalized =
        typeof data.mobileNormalized === 'string'
          ? data.mobileNormalized.trim()
          : '';
      if (data.status !== 'applied' || !existingMobileNormalized) {
        const patch: Record<string, unknown> = {
          status: 'applied',
          updatedAt: serverTimestamp(),
        };
        if (!existingMobileNormalized) {
          patch.mobileNormalized = normalizedMobile;
        }
        await updateDoc(ref, patch);
      }
    };

    try {
      const snap = await getDocFromServer(ref);
      if (snap.exists()) {
        await applyUpdateIfNeeded(snap.data());
        return;
      }

      let profileName = (submitted?.name ?? '').trim().slice(0, 100);
      let profileRoll = (submitted?.roll ?? '').trim().slice(0, 30);
      let profileClass: ClassOption = isValidClassName(submitted?.className)
        ? submitted.className
        : 'প্লে';
      let profilePhoto = '';
      let profileFather = '';
      let profileMother = '';
      try {
        const profileSnap = await getDoc(
          doc(db, 'userProfiles', `u_${phoneId}`)
        );
        if (profileSnap.exists()) {
          const p = profileSnap.data();
          if (!profileName && typeof p.name === 'string') {
            profileName = p.name.trim().slice(0, 100);
          }
          if (!profileRoll && typeof p.roll === 'string') {
            profileRoll = p.roll.trim().slice(0, 30);
          }
          if (
            !isValidClassName(submitted?.className) &&
            isValidClassName(p.className)
          ) {
            profileClass = p.className;
          }
          if (
            typeof p.photoDataUrl === 'string' &&
            p.photoDataUrl.length <= 150000
          ) {
            profilePhoto = p.photoDataUrl;
          }
          if (typeof p.fatherName === 'string') {
            profileFather = p.fatherName.trim().slice(0, 100);
          }
          if (typeof p.motherName === 'string') {
            profileMother = p.motherName.trim().slice(0, 100);
          }
        }
      } catch {
        // Proceed cleanly even if profile lookup is unavailable
      }

      const displayName = (
        profileName ||
        (normalizedMobile.startsWith('+880')
          ? `0${normalizedMobile.slice(4)}`
          : normalizedMobile)
      ).slice(0, 100);

      try {
        await setDoc(ref, {
          name: displayName,
          roll: profileRoll,
          memberId: phoneId,
          className: profileClass,
          fatherName: profileFather,
          motherName: profileMother,
          mobile: normalizedMobile,
          mobileNormalized: normalizedMobile,
          gmail: '',
          photoDataUrl: profilePhoto,
          approved: false,
          status: 'applied',
          createdBy: `u_${phoneId}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (createError) {
        if (isNetworkOrOfflineError(createError)) {
          return;
        }
        // Handle cross-tab race where another tab created the document simultaneously
        try {
          const retrySnap = await getDocFromServer(ref);
          if (retrySnap.exists()) {
            await applyUpdateIfNeeded(retrySnap.data());
            return;
          }
        } catch {
          // Fall through to report original error
        }
        throw createError;
      }
    } catch (error) {
      if (isNetworkOrOfflineError(error)) {
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  })().finally(() => {
    inFlightWhatsAppApplications.delete(phoneId);
  });

  inFlightWhatsAppApplications.set(phoneId, task);
  return task;
}

export async function updateDirectoryEntryInFirestore(
  entry: DirectoryEntry
): Promise<void> {
  const path = `directoryEntries/${entry.id}`;
  const cleanName = entry.name.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('নাম আবশ্যক।');
  }
  const rawPhoto =
    entry.photoDataUrl && entry.photoDataUrl.length <= 150000
      ? entry.photoDataUrl
      : '';
  const safePhoto = rawPhoto
    ? (await uploadImageWithFallback(rawPhoto, 'ksa-avatars')).slice(0, 150000)
    : '';
  const cleanMobile = entry.mobile.trim().slice(0, 30);
  const mobileNormalized = normalizePhoneToE164(cleanMobile).slice(0, 30);
  const nextStatus: DirectoryStatus =
    entry.status ?? (entry.approved ? 'approved' : 'pending');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'directoryEntries', entry.id), {
      name: cleanName,
      roll: entry.roll.trim().slice(0, 30),
      memberId: entry.memberId.trim().slice(0, 40),
      className: entry.className,
      fatherName: entry.fatherName.trim().slice(0, 100),
      motherName: entry.motherName.trim().slice(0, 100),
      mobile: cleanMobile,
      mobileNormalized,
      gmail: entry.gmail.trim().slice(0, 120),
      photoDataUrl: safePhoto,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (entry.approved) {
      batch.update(doc(db, 'contacts', entry.id), {
        name: cleanName,
        roll: entry.roll.trim().slice(0, 30),
        memberId: entry.memberId.trim().slice(0, 40),
        className: entry.className,
        mobile: cleanMobile,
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
      const cleanMobile = entry.mobile.trim().slice(0, 30);
      const mobileNormalized = normalizePhoneToE164(cleanMobile).slice(0, 30);
      batch.update(doc(db, 'directoryEntries', entry.id), {
        approved: true,
        status: 'approved',
        mobileNormalized,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'contacts', entry.id), {
        name: entry.name.trim().slice(0, 100),
        roll: entry.roll.trim().slice(0, 30),
        memberId: entry.memberId.trim().slice(0, 40),
        className: entry.className,
        mobile: cleanMobile,
        gmail: entry.gmail.trim().slice(0, 120),
        photoDataUrl: safePhoto,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelDirectoryEntriesInFirestore(
  ids: string[]
): Promise<void> {
  const path = 'directoryEntries';
  if (ids.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of ids) {
      batch.delete(doc(db, 'directoryEntries', id));
      batch.delete(doc(db, 'contacts', id));
      batch.delete(doc(db, 'marksheets', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'marksheets';
  const q = query(collection(db, path), limit(200));
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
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
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function saveMarksheetToFirestore(params: {
  studentId: string;
  className: StudentClassOption;
  marks: SubjectMarks;
  actorId?: string;
}): Promise<void> {
  const { studentId, className, marks, actorId = 'admin' } = params;
  const path = `marksheets/${studentId}`;
  const cleanMarks = sanitizeSubjectMarks(marks);
  const { total, hasMarks } = calculateMarksSummary(cleanMarks);

  try {
    const ref = doc(db, 'marksheets', studentId);
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        className,
        marks: cleanMarks,
        total,
        hasMarks,
        updatedBy: actorId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        studentId,
        className,
        marks: cleanMarks,
        total,
        hasMarks,
        updatedBy: actorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function buildConversationId(
  contactId: string,
  participantUid: string
): string {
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
    const snap = await getDocFromServer(convRef);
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
  participantUid: string,
  isAdmin: boolean,
  onData: (conversations: Conversation[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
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
        where('participantUid', '==', participantUid),
        limit(50)
      );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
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
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export function subscribeConversationMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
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
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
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

  const resolvedMediaDataUrl =
    type === 'image'
      ? await uploadImageWithFallback(mediaDataUrl, 'ksa-chat')
      : type === 'voice'
        ? await uploadAudioWithFallback(mediaDataUrl, 'ksa-chat')
        : mediaDataUrl;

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
      mediaDataUrl: resolvedMediaDataUrl,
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

function sanitizeQuizOptionInput(opt: QuizOptionItem): QuizOptionItem {
  return {
    text: opt.text.trim().slice(0, 200),
    readAloud: Boolean(opt.readAloud),
    pronunciation: opt.pronunciation.trim().slice(0, 200),
    imageDataUrl: opt.imageDataUrl.trim().slice(0, 110000),
    audioDataUrl: opt.audioDataUrl.trim().slice(0, 85000),
  };
}

function buildQuizDocFields(params: QuizQuestionInput) {
  const questionType = params.questionType === 'text' ? 'text' : 'mcq';
  const expectedAnswer = params.expectedAnswer.trim().slice(0, 200);
  const rawTiles = sanitizeAnswerTilesList(params.answerTiles ?? []);
  const answerTiles =
    questionType === 'text'
      ? rawTiles.length > 0
        ? rawTiles
        : extractAnswerTilesFromAnswer(expectedAnswer)
      : [];
  const question = params.question.trim().slice(0, 500);
  const questionPronunciation = params.questionPronunciation.trim().slice(0, 300);
  const questionImage = params.questionImage.trim().slice(0, 160000);
  const questionAudio = params.questionAudio.trim().slice(0, 110000);
  const questionReadAloud =
    Boolean(params.questionReadAloud) || questionAudio.length >= 20;

  if (!question && questionImage.length < 20) {
    throw new Error('প্রশ্ন লিখুন অথবা প্রশ্নের জন্য একটি ছবি যোগ করুন।');
  }

  const opts = (
    questionType === 'text'
      ? [
          {
            text: '',
            readAloud: false,
            pronunciation: '',
            imageDataUrl: '',
            audioDataUrl: '',
          },
          {
            text: '',
            readAloud: false,
            pronunciation: '',
            imageDataUrl: '',
            audioDataUrl: '',
          },
          {
            text: '',
            readAloud: false,
            pronunciation: '',
            imageDataUrl: '',
            audioDataUrl: '',
          },
          {
            text: '',
            readAloud: false,
            pronunciation: '',
            imageDataUrl: '',
            audioDataUrl: '',
          },
        ]
      : params.options.map(sanitizeQuizOptionInput)
  ) as [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem];

  if (questionType === 'text') {
    if (!expectedAnswer) {
      throw new Error('সঠিক উত্তর লিখুন।');
    }
  } else {
    for (let i = 0; i < 4; i++) {
      if (!opts[i].text && opts[i].imageDataUrl.length < 20) {
        throw new Error('প্রতিটি অপশনে লেখা অথবা ছবি থাকা আবশ্যক।');
      }
    }
  }

  const totalMediaChars =
    questionImage.length +
    questionAudio.length +
    opts.reduce(
      (sum, o) => sum + o.imageDataUrl.length + o.audioDataUrl.length,
      0
    );

  if (totalMediaChars > 880000) {
    throw new Error(
      'সব ছবি ও অডিও মিলিয়ে আকার অনেক বেশি হয়েছে। অনুগ্রহ করে ছোট ছবি/অডিও ব্যবহার করুন।'
    );
  }

  return {
    questionType,
    expectedAnswer,
    answerTiles,
    question,
    questionReadAloud,
    questionPronunciation,
    questionImage,
    questionAudio,
    optionA: opts[0].text,
    optionAReadAloud: opts[0].readAloud || opts[0].audioDataUrl.length >= 20,
    optionAPronunciation: opts[0].pronunciation,
    optionAImage: opts[0].imageDataUrl,
    optionAAudio: opts[0].audioDataUrl,
    optionB: opts[1].text,
    optionBReadAloud: opts[1].readAloud || opts[1].audioDataUrl.length >= 20,
    optionBPronunciation: opts[1].pronunciation,
    optionBImage: opts[1].imageDataUrl,
    optionBAudio: opts[1].audioDataUrl,
    optionC: opts[2].text,
    optionCReadAloud: opts[2].readAloud || opts[2].audioDataUrl.length >= 20,
    optionCPronunciation: opts[2].pronunciation,
    optionCImage: opts[2].imageDataUrl,
    optionCAudio: opts[2].audioDataUrl,
    optionD: opts[3].text,
    optionDReadAloud: opts[3].readAloud || opts[3].audioDataUrl.length >= 20,
    optionDPronunciation: opts[3].pronunciation,
    optionDImage: opts[3].imageDataUrl,
    optionDAudio: opts[3].audioDataUrl,
    correctIndex: questionType === 'text' ? 0 : params.correctIndex,
  };
}

function readQuizOptionField(
  data: Record<string, unknown>,
  prefix: 'optionA' | 'optionB' | 'optionC' | 'optionD'
): QuizOptionItem {
  const textRaw = data[prefix];
  const readAloudRaw = data[`${prefix}ReadAloud`];
  const pronRaw = data[`${prefix}Pronunciation`];
  const imageRaw = data[`${prefix}Image`];
  const audioRaw = data[`${prefix}Audio`];

  return {
    text: typeof textRaw === 'string' ? textRaw.trim() : '',
    readAloud: typeof readAloudRaw === 'boolean' ? readAloudRaw : false,
    pronunciation: typeof pronRaw === 'string' ? pronRaw.trim() : '',
    imageDataUrl: typeof imageRaw === 'string' ? imageRaw : '',
    audioDataUrl: typeof audioRaw === 'string' ? audioRaw : '',
  };
}

function mapQuizQuestionDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>
): QuizQuestionItem[] {
  const items: QuizQuestionItem[] = [];
  for (const d of docs) {
    const data = d.data() as Record<string, unknown>;
    const questionType = data.questionType === 'text' ? 'text' : 'mcq';
    const expectedAnswer =
      typeof data.expectedAnswer === 'string'
        ? data.expectedAnswer.trim()
        : '';
    const rawAnswerTiles = Array.isArray(data.answerTiles)
      ? data.answerTiles.filter((t): t is string => typeof t === 'string')
      : [];
    const answerTiles =
      questionType === 'text'
        ? rawAnswerTiles.length > 0
          ? sanitizeAnswerTilesList(rawAnswerTiles)
          : extractAnswerTilesFromAnswer(expectedAnswer)
        : [];
    const question =
      typeof data.question === 'string' ? data.question.trim() : '';
    const questionReadAloud =
      typeof data.questionReadAloud === 'boolean'
        ? data.questionReadAloud
        : false;
    const questionPronunciation =
      typeof data.questionPronunciation === 'string'
        ? data.questionPronunciation.trim()
        : '';
    const questionImage =
      typeof data.questionImage === 'string' ? data.questionImage : '';
    const questionAudio =
      typeof data.questionAudio === 'string' ? data.questionAudio : '';

    const optA = readQuizOptionField(data, 'optionA');
    const optB = readQuizOptionField(data, 'optionB');
    const optC = readQuizOptionField(data, 'optionC');
    const optD = readQuizOptionField(data, 'optionD');

    const rawCorrect = data.correctIndex;
    const correctIndex: QuizOptionIndex =
      rawCorrect === 0 ||
      rawCorrect === 1 ||
      rawCorrect === 2 ||
      rawCorrect === 3
        ? rawCorrect
        : 0;

    if (!question && questionImage.length < 20) {
      continue;
    }
    const opts: [
      QuizOptionItem,
      QuizOptionItem,
      QuizOptionItem,
      QuizOptionItem,
    ] = [optA, optB, optC, optD];

    if (questionType === 'text') {
      if (!expectedAnswer) continue;
    } else {
      if (opts.some((o) => !o.text && o.imageDataUrl.length < 20)) {
        continue;
      }
    }

    items.push({
      id: d.id,
      questionType,
      expectedAnswer,
      answerTiles,
      question,
      questionReadAloud,
      questionPronunciation,
      questionImage,
      questionAudio,
      options: opts,
      correctIndex,
      createdAt: toMillis(data.createdAt),
    });
  }
  return items;
}

export async function fetchQuizQuestions(
  onMeta?: (meta: SnapshotMeta) => void
): Promise<QuizQuestionItem[]> {
  const path = 'quizQuestions';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  try {
    const snapshot = await getDocs(q);
    onMeta?.({
      fromCache: Boolean(snapshot.metadata.fromCache),
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    return mapQuizQuestionDocs(snapshot.docs);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      try {
        const cached = await getDocsFromCache(q);
        if (!cached.empty) {
          onMeta?.({ fromCache: true, hasPendingWrites: false });
          return mapQuizQuestionDocs(cached.docs);
        }
      } catch {
        // Fall through to structured error
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeQuizQuestions(
  onData: (questions: QuizQuestionItem[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'quizQuestions';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    onData(mapQuizQuestionDocs(snapshot.docs));
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

async function uploadQuizMedia(
  params: QuizQuestionInput
): Promise<QuizQuestionInput> {
  const questionType = params.questionType === 'text' ? 'text' : 'mcq';
  const trimmedQuestion = params.question.trim();
  const trimmedQuestionImage = params.questionImage.trim();

  if (!trimmedQuestion && trimmedQuestionImage.length < 20) {
    throw new Error('প্রশ্ন লিখুন অথবা প্রশ্নের জন্য একটি ছবি যোগ করুন।');
  }
  if (questionType === 'text') {
    if (!params.expectedAnswer.trim()) {
      throw new Error('সঠিক উত্তর লিখুন।');
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const opt = params.options[i];
      if (!opt.text.trim() && opt.imageDataUrl.trim().length < 20) {
        throw new Error('প্রতিটি অপশনে লেখা অথবা ছবি থাকা আবশ্যক।');
      }
    }
  }

  const [questionImage, questionAudio, options] = await Promise.all([
    uploadImageWithFallback(params.questionImage, 'ksa-quiz'),
    uploadAudioWithFallback(params.questionAudio, 'ksa-quiz'),
    questionType === 'text'
      ? Promise.resolve(params.options)
      : (Promise.all(
          params.options.map(async (opt) => {
            const [imageDataUrl, audioDataUrl] = await Promise.all([
              uploadImageWithFallback(opt.imageDataUrl, 'ksa-quiz'),
              uploadAudioWithFallback(opt.audioDataUrl, 'ksa-quiz'),
            ]);
            return { ...opt, imageDataUrl, audioDataUrl };
          })
        ) as Promise<
          [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem]
        >),
  ]);

  return {
    ...params,
    questionImage,
    questionAudio,
    options,
  };
}

export async function addQuizQuestionToFirestore(
  params: QuizQuestionInput
): Promise<void> {
  const prepared = await uploadQuizMedia(params);
  const fields = buildQuizQuestionFieldsSafe(prepared);
  const questionId = `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `quizQuestions/${questionId}`;

  try {
    await setDoc(doc(db, 'quizQuestions', questionId), {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function buildQuizQuestionFieldsSafe(params: QuizQuestionInput) {
  return buildQuizDocFields(params);
}

export async function updateQuizQuestionInFirestore(
  params: QuizQuestionInput & { id: string }
): Promise<void> {
  const prepared = await uploadQuizMedia(params);
  const fields = buildQuizQuestionFieldsSafe(prepared);
  const path = `quizQuestions/${params.id}`;

  try {
    await updateDoc(doc(db, 'quizQuestions', params.id), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuizQuestionFromFirestore(
  id: string
): Promise<void> {
  const path = `quizQuestions/${id}`;
  try {
    await deleteDoc(doc(db, 'quizQuestions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function isValidFirestoreId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(value)
  );
}

export function subscribeUserProfiles(
  onData: (profiles: UserProfile[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'userProfiles';
  const q = query(collection(db, path), limit(50));
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const profiles: UserProfile[] = [];

    for (const d of snapshot.docs) {
      if (!isValidFirestoreId(d.id)) continue;
      const data = d.data();
      const rawClass = data.className;
      const className: ClassOption | '' =
        rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

      profiles.push({
        id: d.id,
        name: typeof data.name === 'string' ? data.name : '',
        roll: typeof data.roll === 'string' ? data.roll : '',
        className,
        memberId: typeof data.memberId === 'string' ? data.memberId : '',
        mobile: typeof data.mobile === 'string' ? data.mobile : '',
        fatherName:
          typeof data.fatherName === 'string' ? data.fatherName : '',
        motherName:
          typeof data.motherName === 'string' ? data.motherName : '',
        photoDataUrl:
          typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      });
    }

    onData(profiles);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function saveUserProfileToFirestore(params: {
  id: string;
  name: string;
  roll: string;
  className: ClassOption | '';
  memberId: string;
  mobile: string;
  fatherName: string;
  motherName: string;
  photoDataUrl: string;
}): Promise<void> {
  if (!isValidFirestoreId(params.id)) {
    throw new Error('প্রোফাইল সংরক্ষণের জন্য প্রথমে লগইন করুন।');
  }

  const path = `userProfiles/${params.id}`;
  const cleanClassName: ClassOption | '' =
    params.className === '' || isValidClassName(params.className)
      ? params.className
      : '';

  const rawPhoto = params.photoDataUrl.trim().slice(0, 150000);
  const uploadedPhoto = rawPhoto
    ? (await uploadImageWithFallback(rawPhoto, 'ksa-avatars')).slice(0, 150000)
    : '';

  const mutableFields = {
    name: params.name.trim().slice(0, 100),
    roll: params.roll.trim().slice(0, 30),
    className: cleanClassName,
    memberId: params.memberId.trim().slice(0, 40),
    mobile: params.mobile.trim().slice(0, 30),
    fatherName: params.fatherName.trim().slice(0, 100),
    motherName: params.motherName.trim().slice(0, 100),
    photoDataUrl: uploadedPhoto,
  };

  try {
    const ref = doc(db, 'userProfiles', params.id);
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertUserProfileBasicFieldsInFirestore(params: {
  id: string;
  name: string;
  roll: string;
  className: ClassOption | '';
  mobile: string;
}): Promise<void> {
  if (!isValidFirestoreId(params.id)) return;
  const path = `userProfiles/${params.id}`;
  const cleanName = params.name.trim().slice(0, 100);
  const cleanRoll = params.roll.trim().slice(0, 30);
  const cleanClass: ClassOption | '' =
    params.className === '' || isValidClassName(params.className)
      ? params.className
      : '';
  const cleanMobile = params.mobile.trim().slice(0, 30);
  try {
    const ref = doc(db, 'userProfiles', params.id);
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      const existing = snap.data();
      await updateDoc(ref, {
        name: cleanName || (typeof existing.name === 'string' ? existing.name : ''),
        roll: cleanRoll || (typeof existing.roll === 'string' ? existing.roll : ''),
        className:
          cleanClass ||
          (typeof existing.className === 'string' &&
          (existing.className === '' || isValidClassName(existing.className))
            ? existing.className
            : ''),
        memberId: typeof existing.memberId === 'string' ? existing.memberId : '',
        mobile:
          cleanMobile ||
          (typeof existing.mobile === 'string' ? existing.mobile : ''),
        fatherName:
          typeof existing.fatherName === 'string' ? existing.fatherName : '',
        motherName:
          typeof existing.motherName === 'string' ? existing.motherName : '',
        photoDataUrl:
          typeof existing.photoDataUrl === 'string'
            ? existing.photoDataUrl
            : '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        name: cleanName,
        roll: cleanRoll,
        className: cleanClass,
        memberId: '',
        mobile: cleanMobile,
        fatherName: '',
        motherName: '',
        photoDataUrl: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isNetworkOrOfflineError(error)) return;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeTodayQuizLeaderboard(
  dateKey: string,
  onData: (entries: QuizLeaderboardEntry[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'quizLeaderboard';
  const q = query(
    collection(db, path),
    where('dateKey', '==', dateKey),
    limit(50)
  );
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const items: QuizLeaderboardEntry[] = [];
    for (const d of snapshot.docs) {
      const data = d.data();
      if (data.dateKey !== dateKey) continue;
      if (!isValidFirestoreId(data.userId)) continue;

      const rawClass = data.className;
      const className: ClassOption | '' =
        rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

      items.push({
        id: d.id,
        dateKey,
        userId: data.userId,
        userName:
          typeof data.userName === 'string' && data.userName.trim()
            ? data.userName.trim()
            : 'ব্যবহারকারী',
        userRoll: typeof data.userRoll === 'string' ? data.userRoll : '',
        className,
        score: typeof data.score === 'number' ? data.score : 0,
        totalTimeMs:
          typeof data.totalTimeMs === 'number' ? data.totalTimeMs : 0,
        correctCount:
          typeof data.correctCount === 'number' ? data.correctCount : 0,
        wrongCount:
          typeof data.wrongCount === 'number' ? data.wrongCount : 0,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      });
    }

    items.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.totalTimeMs !== b.totalTimeMs) {
        return a.totalTimeMs - b.totalTimeMs;
      }
      return a.updatedAt - b.updatedAt;
    });

    onData(items);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function submitQuizLeaderboardScore(params: {
  dateKey: string;
  userId: string;
  userName: string;
  userRoll: string;
  className: ClassOption | '';
  score: number;
  totalTimeMs: number;
  correctCount: number;
  wrongCount: number;
}): Promise<void> {
  if (
    !isValidFirestoreId(params.userId) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(params.dateKey)
  ) {
    return;
  }

  const entryId = `${params.dateKey}__${params.userId}`;
  const path = `quizLeaderboard/${entryId}`;
  const cleanClassName: ClassOption | '' =
    params.className === '' || isValidClassName(params.className)
      ? params.className
      : '';
  const cleanName = (params.userName.trim() || 'ব্যবহারকারী').slice(0, 100);
  const cleanRoll = params.userRoll.trim().slice(0, 30);
  const cleanScore = Math.min(10000, Math.max(-5000, Math.round(params.score)));
  const cleanTimeMs = Math.min(
    36000000,
    Math.max(0, Math.round(params.totalTimeMs))
  );
  const cleanCorrect = Math.min(
    500,
    Math.max(0, Math.round(params.correctCount))
  );
  const cleanWrong = Math.min(500, Math.max(0, Math.round(params.wrongCount)));

  try {
    const ref = doc(db, 'quizLeaderboard', entryId);
    const snap = await getDocFromServer(ref);

    if (snap.exists()) {
      return;
    }

    await setDoc(ref, {
      dateKey: params.dateKey,
      userId: params.userId,
      userName: cleanName,
      userRoll: cleanRoll,
      className: cleanClassName,
      score: cleanScore,
      totalTimeMs: cleanTimeMs,
      correctCount: cleanCorrect,
      wrongCount: cleanWrong,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetQuizLeaderboardEntryFromFirestore(
  entryId: string
): Promise<void> {
  const path = `quizLeaderboard/${entryId}`;
  try {
    await deleteDoc(doc(db, 'quizLeaderboard', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetTodayQuizLeaderboardFromFirestore(
  dateKey: string
): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return 0;
  }
  const path = 'quizLeaderboard';
  try {
    const q = query(
      collection(db, path),
      where('dateKey', '==', dateKey),
      limit(50)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return 0;
    }
    const batch = writeBatch(db);
    for (const d of snapshot.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    return snapshot.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribePhotoPosts(
  onData: (posts: PhotoPost[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'photoPosts';
  const q = query(collection(db, path), limit(15));
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const items: PhotoPost[] = [];
    for (const d of snapshot.docs) {
      const data = d.data();
      if (!isValidFirestoreId(data.authorId)) continue;

      const rawClass = data.authorClass;
      const authorClass: ClassOption | '' =
        rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

      const likedByUserIds: string[] = Array.isArray(data.likedByUserIds)
        ? data.likedByUserIds.filter((id): id is string =>
            isValidFirestoreId(id)
          )
        : [];

      items.push({
        id: d.id,
        authorId: data.authorId,
        authorName:
          typeof data.authorName === 'string' && data.authorName.trim()
            ? data.authorName.trim()
            : 'ব্যবহারকারী',
        authorRoll: typeof data.authorRoll === 'string' ? data.authorRoll : '',
        authorClass,
        caption: typeof data.caption === 'string' ? data.caption : '',
        imageDataUrl:
          typeof data.imageDataUrl === 'string' ? data.imageDataUrl : '',
        likedByUserIds,
        likesCount:
          typeof data.likesCount === 'number'
            ? data.likesCount
            : likedByUserIds.length,
        commentsCount:
          typeof data.commentsCount === 'number' ? data.commentsCount : 0,
        sharesCount:
          typeof data.sharesCount === 'number' ? data.sharesCount : 0,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      });
    }

    items.sort((a, b) => b.createdAt - a.createdAt);
    onData(items);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function createPhotoPostInFirestore(params: {
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  caption: string;
  imageDataUrl: string;
}): Promise<string> {
  if (!isValidFirestoreId(params.authorId)) {
    throw new Error('পোস্ট করতে প্রথমে লগইন করুন।');
  }

  const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `photoPosts/${postId}`;
  const cleanName = (params.authorName.trim() || 'ব্যবহারকারী').slice(0, 100);
  const cleanRoll = params.authorRoll.trim().slice(0, 30);
  const cleanClass: ClassOption | '' =
    params.authorClass === '' || isValidClassName(params.authorClass)
      ? params.authorClass
      : '';
  const cleanCaption = params.caption.trim().slice(0, 1000);
  const rawImage = params.imageDataUrl.trim().slice(0, 750000);

  if (rawImage.length < 20 && cleanCaption.length < 1) {
    throw new Error('পোস্ট করার জন্য কিছু লিখুন অথবা একটি ছবি নির্বাচন করুন।');
  }

  const cleanImage = rawImage
    ? (await uploadImageWithFallback(rawImage, 'ksa-posts')).slice(0, 750000)
    : '';

  try {
    await setDoc(doc(db, 'photoPosts', postId), {
      authorId: params.authorId,
      authorName: cleanName,
      authorRoll: cleanRoll,
      authorClass: cleanClass,
      caption: cleanCaption,
      imageDataUrl: cleanImage,
      likedByUserIds: [],
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return postId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function togglePhotoPostLikeInFirestore(
  postId: string,
  userId: string
): Promise<void> {
  if (!isValidFirestoreId(userId)) return;
  const path = `photoPosts/${postId}`;
  const postRef = doc(db, 'photoPosts', postId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const data = snap.data();
      const currentLikes: string[] = Array.isArray(data.likedByUserIds)
        ? data.likedByUserIds.filter((id): id is string =>
            isValidFirestoreId(id)
          )
        : [];

      const exists = currentLikes.includes(userId);
      const nextLikes = exists
        ? currentLikes.filter((id) => id !== userId)
        : [...currentLikes, userId].slice(0, 500);

      tx.update(postRef, {
        likedByUserIds: nextLikes,
        likesCount: nextLikes.length,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function incrementPhotoPostShareInFirestore(
  postId: string
): Promise<void> {
  const path = `photoPosts/${postId}`;
  try {
    await updateDoc(doc(db, 'photoPosts', postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePhotoPostFromFirestore(postId: string): Promise<void> {
  const path = `photoPosts/${postId}`;
  try {
    const commentsSnap = await getDocs(
      query(collection(db, 'photoPosts', postId, 'comments'), limit(100))
    );
    const batch = writeBatch(db);
    for (const commentDoc of commentsSnap.docs) {
      batch.delete(commentDoc.ref);
    }
    batch.delete(doc(db, 'photoPosts', postId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribePhotoPostComments(
  postId: string,
  onData: (comments: PhotoComment[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = `photoPosts/${postId}/comments`;
  const q = query(collection(db, 'photoPosts', postId, 'comments'), limit(100));
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const items: PhotoComment[] = [];
    for (const d of snapshot.docs) {
      const data = d.data();
      if (!isValidFirestoreId(data.authorId)) continue;
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (!text) continue;

      const rawClass = data.authorClass;
      const authorClass: ClassOption | '' =
        rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

      items.push({
        id: d.id,
        postId: typeof data.postId === 'string' ? data.postId : postId,
        authorId: data.authorId,
        authorName:
          typeof data.authorName === 'string' && data.authorName.trim()
            ? data.authorName.trim()
            : 'ব্যবহারকারী',
        authorRoll: typeof data.authorRoll === 'string' ? data.authorRoll : '',
        authorClass,
        text,
        createdAt: toMillis(data.createdAt),
      });
    }

    items.sort((a, b) => a.createdAt - b.createdAt);
    onData(items);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function addPhotoCommentToFirestore(params: {
  postId: string;
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!isValidFirestoreId(params.authorId) || !cleanText) return;

  const commentId = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `photoPosts/${params.postId}/comments/${commentId}`;
  const postRef = doc(db, 'photoPosts', params.postId);
  const commentRef = doc(db, 'photoPosts', params.postId, 'comments', commentId);

  const cleanName = (params.authorName.trim() || 'ব্যবহারকারী').slice(0, 100);
  const cleanRoll = params.authorRoll.trim().slice(0, 30);
  const cleanClass: ClassOption | '' =
    params.authorClass === '' || isValidClassName(params.authorClass)
      ? params.authorClass
      : '';

  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) return;
      const currentCount =
        typeof postSnap.data().commentsCount === 'number'
          ? postSnap.data().commentsCount
          : 0;

      tx.set(commentRef, {
        postId: params.postId,
        authorId: params.authorId,
        authorName: cleanName,
        authorRoll: cleanRoll,
        authorClass: cleanClass,
        text: cleanText,
        createdAt: serverTimestamp(),
      });

      tx.update(postRef, {
        commentsCount: Math.max(0, currentCount) + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePhotoCommentFromFirestore(
  postId: string,
  commentId: string
): Promise<void> {
  const path = `photoPosts/${postId}/comments/${commentId}`;
  const postRef = doc(db, 'photoPosts', postId);
  const commentRef = doc(db, 'photoPosts', postId, 'comments', commentId);

  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      const commentSnap = await tx.get(commentRef);
      if (!commentSnap.exists()) return;

      tx.delete(commentRef);

      if (postSnap.exists()) {
        const currentCount =
          typeof postSnap.data().commentsCount === 'number'
            ? postSnap.data().commentsCount
            : 0;
        if (currentCount > 0) {
          tx.update(postRef, {
            commentsCount: currentCount - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeVideoPosts(
  onData: (videos: VideoPost[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = 'videoPosts';
  const q = query(collection(db, path), limit(20));
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const items: VideoPost[] = [];
    for (const d of snapshot.docs) {
      const data = d.data();
      if (!isValidFirestoreId(data.authorId)) continue;
      const youtubeVideoId =
        typeof data.youtubeVideoId === 'string' ? data.youtubeVideoId : '';
      if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeVideoId)) continue;

      const rawClass = data.authorClass;
      const authorClass: ClassOption | '' =
        rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

      const likedByUserIds: string[] = Array.isArray(data.likedByUserIds)
        ? data.likedByUserIds.filter((id): id is string =>
            isValidFirestoreId(id)
          )
        : [];

      items.push({
        id: d.id,
        authorId: data.authorId,
        authorName:
          typeof data.authorName === 'string' && data.authorName.trim()
            ? data.authorName.trim()
            : 'ব্যবহারকারী',
        authorRoll: typeof data.authorRoll === 'string' ? data.authorRoll : '',
        authorClass,
        title: typeof data.title === 'string' ? data.title : '',
        youtubeUrl:
          typeof data.youtubeUrl === 'string'
            ? data.youtubeUrl
            : `https://www.youtube.com/watch?v=${youtubeVideoId}`,
        youtubeVideoId,
        isShort: data.isShort === true,
        likedByUserIds,
        likesCount:
          typeof data.likesCount === 'number'
            ? data.likesCount
            : likedByUserIds.length,
        commentsCount:
          typeof data.commentsCount === 'number' ? data.commentsCount : 0,
        sharesCount:
          typeof data.sharesCount === 'number' ? data.sharesCount : 0,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      });
    }

    items.sort((a, b) => b.createdAt - a.createdAt);
    onData(items);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function createVideoPostInFirestore(params: {
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  title: string;
  youtubeUrl: string;
}): Promise<string> {
  if (!isValidFirestoreId(params.authorId)) {
    throw new Error('ভিডিও পোস্ট করতে প্রথমে লগইন করুন।');
  }

  const parsed = parseYouTubeUrl(params.youtubeUrl);
  if (!parsed) {
    throw new Error('সঠিক YouTube ভিডিও লিংক দিন।');
  }

  const videoId = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `videoPosts/${videoId}`;
  const cleanName = (params.authorName.trim() || 'ব্যবহারকারী').slice(0, 100);
  const cleanRoll = params.authorRoll.trim().slice(0, 30);
  const cleanClass: ClassOption | '' =
    params.authorClass === '' || isValidClassName(params.authorClass)
      ? params.authorClass
      : '';
  const cleanTitle = params.title.trim().slice(0, 300);

  try {
    await setDoc(doc(db, 'videoPosts', videoId), {
      authorId: params.authorId,
      authorName: cleanName,
      authorRoll: cleanRoll,
      authorClass: cleanClass,
      title: cleanTitle,
      youtubeUrl: parsed.canonicalUrl.slice(0, 300),
      youtubeVideoId: parsed.videoId,
      isShort: parsed.isShort,
      likedByUserIds: [],
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return videoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleVideoPostLikeInFirestore(
  videoId: string,
  userId: string
): Promise<void> {
  if (!isValidFirestoreId(userId)) return;
  const path = `videoPosts/${videoId}`;
  const videoRef = doc(db, 'videoPosts', videoId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(videoRef);
      if (!snap.exists()) return;
      const data = snap.data();
      const currentLikes: string[] = Array.isArray(data.likedByUserIds)
        ? data.likedByUserIds.filter((id): id is string =>
            isValidFirestoreId(id)
          )
        : [];

      const exists = currentLikes.includes(userId);
      const nextLikes = exists
        ? currentLikes.filter((id) => id !== userId)
        : [...currentLikes, userId].slice(0, 500);

      tx.update(videoRef, {
        likedByUserIds: nextLikes,
        likesCount: nextLikes.length,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function incrementVideoPostShareInFirestore(
  videoId: string
): Promise<void> {
  const path = `videoPosts/${videoId}`;
  try {
    await updateDoc(doc(db, 'videoPosts', videoId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVideoPostFromFirestore(
  videoId: string
): Promise<void> {
  const path = `videoPosts/${videoId}`;
  try {
    const commentsSnap = await getDocs(
      query(collection(db, 'videoPosts', videoId, 'comments'), limit(100))
    );
    const batch = writeBatch(db);
    for (const commentDoc of commentsSnap.docs) {
      batch.delete(commentDoc.ref);
    }
    batch.delete(doc(db, 'videoPosts', videoId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeVideoComments(
  videoId: string,
  onData: (comments: VideoComment[]) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const path = `videoPosts/${videoId}/comments`;
  const q = query(collection(db, 'videoPosts', videoId, 'comments'), limit(100));
  let hasReceivedData = false;

  const processSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || !snapshot.empty) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    const items: VideoComment[] = [];
    for (const d of snapshot.docs) {
      const data = d.data();
      if (!isValidFirestoreId(data.authorId)) continue;
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (!text) continue;

      const rawClass = data.authorClass;
      const authorClass: ClassOption | '' =
        rawClass === '' || isValidClassName(rawClass) ? rawClass : '';

      items.push({
        id: d.id,
        videoId: typeof data.videoId === 'string' ? data.videoId : videoId,
        authorId: data.authorId,
        authorName:
          typeof data.authorName === 'string' && data.authorName.trim()
            ? data.authorName.trim()
            : 'ব্যবহারকারী',
        authorRoll: typeof data.authorRoll === 'string' ? data.authorRoll : '',
        authorClass,
        text,
        createdAt: toMillis(data.createdAt),
      });
    }

    items.sort((a, b) => a.createdAt - b.createdAt);
    onData(items);
  };

  return onSnapshot(q, processSnapshot, (error) => {
    handleQuerySnapshotError({
      error,
      path,
      q,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function addVideoCommentToFirestore(params: {
  videoId: string;
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!isValidFirestoreId(params.authorId) || !cleanText) return;

  const commentId = `vcmt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `videoPosts/${params.videoId}/comments/${commentId}`;
  const videoRef = doc(db, 'videoPosts', params.videoId);
  const commentRef = doc(
    db,
    'videoPosts',
    params.videoId,
    'comments',
    commentId
  );

  const cleanName = (params.authorName.trim() || 'ব্যবহারকারী').slice(0, 100);
  const cleanRoll = params.authorRoll.trim().slice(0, 30);
  const cleanClass: ClassOption | '' =
    params.authorClass === '' || isValidClassName(params.authorClass)
      ? params.authorClass
      : '';

  try {
    await runTransaction(db, async (tx) => {
      const videoSnap = await tx.get(videoRef);
      if (!videoSnap.exists()) return;
      const currentCount =
        typeof videoSnap.data().commentsCount === 'number'
          ? videoSnap.data().commentsCount
          : 0;

      tx.set(commentRef, {
        videoId: params.videoId,
        authorId: params.authorId,
        authorName: cleanName,
        authorRoll: cleanRoll,
        authorClass: cleanClass,
        text: cleanText,
        createdAt: serverTimestamp(),
      });

      tx.update(videoRef, {
        commentsCount: Math.max(0, currentCount) + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteVideoCommentFromFirestore(
  videoId: string,
  commentId: string
): Promise<void> {
  const path = `videoPosts/${videoId}/comments/${commentId}`;
  const videoRef = doc(db, 'videoPosts', videoId);
  const commentRef = doc(db, 'videoPosts', videoId, 'comments', commentId);

  try {
    await runTransaction(db, async (tx) => {
      const videoSnap = await tx.get(videoRef);
      const commentSnap = await tx.get(commentRef);
      if (!commentSnap.exists()) return;

      tx.delete(commentRef);

      if (videoSnap.exists()) {
        const currentCount =
          typeof videoSnap.data().commentsCount === 'number'
            ? videoSnap.data().commentsCount
            : 0;
        if (currentCount > 0) {
          tx.update(videoRef, {
            commentsCount: currentCount - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const AI_HOME_CONFIG_PATH = 'appConfig/ai_home';

export function subscribeAiHomeConfig(
  onData: (config: AiHomeConfig) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const ref = doc(db, 'appConfig', 'ai_home');
  let hasReceivedData = false;

  const processSnapshot = (snapshot: DocumentSnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || snapshot.exists()) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    if (!snapshot.exists()) {
      onData(DEFAULT_AI_HOME_CONFIG);
      return;
    }
    const data = snapshot.data();
    onData(
      sanitizeAiHomeConfig({
        welcomeTitle:
          typeof data.welcomeTitle === 'string'
            ? data.welcomeTitle
            : DEFAULT_AI_HOME_CONFIG.welcomeTitle,
        welcomeSubtitle:
          typeof data.welcomeSubtitle === 'string'
            ? data.welcomeSubtitle
            : DEFAULT_AI_HOME_CONFIG.welcomeSubtitle,
        starterPrompts: Array.isArray(data.starterPrompts)
          ? data.starterPrompts.filter(
              (p): p is string => typeof p === 'string'
            )
          : DEFAULT_AI_HOME_CONFIG.starterPrompts,
      })
    );
  };

  return onSnapshot(ref, processSnapshot, (error) => {
    handleDocSnapshotError({
      error,
      path: AI_HOME_CONFIG_PATH,
      ref,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function saveAiHomeConfigToFirestore(
  config: AiHomeConfig
): Promise<void> {
  const clean = sanitizeAiHomeConfig(config);
  const ref = doc(db, 'appConfig', 'ai_home');
  try {
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        welcomeTitle: clean.welcomeTitle,
        welcomeSubtitle: clean.welcomeSubtitle,
        starterPrompts: clean.starterPrompts,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        welcomeTitle: clean.welcomeTitle,
        welcomeSubtitle: clean.welcomeSubtitle,
        starterPrompts: clean.starterPrompts,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, AI_HOME_CONFIG_PATH);
  }
}

const HOME_NOTICE_CONFIG_PATH = 'appConfig/home_notice';

export function subscribeHomeNoticeConfig(
  onData: (config: HomeNoticeConfig) => void,
  onError: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const ref = doc(db, 'appConfig', 'home_notice');
  let hasReceivedData = false;

  const processSnapshot = (snapshot: DocumentSnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshot.metadata.fromCache);
    if (!fromCache || snapshot.exists()) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snapshot.metadata.hasPendingWrites),
    });
    if (!snapshot.exists()) {
      onData(DEFAULT_HOME_NOTICE_CONFIG);
      return;
    }
    const data = snapshot.data();
    onData(
      sanitizeHomeNoticeConfig({
        enabled:
          typeof data.enabled === 'boolean'
            ? data.enabled
            : DEFAULT_HOME_NOTICE_CONFIG.enabled,
        title:
          typeof data.title === 'string'
            ? data.title
            : DEFAULT_HOME_NOTICE_CONFIG.title,
        subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
        bannerText:
          typeof data.bannerText === 'string'
            ? data.bannerText
            : DEFAULT_HOME_NOTICE_CONFIG.bannerText,
        body:
          typeof data.body === 'string'
            ? data.body
            : DEFAULT_HOME_NOTICE_CONFIG.body,
        startAt: typeof data.startAt === 'string' ? data.startAt : '',
        endAt: typeof data.endAt === 'string' ? data.endAt : '',
      })
    );
  };

  return onSnapshot(ref, processSnapshot, (error) => {
    handleDocSnapshotError({
      error,
      path: HOME_NOTICE_CONFIG_PATH,
      ref,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function saveHomeNoticeConfigToFirestore(
  config: HomeNoticeConfig
): Promise<void> {
  const clean = sanitizeHomeNoticeConfig(config);
  const ref = doc(db, 'appConfig', 'home_notice');
  try {
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        enabled: clean.enabled,
        title: clean.title,
        subtitle: clean.subtitle,
        bannerText: clean.bannerText,
        body: clean.body,
        startAt: clean.startAt,
        endAt: clean.endAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        enabled: clean.enabled,
        title: clean.title,
        subtitle: clean.subtitle,
        bannerText: clean.bannerText,
        body: clean.body,
        startAt: clean.startAt,
        endAt: clean.endAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, HOME_NOTICE_CONFIG_PATH);
  }
}

const WHATSAPP_CODE_CONFIG_PATH = 'appConfig/whatsapp_code';

export function subscribeWhatsAppCodeConfig(
  onData: (config: WhatsAppCodeConfig) => void,
  onError?: (err: Error) => void,
  onMeta?: (meta: SnapshotMeta) => void
): () => void {
  const ref = doc(db, 'appConfig', 'whatsapp_code');
  let hasReceivedData = false;

  const processSnapshot = (snap: DocumentSnapshot<DocumentData>) => {
    const fromCache = Boolean(snapshotFromCache(snap));
    if (!fromCache || snap.exists()) {
      hasReceivedData = true;
    }
    onMeta?.({
      fromCache,
      hasPendingWrites: Boolean(snap.metadata.hasPendingWrites),
    });
    if (!snap.exists()) {
      if (!fromCache) {
        onData(DEFAULT_WHATSAPP_CODE_CONFIG);
      }
      return;
    }
    const data = snap.data();
    onData(
      sanitizeWhatsAppCodeConfig({
        encryptionKey:
          typeof data.encryptionKey === 'string' ? data.encryptionKey : '',
      })
    );
  };

  function snapshotFromCache(snap: DocumentSnapshot<DocumentData>): boolean {
    return Boolean(snap.metadata.fromCache);
  }

  return onSnapshot(ref, processSnapshot, (error) => {
    if (!onError) return;
    handleDocSnapshotError({
      error,
      path: WHATSAPP_CODE_CONFIG_PATH,
      ref,
      hasData: () => hasReceivedData,
      onCacheSnapshot: processSnapshot,
      onMeta,
      onError,
    });
  });
}

export async function saveWhatsAppCodeConfigToFirestore(
  config: WhatsAppCodeConfig
): Promise<void> {
  const clean = sanitizeWhatsAppCodeConfig(config);
  const ref = doc(db, 'appConfig', 'whatsapp_code');
  try {
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        encryptionKey: clean.encryptionKey,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    try {
      await setDoc(ref, {
        encryptionKey: clean.encryptionKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (createError) {
      if (isNetworkOrOfflineError(createError)) {
        throw createError;
      }
      // Recover if another tab/device created the doc at the same instant
      const retrySnap = await getDocFromServer(ref);
      if (retrySnap.exists()) {
        await updateDoc(ref, {
          encryptionKey: clean.encryptionKey,
          updatedAt: serverTimestamp(),
        });
        return;
      }
      throw createError;
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      WHATSAPP_CODE_CONFIG_PATH
    );
  }
}


