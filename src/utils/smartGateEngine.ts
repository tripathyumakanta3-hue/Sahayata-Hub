import {
  MDM_SECTIONS,
  buildMonthDays,
  computeMdmFull,
  loadMdmState,
  saveMdmState,
  type MdmSectionId,
} from './mdmEngine';
import type { AttendanceDailyRecord } from '../types';
import { loadExternalScript } from './cdnScriptLoader';
import {
  broadcastEcosystemSync,
  mirrorSmartGateStudentsToMasterRoster,
} from './schoolMasterSync';

/* -------------------------------------------------------------------------- */
/* TYPES & CONSTANTS                                                          */
/* -------------------------------------------------------------------------- */

export const MAX_REGISTERED_STUDENTS = 300;
export const MAX_DEMO_STUDENTS = MAX_REGISTERED_STUDENTS;
export const SMART_GATE_MODEL_BASE_URL =
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';
const FACE_API_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js';
export const SMART_GATE_MATCH_THRESHOLD = 0.54;
export const GEMINI_FACE_CONFIDENCE_THRESHOLD = 0.8;
export const MDM_UPDATED_EVENT = 'sahayata-mdm-updated';
export const SMART_GATE_UPDATED_EVENT = 'sahayata-smart-gate-updated';

const STUDENTS_STORAGE_KEY = 'sahayata_hub_smart_gate_students_v1';
const ATTENDANCE_STORAGE_KEY = 'sahayata_hub_smart_gate_attendance_v1';
const MDM_SYNC_META_KEY = 'sahayata_hub_smart_gate_mdm_sync_v1';

const IDB_NAME = 'sahayata_smart_gate_offline_db';
const IDB_VERSION = 2;
const IDB_STORE = 'kv';
const IDB_STUDENTS_STORE = 'registered_students';

export interface SmartGateClassOption {
  value: string;
  labelEn: string;
  labelOr: string;
  section: MdmSectionId;
}

export const SMART_GATE_CLASSES: SmartGateClassOption[] = [
  { value: 'Balvatika', labelEn: 'Bal Vatika', labelOr: 'ବାଲ୍ ବାଟିକା', section: 'balVatika' },
  { value: 'Class 1', labelEn: 'Class 1', labelOr: '୧ମ ଶ୍ରେଣୀ', section: 'primary' },
  { value: 'Class 2', labelEn: 'Class 2', labelOr: '୨ୟ ଶ୍ରେଣୀ', section: 'primary' },
  { value: 'Class 3', labelEn: 'Class 3', labelOr: '୩ୟ ଶ୍ରେଣୀ', section: 'primary' },
  { value: 'Class 4', labelEn: 'Class 4', labelOr: '୪ର୍ଥ ଶ୍ରେଣୀ', section: 'primary' },
  { value: 'Class 5', labelEn: 'Class 5', labelOr: '୫ମ ଶ୍ରେଣୀ', section: 'primary' },
  { value: 'Class 6', labelEn: 'Class 6', labelOr: '୬ଷ୍ଠ ଶ୍ରେଣୀ', section: 'upperPrimary' },
  { value: 'Class 7', labelEn: 'Class 7', labelOr: '୭ମ ଶ୍ରେଣୀ', section: 'upperPrimary' },
  { value: 'Class 8', labelEn: 'Class 8', labelOr: '୮ମ ଶ୍ରେଣୀ', section: 'upperPrimary' },
  { value: 'Class 9', labelEn: 'Class 9', labelOr: '୯ମ ଶ୍ରେଣୀ', section: 'secondary' },
  { value: 'Class 10', labelEn: 'Class 10', labelOr: '୧୦ମ ଶ୍ରେଣୀ', section: 'secondary' },
];

export interface SmartGateStudent {
  id: string;
  name: string;
  rollNo: string;
  className: string;
  classSection?: string;
  section: MdmSectionId;
  photoDataUrl: string;
  uploadedPhotoUrl?: string;
  descriptor: number[];
  registeredAt: string;
  /** Optional guardian contact details for Long Absentee Tracker WhatsApp/SMS alerts. */
  parentName?: string;
  parentPhone?: string;
  /** Permanently stored in IndexedDB; explicitly excluded from any auto-pruning or cache cleanup. */
  permanent?: true;
  excludeFromAutoCleanup?: true;
}

export interface SmartGateCheckInRecord {
  studentId: string;
  name: string;
  rollNo: string;
  className: string;
  section: MdmSectionId;
  photoDataUrl: string;
  dateIso: string;
  checkedInAt: string;
  timestampLabel: string;
  confidence: number;
  source: 'camera' | 'group_photo' | 'gemini_vision' | 'manual_override';
}

export interface SmartGateDetectedFace {
  faceIndex?: number;
  box: { x: number; y: number; width: number; height: number };
  matchedStudent: SmartGateStudent | null;
  distance: number;
  confidence: number;
  alreadyPresent: boolean;
  timestampLabel?: string;
  cropDataUrl?: string;
  geometryNotes?: string;
}

export interface FrameQualityReport {
  ok: boolean;
  isTooDark: boolean;
  isTooBlurry: boolean;
  brightness: number;
  sharpness: number;
  warningEn?: string;
  warningOr?: string;
}

export interface CroppedFaceCandidate {
  faceIndex: number;
  box: { x: number; y: number; width: number; height: number };
  cropDataUrl: string;
  descriptor?: number[];
}

export interface PreScanFaceExtractionResult {
  frameCanvas: HTMLCanvasElement;
  previewDataUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  quality: FrameQualityReport;
  crops: CroppedFaceCandidate[];
  usedOfflineDetector: boolean;
}

export type AttendanceSyncSource = 'smart-gate' | 'manual' | 'register-ocr';

export interface SmartGateMdmSyncMeta {
  dateIso: string;
  lastSyncedAt: string;
  totalPresent: number;
  bySection: Record<MdmSectionId, number>;
  active: boolean;
  source?: AttendanceSyncSource;
}

export interface SmartGateDailyMdmSummary {
  dateIso: string;
  isSunday: boolean;
  menuLabelEn: string;
  menuLabelOr: string;
  bySection: Record<MdmSectionId, number>;
  totalPresent: number;
  primaryGroupPresent: number;
  upperPrimaryGroupPresent: number;
  riceKg: number;
  dalKg: number;
  soyaKg: number;
  pulsesKg: number;
  eggsCount: number;
  laddooCount: number;
  oilLitre: number;
  vegKg: number;
  totalCookingCost: number;
}

/* -------------------------------------------------------------------------- */
/* DATE & SECTION HELPERS                                                     */
/* -------------------------------------------------------------------------- */

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeLabel(date = new Date()): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function classNameToMdmSection(className: string): MdmSectionId {
  const found = SMART_GATE_CLASSES.find((c) => c.value === className);
  if (found) return found.section;
  const num = Number.parseInt(className.replace(/[^0-9]/g, ''), 10);
  if (Number.isNaN(num)) return 'balVatika';
  if (num <= 5) return 'primary';
  if (num <= 8) return 'upperPrimary';
  return 'secondary';
}

export function getSectionLabel(section: MdmSectionId, isOr: boolean): string {
  const found = MDM_SECTIONS.find((s) => s.id === section);
  if (!found) return section;
  return isOr ? found.labelOr : found.shortEn;
}

