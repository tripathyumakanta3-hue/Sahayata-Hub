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

/* -------------------------------------------------------------------------- */
/* TYPES & CONSTANTS                                                          */
/* -------------------------------------------------------------------------- */

export const MAX_DEMO_STUDENTS = 10;
export const SMART_GATE_MODEL_BASE_URL =
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';
const FACE_API_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js';
export const SMART_GATE_MATCH_THRESHOLD = 0.54;
export const MDM_UPDATED_EVENT = 'sahayata-mdm-updated';
export const SMART_GATE_UPDATED_EVENT = 'sahayata-smart-gate-updated';

const STUDENTS_STORAGE_KEY = 'sahayata_hub_smart_gate_students_v1';
const ATTENDANCE_STORAGE_KEY = 'sahayata_hub_smart_gate_attendance_v1';
const MDM_SYNC_META_KEY = 'sahayata_hub_smart_gate_mdm_sync_v1';

const IDB_NAME = 'sahayata_smart_gate_offline_db';
const IDB_STORE = 'kv';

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
  section: MdmSectionId;
  photoDataUrl: string;
  descriptor: number[];
  registeredAt: string;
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
  source: 'camera' | 'group_photo';
}

export interface SmartGateDetectedFace {
  box: { x: number; y: number; width: number; height: number };
  matchedStudent: SmartGateStudent | null;
  distance: number;
  confidence: number;
  alreadyPresent: boolean;
  timestampLabel?: string;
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
/* INDEXEDDB MIRROR FOR OFFLINE PWA DURABILITY                                */
/* -------------------------------------------------------------------------- */

function openSmartGateIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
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

/* -------------------------------------------------------------------------- */
/* LOCAL STORAGE + IDB REGISTRY & DAILY ATTENDANCE STORE                      */
/* -------------------------------------------------------------------------- */

export function loadRegisteredStudents(): SmartGateStudent[] {
  try {
    const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is SmartGateStudent =>
        Boolean(s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.descriptor) && s.descriptor.length === 128)
    );
  } catch {
    return [];
  }
}

