import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type {
  AttendanceDailyRecord,
  OmrClassSection,
  OmrRosterStudent,
} from '../types';
import {
  broadcastEcosystemSync,
  normalizeClassId,
  normalizeRollKey,
} from './schoolMasterSync';

export type EvaluationType = 'OMR' | 'SUBJECTIVE';

export interface UnifiedEvaluationResult {
  id: string;
  schoolId: string;
  studentUid: string;
  userId?: string;
  rollNo: string;
  studentName: string;
  class: string;
  section: string;
  classSectionId: string;
  subject: string;
  examId: string;
  examTitle: string;
  type: EvaluationType;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  timestamp: string;
}

const ATTENDANCE_RECORDS_KEY = 'sahayata_hub_attendance_records_v1';
const UNIFIED_EVALS_STORAGE_KEY = 'sahayata_hub_unified_evals_v1';

/**
 * Sorts students cleanly by numeric Roll No ascending, then Full Name ascending.
 */
export function sortStudentsByRollAndName<
  T extends { rollNumber?: string; rollNo?: string; name?: string }
>(students: T[]): T[] {
  return [...students].sort((a, b) => {
    const rawA = String(a.rollNumber ?? a.rollNo ?? '').trim();
    const rawB = String(b.rollNumber ?? b.rollNo ?? '').trim();
    const numA = parseInt(rawA.replace(/\D/g, ''), 10);
    const numB = parseInt(rawB.replace(/\D/g, ''), 10);
    const hasA = Number.isFinite(numA);
    const hasB = Number.isFinite(numB);

    if (hasA && hasB && numA !== numB) return numA - numB;
    if (hasA && !hasB) return -1;
    if (!hasA && hasB) return 1;

    const rollCmp = rawA.localeCompare(rawB, undefined, { numeric: true, sensitivity: 'base' });
    if (rollCmp !== 0) return rollCmp;

    return String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, {
      sensitivity: 'base',
    });
  });
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getStudentTodayAttendanceStatusMap(
  classId: string,
  className: string,
  section = 'A',
  dateIso = getLocalTodayIso()
): Map<string, 'Present' | 'Absent' | 'Late' | 'Excused'> {
  const out = new Map<string, 'Present' | 'Absent' | 'Late' | 'Excused'>();
  if (typeof window === 'undefined') return out;
  try {
    const raw = window.localStorage.getItem(ATTENDANCE_RECORDS_KEY);
    if (!raw) return out;
    const records = JSON.parse(raw) as AttendanceDailyRecord[];
    if (!Array.isArray(records)) return out;

    const normCls = className.trim().toLowerCase();
    const normSec = (section || 'A').trim().toLowerCase();
    const matched = records.find(
      (r) =>
        r.date === dateIso &&
        (r.classId === classId ||
          (r.grade.trim().toLowerCase() === normCls &&
            (r.section || 'A').trim().toLowerCase() === normSec))
    );
    if (!matched || !Array.isArray(matched.entries)) return out;

    for (const entry of matched.entries) {
      const statusUpper = String(entry.status || '').toUpperCase();
      const normalizedStatus =
        statusUpper === 'PRESENT'
          ? 'Present'
          : statusUpper === 'ABSENT'
          ? 'Absent'
          : statusUpper === 'LATE'
          ? 'Late'
          : 'Excused';
      if (entry.studentId) out.set(`id:${entry.studentId}`, normalizedStatus);
      const rollKey = normalizeRollKey(entry.rollNumber);
      if (rollKey) out.set(`roll:${rollKey}`, normalizedStatus);
    }
  } catch {
    // Non-fatal fallback
  }
  return out;
}

export function sanitizeFirestoreDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export function buildUnifiedEvaluationDocId(
  type: EvaluationType,
  examId: string,
  studentKey: string
): string {
  return sanitizeFirestoreDocId(`${type.toLowerCase()}_${examId}_${studentKey}`);
}

export function loadLocalUnifiedEvaluations(schoolId?: string): UnifiedEvaluationResult[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(UNIFIED_EVALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const list = parsed as UnifiedEvaluationResult[];
    return schoolId ? list.filter((item) => !item.schoolId || item.schoolId === schoolId) : list;
  } catch {
    return [];
  }
}