/* -------------------------------------------------------------------------- */
/* PERMANENT INDEXEDDB STORAGE (MANUAL DELETE ONLY — NO AUTO-PRUNING)         */
/* -------------------------------------------------------------------------- */

function normalizePermanentStudent(raw: unknown): SmartGateStudent | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const id = typeof s.id === 'string' && s.id.trim() ? s.id.trim() : '';
  const name = typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 120) : '';
  const rollNo =
    typeof s.rollNo === 'string' && s.rollNo.trim()
      ? s.rollNo.trim().slice(0, 32)
      : typeof s.rollNo === 'number'
      ? String(s.rollNo)
      : '';
  const className =
    typeof s.className === 'string' && s.className.trim()
      ? s.className.trim().slice(0, 48)
      : 'Class 5';
  const photoDataUrl =
    typeof s.photoDataUrl === 'string' && s.photoDataUrl.startsWith('data:image/')
      ? s.photoDataUrl
      : '';

  if (!id || !name || !rollNo || !photoDataUrl) return null;

  const descriptor =
    Array.isArray(s.descriptor) && s.descriptor.length === 128
      ? s.descriptor.map((n) => Number(n) || 0)
      : [];

  return {
    id,
    name,
    rollNo,
    className,
    classSection:
      typeof s.classSection === 'string' && s.classSection.trim()
        ? s.classSection.trim().slice(0, 16)
        : undefined,
    section: classNameToMdmSection(className),
    photoDataUrl,
    uploadedPhotoUrl:
      typeof s.uploadedPhotoUrl === 'string' && s.uploadedPhotoUrl.trim()
        ? s.uploadedPhotoUrl.trim()
        : undefined,
    descriptor,
    registeredAt:
      typeof s.registeredAt === 'string' && s.registeredAt.trim()
        ? s.registeredAt.trim()
        : new Date().toISOString(),
    permanent: true,
    excludeFromAutoCleanup: true,
  };
}

function openSmartGateIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
        if (!db.objectStoreNames.contains(IDB_STUDENTS_STORE)) {
          db.createObjectStore(IDB_STUDENTS_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbWrite(key: string, value: unknown): Promise<void> {
  const db = await openSmartGateIdb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal fallback
  } finally {
    db.close();
  }
}

async function idbRead<T>(key: string): Promise<T | null> {
  const db = await openSmartGateIdb();
  if (!db) return null;
  try {
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

function mirrorStudentsToLocalStorageSafely(students: SmartGateStudent[]): void {
  try {
    localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(students));
  } catch {
    // Expected when many high-res face photos exceed 5 MB localStorage quota.
    // IndexedDB `registered_students` remains the authoritative permanent store.
  }
}

function sortStudentsList(list: SmartGateStudent[]): SmartGateStudent[] {
  return [...list].sort((a, b) => {
    const classCmp = a.className.localeCompare(b.className, undefined, { numeric: true });
    if (classCmp !== 0) return classCmp;
    return a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true });
  });
}

/**
 * Permanently writes or updates a single student profile in IndexedDB `registered_students`.
 * Never overwrites or removes other student records.
 */
export async function saveStudentPermanentToIdb(student: SmartGateStudent): Promise<SmartGateStudent> {
  const normalized: SmartGateStudent = {
    ...student,
    section: classNameToMdmSection(student.className),
    permanent: true,
    excludeFromAutoCleanup: true,
  };

  const db = await openSmartGateIdb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STUDENTS_STORE, 'readwrite');
        tx.objectStore(IDB_STUDENTS_STORE).put(normalized);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
      });
    } finally {
      db.close();
    }
  }

  const all = await loadAllRegisteredStudentsFromIdb();
  mirrorStudentsToLocalStorageSafely(all);
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));
  return normalized;
}

/**
 * Permanently merges/imports multiple student face profiles into IndexedDB `registered_students`.
 * Never deletes existing students not present in the imported file.
 */
export async function bulkImportStudentsToIdb(
  incoming: SmartGateStudent[]
): Promise<{ added: number; updated: number; students: SmartGateStudent[] }> {
  const existing = await loadAllRegisteredStudentsFromIdb();
  const byId = new Map<string, SmartGateStudent>();
  const byClassRoll = new Map<string, SmartGateStudent>();

  for (const s of existing) {
    byId.set(s.id, s);
    byClassRoll.set(`${s.className.toLowerCase()}::${s.rollNo.toLowerCase()}`, s);
  }

  let added = 0;
  let updated = 0;
  const toPersist: SmartGateStudent[] = [];

  for (const raw of incoming) {
    const normalized = normalizePermanentStudent(raw);
    if (!normalized) continue;

    const matchByKey =
      byId.get(normalized.id) ||
      byClassRoll.get(`${normalized.className.toLowerCase()}::${normalized.rollNo.toLowerCase()}`);

    const record: SmartGateStudent = matchByKey
      ? {
          ...matchByKey,
          ...normalized,
          id: matchByKey.id,
          permanent: true,
          excludeFromAutoCleanup: true,
        }
      : normalized;

    if (matchByKey) {
      updated += 1;
    } else {
      added += 1;
    }
    byId.set(record.id, record);
    byClassRoll.set(`${record.className.toLowerCase()}::${record.rollNo.toLowerCase()}`, record);
    toPersist.push(record);
  }

  if (toPersist.length > 0) {
    const db = await openSmartGateIdb();
    if (db) {
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(IDB_STUDENTS_STORE, 'readwrite');
          const store = tx.objectStore(IDB_STUDENTS_STORE);
          for (const rec of toPersist) {
            store.put(rec);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('IndexedDB bulk import failed'));
        });
      } finally {
        db.close();
      }
    }
  }

  const finalList = sortStudentsList(Array.from(byId.values())).slice(0, MAX_REGISTERED_STUDENTS);
  mirrorStudentsToLocalStorageSafely(finalList);
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));
  return { added, updated, students: finalList };
}

/**
 * MANUAL DELETE ONLY: Permanently deletes a single student's face record from IndexedDB.
 * Must ONLY be called after the teacher confirms the explicit deletion prompt.
 */
export async function deleteStudentPermanentFromIdb(studentId: string): Promise<SmartGateStudent[]> {
  const db = await openSmartGateIdb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STUDENTS_STORE, 'readwrite');
        tx.objectStore(IDB_STUDENTS_STORE).delete(studentId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }

  // Also keep legacy kv mirror clean if present so deleted student never re-migrates
  const remaining = await loadAllRegisteredStudentsFromIdb();
  await idbWrite(STUDENTS_STORAGE_KEY, remaining);
  mirrorStudentsToLocalStorageSafely(remaining);
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));
  return remaining;
}

/**
 * Reads all permanently stored student face profiles from IndexedDB `registered_students`.
 * Automatically migrates any legacy localStorage or kv records once without losing data.
 */
