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
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AttendanceDailyRecord,
  AttendanceFollowUpNotification,
  AttendanceNotificationChannel,
  AttendanceNotificationStatus,
  AttendanceStatus,
  AttendanceStudentEntry,
} from '../types';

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

function sanitizeEntries(entries: AttendanceStudentEntry[]): Array<Record<string, unknown>> {
  return entries.slice(0, 500).map((e) => {
    const status: AttendanceStatus =
      e.status === 'PRESENT' ||
      e.status === 'ABSENT' ||
      e.status === 'LATE' ||
      e.status === 'EXCUSED'
        ? e.status
        : 'PRESENT';
    const clean: Record<string, unknown> = {
      studentId: sanitizeDocId(e.studentId, 'stu'),
      rollNumber: truncateStr(e.rollNumber, 20) || '01',
      studentName: truncateStr(e.studentName, 120) || 'Student',
      status,
    };
    if (e.guardianName?.trim()) {
      clean.guardianName = truncateStr(e.guardianName, 120);
    }
    return clean;
  });
}

function clampInt(n: number, min: number, max: number): number {
  const v = Math.round(Number(n) || 0);
  return Math.max(min, Math.min(max, v));
}

function clampNum(n: number, min: number, max: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * Real-time subscription to `/teachers/{teacherId}/attendanceRecords` (offline IndexedDB enabled).
 */
export function subscribeTeacherAttendanceRecords(
  teacherId: string,
  onUpdate: (records: AttendanceDailyRecord[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/attendanceRecords`;
  const q = query(
    collection(db, 'teachers', teacherId, 'attendanceRecords'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const records: AttendanceDailyRecord[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const rawEntries = Array.isArray(d.entries)
            ? (d.entries as AttendanceStudentEntry[])
            : [];
          return {
            id: docSnap.id,
            classId: truncateStr(d.classId, 128),
            grade: truncateStr(d.grade, 60) || 'Class',
            section: truncateStr(d.section, 20) || 'A',
            date: truncateStr(d.date, 10),
            entries: rawEntries.map((e) => ({
              studentId: String(e.studentId || ''),
              rollNumber: String(e.rollNumber || ''),
              studentName: String(e.studentName || ''),
              guardianName: e.guardianName ? String(e.guardianName) : undefined,
              status:
                e.status === 'PRESENT' ||
                e.status === 'ABSENT' ||
                e.status === 'LATE' ||
                e.status === 'EXCUSED'
                  ? e.status
                  : 'PRESENT',
            })),
            presentCount: Number(d.presentCount) || 0,
            absentCount: Number(d.absentCount) || 0,
            lateCount: Number(d.lateCount) || 0,
            excusedCount: Number(d.excusedCount) || 0,
            totalStudents: Number(d.totalStudents) || rawEntries.length,
            attendanceRate: Number(d.attendanceRate) || 0,
            updatedAt: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date));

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
 * Real-time subscription to `/teachers/{teacherId}/attendanceNotifications`.
 */
export function subscribeTeacherAttendanceNotifications(
  teacherId: string,
  onUpdate: (notifications: AttendanceFollowUpNotification[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/attendanceNotifications`;
  const q = query(
    collection(db, 'teachers', teacherId, 'attendanceNotifications'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const notifications: AttendanceFollowUpNotification[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const status: AttendanceNotificationStatus =
            d.status === 'QUEUED' || d.status === 'SENT' || d.status === 'ACKNOWLEDGED'
              ? d.status
              : 'QUEUED';
          const channel: AttendanceNotificationChannel =
            d.channel === 'SMS' || d.channel === 'WHATSAPP' || d.channel === 'IN_APP'
              ? d.channel
              : 'SMS';
          const triggerMode: 'AUTO' | 'MANUAL' =
            d.triggerMode === 'MANUAL' ? 'MANUAL' : 'AUTO';
          return {
            id: docSnap.id,
            studentId: truncateStr(d.studentId, 128),
            studentName: truncateStr(d.studentName, 120) || 'Student',
            rollNumber: truncateStr(d.rollNumber, 20),
            guardianName: d.guardianName ? truncateStr(d.guardianName, 120) : undefined,
            classId: truncateStr(d.classId, 128),
            grade: truncateStr(d.grade, 60) || 'Class',
            section: truncateStr(d.section, 20) || 'A',
            attendancePercent: Number(d.attendancePercent) || 0,
            daysPresent: Number(d.daysPresent) || 0,
            totalDays: Math.max(1, Number(d.totalDays) || 1),
            triggerMode,
            channel,
            status,
            message: truncateStr(d.message, 600),
            triggeredDate: truncateStr(d.triggeredDate, 10),
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      onUpdate(notifications, snapshot.metadata.fromCache);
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
 * Creates or updates a single daily class-section attendance record in Firestore,
 * strictly enforcing `firestore.rules` immutable fields and server timestamps.
 */
export async function saveAttendanceRecordToFirestore(
  teacherId: string,
  record: AttendanceDailyRecord
): Promise<void> {
  const recordId = sanitizeDocId(record.id, 'att');
  const path = `teachers/${teacherId}/attendanceRecords/${recordId}`;
  const ref = doc(db, 'teachers', teacherId, 'attendanceRecords', recordId);

  const cleanEntries = sanitizeEntries(record.entries);
  const classId = sanitizeDocId(record.classId, 'cls');
  const grade = truncateStr(record.grade, 60) || 'Class';
  const section = truncateStr(record.section, 20) || 'A';
  const date = truncateStr(record.date, 10);

  try {
    let existsAlready = false;
    try {
      const snap = await getDoc(ref);
      existsAlready = snap.exists();
    } catch {
      existsAlready = false;
    }

    if (!existsAlready) {
      await setDoc(ref, {
        teacherId,
        classId,
        grade,
        section,
        date,
        entries: cleanEntries,
        presentCount: clampInt(record.presentCount, 0, 500),
        absentCount: clampInt(record.absentCount, 0, 500),
        lateCount: clampInt(record.lateCount, 0, 500),
        excusedCount: clampInt(record.excusedCount, 0, 500),
        totalStudents: clampInt(record.totalStudents, 0, 500),
        attendanceRate: clampNum(record.attendanceRate, 0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        grade,
        section,
        entries: cleanEntries,
        presentCount: clampInt(record.presentCount, 0, 500),
        absentCount: clampInt(record.absentCount, 0, 500),
        lateCount: clampInt(record.lateCount, 0, 500),
        excusedCount: clampInt(record.excusedCount, 0, 500),
        totalStudents: clampInt(record.totalStudents, 0, 500),
        attendanceRate: clampNum(record.attendanceRate, 0, 100),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Bulk-syncs starter or local attendance records and follow-up notifications into Firestore
 * (only creating documents that do not already exist).
 */
export async function syncAttendanceSeedBatchToFirestore(
  teacherId: string,
  records: AttendanceDailyRecord[],
  notifications: AttendanceFollowUpNotification[],
  existingRecordIds: Set<string>,
  existingNotificationIds: Set<string>
): Promise<void> {
  type Op = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: Op[] = [];

  for (const record of records) {
    const recordId = sanitizeDocId(record.id, 'att');
    if (existingRecordIds.has(recordId)) continue;
    const ref = doc(db, 'teachers', teacherId, 'attendanceRecords', recordId);
    ops.push((b) =>
      b.set(ref, {
        teacherId,
        classId: sanitizeDocId(record.classId, 'cls'),
        grade: truncateStr(record.grade, 60) || 'Class',
        section: truncateStr(record.section, 20) || 'A',
        date: truncateStr(record.date, 10),
        entries: sanitizeEntries(record.entries),
        presentCount: clampInt(record.presentCount, 0, 500),
        absentCount: clampInt(record.absentCount, 0, 500),
        lateCount: clampInt(record.lateCount, 0, 500),
        excusedCount: clampInt(record.excusedCount, 0, 500),
        totalStudents: clampInt(record.totalStudents, 0, 500),
        attendanceRate: clampNum(record.attendanceRate, 0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  for (const notif of notifications) {
    const notifId = sanitizeDocId(notif.id, 'notif');
    if (existingNotificationIds.has(notifId)) continue;
    const ref = doc(db, 'teachers', teacherId, 'attendanceNotifications', notifId);
    const payload: Record<string, unknown> = {
      teacherId,
      studentId: sanitizeDocId(notif.studentId, 'stu'),
      studentName: truncateStr(notif.studentName, 120) || 'Student',
      rollNumber: truncateStr(notif.rollNumber, 20) || '01',
      classId: sanitizeDocId(notif.classId, 'cls'),
      grade: truncateStr(notif.grade, 60) || 'Class',
      section: truncateStr(notif.section, 20) || 'A',
      attendancePercent: clampNum(notif.attendancePercent, 0, 100),
      daysPresent: clampInt(notif.daysPresent, 0, 366),
      totalDays: clampInt(notif.totalDays, 1, 366),
      triggerMode: notif.triggerMode === 'MANUAL' ? 'MANUAL' : 'AUTO',
      channel: notif.channel,
      status: notif.status,
      message: truncateStr(notif.message, 600) || 'Attendance follow-up required.',
      triggeredDate: truncateStr(notif.triggeredDate, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (notif.guardianName?.trim()) {
      payload.guardianName = truncateStr(notif.guardianName, 120);
    }
    ops.push((b) => b.set(ref, payload));
  }

  if (ops.length === 0) return;

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      ops.slice(i, i + CHUNK_SIZE).forEach((op) => op(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teachers/${teacherId}/attendanceRecords`);
  }
}

export async function upsertAttendanceNotificationToFirestore(
  teacherId: string,
  notif: AttendanceFollowUpNotification
): Promise<void> {
  const notifId = sanitizeDocId(notif.id, 'notif');
  const path = `teachers/${teacherId}/attendanceNotifications/${notifId}`;
  const ref = doc(db, 'teachers', teacherId, 'attendanceNotifications', notifId);

  try {
    let existingStatus: string | null = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        existingStatus = String(snap.data().status || '');
      }
    } catch {
      existingStatus = null;
    }

    if (existingStatus === 'ACKNOWLEDGED') {
      // Terminal state locked by firestore.rules; skip mutating an acknowledged record
      return;
    }

    if (!existingStatus) {
      const payload: Record<string, unknown> = {
        teacherId,
        studentId: sanitizeDocId(notif.studentId, 'stu'),
        studentName: truncateStr(notif.studentName, 120) || 'Student',
        rollNumber: truncateStr(notif.rollNumber, 20) || '01',
        classId: sanitizeDocId(notif.classId, 'cls'),
        grade: truncateStr(notif.grade, 60) || 'Class',
        section: truncateStr(notif.section, 20) || 'A',
        attendancePercent: clampNum(notif.attendancePercent, 0, 100),
        daysPresent: clampInt(notif.daysPresent, 0, 366),
        totalDays: clampInt(notif.totalDays, 1, 366),
        triggerMode: notif.triggerMode === 'MANUAL' ? 'MANUAL' : 'AUTO',
        channel: notif.channel,
        status: notif.status,
        message: truncateStr(notif.message, 600) || 'Attendance follow-up required.',
        triggeredDate: truncateStr(notif.triggeredDate, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (notif.guardianName?.trim()) {
        payload.guardianName = truncateStr(notif.guardianName, 120);
      }
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        attendancePercent: clampNum(notif.attendancePercent, 0, 100),
        daysPresent: clampInt(notif.daysPresent, 0, 366),
        totalDays: clampInt(notif.totalDays, 1, 366),
        channel: notif.channel,
        status: notif.status,
        message: truncateStr(notif.message, 600) || 'Attendance follow-up required.',
        triggeredDate: truncateStr(notif.triggeredDate, 10),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAttendanceNotificationStatusInFirestore(
  teacherId: string,
  notifId: string,
  status: AttendanceNotificationStatus,
  channel: AttendanceNotificationChannel
): Promise<void> {
  const safeId = sanitizeDocId(notifId, 'notif');
  const path = `teachers/${teacherId}/attendanceNotifications/${safeId}`;
  const ref = doc(db, 'teachers', teacherId, 'attendanceNotifications', safeId);

  try {
    await updateDoc(ref, {
      status,
      channel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttendanceNotificationFromFirestore(
  teacherId: string,
  notifId: string
): Promise<void> {
  const safeId = sanitizeDocId(notifId, 'notif');
  const path = `teachers/${teacherId}/attendanceNotifications/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'attendanceNotifications', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