export function saveRegisteredStudents(students: SmartGateStudent[]): void {
  const capped = students.slice(0, MAX_DEMO_STUDENTS);
  try {
    localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    // Quota safety
  }
  void idbWrite(STUDENTS_STORAGE_KEY, capped);
  window.dispatchEvent(new CustomEvent(SMART_GATE_UPDATED_EVENT));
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
 * Restores face registry & today's attendance from IndexedDB if localStorage was cleared.
 */
export async function hydrateSmartGateFromIdb(): Promise<{
  students: SmartGateStudent[];
  todayCheckIns: SmartGateCheckInRecord[];
}> {
  let students = loadRegisteredStudents();
  if (students.length === 0) {
    const fromIdb = await idbRead<SmartGateStudent[]>(STUDENTS_STORAGE_KEY);
    if (Array.isArray(fromIdb) && fromIdb.length > 0) {
      students = fromIdb;
      try {
        localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(students));
      } catch {
        // Ignore
      }
    }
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
    return isOr ? 'ମାନୁଆଲ୍ ଉପସ୍ଥାନ' : 'Manual Roll Call';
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
    days = buildMonthDays(targetYear, targetMonth, mdm.enrolment, true);
  }

  // Ensure sections that have verified students are enabled in MDM Tab 2 so totals always match
  const nextEnabled = { ...mdm.enabledSections };
  (Object.keys(bySection) as MdmSectionId[]).forEach((sec) => {
    if (bySection[sec] > 0) {
      nextEnabled[sec] = true;
    }
  });

  const updatedDays = days.map((row) => {
    if (row.date !== dateIso) return row;
    return {
      ...row,
      // If a non-Sunday working day was marked holiday, uncheck holiday when students are marked present
      isHoliday: row.dayOfWeek === 0 ? row.isHoliday : totalPresent > 0 ? false : row.isHoliday,
      attendance: {
        balVatika: bySection.balVatika,
        primary: bySection.primary,
        upperPrimary: bySection.upperPrimary,
        secondary: bySection.secondary,
      },
    };
  });

  const nextState = {
    ...mdm,
    enabledSections: nextEnabled,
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
 * Exhibition Demo Control: clears today's Smart Gate verified check-ins and
 * resets today's MDM Tab 2 counts to 0 so the live demo can be repeated cleanly.
 */
export function resetTodaySmartGateDemo(dateIso = getTodayLocalIso()): SmartGateMdmSyncMeta {
  saveTodayCheckIns([], dateIso);
  return syncSectionCountsToMdm(
    { balVatika: 0, primary: 0, upperPrimary: 0, secondary: 0 },
    { dateIso, markActive: false, source: 'smart-gate' }
  );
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
 * Crops a clean 180x180 square thumbnail around the detected face so localStorage stays compact.
 */
function cropFaceThumbnail(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  box: { x: number; y: number; width: number; height: number }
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

  const pad = Math.max(box.width, box.height) * 0.35;
  const size = Math.min(Math.max(box.width, box.height) + pad * 2, Math.min(srcW, srcH));
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const sx = Math.max(0, Math.min(srcW - size, cx - size / 2));
  const sy = Math.max(0, Math.min(srcH - size, cy - size / 2));

  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, sx, sy, size, size, 0, 0, 180, 180);
  return canvas.toDataURL('image/jpeg', 0.78);
}

/**
 * Resizes large uploaded images onto an offscreen canvas (max 1280px) so client-side
 * face detection stays fast and avoids mobile memory spikes.
 */
export function loadImageFileToCanvas(file: File, maxDim = 1280): Promise<HTMLCanvasElement> {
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
    photoDataUrl: cropFaceThumbnail(source, box),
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

  const studentVectors = students.map((s) => ({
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
/* CANVAS OVERLAY RENDERER (GREEN BOUNDING BOX + NAME + TIMESTAMP)            */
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
    const strokeColor = isMatched ? '#16a34a' : '#f59e0b';
    const fillBadge = isMatched ? 'rgba(21, 128, 61, 0.94)' : 'rgba(180, 83, 9, 0.90)';

    // Bounding box
    ctx.save();
    ctx.lineWidth = Math.max(3, Math.round(w / 220));
    ctx.strokeStyle = strokeColor;
    ctx.strokeRect(x, y, bw, bh);

    // Subtle corner accent glow
    ctx.fillStyle = isMatched ? 'rgba(34, 197, 94, 0.12)' : 'rgba(245, 158, 11, 0.10)';
    ctx.fillRect(x, y, bw, bh);

    // Label text
    const fontSize = Math.max(13, Math.min(20, Math.round(w / 46)));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;

    const primaryLine = face.matchedStudent
      ? `✓ ${face.matchedStudent.name} (${face.matchedStudent.className})`
      : isOr
      ? 'ଅଜଣା ମୁହଁ (ପଞ୍ଜୀକୃତ ନୁହେଁ)'
      : 'Unregistered Face';

    const secondaryLine = face.matchedStudent
      ? `${face.alreadyPresent ? (isOr ? 'ଉପସ୍ଥିତ' : 'Present') : isOr ? 'ଚିହ୍ନିତ' : 'Marked Present'} · ${
          face.timestampLabel || formatTimeLabel()
        }`
      : isOr
      ? 'ରେଜିଷ୍ଟ୍ରିରେ ଯୋଡ଼ନ୍ତୁ'
      : 'Register in Student Face Registry';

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

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(primaryLine, labelX + padX, labelY + padY + fontSize - 2);

    ctx.fillStyle = '#dcfce7';
    ctx.font = `600 ${subFontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(secondaryLine, labelX + padX, labelY + padY + fontSize + subFontSize + 3);
    ctx.restore();
  }
}