export async function loadAllRegisteredStudentsFromIdb(): Promise<SmartGateStudent[]> {
  const db = await openSmartGateIdb();
  let idbRecords: SmartGateStudent[] = [];

  if (db) {
    try {
      const rawAll = await new Promise<unknown[]>((resolve) => {
        const tx = db.transaction(IDB_STUDENTS_STORE, 'readonly');
        const req = tx.objectStore(IDB_STUDENTS_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
      idbRecords = rawAll
        .map(normalizePermanentStudent)
        .filter((s): s is SmartGateStudent => Boolean(s));
    } catch {
      idbRecords = [];
    } finally {
      db.close();
    }
  }

  // One-time safe migration if permanent store is empty but legacy records exist
  if (idbRecords.length === 0) {
    const legacyLocal = loadRegisteredStudents();
    const legacyKv = await idbRead<unknown[]>(STUDENTS_STORAGE_KEY);
    const mergedLegacy = new Map<string, SmartGateStudent>();

    for (const item of [...legacyLocal, ...(Array.isArray(legacyKv) ? legacyKv : [])]) {
      const normalized = normalizePermanentStudent(item);
      if (normalized) {
        mergedLegacy.set(normalized.id, normalized);
      }
    }

    if (mergedLegacy.size > 0) {
      const migrated = Array.from(mergedLegacy.values());
      const writeDb = await openSmartGateIdb();
      if (writeDb) {
        try {
          await new Promise<void>((resolve) => {
            const tx = writeDb.transaction(IDB_STUDENTS_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STUDENTS_STORE);
            for (const s of migrated) {
              store.put(s);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          });
        } finally {
          writeDb.close();
        }
      }
      idbRecords = migrated;
    }
  }

  return sortStudentsList(idbRecords);
}

/**
 * Exports all registered student profiles (including compressed face images) as a downloadable JSON backup.
 */
export function exportStudentRosterJson(students: SmartGateStudent[]): string {
  return JSON.stringify(
    {
      schema: 'sahayata-student-face-roster-v1',
      permanentStorage: true,
      exportedAt: new Date().toISOString(),
      count: students.length,
      students: students.map((s) => ({
        id: s.id,
        name: s.name,
        rollNo: s.rollNo,
        className: s.className,
        classSection: s.classSection || '',
        section: s.section,
        photoDataUrl: s.photoDataUrl,
        descriptor: s.descriptor || [],
        registeredAt: s.registeredAt,
        permanent: true,
        excludeFromAutoCleanup: true,
      })),
    },
    null,
    2
  );
}

/**
 * Parses and validates an imported JSON student roster backup.
 */
export function parseImportedStudentRosterJson(rawText: string): {
  students: SmartGateStudent[];
  skipped: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid Student Roster (.json) backup.');
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { students?: unknown }).students)
    ? ((parsed as { students: unknown[] }).students)
    : null;

  if (!rawList) {
    throw new Error('JSON file does not contain a valid "students" roster array.');
  }

  const students: SmartGateStudent[] = [];
  let skipped = 0;

  for (const item of rawList) {
    const normalized = normalizePermanentStudent(item);
    if (normalized) {
      students.push(normalized);
    } else {
      skipped += 1;
    }
  }

  if (students.length === 0) {
    throw new Error('No valid student face profiles found in the selected JSON file.');
  }

  return { students, skipped };
}

/* -------------------------------------------------------------------------- */
/* LOCAL STORAGE + IDB REGISTRY & DAILY ATTENDANCE STORE                      */
/* -------------------------------------------------------------------------- */

export function loadRegisteredStudents(): SmartGateStudent[] {
  try {
    const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortStudentsList(
      parsed
        .map(normalizePermanentStudent)
        .filter((s): s is SmartGateStudent => Boolean(s))
    );
  } catch {
    return [];
  }
}

export function saveRegisteredStudents(students: SmartGateStudent[]): void {
  const capped = students.slice(0, MAX_REGISTERED_STUDENTS).map((s) => ({
    ...s,
    permanent: true as const,
    excludeFromAutoCleanup: true as const,
  }));
  mirrorStudentsToLocalStorageSafely(capped);
  void idbWrite(STUDENTS_STORAGE_KEY, capped);
  void (async () => {
    const db = await openSmartGateIdb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STUDENTS_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STUDENTS_STORE);
        for (const s of capped) {
          store.put(s);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  })();
  mirrorSmartGateStudentsToMasterRoster(capped);
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));
  broadcastEcosystemSync('roster', { source: 'smart-gate-students' });
}

type AttendanceMapByDate = Record<string, SmartGateCheckInRecord[]>;

function loadAllAttendanceMap(): AttendanceMapByDate {
  try {
    const raw = localStorage.getItem(ATTENDANCE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as AttendanceMapByDate) : {};
  } catch {
    return {};
  }
}

function saveAllAttendanceMap(map: AttendanceMapByDate): void {
  try {
    localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Quota safety
  }
  void idbWrite(ATTENDANCE_STORAGE_KEY, map);
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));
}

export function loadAttendanceHistoryMap(): AttendanceMapByDate {
  return loadAllAttendanceMap();
}

export async function updateStudentGuardianInfo(
  studentId: string,
  info: { parentName?: string; parentPhone?: string }
): Promise<SmartGateStudent | null> {
  const list = loadRegisteredStudents();
  const idx = list.findIndex((s) => s.id === studentId);
  if (idx === -1) return null;
  const cleanPhone = info.parentPhone?.replace(/[^\d+]/g, '').slice(0, 16) || undefined;
  const cleanName = info.parentName?.trim().slice(0, 80) || undefined;
  const updated: SmartGateStudent = {
    ...list[idx],
    parentPhone: cleanPhone,
    parentName: cleanName,
    permanent: true,
    excludeFromAutoCleanup: true,
  };
  await saveStudentPermanentToIdb(updated);
  return updated;
}

export function loadTodayCheckIns(dateIso = getTodayLocalIso()): SmartGateCheckInRecord[] {
  const map = loadAllAttendanceMap();
  const list = map[dateIso];
  return Array.isArray(list) ? list : [];
}

export function saveTodayCheckIns(
  records: SmartGateCheckInRecord[],
  dateIso = getTodayLocalIso()
): void {
  const map = loadAllAttendanceMap();
  map[dateIso] = records;
  saveAllAttendanceMap(map);
  broadcastEcosystemSync('attendance', { source: 'smart-gate-checkin' });
}