function saveLocalUnifiedEvaluation(entry: UnifiedEvaluationResult): void {
  if (typeof window === 'undefined') return;
  try {
    const all = loadLocalUnifiedEvaluations();
    const idx = all.findIndex((x) => x.id === entry.id);
    if (idx >= 0) {
      all[idx] = entry;
    } else {
      all.unshift(entry);
    }
    window.localStorage.setItem(UNIFIED_EVALS_STORAGE_KEY, JSON.stringify(all.slice(0, 1000)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Bi-directional result sync: persists an OMR or Subjective score directly under
 * schools/{schoolId}/evaluationResults/{resultId} + local mirror + ecosystem broadcast.
 */
export async function saveUnifiedEvaluationResult(
  input: Omit<UnifiedEvaluationResult, 'id' | 'percentage' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
  }
): Promise<UnifiedEvaluationResult> {
  const safeSchoolId = sanitizeFirestoreDocId(input.schoolId || 'default-school');
  const safeStudentUid = String(input.studentUid || input.userId || input.rollNo || 'unknown').trim();
  const safeExamId = String(input.examId || input.examTitle || 'exam').trim();
  const id = sanitizeFirestoreDocId(
    input.id || buildUnifiedEvaluationDocId(input.type, safeExamId, safeStudentUid)
  );
  const maxMarks = Number.isFinite(input.maxMarks) && input.maxMarks > 0 ? input.maxMarks : 1;
  const marksObtained = Number.isFinite(input.marksObtained)
    ? Math.max(0, Math.round(input.marksObtained * 100) / 100)
    : 0;
  const percentage = Math.max(0, Math.min(100, Math.round((marksObtained / maxMarks) * 1000) / 10));
  const timestamp = input.timestamp || new Date().toISOString();

  const record: UnifiedEvaluationResult = {
    id,
    schoolId: safeSchoolId,
    studentUid: safeStudentUid.slice(0, 128),
    userId: input.userId ? String(input.userId).trim().slice(0, 64) : undefined,
    rollNo: String(input.rollNo || '').trim().slice(0, 24),
    studentName: String(input.studentName || 'Student').trim().slice(0, 120),
    class: String(input.class || '').trim().slice(0, 40),
    section: String(input.section || 'A').trim().slice(0, 16),
    classSectionId: String(input.classSectionId || '').trim().slice(0, 128),
    subject: String(input.subject || 'General').trim().slice(0, 80),
    examId: safeExamId.slice(0, 128),
    examTitle: String(input.examTitle || 'Assessment').trim().slice(0, 140),
    type: input.type,
    marksObtained,
    maxMarks,
    percentage,
    timestamp,
  };

  saveLocalUnifiedEvaluation(record);
  broadcastEcosystemSync(input.type === 'OMR' ? 'omr' : 'subjective', {
    source: `unified-eval-${input.type.toLowerCase()}`,
    classId: record.classSectionId,
    className: record.class,
  });

  if (auth.currentUser && safeSchoolId) {
    try {
      const ref = doc(db, 'schools', safeSchoolId, 'evaluationResults', id);
      const payload: Record<string, unknown> = {
        schoolId: record.schoolId,
        studentUid: record.studentUid,
        rollNo: record.rollNo,
        studentName: record.studentName,
        class: record.class,
        section: record.section,
        classSectionId: record.classSectionId,
        subject: record.subject,
        examId: record.examId,
        examTitle: record.examTitle,
        type: record.type,
        marksObtained: record.marksObtained,
        maxMarks: record.maxMarks,
        percentage: record.percentage,
        timestamp: record.timestamp,
        updatedByUid: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      };
      if (record.userId) payload.userId = record.userId;
      await setDoc(ref, payload, { merge: true });
    } catch {
      // Non-fatal: local cache + teacher-scoped collections still preserve data
    }
  }

  return record;
}

export async function saveSchoolClassToFirestore(
  schoolId: string,
  cls: OmrClassSection
): Promise<void> {
  if (!auth.currentUser || !schoolId) return;
  const safeSchoolId = sanitizeFirestoreDocId(schoolId);
  const safeClassId = sanitizeFirestoreDocId(cls.id);
  const ref = doc(db, 'schools', safeSchoolId, 'classes', safeClassId);
  const sortedStudents = sortStudentsByRollAndName(cls.students).slice(0, 300).map((s) => {
    const out: Record<string, string> = {
      id: String(s.id || s.uid || '').slice(0, 128),
      rollNumber: String(s.rollNumber || '').slice(0, 24),
      name: String(s.name || '').slice(0, 120),
    };
    if (s.uid) out.uid = String(s.uid).slice(0, 128);
    if (s.userId) out.userId = String(s.userId).slice(0, 64);
    if (s.admissionNo) out.admissionNo = String(s.admissionNo).slice(0, 64);
    if (s.guardianName) out.guardianName = String(s.guardianName).slice(0, 120);
    if (s.parentContact) out.parentContact = String(s.parentContact).slice(0, 24);
    return out;
  });

  await setDoc(
    ref,
    {
      schoolId: safeSchoolId,
      classId: safeClassId,
      className: String(cls.className || '').trim().slice(0, 60),
      section: String(cls.section || 'A').trim().slice(0, 20),
      academicYear: String(cls.academicYear || '2026-27').trim().slice(0, 20),
      rollDigits: cls.rollDigits === 2 || cls.rollDigits === 4 || cls.rollDigits === 5 ? cls.rollDigits : 3,
      students: sortedStudents,
      updatedByUid: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function deleteSchoolClassFromFirestore(
  schoolId: string,
  classId: string
): Promise<void> {
  if (!auth.currentUser || !schoolId || !classId) return;
  const ref = doc(
    db,
    'schools',
    sanitizeFirestoreDocId(schoolId),
    'classes',
    sanitizeFirestoreDocId(classId)
  );
  await deleteDoc(ref);
}

export interface SchoolStudentUserRecord {
  uid: string;
  userId?: string;
  schoolId: string;
  displayName: string;
  rollNo: string;
  className: string;
  section: string;
  parentContact?: string;
  guardianName?: string;
}

/**
 * Subscribes to live Firestore Master Data:
 * - schools/{schoolId}/classes
 * - users where role == 'student' && schoolId == currentSchoolId
 */
export function subscribeSchoolMasterStudentsAndClasses(
  schoolId: string,
  onUpdate: (data: {
    classes: OmrClassSection[];
    studentUsers: SchoolStudentUserRecord[];
  }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const safeSchoolId = sanitizeFirestoreDocId(schoolId);
  let latestClasses: OmrClassSection[] = [];
  let latestStudents: SchoolStudentUserRecord[] = [];

  const emit = () => {
    onUpdate({ classes: latestClasses, studentUsers: latestStudents });
  };

  const classesRef = collection(db, 'schools', safeSchoolId, 'classes');
  const unsubClasses = onSnapshot(
    classesRef,
    (snap) => {
      const next: OmrClassSection[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const className = String(d.className || '').trim();
        if (!className) return;
        const section = String(d.section || 'A').trim() || 'A';
        const rawStudents = Array.isArray(d.students) ? d.students : [];
        const students: OmrRosterStudent[] = rawStudents
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const s = item as Record<string, unknown>;
            const name = String(s.name || '').trim();
            if (!name) return null;
            const uid = s.uid ? String(s.uid) : undefined;
            const userId = s.userId ? String(s.userId) : s.admissionNo ? String(s.admissionNo) : undefined;
            return {
              id: String(s.id || uid || `st-${Date.now()}`),
              uid,
              userId,
              schoolId: safeSchoolId,
              rollNumber: String(s.rollNumber || '').trim(),
              name,
              admissionNo: s.admissionNo ? String(s.admissionNo) : userId,
              guardianName: s.guardianName ? String(s.guardianName) : undefined,
              parentContact: s.parentContact ? String(s.parentContact) : undefined,
            } as OmrRosterStudent;
          })
          .filter((x): x is OmrRosterStudent => Boolean(x));

        const rd = Number(d.rollDigits);
        const rollDigits: 2 | 3 | 4 | 5 = rd === 2 || rd === 4 || rd === 5 ? rd : 3;
        next.push({
          id: docSnap.id,
          schoolId: safeSchoolId,
          className,
          section,
          academicYear: String(d.academicYear || '2026-27'),
          rollDigits,
          students: sortStudentsByRollAndName(students),
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
          updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : new Date().toISOString(),
        });
      });
      latestClasses = next;
      emit();
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error('Failed to sync school classes.'));
    }
  );

  const usersQuery = query(
    collection(db, 'users'),
    where('schoolId', '==', schoolId),
    where('role', '==', 'student')
  );
  const unsubUsers = onSnapshot(
    usersQuery,
    (snap) => {
      const next: SchoolStudentUserRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const displayName = String(d.fullName || d.displayName || '').trim();
        const className = String(d.class || d.grade || '').trim();
        if (!displayName || !className) return;
        next.push({
          uid: docSnap.id,
          userId: d.userId ? String(d.userId).trim() : undefined,
          schoolId: String(d.schoolId || schoolId),
          displayName,
          rollNo: String(d.rollNo || '').trim(),
          className,
          section: String(d.section || 'A').trim() || 'A',
          parentContact: d.parentContact ? String(d.parentContact) : undefined,
          guardianName: d.guardianName ? String(d.guardianName) : undefined,
        });
      });
      latestStudents = next;
      emit();
    },
    () => {
      // Non-fatal: permission may be denied until school roles/rules propagate
    }
  );

  return () => {
    unsubClasses();
    unsubUsers();
  };
}

/**
 * Merges base rosters (filtered to schoolId), Firestore school classes, and
 * Firestore student user profiles into one canonical, sorted Master Roster list.
 */
export function mergeMasterRostersWithFirestore(
  schoolId: string,
  baseRosters: OmrClassSection[],
  firestoreClasses: OmrClassSection[],
  studentUsers: SchoolStudentUserRecord[]
): OmrClassSection[] {
  const byKey = new Map<string, OmrClassSection>();
  const makeClassKey = (clsName: string, sec: string) =>
    `${clsName.trim().toLowerCase()}::${(sec || 'A').trim().toLowerCase()}`;

  const mergeStudentList = (
    existing: OmrRosterStudent[],
    incoming: OmrRosterStudent[]
  ): OmrRosterStudent[] => {
    const merged: OmrRosterStudent[] = existing.map((s) => ({ ...s, schoolId }));
    for (const stu of incoming) {
      const rollKey = normalizeRollKey(stu.rollNumber);
      const userIdKey = (stu.userId || stu.admissionNo || '').trim().toLowerCase();
      const idx = merged.findIndex(
        (m) =>
          (stu.uid && (m.uid === stu.uid || m.id === stu.uid)) ||
          (stu.id && m.id === stu.id) ||
          (userIdKey &&
            (m.userId || m.admissionNo || '').trim().toLowerCase() === userIdKey) ||
          (rollKey && normalizeRollKey(m.rollNumber) === rollKey)
      );
      if (idx >= 0) {
        merged[idx] = {
          ...merged[idx],
          uid: stu.uid || merged[idx].uid,
          userId: stu.userId || merged[idx].userId || stu.admissionNo || merged[idx].admissionNo,
          admissionNo: stu.admissionNo || merged[idx].admissionNo || stu.userId || merged[idx].userId,
          name: stu.name || merged[idx].name,
          rollNumber: stu.rollNumber || merged[idx].rollNumber,
          guardianName: stu.guardianName || merged[idx].guardianName,
          parentContact: stu.parentContact || merged[idx].parentContact,
          schoolId,
        };
      } else {
        merged.push({ ...stu, schoolId });
      }
    }
    return sortStudentsByRollAndName(merged);
  };

  // 1. Local/teacher base rosters scoped to current schoolId (legacy untagged kept)
  for (const cls of baseRosters) {
    if (cls.schoolId && cls.schoolId !== schoolId) continue;
    const key = makeClassKey(cls.className, cls.section);
    const existing = byKey.get(key);
    if (existing) {
      existing.students = mergeStudentList(existing.students, cls.students);
    } else {
      byKey.set(key, {
        ...cls,
        schoolId,
        students: sortStudentsByRollAndName(cls.students.map((s) => ({ ...s, schoolId }))),
      });
    }
  }

  // 2. Merge Firestore schools/{schoolId}/classes
  for (const cls of firestoreClasses) {
    const key = makeClassKey(cls.className, cls.section);
    const existing = byKey.get(key);
    if (existing) {
      existing.students = mergeStudentList(existing.students, cls.students);
      existing.rollDigits = cls.rollDigits || existing.rollDigits;
      existing.academicYear = cls.academicYear || existing.academicYear;
      existing.updatedAt = cls.updatedAt || existing.updatedAt;
    } else {
      byKey.set(key, {
        ...cls,
        schoolId,
        students: sortStudentsByRollAndName(cls.students.map((s) => ({ ...s, schoolId }))),
      });
    }
  }

  // 3. Merge Firestore users (role === 'student', schoolId === currentSchoolId)
  const now = new Date().toISOString();
  for (const stu of studentUsers) {
    if (stu.schoolId && stu.schoolId !== schoolId) continue;
    const key = makeClassKey(stu.className, stu.section);
    let target = byKey.get(key);
    if (!target) {
      target = {
        id: normalizeClassId(stu.className, stu.section),
        schoolId,
        className: stu.className,
        section: stu.section || 'A',
        academicYear: '2026-27',
        rollDigits: 3,
        students: [],
        createdAt: now,
        updatedAt: now,
      };
      byKey.set(key, target);
    }
    target.students = mergeStudentList(target.students, [
      {
        id: stu.uid,
        uid: stu.uid,
        userId: stu.userId,
        admissionNo: stu.userId,
        schoolId,
        rollNumber: stu.rollNo || String(target.students.length + 1),
        name: stu.displayName,
        guardianName: stu.guardianName,
        parentContact: stu.parentContact,
      },
    ]);
  }

  return Array.from(byKey.values()).sort((a, b) =>
    `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
      numeric: true,
    })
  );
}
