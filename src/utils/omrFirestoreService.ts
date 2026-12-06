import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  OmrBatchRecord,
  OmrBreakdownRow,
  OmrClassSection,
  OmrExam,
  OmrRosterMatchStatus,
  OmrRosterStudent,
  OmrSetCode,
  RollDigitCount,
} from '../types';
import { clampRollDigits, formatRollDigits } from './omrRosterStore';
import {
  clampExamQuestionCount,
  normalizeExamDate,
  normalizeSetCode,
  sanitizeAnswerKeys,
} from './omrExamStore';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (cleaned.length >= 1 && SAFE_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function truncateStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length >= 10) {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeBreakdown(breakdown: OmrBreakdownRow[]): Array<Record<string, unknown>> {
  return breakdown.slice(0, 100).map((row) => {
    const clean: Record<string, unknown> = {
      questionNumber: Math.max(1, Math.min(100, Math.round(row.questionNumber))),
      markedOption: truncateStr(row.markedOption, 16) || 'BLANK',
      correctOption: truncateStr(row.correctOption, 16) || '-',
      status: row.status,
      marksAwarded: Number.isFinite(row.marksAwarded) ? row.marksAwarded : 0,
    };
    if (row.originalMarkedOption) {
      clean.originalMarkedOption = truncateStr(row.originalMarkedOption, 16);
    }
    if (typeof row.isOverridden === 'boolean') {
      clean.isOverridden = row.isOverridden;
    }
    if (typeof row.isStudentGrace === 'boolean') {
      clean.isStudentGrace = row.isStudentGrace;
    }
    return clean;
  });
}

/**
 * Ensures the signed-in teacher's root profile document `/teachers/{uid}` exists.
 * Required by Firestore security rules Master Gate before creating classes or OMR results.
 */
export async function ensureTeacherProfile(user: User): Promise<void> {
  const uid = user.uid;
  const path = `teachers/${uid}`;
  const ref = doc(db, 'teachers', uid);

  try {
    const snap = await getDoc(ref);
    const displayName = truncateStr(user.displayName || user.email?.split('@')[0] || 'Teacher', 120) || 'Teacher';
    const email = truncateStr(user.email || `${uid}@teacher.local`, 180);
    const photoURL = truncateStr(user.photoURL || '', 500);

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else {
      const existing = snap.data();
      const needsUpdate =
        existing.displayName !== displayName ||
        existing.email !== email ||
        (photoURL && existing.photoURL !== photoURL);
      if (needsUpdate) {
        const patch: Record<string, unknown> = {
          displayName,
          email,
          updatedAt: serverTimestamp(),
        };
        if (photoURL) patch.photoURL = photoURL;
        await updateDoc(ref, patch);
      }
    }
  } catch (error) {
    // When completely offline on an already-cached returning session, ignore offline fetch errors
    if (error instanceof Error && error.message.toLowerCase().includes('offline')) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Subscribes in real-time (with IndexedDB offline cache support) to all Classes & Sections
 * and their `students` subcollections under `/teachers/{teacherId}`.
 */
export function subscribeTeacherClassesWithStudents(
  teacherId: string,
  onUpdate: (classes: OmrClassSection[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const classesPath = `teachers/${teacherId}/classes`;
  const classesQuery = query(
    collection(db, 'teachers', teacherId, 'classes'),
    where('teacherId', '==', teacherId)
  );

  const classMetaMap = new Map<string, Omit<OmrClassSection, 'students'>>();
  const studentsMap = new Map<string, OmrRosterStudent[]>();
  const studentUnsubs = new Map<string, Unsubscribe>();
  let latestFromCache = false;

  const emitCombined = () => {
    const combined: OmrClassSection[] = Array.from(classMetaMap.values())
      .map((meta) => ({
        ...meta,
        students: [...(studentsMap.get(meta.id) || [])].sort((a, b) =>
          a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
        ),
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    onUpdate(combined, latestFromCache);
  };

  const unsubClasses = onSnapshot(
    classesQuery,
    { includeMetadataChanges: true },
    (snapshot) => {
      latestFromCache = snapshot.metadata.fromCache;
      const liveIds = new Set<string>();

      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        const classId = docSnap.id;
        liveIds.add(classId);

        classMetaMap.set(classId, {
          id: classId,
          className: truncateStr(d.className, 60) || 'Class',
          section: truncateStr(d.section, 20) || 'A',
          academicYear: truncateStr(d.academicYear, 20) || '2026-27',
          rollDigits: clampRollDigits(d.rollDigits),
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        });

        // Attach student subcollection listener once per class
        if (!studentUnsubs.has(classId)) {
          const studentsPath = `teachers/${teacherId}/classes/${classId}/students`;
          const studentsQuery = query(
            collection(db, 'teachers', teacherId, 'classes', classId, 'students'),
            where('teacherId', '==', teacherId),
            where('classId', '==', classId)
          );
          const unsubStudents = onSnapshot(
            studentsQuery,
            (stuSnap) => {
              const list: OmrRosterStudent[] = stuSnap.docs.map((sDoc) => {
                const sd = sDoc.data();
                const guardianName = truncateStr(sd.guardianName, 120);
                const parentContact = truncateStr(sd.parentContact, 24);
                return {
                  id: sDoc.id,
                  rollNumber: truncateStr(sd.rollNumber, 10),
                  name: truncateStr(sd.name, 120),
                  ...(guardianName ? { guardianName } : {}),
                  ...(parentContact ? { parentContact } : {}),
                };
              });
              studentsMap.set(classId, list);
              emitCombined();
            },
            (err) => {
              try {
                handleFirestoreError(err, OperationType.LIST, studentsPath);
              } catch (wrapped) {
                if (onError && wrapped instanceof Error) onError(wrapped);
              }
            }
          );
          studentUnsubs.set(classId, unsubStudents);
        }
      });

      // Clean up listeners for deleted classes
      for (const existingId of Array.from(classMetaMap.keys())) {
        if (!liveIds.has(existingId)) {
          classMetaMap.delete(existingId);
          studentsMap.delete(existingId);
          const unsub = studentUnsubs.get(existingId);
          if (unsub) {
            unsub();
            studentUnsubs.delete(existingId);
          }
        }
      }

      emitCombined();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, classesPath);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );

  return () => {
    unsubClasses();
    studentUnsubs.forEach((u) => u());
    studentUnsubs.clear();
  };
}

/**
 * Computes and commits the exact minimal Firestore diff (classes + students subcollections)
 * using atomic batched writes, strictly conforming to `firebase-blueprint.json` & `firestore.rules`.
 */
export async function syncTeacherClassesDiffToFirestore(
  teacherId: string,
  prevClasses: OmrClassSection[],
  nextClasses: OmrClassSection[]
): Promise<void> {
  const prevMap = new Map(prevClasses.map((c) => [c.id, c]));
  const nextMap = new Map(nextClasses.map((c) => [c.id, c]));

  type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];

  // 1. Deleted classes (delete child student docs first, then class doc)
  for (const prevCls of prevClasses) {
    if (!nextMap.has(prevCls.id)) {
      const classId = sanitizeDocId(prevCls.id, 'cls');
      for (const stu of prevCls.students) {
        const stuId = sanitizeDocId(stu.id, 'stu');
        ops.push((b) =>
          b.delete(doc(db, 'teachers', teacherId, 'classes', classId, 'students', stuId))
        );
      }
      // Also check any stray students in cache/server if local list was incomplete
      try {
        const existingStuSnap = await getDocs(
          query(
            collection(db, 'teachers', teacherId, 'classes', classId, 'students'),
            where('teacherId', '==', teacherId),
            where('classId', '==', classId)
          )
        );
        const alreadyQueued = new Set(prevCls.students.map((s) => sanitizeDocId(s.id, 'stu')));
        existingStuSnap.docs.forEach((sDoc) => {
          if (!alreadyQueued.has(sDoc.id)) {
            ops.push((b) => b.delete(sDoc.ref));
          }
        });
      } catch {
        // Offline or already empty
      }
      ops.push((b) => b.delete(doc(db, 'teachers', teacherId, 'classes', classId)));
    }
  }

  // 2. Created or Updated classes + Student subcollection diffs
  for (const nextCls of nextClasses) {
    const classId = sanitizeDocId(nextCls.id, 'cls');
    const prevCls = prevMap.get(nextCls.id);
    const rollDigits: RollDigitCount = clampRollDigits(nextCls.rollDigits);
    const className = truncateStr(nextCls.className, 60) || 'Class';
    const section = truncateStr(nextCls.section, 20) || 'A';
    const academicYear = truncateStr(nextCls.academicYear || '', 20);
    const boundedStudents = nextCls.students.slice(0, 500);
    const classRef = doc(db, 'teachers', teacherId, 'classes', classId);

    if (!prevCls) {
      // Create new class doc
      const classPayload: Record<string, unknown> = {
        teacherId,
        className,
        section,
        rollDigits,
        studentCount: boundedStudents.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (academicYear) classPayload.academicYear = academicYear;
      ops.push((b) => b.set(classRef, classPayload));

      // Create all students in this new class atomically (ownsParentClassAfter supports same-batch)
      for (const stu of boundedStudents) {
        const stuId = sanitizeDocId(stu.id, 'stu');
        const rollDigitsOnly = formatRollDigits(stu.rollNumber, rollDigits).replace(/\D/g, '') || '01';
        const stuRef = doc(db, 'teachers', teacherId, 'classes', classId, 'students', stuId);
        const cleanGuardian = truncateStr(stu.guardianName, 120);
        const cleanContact = truncateStr(stu.parentContact, 24);
        const stuPayload: Record<string, unknown> = {
          teacherId,
          classId,
          rollNumber: rollDigitsOnly.slice(0, 10),
          name: truncateStr(stu.name, 120) || 'Student',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanGuardian) stuPayload.guardianName = cleanGuardian;
        if (cleanContact) stuPayload.parentContact = cleanContact;
        ops.push((b) => b.set(stuRef, stuPayload));
      }
    } else {
      // Check if class metadata or studentCount changed
      const metaChanged =
        prevCls.className !== nextCls.className ||
        prevCls.section !== nextCls.section ||
        (prevCls.academicYear || '') !== (nextCls.academicYear || '') ||
        prevCls.rollDigits !== nextCls.rollDigits ||
        prevCls.students.length !== boundedStudents.length;

      if (metaChanged) {
        const patch: Record<string, unknown> = {
          className,
          section,
          rollDigits,
          studentCount: boundedStudents.length,
          updatedAt: serverTimestamp(),
        };
        if (academicYear) patch.academicYear = academicYear;
        ops.push((b) => b.update(classRef, patch));
      }

      // Student subcollection diff
      const prevStuMap = new Map(prevCls.students.map((s) => [s.id, s]));
      const nextStuMap = new Map(boundedStudents.map((s) => [s.id, s]));

      for (const prevStu of prevCls.students) {
        if (!nextStuMap.has(prevStu.id)) {
          const stuId = sanitizeDocId(prevStu.id, 'stu');
          ops.push((b) =>
            b.delete(doc(db, 'teachers', teacherId, 'classes', classId, 'students', stuId))
          );
        }
      }

      for (const nextStu of boundedStudents) {
        const stuId = sanitizeDocId(nextStu.id, 'stu');
        const prevStu = prevStuMap.get(nextStu.id);
        const rollDigitsOnly =
          formatRollDigits(nextStu.rollNumber, rollDigits).replace(/\D/g, '') || '01';
        const cleanName = truncateStr(nextStu.name, 120) || 'Student';
        const stuRef = doc(db, 'teachers', teacherId, 'classes', classId, 'students', stuId);

        const cleanGuardian = truncateStr(nextStu.guardianName, 120);
        const cleanContact = truncateStr(nextStu.parentContact, 24);

        if (!prevStu) {
          const stuPayload: Record<string, unknown> = {
            teacherId,
            classId,
            rollNumber: rollDigitsOnly.slice(0, 10),
            name: cleanName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (cleanGuardian) stuPayload.guardianName = cleanGuardian;
          if (cleanContact) stuPayload.parentContact = cleanContact;
          ops.push((b) => b.set(stuRef, stuPayload));
        } else if (
          prevStu.rollNumber !== nextStu.rollNumber ||
          prevStu.name !== nextStu.name ||
          (prevStu.parentContact || '') !== cleanContact ||
          (prevStu.guardianName || '') !== cleanGuardian
        ) {
          const stuPatch: Record<string, unknown> = {
            rollNumber: rollDigitsOnly.slice(0, 10),
            name: cleanName,
            parentContact: cleanContact,
            guardianName: cleanGuardian,
            updatedAt: serverTimestamp(),
          };
          ops.push((b) => b.update(stuRef, stuPatch));
        }
      }
    }
  }

  if (ops.length === 0) return;

  // Commit in chunks of 400 operations (Firestore batch limit is 500)
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = ops.slice(i, i + CHUNK_SIZE);
      slice.forEach((op) => op(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teachers/${teacherId}/classes`);
  }
}

/**
 * Subscribes in real-time (with offline IndexedDB cache) to all OMR Exams
 * stored under `/teachers/{teacherId}/exams`.
 */
export function subscribeTeacherExams(
  teacherId: string,
  onUpdate: (exams: OmrExam[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/exams`;
  const q = query(
    collection(db, 'teachers', teacherId, 'exams'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const exams: OmrExam[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const questionCount = clampExamQuestionCount(d.questionCount);
          const rawGrace = Array.isArray(d.examGraceQuestions)
            ? d.examGraceQuestions.filter(
                (n: unknown): n is number =>
                  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= questionCount
              )
            : [];
          return {
            id: docSnap.id,
            name: truncateStr(d.name, 120) || 'Untitled Exam',
            examDate: normalizeExamDate(d.examDate),
            classSectionId: truncateStr(d.classSectionId, 128),
            classSectionLabel: truncateStr(d.classSectionLabel, 80),
            questionCount,
            rollDigits: clampRollDigits(d.rollDigits),
            activeSetCode: normalizeSetCode(d.activeSetCode, 'A'),
            answerKeys: sanitizeAnswerKeys(d.answerKeys),
            examGraceQuestions: rawGrace.slice(0, 100),
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.examDate.localeCompare(a.examDate) || b.updatedAt.localeCompare(a.updatedAt));

      onUpdate(exams, snapshot.metadata.fromCache);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

/**
 * Creates or overwrites an OMR Exam document under `/teachers/{teacherId}/exams/{examId}`.
 */
export async function saveOmrExamToFirestore(
  teacherId: string,
  exam: OmrExam
): Promise<void> {
  const examId = sanitizeDocId(exam.id, 'exam');
  const path = `teachers/${teacherId}/exams/${examId}`;
  const ref = doc(db, 'teachers', teacherId, 'exams', examId);

  const questionCount = clampExamQuestionCount(exam.questionCount);
  const cleanGrace = (exam.examGraceQuestions || [])
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= questionCount)
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    teacherId,
    name: truncateStr(exam.name, 120) || 'Untitled Exam',
    examDate: normalizeExamDate(exam.examDate),
    classSectionId: exam.classSectionId ? sanitizeDocId(exam.classSectionId, 'cls') : '',
    classSectionLabel: truncateStr(exam.classSectionLabel, 80),
    questionCount,
    rollDigits: clampRollDigits(exam.rollDigits),
    activeSetCode: normalizeSetCode(exam.activeSetCode, 'A'),
    answerKeys: sanitizeAnswerKeys(exam.answerKeys),
    examGraceQuestions: cleanGrace,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates an existing OMR Exam (metadata, per-set Master Answer Keys, or grace questions).
 * Automatically falls back to creating the document if it does not exist yet in Firestore.
 */
export async function updateOmrExamInFirestore(
  teacherId: string,
  exam: OmrExam
): Promise<void> {
  const examId = sanitizeDocId(exam.id, 'exam');
  const path = `teachers/${teacherId}/exams/${examId}`;
  const ref = doc(db, 'teachers', teacherId, 'exams', examId);

  const questionCount = clampExamQuestionCount(exam.questionCount);
  const cleanGrace = (exam.examGraceQuestions || [])
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= questionCount)
    .slice(0, 100);

  const patch: Record<string, unknown> = {
    name: truncateStr(exam.name, 120) || 'Untitled Exam',
    examDate: normalizeExamDate(exam.examDate),
    classSectionId: exam.classSectionId ? sanitizeDocId(exam.classSectionId, 'cls') : '',
    classSectionLabel: truncateStr(exam.classSectionLabel, 80),
    questionCount,
    rollDigits: clampRollDigits(exam.rollDigits),
    activeSetCode: normalizeSetCode(exam.activeSetCode, 'A'),
    answerKeys: sanitizeAnswerKeys(exam.answerKeys),
    examGraceQuestions: cleanGrace,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, patch);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
    if (code === 'not-found') {
      await saveOmrExamToFirestore(teacherId, exam);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOmrExamFromFirestore(
  teacherId: string,
  examId: string
): Promise<void> {
  const safeId = sanitizeDocId(examId, 'exam');
  const path = `teachers/${teacherId}/exams/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'exams', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Subscribes in real-time (with offline IndexedDB cache) to all scanned OMR results
 * stored under `/teachers/{teacherId}/omrResults`.
 */
export function subscribeTeacherOmrResults(
  teacherId: string,
  onUpdate: (records: OmrBatchRecord[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/omrResults`;
  const q = query(
    collection(db, 'teachers', teacherId, 'omrResults'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const records: OmrBatchRecord[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const rawBreakdown = Array.isArray(d.breakdown)
            ? (d.breakdown as OmrBreakdownRow[])
            : [];
          const matchStatus: OmrRosterMatchStatus =
            d.rosterMatchStatus === 'MATCHED' ||
            d.rosterMatchStatus === 'UNMAPPED' ||
            d.rosterMatchStatus === 'MANUAL'
              ? d.rosterMatchStatus
              : 'MANUAL';
          const setCode: OmrSetCode | undefined =
            d.questionSetCode === 'A' ||
            d.questionSetCode === 'B' ||
            d.questionSetCode === 'C' ||
            d.questionSetCode === 'D'
              ? d.questionSetCode
              : undefined;

          return {
            id: docSnap.id,
            examId: d.examId ? truncateStr(d.examId, 128) : undefined,
            examTitle: d.examTitle ? truncateStr(d.examTitle, 120) : undefined,
            examDate: d.examDate ? truncateStr(d.examDate, 20) : undefined,
            questionSetCode: setCode,
            studentName: truncateStr(d.studentName, 120) || 'Student',
            rollNumber: truncateStr(d.rollNumber, 20),
            classSectionId: d.classSectionId ? truncateStr(d.classSectionId, 128) : undefined,
            classSectionLabel: d.classSectionLabel
              ? truncateStr(d.classSectionLabel, 80)
              : undefined,
            detectedRollNumber: d.detectedRollNumber
              ? truncateStr(d.detectedRollNumber, 20)
              : undefined,
            rosterMatchStatus: matchStatus,
            scannedAt: typeof d.scannedAt === 'string' ? d.scannedAt : timestampToIso(d.createdAt),
            scanDurationMs: typeof d.scanDurationMs === 'number' ? d.scanDurationMs : 0,
            result: {
              totalQuestions: Number(d.totalQuestions) || rawBreakdown.length || 20,
              correctCount: Number(d.correctCount) || 0,
              incorrectCount: Number(d.incorrectCount) || 0,
              unattemptedCount: Number(d.unattemptedCount) || 0,
              invalidMultipleCount: Number(d.invalidMultipleCount) || 0,
              graceCount: Number(d.graceCount) || 0,
              score: Number(d.score) || 0,
              accuracyPercent: Number(d.accuracyPercent) || 0,
              sheetNotes: typeof d.sheetNotes === 'string' ? d.sheetNotes : '',
              scanDurationMs: typeof d.scanDurationMs === 'number' ? d.scanDurationMs : 0,
              detectedRollNumber: d.detectedRollNumber ? String(d.detectedRollNumber) : null,
              detectedSetCode: setCode ?? null,
              breakdown: rawBreakdown,
            },
          };
        })
        .sort((a, b) => b.scannedAt.localeCompare(a.scannedAt));

      onUpdate(records, snapshot.metadata.fromCache);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

/**
 * Saves a newly scanned OMR student result to `/teachers/{teacherId}/omrResults/{resultId}`.
 */
export async function saveOmrResultToFirestore(
  teacherId: string,
  record: OmrBatchRecord,
  examTitle: string
): Promise<void> {
  const resultId = sanitizeDocId(record.id, 'omr');
  const path = `teachers/${teacherId}/omrResults/${resultId}`;
  const ref = doc(db, 'teachers', teacherId, 'omrResults', resultId);

  const payload: Record<string, unknown> = {
    teacherId,
    examTitle: truncateStr(record.examTitle || examTitle, 120) || 'OMR Examination',
    rollNumber: truncateStr(record.rollNumber, 20),
    studentName: truncateStr(record.studentName, 120) || 'Student',
    rosterMatchStatus: record.rosterMatchStatus || 'MANUAL',
    scanDurationMs: Math.max(0, Math.min(600000, Math.round(record.scanDurationMs || 0))),
    totalQuestions: Math.max(1, Math.min(100, Math.round(record.result.totalQuestions || 20))),
    correctCount: Math.max(0, Math.min(100, Math.round(record.result.correctCount || 0))),
    incorrectCount: Math.max(0, Math.min(100, Math.round(record.result.incorrectCount || 0))),
    unattemptedCount: Math.max(0, Math.min(100, Math.round(record.result.unattemptedCount || 0))),
    invalidMultipleCount: Math.max(
      0,
      Math.min(100, Math.round(record.result.invalidMultipleCount ?? 0))
    ),
    graceCount: Math.max(0, Math.min(100, Math.round(record.result.graceCount ?? 0))),
    score: Math.max(-100, Math.min(100, Number(record.result.score || 0))),
    accuracyPercent: Math.max(0, Math.min(100, Number(record.result.accuracyPercent || 0))),
    breakdown: sanitizeBreakdown(record.result.breakdown || []),
    scannedAt: truncateStr(record.scannedAt || new Date().toISOString(), 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.examId) {
    payload.examId = truncateStr(record.examId, 128);
  }
  if (record.examDate) {
    payload.examDate = truncateStr(record.examDate, 20);
  }
  if (record.questionSetCode) {
    payload.questionSetCode = normalizeSetCode(record.questionSetCode, 'A');
  }
  if (record.classSectionId) {
    payload.classSectionId = truncateStr(record.classSectionId, 128);
  }
  if (record.classSectionLabel) {
    payload.classSectionLabel = truncateStr(record.classSectionLabel, 80);
  }
  if (record.detectedRollNumber) {
    payload.detectedRollNumber = truncateStr(record.detectedRollNumber, 20);
  }
  if (record.result.sheetNotes) {
    payload.sheetNotes = truncateStr(record.result.sheetNotes, 500);
  }

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates student metadata / roster mapping fields on an existing OMR result document.
 */
export async function updateOmrResultMetaInFirestore(
  teacherId: string,
  record: OmrBatchRecord
): Promise<void> {
  const resultId = sanitizeDocId(record.id, 'omr');
  const path = `teachers/${teacherId}/omrResults/${resultId}`;
  const ref = doc(db, 'teachers', teacherId, 'omrResults', resultId);

  const patch: Record<string, unknown> = {
    studentName: truncateStr(record.studentName, 120) || 'Student',
    rollNumber: truncateStr(record.rollNumber, 20),
    rosterMatchStatus: record.rosterMatchStatus || 'MANUAL',
    updatedAt: serverTimestamp(),
  };
  if (record.classSectionId) {
    patch.classSectionId = truncateStr(record.classSectionId, 128);
  }
  if (record.classSectionLabel) {
    patch.classSectionLabel = truncateStr(record.classSectionLabel, 80);
  }

  try {
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Updates re-tallied score & breakdown fields on an existing OMR result document
 * (after manual answer override, post-scan key edit, or grace mark adjustment).
 */
export async function updateOmrResultScoreInFirestore(
  teacherId: string,
  record: OmrBatchRecord,
  examTitle: string
): Promise<void> {
  const resultId = sanitizeDocId(record.id, 'omr');
  const path = `teachers/${teacherId}/omrResults/${resultId}`;
  const ref = doc(db, 'teachers', teacherId, 'omrResults', resultId);

  const patch: Record<string, unknown> = {
    examTitle: truncateStr(record.examTitle || examTitle, 120) || 'OMR Examination',
    totalQuestions: Math.max(1, Math.min(100, Math.round(record.result.totalQuestions || 20))),
    correctCount: Math.max(0, Math.min(100, Math.round(record.result.correctCount || 0))),
    incorrectCount: Math.max(0, Math.min(100, Math.round(record.result.incorrectCount || 0))),
    unattemptedCount: Math.max(0, Math.min(100, Math.round(record.result.unattemptedCount || 0))),
    invalidMultipleCount: Math.max(
      0,
      Math.min(100, Math.round(record.result.invalidMultipleCount ?? 0))
    ),
    graceCount: Math.max(0, Math.min(100, Math.round(record.result.graceCount ?? 0))),
    score: Math.max(-100, Math.min(100, Number(record.result.score || 0))),
    accuracyPercent: Math.max(0, Math.min(100, Number(record.result.accuracyPercent || 0))),
    breakdown: sanitizeBreakdown(record.result.breakdown || []),
    updatedAt: serverTimestamp(),
  };
  if (record.examId) {
    patch.examId = truncateStr(record.examId, 128);
  }
  if (record.examDate) {
    patch.examDate = truncateStr(record.examDate, 20);
  }
  if (record.questionSetCode) {
    patch.questionSetCode = normalizeSetCode(record.questionSetCode, 'A');
  }
  if (record.result.sheetNotes) {
    patch.sheetNotes = truncateStr(record.result.sheetNotes, 500);
  }

  try {
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOmrResultFromFirestore(
  teacherId: string,
  resultId: string
): Promise<void> {
  const safeId = sanitizeDocId(resultId, 'omr');
  const path = `teachers/${teacherId}/omrResults/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'omrResults', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllOmrResultsFromFirestore(
  teacherId: string,
  resultIds: string[]
): Promise<void> {
  if (resultIds.length === 0) return;
  const path = `teachers/${teacherId}/omrResults`;
  try {
    const CHUNK = 400;
    for (let i = 0; i < resultIds.length; i += CHUNK) {
      const batch = writeBatch(db);
      resultIds.slice(i, i + CHUNK).forEach((id) => {
        batch.delete(doc(db, 'teachers', teacherId, 'omrResults', sanitizeDocId(id, 'omr')));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