export function loadSmartGateMdmSyncMeta(): SmartGateMdmSyncMeta | null {
  try {
    const raw = localStorage.getItem(MDM_SYNC_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SmartGateMdmSyncMeta;
    if (!parsed || typeof parsed.dateIso !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSmartGateMdmSyncMeta(meta: SmartGateMdmSyncMeta): void {
  try {
    localStorage.setItem(MDM_SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage error
  }
  void idbWrite(MDM_SYNC_META_KEY, meta);
}

/**
 * Restores permanent student face registry & today's attendance from IndexedDB.
 * Registered student records are strictly permanent and never auto-pruned.
 */
export async function hydrateSmartGateFromIdb(): Promise<{
  students: SmartGateStudent[];
  todayCheckIns: SmartGateCheckInRecord[];
}> {
  const students = await loadAllRegisteredStudentsFromIdb();
  if (students.length > 0) {
    mirrorStudentsToLocalStorageSafely(students);
  }

  let todayCheckIns = loadTodayCheckIns();
  if (todayCheckIns.length === 0) {
    const mapFromIdb = await idbRead<AttendanceMapByDate>(ATTENDANCE_STORAGE_KEY);
    const today = getTodayLocalIso();
    if (mapFromIdb && Array.isArray(mapFromIdb[today]) && mapFromIdb[today].length > 0) {
      todayCheckIns = mapFromIdb[today];
      try {
        localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(mapFromIdb));
      } catch {
        // Ignore
      }
    }
  }

  return { students, todayCheckIns };
}

/* -------------------------------------------------------------------------- */
/* DIRECT MDM & MDCF BILL CALCULATOR REAL-TIME SYNC                           */
/* -------------------------------------------------------------------------- */

export function countCheckInsBySection(
  records: SmartGateCheckInRecord[]
): Record<MdmSectionId, number> {
  const counts: Record<MdmSectionId, number> = {
    balVatika: 0,
    primary: 0,
    upperPrimary: 0,
    secondary: 0,
  };
  for (const r of records) {
    if (r.section in counts) {
      counts[r.section] += 1;
    }
  }
  return counts;
}

export function getAttendanceSyncSourceLabel(
  source: AttendanceSyncSource | undefined,
  isOr: boolean
): string {
  if (source === 'manual') {
    return isOr ? 'ଅନଲାଇନ୍ ଛାତ୍ର ଉପସ୍ଥାନ' : 'Online Attendance of Students';
  }
  if (source === 'register-ocr') {
    return isOr ? 'ଖାତା ସ୍କାନ୍ (OCR)' : 'Register OCR Scan';
  }
  return isOr ? 'ସ୍ମାର୍ଟ ଗେଟ୍ ଫଟୋ ସ୍କାନ୍' : 'Smart Gate Photo Scan';
}

/**
 * Shared real-time writer that pushes Present student counts per MDM section
 * straight into Tab 2 (ଆଜିର ଉପସ୍ଥାନ) of the PM POSHAN (MDM) Bill Calculator,
 * dynamically updating daily rice, pulses, eggs/laddoos, and cooking cost totals.
 */
export function syncSectionCountsToMdm(
  bySection: Record<MdmSectionId, number>,
  options?: { dateIso?: string; markActive?: boolean; source?: AttendanceSyncSource }
): SmartGateMdmSyncMeta {
  const dateIso = options?.dateIso || getTodayLocalIso();
  const markActive = options?.markActive ?? true;
  const source: AttendanceSyncSource = options?.source ?? 'smart-gate';
  const totalPresent =
    bySection.balVatika + bySection.primary + bySection.upperPrimary + bySection.secondary;

  const [yStr, mStr] = dateIso.split('-');
  const targetYear = Number(yStr) || new Date().getFullYear();
  const targetMonth = Number(mStr) || new Date().getMonth() + 1;

  const mdm = loadMdmState();
  let days = mdm.days;

  if (
    mdm.profile.year !== targetYear ||
    mdm.profile.month !== targetMonth ||
    !days.some((d) => d.date === dateIso)
  ) {
    mdm.profile = {
      ...mdm.profile,
      year: targetYear,
      month: targetMonth,
    };
    days = buildMonthDays(targetYear, targetMonth, mdm.enrolment, true, mdm.enabledSections);
  }

  // Strictly respect active sections configured in MDM School Setup
  const updatedDays = days.map((row) => {
    if (row.date !== dateIso) return row;
    return {
      ...row,
      // If a non-Sunday working day was marked holiday, uncheck holiday when students are marked present
      isHoliday: row.dayOfWeek === 0 ? row.isHoliday : totalPresent > 0 ? false : row.isHoliday,
      attendance: {
        balVatika: mdm.enabledSections.balVatika ? bySection.balVatika : 0,
        primary: mdm.enabledSections.primary ? bySection.primary : 0,
        upperPrimary: mdm.enabledSections.upperPrimary ? bySection.upperPrimary : 0,
        secondary: mdm.enabledSections.secondary ? bySection.secondary : 0,
      },
    };
  });

  const nextState = {
    ...mdm,
    days: updatedDays,
  };

  saveMdmState(nextState);

  const meta: SmartGateMdmSyncMeta = {
    dateIso,
    lastSyncedAt: formatTimeLabel(),
    totalPresent,
    bySection,
    active: markActive && totalPresent > 0,
    source,
  };
  saveSmartGateMdmSyncMeta(meta);

  window.dispatchEvent(
    new CustomEvent(MDM_UPDATED_EVENT, {
      detail: { source, dateIso, totalPresent, bySection },
    })
  );
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));

  return meta;
}

/**
 * Pushes live Smart Gate verified Present student counts straight into
 * Tab 2 (ଆଜିର ଉପସ୍ଥାନ) of the MDM & MDCF Bill Calculator for today's date.
 */
export function syncSmartGateAttendanceToMdm(
  records: SmartGateCheckInRecord[],
  options?: { dateIso?: string; markActive?: boolean }
): SmartGateMdmSyncMeta {
  const bySection = countCheckInsBySection(records);
  return syncSectionCountsToMdm(bySection, {
    dateIso: options?.dateIso,
    markActive: options?.markActive ?? true,
    source: 'smart-gate',
  });
}

/**
 * Syncs daily attendance counts from Manual Roll Call or Register OCR Scan
 * into the exact same MDM Tab 2 daily row and shared sync metadata.
 */
export function syncClassRecordsAttendanceToMdm(
  records: AttendanceDailyRecord[],
  dateIso = getTodayLocalIso(),
  source: 'manual' | 'register-ocr' = 'manual'
): SmartGateMdmSyncMeta {
  const bySection: Record<MdmSectionId, number> = {
    balVatika: 0,
    primary: 0,
    upperPrimary: 0,
    secondary: 0,
  };

  // Deduplicate by classId for the target date in case records contain older entries
  const latestByClass = new Map<string, AttendanceDailyRecord>();
  for (const rec of records) {
    if (rec.date !== dateIso) continue;
    const prev = latestByClass.get(rec.classId);
    if (!prev || rec.updatedAt >= prev.updatedAt) {
      latestByClass.set(rec.classId, rec);
    }
  }

  for (const rec of latestByClass.values()) {
    const sec = classNameToMdmSection(rec.grade);
    const attended = Math.max(0, (rec.presentCount || 0) + (rec.lateCount || 0));
    bySection[sec] += attended;
  }

  return syncSectionCountsToMdm(bySection, {
    dateIso,
    markActive: true,
    source,
  });
}

/**
 * Computes today's real-time MDM ration & cooking cost preview from a given
 * section count breakdown (or directly from today's live MDM state).
 */
export function computeMdmPreviewForSectionCounts(
  bySection: Record<MdmSectionId, number>,
  dateIso = getTodayLocalIso()
): SmartGateDailyMdmSummary {
  const mdm = loadMdmState();
  const totalPresent =
    bySection.balVatika + bySection.primary + bySection.upperPrimary + bySection.secondary;

  const computed = computeMdmFull(mdm);
  const dayIdx = mdm.days.findIndex((d) => d.date === dateIso);
  const dayRow = dayIdx >= 0 ? mdm.days[dayIdx] : null;
  const isSunday = dayRow ? dayRow.dayOfWeek === 0 : new Date().getDay() === 0;

  if (dayIdx >= 0 && !isSunday && !dayRow?.isHoliday) {
    let riceKg = 0;
    let dalKg = 0;
    let soyaKg = 0;
    let eggsCount = 0;
    let laddooCount = 0;
    let oilLitre = 0;
    let vegKg = 0;
    let totalCookingCost = 0;
    let menuLabelEn = 'Rice & Egg Curry';
    let menuLabelOr = 'ଭାତ ଓ ଅଣ୍ଡା ତରକାରୀ';

    for (const sec of MDM_SECTIONS) {
      if (!mdm.enabledSections[sec.id]) continue;
      const d = computed.bySection[sec.id].dailyRows[dayIdx];
      if (!d) continue;
      menuLabelEn = d.menuLabelEn;
      menuLabelOr = d.menuLabelOr;
      riceKg += d.riceKg;
      dalKg += d.dalKg;
      soyaKg += d.soyaKg;
      eggsCount += d.eggsCount;
      laddooCount += d.laddooCount;
      oilLitre += d.oilLitre;
      vegKg += d.vegKg;
      totalCookingCost += d.totalCookingCost;
    }

    return {
      dateIso,
      isSunday: false,
      menuLabelEn,
      menuLabelOr,
      bySection,
      totalPresent,
      primaryGroupPresent: bySection.balVatika + bySection.primary,
      upperPrimaryGroupPresent: bySection.upperPrimary + bySection.secondary,
      riceKg,
      dalKg,
      soyaKg,
      pulsesKg: dalKg + soyaKg,
      eggsCount,
      laddooCount,
      oilLitre,
      vegKg,
      totalCookingCost,
    };
  }

  let riceKg = 0;
  let dalKg = 0;
  let oilLitre = 0;
  let vegKg = 0;
  let totalCookingCost = 0;
  for (const sec of MDM_SECTIONS) {
    const count = bySection[sec.id];
    const norm = mdm.sectionNorms[sec.id];
    riceKg += (count * norm.riceG) / 1000;
    dalKg += (count * norm.dalG) / 1000;
    oilLitre += (count * norm.oilMl) / 1000;
    vegKg += (count * norm.vegG) / 1000;
    totalCookingCost += count * norm.cookingCostPerStudentRs;
  }

  return {
    dateIso,
    isSunday,
    menuLabelEn: isSunday ? 'Sunday Demo Preview (Standard Norm)' : 'Standard MDM Norm',
    menuLabelOr: isSunday ? 'ରବିବାର ଡେମୋ ପ୍ରିଭ୍ୟୁ (ମାନକ ହିସାବ)' : 'ମାନକ MDM ହିସାବ',
    bySection,
    totalPresent,
    primaryGroupPresent: bySection.balVatika + bySection.primary,
    upperPrimaryGroupPresent: bySection.upperPrimary + bySection.secondary,
    riceKg,
    dalKg,
    soyaKg: 0,
    pulsesKg: dalKg,
    eggsCount: 0,
    laddooCount: 0,
    oilLitre,
    vegKg,
    totalCookingCost,
  };
}

/**
 * Reads today's live attendance & MDM totals directly from the shared MDM store
 * (updated by Smart Gate Photo Scan, Manual Roll Call, or Register OCR Scan).
 */
export function computeTodayLiveMdmPreview(
  dateIso = getTodayLocalIso()
): SmartGateDailyMdmSummary {
  const mdm = loadMdmState();
  const meta = loadSmartGateMdmSyncMeta();
  const dayRow = mdm.days.find((d) => d.date === dateIso);

  const bySection: Record<MdmSectionId, number> =
    meta && meta.dateIso === dateIso
      ? { ...meta.bySection }
      : dayRow
      ? { ...dayRow.attendance }
      : { balVatika: 0, primary: 0, upperPrimary: 0, secondary: 0 };

  return computeMdmPreviewForSectionCounts(bySection, dateIso);
}

/**
 * Computes today's real-time MDM ration & cooking cost preview using the exact
 * Odisha PM POSHAN norms from mdmEngine.ts.
 */
export function computeTodaySmartGateMdmPreview(
  records: SmartGateCheckInRecord[],
  dateIso = getTodayLocalIso()
): SmartGateDailyMdmSummary {
  const bySection = countCheckInsBySection(records);
  return computeMdmPreviewForSectionCounts(bySection, dateIso);
}

/* -------------------------------------------------------------------------- */
/* OFFLINE FACE RECOGNITION ENGINE (@vladmandic/face-api)                     */
/* -------------------------------------------------------------------------- */

interface FaceApiNet {
  isLoaded: boolean;
  loadFromUri: (uri: string) => Promise<void>;
}

interface FaceApiDetectionItem {
  detection: { box: { x: number; y: number; width: number; height: number } };
  descriptor: Float32Array;
}

interface FaceApiModule {
  nets: {
    tinyFaceDetector: FaceApiNet;
    faceLandmark68TinyNet: FaceApiNet;
    faceRecognitionNet: FaceApiNet;
  };
  TinyFaceDetectorOptions: new (opts?: { inputSize?: number; scoreThreshold?: number }) => unknown;
  detectSingleFace: (
    input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
    options?: unknown
  ) => {
    withFaceLandmarks: (useTinyModel?: boolean) => {
      withFaceDescriptor: () => Promise<FaceApiDetectionItem | undefined>;
    };
  };
  detectAllFaces: (
    input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
    options?: unknown
  ) => {
    withFaceLandmarks: (useTinyModel?: boolean) => {
      withFaceDescriptors: () => Promise<FaceApiDetectionItem[]>;
    };
  };
  euclideanDistance: (arr1: Float32Array | number[], arr2: Float32Array | number[]) => number;
}

let faceApiInstance: FaceApiModule | null = null;
let modelLoadPromise: Promise<FaceApiModule> | null = null;

export function areSmartGateModelsLoaded(): boolean {
  return Boolean(
    faceApiInstance &&
      faceApiInstance.nets.tinyFaceDetector.isLoaded &&
      faceApiInstance.nets.faceLandmark68TinyNet.isLoaded &&
      faceApiInstance.nets.faceRecognitionNet.isLoaded
  );
}

export async function loadSmartGateModels(): Promise<FaceApiModule> {
  if (areSmartGateModelsLoaded() && faceApiInstance) {
    return faceApiInstance;
  }
  if (modelLoadPromise) return modelLoadPromise;

  modelLoadPromise = (async () => {
    const win = window as unknown as { faceapi?: FaceApiModule };
    if (!win.faceapi) {
      await loadExternalScript(FACE_API_CDN_URL);
    }
    const faceapi = win.faceapi;
    if (!faceapi) {
      throw new Error('face-api runtime did not initialize from CDN.');
    }
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(SMART_GATE_MODEL_BASE_URL),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(SMART_GATE_MODEL_BASE_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(SMART_GATE_MODEL_BASE_URL),
    ]);
    faceApiInstance = faceapi;
    return faceapi;
  })().catch((err) => {
    modelLoadPromise = null;
    throw err;
  });

  return modelLoadPromise;
}

/**
 * Crops a tight, well-lit square thumbnail around a detected face with slight padding.
 */
export function cropFaceThumbnail(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  box: { x: number; y: number; width: number; height: number },
  options?: { outputSize?: number; padRatio?: number; quality?: number }
): string {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth || source.width
      : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight || source.height
      : source.height;

  const outputSize = options?.outputSize ?? 256;
  const padRatio = options?.padRatio ?? 0.28;
  const quality = options?.quality ?? 0.85;

  const pad = Math.max(box.width, box.height) * padRatio;
  const size = Math.min(Math.max(box.width, box.height) + pad * 2, Math.min(srcW, srcH));
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const sx = Math.max(0, Math.min(srcW - size, cx - size / 2));
  const sy = Math.max(0, Math.min(srcH - size, cy - size / 2));

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outputSize, outputSize);
  ctx.drawImage(source, sx, sy, size, size, 0, 0, outputSize, outputSize);

  // Subtle brightness normalization if the cropped face is dim so facial geometry is clear
  try {
    const imgData = ctx.getImageData(0, 0, outputSize, outputSize);
    const d = imgData.data;
    let sumLuma = 0;
    const pixels = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      sumLuma += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    }
    const avgLuma = pixels > 0 ? sumLuma / pixels : 128;
    if (avgLuma > 18 && avgLuma < 85) {
      const gain = Math.min(1.45, 105 / avgLuma);
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.min(255, Math.round(d[i] * gain));
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * gain));
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * gain));
      }
      ctx.putImageData(imgData, 0, 0);
    }
  } catch {
    // Non-fatal if canvas readback is restricted
  }

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Pre-Scan Quality Check: Evaluates image lighting (average luminance) and sharpness
 * (Laplacian variance) before sending cropped faces to Gemini Vision.
 */
