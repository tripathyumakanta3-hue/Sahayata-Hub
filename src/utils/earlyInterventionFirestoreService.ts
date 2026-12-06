import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import type {
  AssessmentCategory,
  AssessmentTopicTag,
  ChecklistHomeworkStatus,
  HomeworkChecklistEntry,
  HomeworkChecklistRecord,
  InterventionActionPlan,
  InterventionStatus,
  RegisterScanLog,
  RegisterScanStudentEntry,
} from './earlyInterventionEngine';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now().toString(36)}`;
}

/* ============================================================================
 * 1. REGISTER SCAN LOGS (Periodic Test Scores + Homework mapped to Students)
 *    Path: /teachers/{teacherId}/registerScanLogs/{logId}
 * ========================================================================== */

export function subscribeTeacherRegisterScanLogs(
  teacherId: string,
  onLogs: (logs: RegisterScanLog[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/registerScanLogs`;
  const q = query(collection(db, path), where('teacherId', '==', teacherId));

  return onSnapshot(
    q,
    (snap) => {
      const logs: RegisterScanLog[] = snap.docs
        .map((d) => {
          const data = d.data();
          const entries: RegisterScanStudentEntry[] = Array.isArray(data.entries)
            ? (data.entries as Array<Record<string, unknown>>).map((e) => ({
                studentId: String(e.studentId || ''),
                rollNumber: String(e.rollNumber || ''),
                studentName: String(e.studentName || ''),
                homework:
                  e.homework === 'DONE' || e.homework === 'PARTIAL' ? e.homework : 'MISSING',
                periodicScore:
                  typeof e.periodicScore === 'number' && e.periodicScore >= 0
                    ? e.periodicScore
                    : null,
                maxScore: Number(e.maxScore) || 20,
              }))
            : [];
          return {
            id: d.id,
            classId: String(data.classId || ''),
            className: String(data.className || ''),
            section: String(data.section || ''),
            subject: String(data.subject || ''),
            assessmentTitle: String(data.assessmentTitle || ''),
            date: String(data.date || ''),
            maxScore: Number(data.maxScore) || 20,
            scanMode: String(data.scanMode || 'OPTICAL_BARCODE_OFFLINE'),
            entries,
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
      onLogs(logs);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveRegisterScanLogToFirestore(
  teacherId: string,
  log: RegisterScanLog
): Promise<void> {
  const safeId = sanitizeId(log.id, 'regscan');
  const path = `teachers/${teacherId}/registerScanLogs/${safeId}`;
  try {
    const ref = doc(db, 'teachers', teacherId, 'registerScanLogs', safeId);
    const existing = await getDoc(ref);

    const sanitizedEntries = log.entries.slice(0, 120).map((e) => ({
      studentId: String(e.studentId || '').slice(0, 120),
      rollNumber: String(e.rollNumber || '').slice(0, 16),
      studentName: String(e.studentName || '').slice(0, 120),
      homework: e.homework === 'DONE' || e.homework === 'PARTIAL' ? e.homework : 'MISSING',
      periodicScore:
        typeof e.periodicScore === 'number' && Number.isFinite(e.periodicScore)
          ? Math.max(0, Math.min(1000, e.periodicScore))
          : -1,
      maxScore: Math.max(1, Math.min(1000, Number(e.maxScore) || 20)),
    }));

    if (existing.exists()) {
      await updateDoc(ref, {
        subject: log.subject.slice(0, 80),
        assessmentTitle: log.assessmentTitle.slice(0, 140),
        maxScore: Math.max(1, Math.min(1000, Number(log.maxScore) || 20)),
        scanMode: log.scanMode.slice(0, 40),
        entries: sanitizedEntries,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        classId: log.classId.slice(0, 120),
        className: log.className.slice(0, 60),
        section: log.section.slice(0, 20),
        subject: log.subject.slice(0, 80),
        assessmentTitle: log.assessmentTitle.slice(0, 140),
        date: log.date.slice(0, 10),
        maxScore: Math.max(1, Math.min(1000, Number(log.maxScore) || 20)),
        scanMode: log.scanMode.slice(0, 40),
        entries: sanitizedEntries,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/* ============================================================================
 * 2. HOMEWORK SUBMISSION CHECKLISTS
 *    Path: /teachers/{teacherId}/homeworkChecklists/{checklistId}
 * ========================================================================== */

export function subscribeTeacherHomeworkChecklists(
  teacherId: string,
  onRecords: (records: HomeworkChecklistRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/homeworkChecklists`;
  const q = query(collection(db, path), where('teacherId', '==', teacherId));

  return onSnapshot(
    q,
    (snap) => {
      const records: HomeworkChecklistRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const entries: HomeworkChecklistEntry[] = Array.isArray(data.entries)
            ? (data.entries as Array<Record<string, unknown>>).map((e) => ({
                studentId: String(e.studentId || ''),
                rollNumber: String(e.rollNumber || ''),
                studentName: String(e.studentName || ''),
                status: (e.status as ChecklistHomeworkStatus) || 'MISSING',
                remark: typeof e.remark === 'string' ? e.remark : undefined,
              }))
            : [];
          return {
            id: d.id,
            classId: String(data.classId || ''),
            classLabel: String(data.classLabel || ''),
            subject: String(data.subject || ''),
            chapterName: String(data.chapterName || ''),
            topicTags: Array.isArray(data.topicTags) ? data.topicTags.map(String) : [],
            assignmentTitle: String(data.assignmentTitle || ''),
            dueDate: String(data.dueDate || ''),
            entries,
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.updatedAt.localeCompare(a.updatedAt));
      onRecords(records);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveHomeworkChecklistToFirestore(
  teacherId: string,
  record: HomeworkChecklistRecord
): Promise<void> {
  const safeId = sanitizeId(record.id, 'hwchk');
  const path = `teachers/${teacherId}/homeworkChecklists/${safeId}`;
  try {
    const ref = doc(db, 'teachers', teacherId, 'homeworkChecklists', safeId);
    const existing = await getDoc(ref);

    const sanitizedEntries = record.entries.slice(0, 120).map((e) => ({
      studentId: String(e.studentId || '').slice(0, 120),
      rollNumber: String(e.rollNumber || '').slice(0, 16),
      studentName: String(e.studentName || '').slice(0, 120),
      status:
        e.status === 'SUBMITTED' || e.status === 'PARTIAL' || e.status === 'LATE'
          ? e.status
          : 'MISSING',
      remark: String(e.remark || '').slice(0, 160),
    }));
    const cleanTopics = record.topicTags
      .map((t) => t.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 10);

    if (existing.exists()) {
      await updateDoc(ref, {
        subject: record.subject.slice(0, 80),
        chapterName: record.chapterName.slice(0, 120),
        topicTags: cleanTopics,
        assignmentTitle: record.assignmentTitle.slice(0, 160),
        dueDate: record.dueDate.slice(0, 10),
        entries: sanitizedEntries,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        classId: record.classId.slice(0, 120),
        classLabel: record.classLabel.slice(0, 80),
        subject: record.subject.slice(0, 80),
        chapterName: record.chapterName.slice(0, 120),
        topicTags: cleanTopics,
        assignmentTitle: record.assignmentTitle.slice(0, 160),
        dueDate: record.dueDate.slice(0, 10),
        entries: sanitizedEntries,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteHomeworkChecklistFromFirestore(
  teacherId: string,
  checklistId: string
): Promise<void> {
  const path = `teachers/${teacherId}/homeworkChecklists/${checklistId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'homeworkChecklists', checklistId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ============================================================================
 * 3. ASSESSMENT CHAPTER & TOPIC METADATA TAGS (OMR, Subjective, Periodic, Annual)
 *    Path: /teachers/{teacherId}/assessmentTopicTags/{tagId}
 * ========================================================================== */

export function subscribeTeacherAssessmentTopicTags(
  teacherId: string,
  onTags: (tags: AssessmentTopicTag[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/assessmentTopicTags`;
  const q = query(collection(db, path), where('teacherId', '==', teacherId));

  return onSnapshot(
    q,
    (snap) => {
      const tags: AssessmentTopicTag[] = snap.docs
        .map((d) => {
          const data = d.data();
          const directScores = Array.isArray(data.directScores)
            ? (data.directScores as Array<Record<string, unknown>>).map((s) => ({
                studentId: String(s.studentId || ''),
                rollNumber: String(s.rollNumber || ''),
                studentName: String(s.studentName || ''),
                marksObtained: Number(s.marksObtained) || 0,
              }))
            : [];
          return {
            id: d.id,
            assessmentKey: String(data.assessmentKey || ''),
            assessmentTitle: String(data.assessmentTitle || ''),
            assessmentCategory: (data.assessmentCategory as AssessmentCategory) || 'PERIODIC',
            classId: String(data.classId || ''),
            classLabel: String(data.classLabel || ''),
            subject: String(data.subject || ''),
            chapterName: String(data.chapterName || ''),
            topics: Array.isArray(data.topics) ? data.topics.map(String) : [],
            examDate: String(data.examDate || ''),
            maxMarks: Number(data.maxMarks) || 100,
            directScores,
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.examDate.localeCompare(a.examDate) || b.updatedAt.localeCompare(a.updatedAt));
      onTags(tags);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveAssessmentTopicTagToFirestore(
  teacherId: string,
  tag: AssessmentTopicTag
): Promise<void> {
  const safeId = sanitizeId(tag.id, 'topictag');
  const path = `teachers/${teacherId}/assessmentTopicTags/${safeId}`;
  try {
    const ref = doc(db, 'teachers', teacherId, 'assessmentTopicTags', safeId);
    const existing = await getDoc(ref);

    const cleanTopics = tag.topics
      .map((t) => t.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 12);
    const cleanDirectScores = (tag.directScores || []).slice(0, 120).map((s) => ({
      studentId: String(s.studentId || '').slice(0, 120),
      rollNumber: String(s.rollNumber || '').slice(0, 16),
      studentName: String(s.studentName || '').slice(0, 120),
      marksObtained: Math.max(0, Math.min(1000, Number(s.marksObtained) || 0)),
    }));

    if (existing.exists()) {
      await updateDoc(ref, {
        assessmentTitle: tag.assessmentTitle.slice(0, 160),
        assessmentCategory: tag.assessmentCategory,
        subject: tag.subject.slice(0, 80),
        chapterName: tag.chapterName.slice(0, 120),
        topics: cleanTopics,
        examDate: tag.examDate.slice(0, 10),
        maxMarks: Math.max(1, Math.min(1000, Number(tag.maxMarks) || 100)),
        directScores: cleanDirectScores,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        assessmentKey: tag.assessmentKey.slice(0, 160),
        assessmentTitle: tag.assessmentTitle.slice(0, 160),
        assessmentCategory: tag.assessmentCategory,
        classId: tag.classId.slice(0, 120),
        classLabel: tag.classLabel.slice(0, 80),
        subject: tag.subject.slice(0, 80),
        chapterName: tag.chapterName.slice(0, 120),
        topics: cleanTopics,
        examDate: tag.examDate.slice(0, 10),
        maxMarks: Math.max(1, Math.min(1000, Number(tag.maxMarks) || 100)),
        directScores: cleanDirectScores,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAssessmentTopicTagFromFirestore(
  teacherId: string,
  tagId: string
): Promise<void> {
  const path = `teachers/${teacherId}/assessmentTopicTags/${tagId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'assessmentTopicTags', tagId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ============================================================================
 * 4. EARLY INTERVENTION ACTION PLANS
 *    Path: /teachers/{teacherId}/interventionActions/{actionId}
 * ========================================================================== */

export function subscribeTeacherInterventionActions(
  teacherId: string,
  onPlans: (plans: InterventionActionPlan[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/interventionActions`;
  const q = query(collection(db, path), where('teacherId', '==', teacherId));

  return onSnapshot(
    q,
    (snap) => {
      const plans: InterventionActionPlan[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            studentId: String(data.studentId || ''),
            studentName: String(data.studentName || ''),
            rollNumber: String(data.rollNumber || ''),
            classId: String(data.classId || ''),
            classLabel: String(data.classLabel || ''),
            riskTier: (data.riskTier as InterventionActionPlan['riskTier']) || 'WATCH',
            riskScore: Number(data.riskScore) || 0,
            focusArea: (data.focusArea as InterventionActionPlan['focusArea']) || 'COMBINED',
            actionSummary: String(data.actionSummary || ''),
            status: (data.status as InterventionStatus) || 'OPEN',
            followUpDate: String(data.followUpDate || ''),
            parentContacted: Boolean(data.parentContacted),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onPlans(plans);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function upsertInterventionActionToFirestore(
  teacherId: string,
  plan: InterventionActionPlan
): Promise<void> {
  const safeId = sanitizeId(plan.id, 'intv');
  const path = `teachers/${teacherId}/interventionActions/${safeId}`;
  try {
    const ref = doc(db, 'teachers', teacherId, 'interventionActions', safeId);
    const existing = await getDoc(ref);

    if (existing.exists()) {
      await updateDoc(ref, {
        riskTier: plan.riskTier,
        riskScore: Math.max(0, Math.min(100, Math.round(plan.riskScore))),
        focusArea: plan.focusArea,
        actionSummary: plan.actionSummary.slice(0, 600),
        status: plan.status,
        followUpDate: plan.followUpDate.slice(0, 10),
        parentContacted: Boolean(plan.parentContacted),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        studentId: plan.studentId.slice(0, 120),
        studentName: plan.studentName.slice(0, 120),
        rollNumber: plan.rollNumber.slice(0, 16),
        classId: plan.classId.slice(0, 120),
        classLabel: plan.classLabel.slice(0, 80),
        riskTier: plan.riskTier,
        riskScore: Math.max(0, Math.min(100, Math.round(plan.riskScore))),
        focusArea: plan.focusArea,
        actionSummary: plan.actionSummary.slice(0, 600),
        status: plan.status,
        followUpDate: plan.followUpDate.slice(0, 10),
        parentContacted: Boolean(plan.parentContacted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteInterventionActionFromFirestore(
  teacherId: string,
  actionId: string
): Promise<void> {
  const path = `teachers/${teacherId}/interventionActions/${actionId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'interventionActions', actionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
