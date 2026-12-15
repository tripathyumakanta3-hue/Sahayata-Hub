import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  computeFeedbackTier,
  inferDetectedScript,
  type EvaluatedQuestionItem,
  type GradingStrictness,
  type SubjectiveEvaluationRecord,
} from './subjectiveExports';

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

function sanitizeQuestions(questions: EvaluatedQuestionItem[]): Array<Record<string, unknown>> {
  return questions.slice(0, 60).map((q, idx) => ({
    questionNo: truncateStr(q.questionNo, 24) || `Q${idx + 1}`,
    questionTopic: truncateStr(q.questionTopic, 160) || `Question ${idx + 1}`,
    matchedLocation: truncateStr(q.matchedLocation, 120),
    studentResponseSummary: truncateStr(q.studentResponseSummary, 500) || 'Not attempted',
    marksAwarded: Number.isFinite(q.marksAwarded) ? Math.max(0, Math.min(200, q.marksAwarded)) : 0,
    maxMarks: Number.isFinite(q.maxMarks) ? Math.max(0.5, Math.min(200, q.maxMarks)) : 1,
    status: truncateStr(q.status, 40) || 'Evaluated',
    keyPointsCovered: Array.isArray(q.keyPointsCovered)
      ? q.keyPointsCovered.slice(0, 12).map((s) => truncateStr(s, 220)).filter(Boolean)
      : [],
    missingPoints: Array.isArray(q.missingPoints)
      ? q.missingPoints.slice(0, 12).map((s) => truncateStr(s, 220)).filter(Boolean)
      : [],
    mistakesHighlighted: truncateStr(q.mistakesHighlighted, 700),
    howToGetFullMarks: truncateStr(q.howToGetFullMarks, 700),
    detailedFeedback: truncateStr(q.detailedFeedback, 700),
  }));
}

/**
 * Subscribes in real-time to all synced subjective paper evaluations under `/teachers/{teacherId}/subjectiveEvaluations`.
 */
