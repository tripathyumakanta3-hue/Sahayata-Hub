import {
  collection,
  deleteDoc,
  doc,
  limit,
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
  CivicAuthorityType,
  CivicCategoryId,
  CivicLocalityType,
  CivicReportRecord,
  CivicSeverity,
  CivicStatus,
} from './civicTypes';

const LOCAL_REPORTS_KEY = 'sahayata_civic_reports_v1';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned.length >= 4 ? cleaned : `civ_${Date.now().toString(36)}`;
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function toIso(val: unknown, fallback = ''): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.trim()) return val;
  return fallback || new Date().toISOString();
}

export function loadLocalCivicReports(): CivicReportRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CivicReportRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCivicReports(reports: CivicReportRecord[]): void {
  try {
    localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(reports.slice(0, 120)));
  } catch {
    // Ignore storage quota errors
  }
}

function buildCompactTimelineNotes(report: CivicReportRecord): string[] {
  return (report.timeline || [])
    .slice(-15)
    .map((ev) => `${ev.status} | ${ev.actor}: ${ev.note}`.slice(0, 220));
}

function mapDocToCivicReport(docId: string, d: Record<string, unknown>): CivicReportRecord {
  const submittedAt = toIso(d.submittedAt, toIso(d.createdAt));
  const updatedAt = toIso(d.updatedAt, submittedAt);
  const authorityType = (d.authorityType as CivicAuthorityType) || 'MUNICIPAL_CORPORATION';
  const notes = Array.isArray(d.timelineNotes) ? (d.timelineNotes as string[]) : [];

  const timeline = notes.map((entry, idx) => {
    const [left, ...rest] = entry.split(': ');
    const [statusPart, actorPart] = (left || '').split(' | ');
    const validStatus = (
      ['SUBMITTED', 'ROUTED', 'ACKNOWLEDGED', 'CREW_DISPATCHED', 'IN_PROGRESS', 'RESOLVED'].includes(
        statusPart
      )
        ? statusPart
        : (d.status as CivicStatus) || 'ROUTED'
    ) as CivicStatus;
    return {
      id: `fs_${docId}_${idx}`,
      status: validStatus,
      actor: actorPart || 'Authority Desk',
      note: rest.join(': ') || entry,
      timestamp: idx === notes.length - 1 ? updatedAt : submittedAt,
    };
  });

  const photoUrlRaw = clampString(d.photoUrl, 180);
  const photoUrl = photoUrlRaw.startsWith('/api/civic/photos/') ? photoUrlRaw : null;

  return {
    id: docId,
    trackingCode: clampString(d.trackingCode, 32) || `CIV-${docId.slice(-4).toUpperCase()}`,
    category: (d.category as CivicCategoryId) || 'sanitation',
    severity: (d.severity as CivicSeverity) || 'medium',
    title: clampString(d.title, 140) || 'Civic Issue',
    description: clampString(d.description, 1000) || '',
    localityType: (d.localityType as CivicLocalityType) || 'urban_municipal',
    district: clampString(d.district, 60) || 'Khordha',
    wardOrPanchayat: clampString(d.wardOrPanchayat, 100),
    landmark: clampString(d.landmark, 120),
    reporterName: 'Citizen Reporter',
    reporterPhone: '',
    geo: {
      latitude: clampNumber(d.latitude, -90, 90, 20.2961),
      longitude: clampNumber(d.longitude, -180, 180, 85.8245),
      accuracyMeters: null,
      source: 'gps',
      capturedAt: submittedAt,
    },
    photoId: photoUrl ? photoUrl.split('/').pop() || null : null,
    photoUrl,
    photoMimeType: photoUrl ? 'image/jpeg' : null,
    status: (d.status as CivicStatus) || 'ROUTED',
    assignedCrew: clampString(d.assignedCrew, 100),
    citizenConfirmedResolution: Boolean(d.citizenConfirmedResolution),
    escalationCount: Math.max(0, Math.min(10, Math.round(Number(d.escalationCount) || 0))),
    authority: {
      authorityId: clampString(d.authorityId, 80) || 'local-authority',
      authorityName: clampString(d.authorityName, 160) || 'Local Civic Authority',
      authorityNameOr: clampString(d.authorityName, 160) || 'ସ୍ଥାନୀୟ କର୍ତ୍ତୃପକ୍ଷ',
      authorityType,
      department: clampString(d.department, 140) || 'Civic Operations Desk',
      departmentOr: clampString(d.department, 140) || 'ନାଗରିକ ସେବା ବିଭାଗ',
      officerTitle: 'Nodal Officer',
      helpline: '1929',
      slaHours: 48,
      slaDeadlineIso: updatedAt,
      dispatchChannel: 'LOCAL_AUTHORITY_API_SIM',
      dispatchReceiptId: clampString(d.dispatchReceiptId, 40) || 'DSP-SYNC',
      dispatchHttpStatus: 202,
      routedAt: submittedAt,
      routingReason: 'Synced from cloud grievance record.',
    },
    timeline:
      timeline.length > 0
        ? timeline
        : [
            {
              id: `fs_${docId}_0`,
              status: (d.status as CivicStatus) || 'ROUTED',
              actor: 'Authority Desk',
              note: 'Grievance synced from cloud record.',
              timestamp: submittedAt,
            },
          ],
    createdAt: submittedAt,
    updatedAt,
  };
}