export function analyzeFrameQuality(
  source: HTMLVideoElement | HTMLCanvasElement
): FrameQualityReport {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height;

  if (!srcW || !srcH) {
    return {
      ok: false,
      isTooDark: true,
      isTooBlurry: true,
      brightness: 0,
      sharpness: 0,
      warningEn: 'Camera frame could not be captured. Please retake the photo.',
      warningOr: 'କ୍ୟାମେରା ଫ୍ରେମ୍ କ୍ୟାପଚର୍ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଫଟୋ ନିଅନ୍ତୁ।',
    };
  }

  const maxSide = 320;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const sample = document.createElement('canvas');
  sample.width = w;
  sample.height = h;
  const ctx = sample.getContext('2d');
  if (!ctx) {
    return { ok: true, isTooDark: false, isTooBlurry: false, brightness: 120, sharpness: 120 };
  }

  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const gray = new Float32Array(w * h);
  let sumLuma = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    gray[p] = luma;
    sumLuma += luma;
  }
  const brightness = Math.round(sumLuma / (w * h));

  // Laplacian variance (focus/blur check)
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y += 1) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const idx = row + x;
      const lap =
        gray[idx - w] +
        gray[idx + w] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count += 1;
    }
  }
  const meanLap = count > 0 ? lapSum / count : 0;
  const sharpness = Math.round(count > 0 ? lapSqSum / count - meanLap * meanLap : 0);

  const isTooDark = brightness < 44;
  const isTooBlurry = sharpness < 42;

  let warningEn: string | undefined;
  let warningOr: string | undefined;

  if (isTooDark && isTooBlurry) {
    warningEn = `Image is too dark (brightness ${brightness}) and blurry (sharpness ${sharpness}). Turn on classroom lights, hold the camera steady, and retake.`;
    warningOr = `ଫଟୋଟି ଅତ୍ୟଧିକ ଅନ୍ଧାର (ଆଲୋକ ${brightness}) ଏବଂ ଅସ୍ପଷ୍ଟ (ସ୍ପଷ୍ଟତା ${sharpness}) ଅଛି। ଶ୍ରେଣୀଗୃହର ଲାଇଟ୍ ଅନ୍ କରି କ୍ୟାମେରା ସ୍ଥିର ରଖି ପୁଣି ଫଟୋ ନିଅନ୍ତୁ।`;
  } else if (isTooDark) {
    warningEn = `Image is too dark for reliable facial matching (brightness ${brightness}/255). Move to better lighting or turn on lights and retake.`;
    warningOr = `ସଠିକ୍ ଫେସ୍ ଚିହ୍ନଟ ପାଇଁ ଫଟୋଟି ବହୁତ ଅନ୍ଧାର ଅଛି (ଆଲୋକ ${brightness}/255)। ଭଲ ଆଲୋକରେ ପୁଣି ଫଟୋ ନିଅନ୍ତୁ।`;
  } else if (isTooBlurry) {
    warningEn = `Image appears blurry (sharpness score ${sharpness}). Hold the camera steady for 1 second and retake for accurate matching.`;
    warningOr = `ଫଟୋଟି ଅସ୍ପଷ୍ଟ ଦେଖାଯାଉଛି (ସ୍ପଷ୍ଟତା ${sharpness})। କ୍ୟାମେରାକୁ ସ୍ଥିର ରଖି ପୁଣି ସ୍ପଷ୍ଟ ଫଟୋ ନିଅନ୍ତୁ।`;
  }

  return {
    ok: !isTooDark && !isTooBlurry,
    isTooDark,
    isTooBlurry,
    brightness,
    sharpness,
    warningEn,
    warningOr,
  };
}

