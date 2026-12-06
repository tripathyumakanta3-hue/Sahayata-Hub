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
import {
  DEFAULT_CAREER_PROFILE,
  type CareerUserProfile,
  type JobEducationLevel,
  type JobSector,
  type SectorPreference,
  type SocialCategory,
  type WorkMode,
} from './careerMatchingEngine';

export type CareerApplicationStatus =
  | 'SAVED'
  | 'APPLIED'
  | 'INTERVIEW'
  | 'OFFER'
  | 'ARCHIVED';

export interface CareerSavedApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  organization: string;
  sector: JobSector;
  location: string;
  applyUrl: string;
  matchScore: number;
  status: CareerApplicationStatus;
  notes: string;
  savedAt: string;
  updatedAt: string;
}

export interface CareerMatchNotification {
  id: string;
  jobId: string;
  jobTitle: string;
  organization: string;
  sector: JobSector;
  location: string;
  matchScore: number;
  matchSummary: string;
  sourceName: string;
  applyUrl: string;
  read: boolean;
  dismissed: boolean;
  pushedAt: string;
}

const PROFILE_STORAGE_KEY = 'sahayata_career_profile_v1';
const APPLICATIONS_STORAGE_KEY = 'sahayata_career_applications_v1';
const NOTIFICATIONS_STORAGE_KEY = 'sahayata_career_notifications_v1';
const SEEN_JOB_IDS_KEY = 'sahayata_career_seen_job_ids_v1';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1 && SAFE_ID_REGEX.test(cleaned)) return cleaned;
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function truncateStr(val: unknown, maxLen: number, fallback = ''): string {
  const trimmed = String(val ?? '').trim();
  return (trimmed.length > 0 ? trimmed : fallback).slice(0, maxLen);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  const rounded = Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.max(min, Math.min(max, rounded));
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length >= 10) return val;
  return new Date().toISOString();
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  const unique = new Set<string>();
  for (const item of arr) {
    const clean = truncateStr(item, maxItemLen);
    if (clean.length > 0) unique.add(clean);
    if (unique.size >= maxItems) break;
  }
  return Array.from(unique);
}

// ============================================================================
// LOCAL STORAGE HELPERS (OFFLINE-FIRST)
// ============================================================================

export function loadLocalCareerProfile(): CareerUserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAREER_PROFILE };
    const parsed = JSON.parse(raw) as Partial<CareerUserProfile>;
    return {
      ...DEFAULT_CAREER_PROFILE,
      ...parsed,
      age: clampInt(parsed.age, 15, 70, DEFAULT_CAREER_PROFILE.age),
      experienceYears: clampInt(parsed.experienceYears, 0, 45, DEFAULT_CAREER_PROFILE.experienceYears),
      minSalaryMonthly: clampInt(parsed.minSalaryMonthly, 0, 500000, DEFAULT_CAREER_PROFILE.minSalaryMonthly),
      minMatchAlertScore: clampInt(parsed.minMatchAlertScore, 40, 95, DEFAULT_CAREER_PROFILE.minMatchAlertScore),
      skills: Array.isArray(parsed.skills) ? parsed.skills.slice(0, 25) : DEFAULT_CAREER_PROFILE.skills,
      certifications: Array.isArray(parsed.certifications)
        ? parsed.certifications.slice(0, 15)
        : DEFAULT_CAREER_PROFILE.certifications,
      preferredWorkModes: Array.isArray(parsed.preferredWorkModes) && parsed.preferredWorkModes.length > 0
        ? (parsed.preferredWorkModes.slice(0, 3) as WorkMode[])
        : DEFAULT_CAREER_PROFILE.preferredWorkModes,
      preferredLocations: Array.isArray(parsed.preferredLocations)
        ? parsed.preferredLocations.slice(0, 15)
        : DEFAULT_CAREER_PROFILE.preferredLocations,
      preferredDomains: Array.isArray(parsed.preferredDomains)
        ? parsed.preferredDomains.slice(0, 12)
        : DEFAULT_CAREER_PROFILE.preferredDomains,
    };
  } catch {
    return { ...DEFAULT_CAREER_PROFILE };
  }
}