export function subscribeCivicReports(
  teacherId: string,
  onData: (reports: CivicReportRecord[]) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/civicReports`;
  const q = query(
    collection(db, path),
    where('teacherId', '==', teacherId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => mapDocToCivicReport(docSnap.id, docSnap.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCivicReportInFirestore(
  teacherId: string,
  report: CivicReportRecord
): Promise<void> {
  const docId = sanitizeId(report.id);
  const path = `teachers/${teacherId}/civicReports/${docId}`;
  const safePhotoUrl =
    report.photoUrl && report.photoUrl.startsWith('/api/civic/photos/')
      ? report.photoUrl.slice(0, 180)
      : '';

  try {
    await setDoc(doc(db, 'teachers', teacherId, 'civicReports', docId), {
      teacherId,
      trackingCode: clampString(report.trackingCode, 32) || `CIV-${Date.now().toString().slice(-4)}`,
      category: report.category,
      severity: report.severity,
      title: clampString(report.title, 140) || 'Civic Issue',
      description: clampString(report.description, 1000) || 'Reported civic issue.',
      localityType: report.localityType,
      district: clampString(report.district, 60) || 'Khordha',
      wardOrPanchayat: clampString(report.wardOrPanchayat, 100),
      landmark: clampString(report.landmark, 120),
      latitude: clampNumber(report.geo.latitude, -90, 90, 20.2961),
      longitude: clampNumber(report.geo.longitude, -180, 180, 85.8245),
      photoUrl: safePhotoUrl,
      authorityId: clampString(report.authority.authorityId, 80) || 'local-authority',
      authorityName: clampString(report.authority.authorityName, 160) || 'Local Authority',
      authorityType: report.authority.authorityType,
      department: clampString(report.authority.department, 140),
      dispatchReceiptId: clampString(report.authority.dispatchReceiptId, 40),
      status: report.status,
      assignedCrew: clampString(report.assignedCrew, 100),
      citizenConfirmedResolution: Boolean(report.citizenConfirmedResolution),
      escalationCount: Math.max(0, Math.min(10, Math.round(report.escalationCount || 0))),
      timelineNotes: buildCompactTimelineNotes(report),
      submittedAt: clampString(report.createdAt, 40) || new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCivicReportStatusInFirestore(
  teacherId: string,
  report: CivicReportRecord
): Promise<void> {
  const docId = sanitizeId(report.id);
  const path = `teachers/${teacherId}/civicReports/${docId}`;
  try {
    await updateDoc(doc(db, 'teachers', teacherId, 'civicReports', docId), {
      status: report.status,
      assignedCrew: clampString(report.assignedCrew, 100),
      citizenConfirmedResolution: Boolean(report.citizenConfirmedResolution),
      escalationCount: Math.max(0, Math.min(10, Math.round(report.escalationCount || 0))),
      timelineNotes: buildCompactTimelineNotes(report),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Document might not exist in Firestore yet (e.g., created before sign-in or seeded on backend)
    try {
      await createCivicReportInFirestore(teacherId, report);
    } catch {
      // Non-fatal fallback
    }
  }
}

export async function deleteCivicReportFromFirestore(
  teacherId: string,
  reportId: string
): Promise<void> {
  const docId = sanitizeId(reportId);
  const path = `teachers/${teacherId}/civicReports/${docId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'civicReports', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