/**
 * Resizes large uploaded images onto an offscreen canvas (max 1280px) so client-side
 * face detection stays fast and avoids mobile memory spikes.
 */
export async function loadImageFileToCanvas(
  file: File | Blob,
  maxDim = 1280
): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      } as ImageBitmapOptions);
      try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width || 1, bitmap.height || 1));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        return canvas;
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall back to HTMLImageElement decoding
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected image'));
    };
    img.src = url;
  });
}

/**
 * Captures a video frame or copies a canvas into a clean normalized canvas (max 1280px).
 */
export function snapshotSourceToCanvas(
  source: HTMLVideoElement | HTMLCanvasElement,
  maxDim = 1280
): HTMLCanvasElement {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const scale = Math.min(1, maxDim / Math.max(srcW || 1, srcH || 1));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
  }
  return canvas;
}

/**
 * Pre-Scan Face Cropping & Quality Check:
 * 1) Checks lighting & blur quality.
 * 2) Detects every visible face in the classroom photo or live video frame.
 * 3) Crops tight, well-lit 256x256 square thumbnails around each face with ~28% padding.
 */
export async function detectAndCropFacesForAi(
  source: HTMLVideoElement | HTMLCanvasElement
): Promise<PreScanFaceExtractionResult> {
  const frameCanvas = snapshotSourceToCanvas(source, 1280);
  const quality = analyzeFrameQuality(frameCanvas);
  const previewDataUrl = frameCanvas.toDataURL('image/jpeg', 0.85);

  let usedOfflineDetector = false;
  const crops: CroppedFaceCandidate[] = [];

  try {
    const faceapi = await loadSmartGateModels();
    usedOfflineDetector = true;

    let detections = await faceapi
      .detectAllFaces(
        frameCanvas,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.28 })
      )
      .withFaceLandmarks(true)
      .withFaceDescriptors();

    if (detections.length === 0) {
      detections = await faceapi
        .detectAllFaces(
          frameCanvas,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.18 })
        )
        .withFaceLandmarks(true)
        .withFaceDescriptors();
    }

    // Sort faces left-to-right, top-to-bottom for intuitive face indexing
    const sorted = [...detections].sort((a, b) => {
      const rowDiff = Math.abs(a.detection.box.y - b.detection.box.y);
      if (rowDiff > 60) return a.detection.box.y - b.detection.box.y;
      return a.detection.box.x - b.detection.box.x;
    });

    sorted.slice(0, 30).forEach((det, idx) => {
      const box = {
        x: Math.max(0, det.detection.box.x),
        y: Math.max(0, det.detection.box.y),
        width: det.detection.box.width,
        height: det.detection.box.height,
      };
      const cropDataUrl = cropFaceThumbnail(frameCanvas, box, {
        outputSize: 256,
        padRatio: 0.28,
        quality: 0.85,
      });
      if (cropDataUrl) {
        crops.push({
          faceIndex: idx,
          box,
          cropDataUrl,
          descriptor: Array.from(det.descriptor),
        });
      }
    });
  } catch {
    usedOfflineDetector = false;
  }

  return {
    frameCanvas,
    previewDataUrl,
    sourceWidth: frameCanvas.width,
    sourceHeight: frameCanvas.height,
    quality,
    crops,
    usedOfflineDetector,
  };
}