export function saveLocalCareerProfile(profile: CareerUserProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalCareerApplications(): CareerSavedApplication[] {
  try {
    const raw = localStorage.getItem(APPLICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CareerSavedApplication[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCareerApplications(apps: CareerSavedApplication[]): void {
  try {
    localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify(apps.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalCareerNotifications(): CareerMatchNotification[] {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CareerMatchNotification[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCareerNotifications(notifs: CareerMatchNotification[]): void {
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifs.slice(0, 80)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSeenCareerJobIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_JOB_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed.slice(-300) : []);
  } catch {
    return new Set();
  }
}

export function saveSeenCareerJobIds(ids: Set<string>): void {
  try {
    localStorage.setItem(SEEN_JOB_IDS_KEY, JSON.stringify(Array.from(ids).slice(-300)));
  } catch {
    // Ignore
  }
}

// ============================================================================
// FIRESTORE SYNC: CAREER PROFILE
// ============================================================================

const VALID_EDU: ReadonlySet<JobEducationLevel> = new Set([
  '10th',
  '12th',
  'diploma_iti',
  'graduate',
  'btech_be',
  'bed_teaching',
  'postgraduate',
  'medical_nursing',
]);
const VALID_CAT: ReadonlySet<SocialCategory> = new Set([
  'general',
  'obc_sebc',
  'sc',
  'st',
  'ews',
  'pwd',
]);
const VALID_SECTOR_PREF: ReadonlySet<SectorPreference> = new Set([
  'both',
  'government',
  'private',
]);
const VALID_MODES: ReadonlySet<WorkMode> = new Set(['onsite', 'hybrid', 'remote']);

export function subscribeCareerProfile(
  teacherId: string,
  onData: (profile: CareerUserProfile | null) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/careerProfiles/primary`;
  const ref = doc(db, 'teachers', teacherId, 'careerProfiles', 'primary');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        fullName: truncateStr(d.fullName, 120),
        age: clampInt(d.age, 15, 70, 24),
        socialCategory: VALID_CAT.has(d.socialCategory) ? d.socialCategory : 'general',
        district: truncateStr(d.district, 80, 'Bhubaneswar'),
        educationLevel: VALID_EDU.has(d.educationLevel) ? d.educationLevel : 'graduate',
        stream: truncateStr(d.stream, 100),
        percentageOrCgpa: truncateStr(d.percentageOrCgpa, 24),
        experienceYears: clampInt(d.experienceYears, 0, 45, 0),
        skills: sanitizeStringArray(d.skills, 25, 60),
        certifications: sanitizeStringArray(d.certifications, 15, 80),
        sectorPreference: VALID_SECTOR_PREF.has(d.sectorPreference) ? d.sectorPreference : 'both',
        preferredWorkModes: (Array.isArray(d.preferredWorkModes)
          ? d.preferredWorkModes.filter((m: unknown): m is WorkMode => VALID_MODES.has(m as WorkMode))
          : ['onsite', 'hybrid', 'remote']) as WorkMode[],
        preferredLocations: sanitizeStringArray(d.preferredLocations, 15, 60),
        preferredDomains: sanitizeStringArray(d.preferredDomains, 12, 60),
        minSalaryMonthly: clampInt(d.minSalaryMonthly, 0, 500000, 18000),
        minMatchAlertScore: clampInt(d.minMatchAlertScore, 40, 95, 70),
        realtimeAlertsEnabled: Boolean(d.realtimeAlertsEnabled ?? true),
        browserPushEnabled: Boolean(d.browserPushEnabled ?? false),
        updatedAt: toIsoString(d.updatedAt),
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function upsertCareerProfileToFirestore(
  teacherId: string,
  profile: CareerUserProfile,
  existsInCloud: boolean
): Promise<void> {
  const path = `teachers/${teacherId}/careerProfiles/primary`;
  const ref = doc(db, 'teachers', teacherId, 'careerProfiles', 'primary');
  const modes = profile.preferredWorkModes.filter((m) => VALID_MODES.has(m));
  const baseFields = {
    fullName: truncateStr(profile.fullName, 120),
    age: clampInt(profile.age, 15, 70, 24),
    socialCategory: VALID_CAT.has(profile.socialCategory) ? profile.socialCategory : 'general',
    district: truncateStr(profile.district, 80, 'Bhubaneswar'),
    educationLevel: VALID_EDU.has(profile.educationLevel) ? profile.educationLevel : 'graduate',
    stream: truncateStr(profile.stream, 100),
    percentageOrCgpa: truncateStr(profile.percentageOrCgpa, 24),
    experienceYears: clampInt(profile.experienceYears, 0, 45, 0),
    skills: sanitizeStringArray(profile.skills, 25, 60),
    certifications: sanitizeStringArray(profile.certifications, 15, 80),
    sectorPreference: VALID_SECTOR_PREF.has(profile.sectorPreference)
      ? profile.sectorPreference
      : 'both',
    preferredWorkModes: modes.length > 0 ? modes.slice(0, 3) : ['onsite'],
    preferredLocations: sanitizeStringArray(profile.preferredLocations, 15, 60),
    preferredDomains: sanitizeStringArray(profile.preferredDomains, 12, 60),
    minSalaryMonthly: clampInt(profile.minSalaryMonthly, 0, 500000, 18000),
    minMatchAlertScore: clampInt(profile.minMatchAlertScore, 40, 95, 70),
    realtimeAlertsEnabled: Boolean(profile.realtimeAlertsEnabled),
    browserPushEnabled: Boolean(profile.browserPushEnabled),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existsInCloud) {
      await updateDoc(ref, baseFields);
    } else {
      await setDoc(ref, {
        teacherId,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// ============================================================================
// FIRESTORE SYNC: SAVED & APPLIED OPPORTUNITIES
// ============================================================================

export function subscribeCareerApplications(
  teacherId: string,
  onData: (apps: CareerSavedApplication[]) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/careerApplications`;
  const q = query(
    collection(db, 'teachers', teacherId, 'careerApplications'),
    where('teacherId', '==', teacherId),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CareerSavedApplication[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          jobId: truncateStr(d.jobId, 128),
          jobTitle: truncateStr(d.jobTitle, 160),
          organization: truncateStr(d.organization, 120),
          sector: d.sector === 'government' ? 'government' : 'private',
          location: truncateStr(d.location, 100),
          applyUrl: truncateStr(d.applyUrl, 500),
          matchScore: clampInt(d.matchScore, 0, 100, 0),
          status: (d.status as CareerApplicationStatus) || 'SAVED',
          notes: truncateStr(d.notes, 400),
          savedAt: toIsoString(d.savedAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function upsertCareerApplicationToFirestore(
  teacherId: string,
  app: CareerSavedApplication,
  existsInCloud: boolean
): Promise<void> {
  const safeId = sanitizeDocId(app.id, 'capp');
  const path = `teachers/${teacherId}/careerApplications/${safeId}`;
  const ref = doc(db, 'teachers', teacherId, 'careerApplications', safeId);

  try {
    if (existsInCloud) {
      await updateDoc(ref, {
        status: app.status,
        notes: truncateStr(app.notes, 400),
        matchScore: clampInt(app.matchScore, 0, 100, 0),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        jobId: truncateStr(app.jobId, 128, safeId),
        jobTitle: truncateStr(app.jobTitle, 160, 'Opportunity'),
        organization: truncateStr(app.organization, 120, 'Employer'),
        sector: app.sector === 'government' ? 'government' : 'private',
        location: truncateStr(app.location, 100, 'India'),
        applyUrl: truncateStr(app.applyUrl, 500, 'https://www.ncs.gov.in/'),
        matchScore: clampInt(app.matchScore, 0, 100, 0),
        status: app.status,
        notes: truncateStr(app.notes, 400),
        savedAt: truncateStr(app.savedAt, 40, new Date().toISOString()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCareerApplicationFromFirestore(
  teacherId: string,
  appId: string
): Promise<void> {
  const safeId = sanitizeDocId(appId, 'capp');
  const path = `teachers/${teacherId}/careerApplications/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'careerApplications', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================================
// FIRESTORE SYNC: REAL-TIME MATCH NOTIFICATIONS
// ============================================================================

export function subscribeCareerNotifications(
  teacherId: string,
  onData: (notifs: CareerMatchNotification[]) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/careerNotifications`;
  const q = query(
    collection(db, 'teachers', teacherId, 'careerNotifications'),
    where('teacherId', '==', teacherId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CareerMatchNotification[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          jobId: truncateStr(d.jobId, 128),
          jobTitle: truncateStr(d.jobTitle, 160),
          organization: truncateStr(d.organization, 120),
          sector: d.sector === 'government' ? 'government' : 'private',
          location: truncateStr(d.location, 100),
          matchScore: clampInt(d.matchScore, 0, 100, 0),
          matchSummary: truncateStr(d.matchSummary, 280),
          sourceName: truncateStr(d.sourceName, 100),
          applyUrl: truncateStr(d.applyUrl, 500),
          read: Boolean(d.read),
          dismissed: Boolean(d.dismissed),
          pushedAt: toIsoString(d.pushedAt),
        };
      });
      list.sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function upsertCareerNotificationToFirestore(
  teacherId: string,
  notif: CareerMatchNotification,
  existsInCloud: boolean
): Promise<void> {
  const safeId = sanitizeDocId(notif.id, 'cnotif');
  const path = `teachers/${teacherId}/careerNotifications/${safeId}`;
  const ref = doc(db, 'teachers', teacherId, 'careerNotifications', safeId);

  try {
    if (existsInCloud) {
      await updateDoc(ref, {
        read: Boolean(notif.read),
        dismissed: Boolean(notif.dismissed),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId,
        jobId: truncateStr(notif.jobId, 128, safeId),
        jobTitle: truncateStr(notif.jobTitle, 160, 'Matched Vacancy'),
        organization: truncateStr(notif.organization, 120, 'Employer'),
        sector: notif.sector === 'government' ? 'government' : 'private',
        location: truncateStr(notif.location, 100, 'India'),
        matchScore: clampInt(notif.matchScore, 0, 100, 0),
        matchSummary: truncateStr(notif.matchSummary, 280, 'Matches your profile criteria'),
        sourceName: truncateStr(notif.sourceName, 100, 'Career Pipeline'),
        applyUrl: truncateStr(notif.applyUrl, 500, 'https://www.ncs.gov.in/'),
        read: Boolean(notif.read),
        dismissed: Boolean(notif.dismissed),
        pushedAt: truncateStr(notif.pushedAt, 40, new Date().toISOString()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCareerNotificationFromFirestore(
  teacherId: string,
  notifId: string
): Promise<void> {
  const safeId = sanitizeDocId(notifId, 'cnotif');
  const path = `teachers/${teacherId}/careerNotifications/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'careerNotifications', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
