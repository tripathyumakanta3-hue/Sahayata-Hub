import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { Language, OmrClassSection, OmrRosterStudent } from '../types';
import {
  DEFAULT_ENABLED_SCHOOL_SECTIONS,
  buildClassesForSectionsAndSubSections,
  loadMasterSchoolProfile,
  normalizeSchoolSectionsMap,
  normalizeSubSections,
  saveMasterSchoolProfile,
  type MasterSchoolProfile,
  type SchoolSectionId,
  type SchoolSectionsCloudConfig,
} from './schoolMasterSync';

export const SCHOOL_ID_STORAGE_KEY = 'sahayata_active_school_id_v1';
export const SCHOOL_REGISTRY_COLLECTION = 'schoolRegistry';

export type SharedModuleSubcollection =
  | 'attendance'
  | 'mdm'
  | 'omrExams'
  | 'omrResults'
  | 'subjectiveEvals'
  | 'progressCards'
  | 'moduleState';

export interface SchoolRegistryDoc {
  udiseCode: string;
  schoolName: string;
  schoolNameOr?: string;
  academicYear: string;
  createdByUid: string;
}

export interface SchoolStaffMember {
  uid: string;
  schoolId: string;
  role: 'teacher' | 'admin' | 'student' | 'developer';
  displayName: string;
  designation?: string;
  email?: string;
  phone?: string;
  active: boolean;
  suspended: boolean;
}

export function isValidUdiseCode(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^[0-9]{11}$/.test(raw.trim());
}

export function sanitizeUdiseInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 11);
}