export function subscribeTeacherSubjectiveEvaluations(
  teacherId: string,
  onUpdate: (records: SubjectiveEvaluationRecord[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/subjectiveEvaluations`;
  const q = query(
    collection(db, 'teachers', teacherId, 'subjectiveEvaluations'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const records: SubjectiveEvaluationRecord[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const strictness: GradingStrictness =
            d.strictness === 'strict' || d.strictness === 'lenient' ? d.strictness : 'balanced';
          const questions = Array.isArray(d.questions)
            ? (d.questions as EvaluatedQuestionItem[])
            : [];

          const pct = Number(d.percentage) || 0;
          const overallSummary = truncateStr(d.overallSummary, 1200);
          return {
            id: docSnap.id,
            evaluatedAt:
              typeof d.evaluatedAt === 'string' ? d.evaluatedAt : timestampToIso(d.createdAt),
            examTitle: truncateStr(d.examTitle, 140) || 'Subjective Test',
            subject: truncateStr(d.subject, 80) || 'Subject',
            className: truncateStr(d.className, 80) || 'Class',
            classSectionId: d.classSectionId ? truncateStr(d.classSectionId, 128) : undefined,
            studentId: d.studentId ? truncateStr(d.studentId, 128) : undefined,
            strictness,
            studentName: truncateStr(d.studentName, 120) || 'Student',
            rollNo: truncateStr(d.rollNo, 20) || '-',
            detectedScript: inferDetectedScript({ overallSummary, questions }),
            feedbackTier: computeFeedbackTier(pct),
            totalMarksAwarded: Number(d.totalMarksAwarded) || 0,
            totalMaxMarks: Number(d.totalMaxMarks) || 1,
            percentage: pct,
            grade: truncateStr(d.grade, 10) || 'F',
            overallSummary,
            strengths: Array.isArray(d.strengths) ? d.strengths.filter(Boolean).slice(0, 10) : [],
            improvementPlan: Array.isArray(d.improvementPlan)
              ? d.improvementPlan.filter(Boolean).slice(0, 10)
              : [],
            questions,
            answerCopyPurgedAt: d.answerCopyPurgedAt
              ? truncateStr(d.answerCopyPurgedAt, 40)
              : undefined,
            cleanupJobId: d.cleanupJobId ? truncateStr(d.cleanupJobId, 128) : undefined,
          };
        })
        .sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt));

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
 * Syncs extracted Subjective Evaluation marks & feedback to Firestore.
 * Student answer sheet images are NEVER stored in Firestore.
 */
export async function saveSubjectiveEvalToFirestore(
  teacherId: string,
  record: SubjectiveEvaluationRecord
): Promise<void> {
  const evalId = sanitizeDocId(record.id, 'subj-eval');
  const path = `teachers/${teacherId}/subjectiveEvaluations/${evalId}`;
  const ref = doc(db, 'teachers', teacherId, 'subjectiveEvaluations', evalId);

  const payload: Record<string, unknown> = {
    teacherId,
    examTitle: truncateStr(record.examTitle, 140) || 'Subjective Unit Test',
    subject: truncateStr(record.subject, 80) || 'Science',
    className: truncateStr(record.className, 80) || 'Class 10',
    studentName: truncateStr(record.studentName, 120) || 'Student',
    rollNo: truncateStr(record.rollNo, 20),
    strictness:
      record.strictness === 'strict' || record.strictness === 'lenient'
        ? record.strictness
        : 'balanced',
    totalMarksAwarded: Math.max(0, Math.min(1000, Number(record.totalMarksAwarded) || 0)),
    totalMaxMarks: Math.max(0.5, Math.min(1000, Number(record.totalMaxMarks) || 1)),
    percentage: Math.max(0, Math.min(100, Number(record.percentage) || 0)),
    grade: truncateStr(record.grade, 10) || 'F',
    overallSummary: truncateStr(record.overallSummary, 1200),
    strengths: (record.strengths || []).slice(0, 10).map((s) => truncateStr(s, 240)).filter(Boolean),
    improvementPlan: (record.improvementPlan || [])
      .slice(0, 10)
      .map((s) => truncateStr(s, 240))
      .filter(Boolean),
    questions: sanitizeQuestions(record.questions || []),
    evaluatedAt: truncateStr(record.evaluatedAt || new Date().toISOString(), 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.classSectionId) {
    payload.classSectionId = truncateStr(record.classSectionId, 128);
  }
  if (record.studentId) {
    payload.studentId = truncateStr(record.studentId, 128);
  }
  if (record.answerCopyPurgedAt) {
    payload.answerCopyPurgedAt = truncateStr(record.answerCopyPurgedAt, 40);
  }
  if (record.cleanupJobId) {
    payload.cleanupJobId = truncateStr(record.cleanupJobId, 128);
  }

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubjectiveEvalMarksInFirestore(
  teacherId: string,
  record: SubjectiveEvaluationRecord
): Promise<void> {
  const evalId = sanitizeDocId(record.id, 'subj-eval');
  const path = `teachers/${teacherId}/subjectiveEvaluations/${evalId}`;
  const ref = doc(db, 'teachers', teacherId, 'subjectiveEvaluations', evalId);

  try {
    await updateDoc(ref, {
      questions: sanitizeQuestions(record.questions || []),
      totalMarksAwarded: Math.max(0, Math.min(1000, Number(record.totalMarksAwarded) || 0)),
      totalMaxMarks: Math.max(0.5, Math.min(1000, Number(record.totalMaxMarks) || 1)),
      percentage: Math.max(0, Math.min(100, Number(record.percentage) || 0)),
      grade: truncateStr(record.grade, 10) || 'F',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubjectiveEvalFromFirestore(
  teacherId: string,
  evalId: string
): Promise<void> {
  const safeId = sanitizeDocId(evalId, 'subj-eval');
  const path = `teachers/${teacherId}/subjectiveEvaluations/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'subjectiveEvaluations', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