export interface GeminiFaceMatchApiResponse {
  ok: boolean;
  model: string;
  apiPath?: string;
  threshold: number;
  className: string;
  matchedRollNumbers: string[];
  confidenceScore: number;
  unmatchedCount: number;
  faceMatches: Array<{
    faceIndex: number;
    matchedRollNumber: string | null;
    matchedStudentId: string | null;
    matchedName: string | null;
    confidenceScore: number;
    geometryNotes: string;
  }>;
  elapsedMs?: number;
  error?: string;
}

/**
 * Calls server-side Gemini 2.5 Flash structured facial geometry comparison endpoint.
 * Enforces >= 0.80 confidence threshold before returning matched students.
 */
export async function matchCroppedFacesWithGemini(params: {
  className: string;
  crops: CroppedFaceCandidate[];
  referenceStudents: SmartGateStudent[];
  alreadyCheckedInMap: Map<string, SmartGateCheckInRecord>;
}): Promise<{
  apiResult: GeminiFaceMatchApiResponse;
  detectedFaces: SmartGateDetectedFace[];
}> {
  const response = await fetch('/api/attendance/face-match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      className: params.className,
      croppedFaces: params.crops.map((c) => ({
        faceIndex: c.faceIndex,
        cropDataUrl: c.cropDataUrl,
      })),
      referenceStudents: params.referenceStudents.map((s) => ({
        id: s.id,
        name: s.name,
        rollNo: s.rollNo,
        className: s.className,
        photoDataUrl: s.photoDataUrl,
      })),
    }),
  });

  const data = (await response.json()) as GeminiFaceMatchApiResponse;
  if (!response.ok || !data.ok) {
    throw new Error(data.error || 'Gemini face matching request failed.');
  }

  const studentById = new Map<string, SmartGateStudent>();
  const studentByRoll = new Map<string, SmartGateStudent>();
  for (const s of params.referenceStudents) {
    studentById.set(s.id, s);
    studentByRoll.set(s.rollNo.trim().toLowerCase(), s);
  }

  const matchByFaceIndex = new Map<number, GeminiFaceMatchApiResponse['faceMatches'][number]>();
  for (const item of data.faceMatches || []) {
    matchByFaceIndex.set(item.faceIndex, item);
  }

  const detectedFaces: SmartGateDetectedFace[] = params.crops.map((crop) => {
    const match = matchByFaceIndex.get(crop.faceIndex);
    const score = match ? Number(match.confidenceScore) || 0 : 0;
    const passed = score >= GEMINI_FACE_CONFIDENCE_THRESHOLD;
    const matchedStudent =
      passed && match
        ? (match.matchedStudentId ? studentById.get(match.matchedStudentId) : undefined) ||
          (match.matchedRollNumber
            ? studentByRoll.get(match.matchedRollNumber.trim().toLowerCase())
            : undefined) ||
          null
        : null;

    const existing = matchedStudent ? params.alreadyCheckedInMap.get(matchedStudent.id) : undefined;
    return {
      faceIndex: crop.faceIndex,
      box: crop.box,
      matchedStudent,
      distance: matchedStudent ? Number((1 - score).toFixed(3)) : 1,
      confidence: matchedStudent ? Math.round(score * 100) : Math.round(score * 100),
      alreadyPresent: Boolean(existing),
      timestampLabel: existing?.timestampLabel,
      cropDataUrl: crop.cropDataUrl,
      geometryNotes: match?.geometryNotes,
    };
  });

  return {
    apiResult: data,
    detectedFaces,
  };
}

/**
 * Offline fallback matcher using extracted 128-d descriptors when network is unavailable.
 */
export function matchCroppedFacesOffline(
  crops: CroppedFaceCandidate[],
  students: SmartGateStudent[],
  alreadyCheckedInMap: Map<string, SmartGateCheckInRecord>,
  matchThreshold = 0.48
): SmartGateDetectedFace[] {
  const validStudents = students.filter(
    (s) => Array.isArray(s.descriptor) && s.descriptor.length === 128
  );

  const euclidean = (a: number[], b: number[]): number => {
    let sum = 0;
    for (let i = 0; i < 128; i += 1) {
      const diff = (a[i] || 0) - (b[i] || 0);
      sum += diff * diff;
    }
    return Math.sqrt(sum);
  };

  const rawResults = crops.map((crop) => {
    if (!crop.descriptor || crop.descriptor.length !== 128 || validStudents.length === 0) {
      return {
        crop,
        matchedStudent: null as SmartGateStudent | null,
        distance: 1,
        confidence: 0,
      };
    }

    let bestStudent: SmartGateStudent | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const s of validStudents) {
      const dist = euclidean(crop.descriptor, s.descriptor);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestStudent = s;
      }
    }

    const rawConfidence = Math.max(0, Math.min(99, Math.round((1 - bestDistance / 1.1) * 100)));
    const isMatch = bestStudent !== null && bestDistance <= matchThreshold && rawConfidence >= 80;
    return {
      crop,
      matchedStudent: isMatch ? bestStudent : null,
      distance: bestDistance,
      confidence: isMatch ? rawConfidence : 0,
    };
  });

  const bestIdxByStudent = new Map<string, { idx: number; dist: number }>();
  rawResults.forEach((r, idx) => {
    if (!r.matchedStudent) return;
    const prev = bestIdxByStudent.get(r.matchedStudent.id);
    if (!prev || r.distance < prev.dist) {
      bestIdxByStudent.set(r.matchedStudent.id, { idx, dist: r.distance });
    }
  });

  return rawResults.map((r, idx) => {
    let finalStudent = r.matchedStudent;
    if (finalStudent) {
      const winner = bestIdxByStudent.get(finalStudent.id);
      if (winner && winner.idx !== idx) finalStudent = null;
    }
    const existing = finalStudent ? alreadyCheckedInMap.get(finalStudent.id) : undefined;
    return {
      faceIndex: r.crop.faceIndex,
      box: r.crop.box,
      matchedStudent: finalStudent,
      distance: r.distance,
      confidence: finalStudent ? r.confidence : 0,
      alreadyPresent: Boolean(existing),
      timestampLabel: existing?.timestampLabel,
      cropDataUrl: r.crop.cropDataUrl,
    };
  });
}