export function sanitizeFirestoreKey(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

export function readActiveSchoolUdise(): string {
  try {
    const val = sessionStorage.getItem(SCHOOL_ID_STORAGE_KEY)?.trim() || '';
    if (isValidUdiseCode(val)) return val;
    const localProfile = loadMasterSchoolProfile();
    if (isValidUdiseCode(localProfile.udiseCode)) return localProfile.udiseCode.trim();
  } catch {
    // ignore storage errors
  }
  return '';
}

export function persistActiveSchoolUdise(udiseCode: string): void {
  const clean = udiseCode.trim();
  try {
    if (clean) {
      sessionStorage.setItem(SCHOOL_ID_STORAGE_KEY, clean);
    } else {
      sessionStorage.removeItem(SCHOOL_ID_STORAGE_KEY);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('sahayata-school-changed', { detail: { schoolId: clean } })
      );
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Looks up whether a unique 11-digit UDISE Code is already registered in Firestore.
 * Returns null if not yet registered.
 */
export async function lookupSchoolByUdise(
  rawUdise: string
): Promise<SchoolRegistryDoc | null> {
  const udiseCode = sanitizeUdiseInput(rawUdise);
  if (!isValidUdiseCode(udiseCode)) return null;
  const path = `${SCHOOL_REGISTRY_COLLECTION}/${udiseCode}`;
  try {
    const snap = await getDoc(doc(db, SCHOOL_REGISTRY_COLLECTION, udiseCode));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      udiseCode: String(data.udiseCode || udiseCode),
      schoolName: String(data.schoolName || 'Registered School'),
      schoolNameOr: typeof data.schoolNameOr === 'string' ? data.schoolNameOr : '',
      academicYear: String(data.academicYear || '2026-27'),
      createdByUid: String(data.createdByUid || ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

/**
 * Atomically registers a new school (first teacher) OR links a joining teacher
 * to an already-registered school workspace keyed by the 11-digit UDISE Code.
 */
export async function registerOrJoinSchoolWithTeacher(input: {
  user: User;
  udiseCode: string;
  schoolName?: string;
  schoolNameOr?: string;
  academicYear?: string;
  teacherName: string;
  designation?: string;
  phone?: string;
  preferredLanguage?: Language;
  enabledSchoolSections?: Record<SchoolSectionId, boolean>;
  subSections?: string[];
}): Promise<{ udiseCode: string; schoolName: string; isNewSchool: boolean }> {
  const udiseCode = sanitizeUdiseInput(input.udiseCode);
  if (!isValidUdiseCode(udiseCode)) {
    throw new Error('Please enter a valid 11-digit UDISE Code.');
  }

  const cleanTeacherName = (
    input.teacherName.trim() ||
    input.user.displayName?.trim() ||
    input.user.email?.split('@')[0] ||
    'Teacher'
  ).slice(0, 100);
  const cleanEmail = (input.user.email || `${input.user.uid}@sahayata.school`).trim().slice(0, 180);
  const cleanPhone = (input.phone || '').replace(/[^\d+]/g, '').slice(0, 24);
  const cleanDesignation = (input.designation || 'Teacher / Staff').trim().slice(0, 80);
  const cleanAcademicYear = (input.academicYear || '2026-27').trim().slice(0, 20) || '2026-27';
  const prefLang: Language =
    input.preferredLanguage === 'en' ||
    input.preferredLanguage === 'hi' ||
    input.preferredLanguage === 'or'
      ? input.preferredLanguage
      : 'en';

  const existingRegistry = await lookupSchoolByUdise(udiseCode);
  const isNewSchool = !existingRegistry;

  const resolvedSchoolName = (
    existingRegistry?.schoolName ||
    input.schoolName?.trim() ||
    ''
  ).slice(0, 120);
  if (!resolvedSchoolName) {
    throw new Error('School Name is required to register a new school.');
  }
  const resolvedSchoolNameOr = (
    existingRegistry?.schoolNameOr ||
    input.schoolNameOr?.trim() ||
    resolvedSchoolName
  ).slice(0, 120);

  const batch = writeBatch(db);

  if (isNewSchool) {
    batch.set(doc(db, SCHOOL_REGISTRY_COLLECTION, udiseCode), {
      udiseCode,
      schoolName: resolvedSchoolName,
      schoolNameOr: resolvedSchoolNameOr,
      academicYear: cleanAcademicYear,
      createdByUid: input.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'schools', udiseCode, 'config', 'main'), {
      schoolId: udiseCode,
      nameEn: resolvedSchoolName.slice(0, 100),
      nameOr: resolvedSchoolNameOr.slice(0, 120),
      taglineEn: 'Teachers & Office Management Workspace',
      taglineOr: 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପରିଚାଳନା',
      academicYear: cleanAcademicYear,
      udiseCode,
      primaryColor: '#065f46',
      updatedAt: serverTimestamp(),
    });
  }

  const schoolUserDoc: Record<string, unknown> = {
    uid: input.user.uid,
    schoolId: udiseCode,
    role: 'teacher',
    displayName: cleanTeacherName,
    designation: cleanDesignation,
    email: cleanEmail,
    active: true,
    suspended: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanPhone) schoolUserDoc.phone = cleanPhone;

  batch.set(doc(db, 'schools', udiseCode, 'users', input.user.uid), schoolUserDoc);

  // Check if top-level /users/{uid} already exists so we either create or update cleanly
  const topUserRef = doc(db, 'users', input.user.uid);
  let topUserExists = false;
  let existingTopRole = 'teacher';
  try {
    const existingTopSnap = await getDoc(topUserRef);
    topUserExists = existingTopSnap.exists();
    if (topUserExists) {
      const topData = existingTopSnap.data() as Record<string, unknown>;
      if (typeof topData.role === 'string' && topData.role) {
        existingTopRole = topData.role;
      }
    }
  } catch {
    topUserExists = false;
  }

  if (topUserExists) {
    batch.update(topUserRef, {
      displayName: cleanTeacherName,
      fullName: cleanTeacherName,
      schoolId: udiseCode,
      role: existingTopRole,
      preferredLanguage: prefLang,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(topUserRef, {
      uid: input.user.uid,
      email: cleanEmail,
      displayName: cleanTeacherName,
      fullName: cleanTeacherName,
      role: 'teacher',
      schoolId: udiseCode,
      preferredLanguage: prefLang,
      emailVerified: Boolean(input.user.emailVerified),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${udiseCode}`);
    throw err;
  }

  const resolvedSections = input.enabledSchoolSections
    ? normalizeSchoolSectionsMap(input.enabledSchoolSections)
    : { ...DEFAULT_ENABLED_SCHOOL_SECTIONS };
  const resolvedSubSections = normalizeSubSections(input.subSections);

  persistActiveSchoolUdise(udiseCode);
  if (isNewSchool) {
    saveMasterSchoolProfile(
      {
        schoolName: resolvedSchoolName,
        schoolNameOr: resolvedSchoolNameOr,
        udiseCode,
        academicYear: cleanAcademicYear,
        enabledSchoolSections: resolvedSections,
        subSections: resolvedSubSections,
      },
      'school-auth'
    );

    // Save shared section definitions & generate all selected classes + sub-sections
    await saveSharedSchoolSectionsConfig(udiseCode, {
      enabledSchoolSections: resolvedSections,
      subSections: resolvedSubSections,
      updatedAt: new Date().toISOString(),
    });
    const initialClasses = buildClassesForSectionsAndSubSections(
      resolvedSections,
      resolvedSubSections,
      cleanAcademicYear,
      udiseCode,
      []
    );
    await Promise.all(
      initialClasses.map((cls) =>
        saveSharedSchoolClass(udiseCode, cls).catch((err) => {
          console.warn('Initial class seed skipped:', err);
        })
      )
    );
  } else {
    saveMasterSchoolProfile(
      {
        schoolName: resolvedSchoolName,
        schoolNameOr: resolvedSchoolNameOr,
        udiseCode,
        academicYear: existingRegistry?.academicYear || cleanAcademicYear,
      },
      'school-auth'
    );
  }

  return {
    udiseCode,
    schoolName: resolvedSchoolName,
    isNewSchool,
  };
}

export const SCHOOL_SECTIONS_DOC_ID = 'schoolSections';

export async function saveSharedSchoolSectionsConfig(
  udiseCode: string,
  config: SchoolSectionsCloudConfig
): Promise<void> {
  await saveSharedModuleDoc<SchoolSectionsCloudConfig>(
    udiseCode,
    'moduleState',
    SCHOOL_SECTIONS_DOC_ID,
    {
      enabledSchoolSections: normalizeSchoolSectionsMap(config.enabledSchoolSections),
      subSections: normalizeSubSections(config.subSections),
      updatedAt: config.updatedAt || new Date().toISOString(),
    }
  );
}

export function subscribeSharedSchoolSectionsConfig(
  udiseCode: string,
  onConfig: (config: SchoolSectionsCloudConfig) => void
): Unsubscribe {
  return subscribeSharedModuleDoc<SchoolSectionsCloudConfig>(
    udiseCode,
    'moduleState',
    SCHOOL_SECTIONS_DOC_ID,
    (data) => {
      if (!data || !data.enabledSchoolSections) return;
      onConfig({
        enabledSchoolSections: normalizeSchoolSectionsMap(data.enabledSchoolSections),
        subSections: normalizeSubSections(data.subSections),
        updatedAt: data.updatedAt || new Date().toISOString(),
      });
    }
  );
}

/**
 * Updates shared School Setup profile in both schools/{udise}/config/main and schoolRegistry/{udise}.
 */
export async function updateSharedSchoolProfile(
  udiseCode: string,
  profile: Omit<MasterSchoolProfile, 'updatedAt'>
): Promise<void> {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!auth.currentUser || !isValidUdiseCode(cleanUdise)) return;
  const cleanName = (profile.schoolName || 'School').trim().slice(0, 100);
  const cleanNameOr = (profile.schoolNameOr || cleanName).trim().slice(0, 120);
  const cleanYear = (profile.academicYear || '2026-27').trim().slice(0, 20) || '2026-27';

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'schools', cleanUdise, 'config', 'main'),
    {
      schoolId: cleanUdise,
      nameEn: cleanName,
      nameOr: cleanNameOr,
      taglineEn: 'Teachers & Office Management Workspace',
      taglineOr: 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପରିଚାଳନା',
      academicYear: cleanYear,
      udiseCode: cleanUdise,
      primaryColor: '#065f46',
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  const regRef = doc(db, SCHOOL_REGISTRY_COLLECTION, cleanUdise);
  const regSnap = await getDoc(regRef);
  if (regSnap.exists()) {
    batch.update(regRef, {
      schoolName: cleanName.slice(0, 120),
      schoolNameOr: cleanNameOr.slice(0, 140),
      academicYear: cleanYear,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schools/${cleanUdise}/config/main`);
  }
}

export function subscribeSharedSchoolProfile(
  udiseCode: string,
  onProfile: (profile: MasterSchoolProfile) => void
): Unsubscribe {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!isValidUdiseCode(cleanUdise)) return () => {};
  const path = `schools/${cleanUdise}/config/main`;
  return onSnapshot(
    doc(db, 'schools', cleanUdise, 'config', 'main'),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const profile: MasterSchoolProfile = {
        schoolName: String(d.nameEn || 'School').trim(),
        schoolNameOr: typeof d.nameOr === 'string' ? d.nameOr.trim() : '',
        udiseCode: String(d.udiseCode || cleanUdise).trim(),
        academicYear: String(d.academicYear || '2026-27').trim(),
        updatedAt: new Date().toISOString(),
      };
      onProfile(profile);
    },
    (err) => {
      console.warn(`Shared school profile listener (${path}):`, err.message);
    }
  );
}

export function subscribeSharedSchoolStaff(
  udiseCode: string,
  onStaff: (members: SchoolStaffMember[]) => void
): Unsubscribe {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!isValidUdiseCode(cleanUdise)) return () => {};
  const q = query(collection(db, 'schools', cleanUdise, 'users'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const members: SchoolStaffMember[] = [];
      snap.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        members.push({
          uid: String(data.uid || d.id),
          schoolId: String(data.schoolId || cleanUdise),
          role:
            data.role === 'admin' || data.role === 'developer' || data.role === 'student'
              ? data.role
              : 'teacher',
          displayName: String(data.displayName || 'Teacher'),
          designation: typeof data.designation === 'string' ? data.designation : undefined,
          email: typeof data.email === 'string' ? data.email : undefined,
          phone: typeof data.phone === 'string' ? data.phone : undefined,
          active: data.active !== false,
          suspended: data.suspended === true,
        });
      });
      onStaff(members);
    },
    (err) => {
      console.warn('Shared staff list listener:', err.message);
    }
  );
}

export function sortRosterStudents(students: OmrRosterStudent[]): OmrRosterStudent[] {
  return [...students].sort((a, b) => {
    const numA = parseInt(String(a.rollNumber || '').replace(/\D/g, ''), 10);
    const numB = parseInt(String(b.rollNumber || '').replace(/\D/g, ''), 10);
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) return numA - numB;
    const rollCmp = String(a.rollNumber || '').localeCompare(String(b.rollNumber || ''), undefined, {
      numeric: true,
    });
    if (rollCmp !== 0) return rollCmp;
    return String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      sensitivity: 'base',
    });
  });
}

/**
 * Real-time authoritative listener for schools/{udiseCode}/classes.
 * Deletions propagate instantly because this emits the exact cloud list (no stale union merge).
 */
export function subscribeSharedSchoolClasses(
  udiseCode: string,
  onClasses: (classes: OmrClassSection[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!isValidUdiseCode(cleanUdise)) return () => {};
  const q = query(collection(db, 'schools', cleanUdise, 'classes'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const classes: OmrClassSection[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const rawStudents = Array.isArray(d.students) ? d.students : [];
        const students: OmrRosterStudent[] = rawStudents
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((s) => ({
            id: String(s.id || s.uid || `st-${Math.random().toString(36).slice(2, 8)}`),
            uid: typeof s.uid === 'string' ? s.uid : undefined,
            userId: typeof s.userId === 'string' ? s.userId : undefined,
            schoolId: cleanUdise,
            rollNumber: String(s.rollNumber || '').trim(),
            name: String(s.name || '').trim(),
            guardianName: typeof s.guardianName === 'string' ? s.guardianName : undefined,
            parentContact: typeof s.parentContact === 'string' ? s.parentContact : undefined,
            admissionNo: typeof s.admissionNo === 'string' ? s.admissionNo : undefined,
          }))
          .filter((s) => s.name.length > 0);

        const rd = d.rollDigits;
        classes.push({
          id: String(d.classId || docSnap.id),
          schoolId: cleanUdise,
          className: String(d.className || docSnap.id).trim(),
          section: String(d.section || 'A').trim(),
          academicYear: String(d.academicYear || '2026-27').trim(),
          rollDigits: rd === 2 || rd === 4 || rd === 5 ? rd : 3,
          students: sortRosterStudents(students),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      });

      classes.sort((a, b) =>
        `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
          numeric: true,
        })
      );
      onClasses(classes, snap.metadata.fromCache);
    },
    (err) => {
      console.warn('Shared school classes listener error:', err.message);
      onError?.(err);
    }
  );
}

export async function saveSharedSchoolClass(
  udiseCode: string,
  cls: OmrClassSection
): Promise<void> {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!auth.currentUser || !isValidUdiseCode(cleanUdise)) return;
  const safeClassId = sanitizeFirestoreKey(cls.id);
  const path = `schools/${cleanUdise}/classes/${safeClassId}`;
  const cleanStudents = sortRosterStudents(cls.students)
    .slice(0, 300)
    .map((s) => {
      const row: Record<string, string> = {
        id: String(s.id || s.uid || `st-${Date.now()}`).slice(0, 128),
        rollNumber: String(s.rollNumber || '').trim().slice(0, 24),
        name: String(s.name || '').trim().slice(0, 120),
      };
      if (s.uid) row.uid = String(s.uid).slice(0, 128);
      if (s.userId) row.userId = String(s.userId).slice(0, 64);
      if (s.admissionNo) row.admissionNo = String(s.admissionNo).slice(0, 64);
      if (s.guardianName) row.guardianName = String(s.guardianName).slice(0, 120);
      if (s.parentContact) row.parentContact = String(s.parentContact).slice(0, 24);
      return row;
    });

  try {
    await setDoc(doc(db, 'schools', cleanUdise, 'classes', safeClassId), {
      schoolId: cleanUdise,
      classId: safeClassId,
      className: String(cls.className || 'Class').trim().slice(0, 60),
      section: String(cls.section || 'A').trim().slice(0, 20),
      academicYear: String(cls.academicYear || '2026-27').trim().slice(0, 20),
      rollDigits: cls.rollDigits === 2 || cls.rollDigits === 4 || cls.rollDigits === 5 ? cls.rollDigits : 3,
      students: cleanStudents,
      updatedByUid: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSharedSchoolClass(
  udiseCode: string,
  classId: string
): Promise<void> {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!auth.currentUser || !isValidUdiseCode(cleanUdise) || !classId) return;
  const safeClassId = sanitizeFirestoreKey(classId);
  const path = `schools/${cleanUdise}/classes/${safeClassId}`;
  try {
    await deleteDoc(doc(db, 'schools', cleanUdise, 'classes', safeClassId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Fetches existing classes once (useful during initial migration / empty check).
 */
export async function fetchSharedSchoolClassesOnce(udiseCode: string): Promise<number> {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!auth.currentUser || !isValidUdiseCode(cleanUdise)) return 0;
  try {
    const snap = await getDocs(query(collection(db, 'schools', cleanUdise, 'classes'), limit(5)));
    return snap.size;
  } catch {
    return 0;
  }
}

/**
 * Writes a shared real-time JSON state doc under schools/{udiseCode}/{subcollection}/{docId}.
 * Enforces max payload length (< 880 KB) for Firestore's 1 MiB document ceiling.
 */
export async function saveSharedModuleDoc<T>(
  udiseCode: string,
  subcollection: SharedModuleSubcollection,
  docId: string,
  payload: T
): Promise<void> {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!auth.currentUser || !isValidUdiseCode(cleanUdise)) return;
  const safeDocId = sanitizeFirestoreKey(docId);
  const serialized = JSON.stringify(payload);
  if (serialized.length > 880_000) {
    console.warn(`Shared module doc ${subcollection}/${safeDocId} exceeded 880KB limit; skipped sync.`);
    return;
  }
  const path = `schools/${cleanUdise}/${subcollection}/${safeDocId}`;
  try {
    await setDoc(doc(db, 'schools', cleanUdise, subcollection, safeDocId), {
      schoolId: cleanUdise,
      docKey: safeDocId,
      payloadJson: serialized,
      updatedByUid: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn(`Shared module write skipped (${path}):`, err instanceof Error ? err.message : err);
  }
}

export function subscribeSharedModuleDoc<T>(
  udiseCode: string,
  subcollection: SharedModuleSubcollection,
  docId: string,
  onData: (data: T, meta: { updatedByUid: string; fromCache: boolean }) => void
): Unsubscribe {
  const cleanUdise = sanitizeUdiseInput(udiseCode);
  if (!isValidUdiseCode(cleanUdise)) return () => {};
  const safeDocId = sanitizeFirestoreKey(docId);
  return onSnapshot(
    doc(db, 'schools', cleanUdise, subcollection, safeDocId),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      if (typeof d.payloadJson !== 'string') return;
      try {
        const parsed = JSON.parse(d.payloadJson) as T;
        onData(parsed, {
          updatedByUid: String(d.updatedByUid || ''),
          fromCache: snap.metadata.fromCache,
        });
      } catch {
        // ignore corrupted payload
      }
    },
    (err) => {
      console.warn(`Shared module listener (${subcollection}/${safeDocId}):`, err.message);
    }
  );
}