export async function extractSingleFaceDescriptor(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<{
  descriptor: number[];
  box: { x: number; y: number; width: number; height: number };
  photoDataUrl: string;
} | null> {
  const faceapi = await loadSmartGateModels();

  let det = await faceapi
    .detectSingleFace(
      source,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 })
    )
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!det) {
    det = await faceapi
      .detectSingleFace(
        source,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.22 })
      )
      .withFaceLandmarks(true)
      .withFaceDescriptor();
  }

  if (!det) return null;

  const box = {
    x: det.detection.box.x,
    y: det.detection.box.y,
    width: det.detection.box.width,
    height: det.detection.box.height,
  };

  return {
    descriptor: Array.from(det.descriptor),
    box,
    photoDataUrl: cropFaceThumbnail(source, box, { outputSize: 256, padRatio: 0.3, quality: 0.85 }),
  };
}

export async function detectAndMatchFaces(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  students: SmartGateStudent[],
  alreadyCheckedInMap: Map<string, SmartGateCheckInRecord>,
  options?: { inputSize?: number; scoreThreshold?: number; matchThreshold?: number }
): Promise<SmartGateDetectedFace[]> {
  const faceapi = await loadSmartGateModels();
  const inputSize = options?.inputSize ?? 416;
  const scoreThreshold = options?.scoreThreshold ?? 0.32;
  const matchThreshold = options?.matchThreshold ?? SMART_GATE_MATCH_THRESHOLD;

  const detections = await faceapi
    .detectAllFaces(source, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold }))
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  if (!detections.length) return [];

  const studentVectors = students
    .filter((s) => Array.isArray(s.descriptor) && s.descriptor.length === 128)
    .map((s) => ({
      student: s,
      vec: new Float32Array(s.descriptor),
    }));

  // Compute best match for each detected face
  const rawResults = detections.map((det) => {
    let bestStudent: SmartGateStudent | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const entry of studentVectors) {
      const dist = faceapi.euclideanDistance(det.descriptor, entry.vec);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestStudent = entry.student;
      }
    }

    const isMatch = bestStudent !== null && bestDistance <= matchThreshold;
    const confidence = isMatch
      ? Math.max(55, Math.min(99, Math.round((1 - bestDistance / 1.1) * 100)))
      : 0;

    return {
      box: {
        x: det.detection.box.x,
        y: det.detection.box.y,
        width: det.detection.box.width,
        height: det.detection.box.height,
      },
      matchedStudent: isMatch ? bestStudent : null,
      distance: bestDistance,
      confidence,
    };
  });

  // Ensure each registered student is matched at most once per frame (lowest distance wins)
  const bestIdxPerStudent = new Map<string, { idx: number; dist: number }>();
  rawResults.forEach((res, idx) => {
    if (!res.matchedStudent) return;
    const prev = bestIdxPerStudent.get(res.matchedStudent.id);
    if (!prev || res.distance < prev.dist) {
      bestIdxPerStudent.set(res.matchedStudent.id, { idx, dist: res.distance });
    }
  });

  return rawResults.map((res, idx) => {
    let finalStudent = res.matchedStudent;
    if (finalStudent) {
      const winner = bestIdxPerStudent.get(finalStudent.id);
      if (winner && winner.idx !== idx) {
        finalStudent = null;
      }
    }
    const existing = finalStudent ? alreadyCheckedInMap.get(finalStudent.id) : undefined;
    return {
      box: res.box,
      matchedStudent: finalStudent,
      distance: res.distance,
      confidence: finalStudent ? res.confidence : 0,
      alreadyPresent: Boolean(existing),
      timestampLabel: existing?.timestampLabel,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* CANVAS OVERLAY RENDERER (GREEN MATCHED + YELLOW UNRECOGNIZED BOXES)        */
/* -------------------------------------------------------------------------- */

export function drawSmartGateOverlay(
  canvas: HTMLCanvasElement,
  faces: SmartGateDetectedFace[],
  options?: { mirror?: boolean; isOr?: boolean }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const mirror = Boolean(options?.mirror);
  const isOr = Boolean(options?.isOr);

  for (const face of faces) {
    const rawX = face.box.x;
    const x = mirror ? w - rawX - face.box.width : rawX;
    const y = face.box.y;
    const bw = face.box.width;
    const bh = face.box.height;

    const isMatched = Boolean(face.matchedStudent);
    // Green for verified matches (>=80%), Yellow for unrecognized / low-confidence faces
    const strokeColor = isMatched ? '#16a34a' : '#eab308';
    const fillTint = isMatched ? 'rgba(34, 197, 94, 0.14)' : 'rgba(250, 204, 21, 0.16)';
    const fillBadge = isMatched ? 'rgba(21, 128, 61, 0.95)' : 'rgba(234, 179, 8, 0.96)';
    const primaryTextColor = isMatched ? '#ffffff' : '#1e293b';
    const secondaryTextColor = isMatched ? '#dcfce7' : '#334155';

    ctx.save();
    ctx.lineWidth = Math.max(3, Math.round(w / 210));
    ctx.strokeStyle = strokeColor;
    ctx.strokeRect(x, y, bw, bh);

    ctx.fillStyle = fillTint;
    ctx.fillRect(x, y, bw, bh);

    const fontSize = Math.max(13, Math.min(20, Math.round(w / 46)));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;

    const primaryLine = face.matchedStudent
      ? `✓ ${face.matchedStudent.name} · ${isOr ? 'ରୋଲ୍' : 'Roll'} ${face.matchedStudent.rollNo}`
      : isOr
      ? 'ଅଚିହ୍ନା ମୁହଁ'
      : 'Unrecognized Face';

    const secondaryLine = face.matchedStudent
      ? `${face.matchedStudent.className}${face.confidence ? ` · ${face.confidence}%` : ''}`
      : isOr
      ? '<80% କିମ୍ବା ଅପଞ୍ଜୀକୃତ'
      : 'Below 80% or Unregistered';

    const subFontSize = Math.max(11, fontSize - 3);
    const w1 = ctx.measureText(primaryLine).width;
    ctx.font = `600 ${subFontSize}px system-ui, -apple-system, sans-serif`;
    const w2 = ctx.measureText(secondaryLine).width;

    const padX = 10;
    const padY = 6;
    const boxW = Math.max(bw, Math.max(w1, w2) + padX * 2);
    const boxH = fontSize + subFontSize + padY * 2 + 6;
    const labelX = Math.max(4, Math.min(w - boxW - 4, x));
    const labelY = y - boxH - 4 >= 4 ? y - boxH - 4 : Math.min(h - boxH - 4, y + bh + 4);

    ctx.fillStyle = fillBadge;
    ctx.beginPath();
    ctx.roundRect(labelX, labelY, boxW, boxH, 8);
    ctx.fill();

    ctx.fillStyle = primaryTextColor;
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(primaryLine, labelX + padX, labelY + padY + fontSize - 2);

    ctx.fillStyle = secondaryTextColor;
    ctx.font = `600 ${subFontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(secondaryLine, labelX + padX, labelY + padY + fontSize + subFontSize + 3);
    ctx.restore();
  }
}
