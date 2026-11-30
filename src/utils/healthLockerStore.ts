export interface HealthProfileMetrics {
  heightCm: string;
  weightKg: string;
  waistCm?: string;
  chronicDetails: string;
  updatedAt: string;
}

export type VitalReadingType = 'bp' | 'sugar' | 'weight' | 'spo2' | 'temp';

export type BloodSugarContext = 'fasting' | 'post_meal' | 'random' | 'hba1c';

export interface HealthVitalLog {
  id: string;
  type: VitalReadingType;
  recordedAt: string; // ISO datetime or YYYY-MM-DDTHH:mm
  // Blood pressure fields
  systolic?: number;
  diastolic?: number;
  pulseBpm?: number;
  // Blood sugar fields
  sugarValue?: number;
  sugarContext?: BloodSugarContext;
  // General vital fields
  weightKg?: number;
  spo2Percent?: number;
  tempFahrenheit?: number;
  notes?: string;
}

export type VaultDocCategory =
  | 'prescription'
  | 'lab_report'
  | 'certificate'
  | 'discharge'
  | 'other';

export interface HealthVaultDocument {
  id: string;
  title: string;
  category: VaultDocCategory;
  recordDate: string; // YYYY-MM-DD
  uploadedAt: string; // ISO string
  doctorOrFacility: string;
  notes?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  hasBinaryBlob: boolean;
  fallbackDataUrl?: string;
}

const STORAGE_PROFILE_METRICS = 'sahayata_swasthya_locker_profile_v1';
const STORAGE_VITAL_LOGS = 'sahayata_swasthya_locker_vitals_v1';
const STORAGE_VAULT_DOCS = 'sahayata_swasthya_locker_docs_v1';

const IDB_NAME = 'sahayata_health_locker_db_v1';
const IDB_STORE = 'vault_files';

export const ALLOWED_VAULT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const MAX_VAULT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota exceptions gracefully
  }
}

export function loadHealthProfileMetrics(): HealthProfileMetrics {
  const saved = safeReadJson<Partial<HealthProfileMetrics>>(STORAGE_PROFILE_METRICS, {});
  return {
    heightCm: typeof saved.heightCm === 'string' ? saved.heightCm : '',
    weightKg: typeof saved.weightKg === 'string' ? saved.weightKg : '',
    waistCm: typeof saved.waistCm === 'string' ? saved.waistCm : '',
    chronicDetails: typeof saved.chronicDetails === 'string' ? saved.chronicDetails : '',
    updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : '',
  };
}

export function saveHealthProfileMetrics(metrics: HealthProfileMetrics): void {
  safeWriteJson(STORAGE_PROFILE_METRICS, metrics);
}

export function loadVitalLogs(): HealthVitalLog[] {
  const list = safeReadJson<HealthVitalLog[]>(STORAGE_VITAL_LOGS, []);
  return Array.isArray(list) ? list : [];
}

export function saveVitalLogs(logs: HealthVitalLog[]): void {
  safeWriteJson(STORAGE_VITAL_LOGS, logs);
}

export function loadVaultDocuments(): HealthVaultDocument[] {
  const list = safeReadJson<HealthVaultDocument[]>(STORAGE_VAULT_DOCS, []);
  return Array.isArray(list) ? list : [];
}

export function saveVaultDocuments(docs: HealthVaultDocument[]): void {
  safeWriteJson(STORAGE_VAULT_DOCS, docs);
}

// ============================================================================
// INDEXEDDB PRIVATE LOCAL FILE VAULT (PDFs & PRESCRIPTION IMAGES)
// ============================================================================

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveVaultFileBlob(docId: string, blob: Blob): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, docId);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadVaultFileBlob(docId: string): Promise<Blob | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(docId);
      req.onsuccess = () => {
        db.close();
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteVaultFileBlob(docId: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(docId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

// ============================================================================
// PERSONAL REFERENCE HELPERS (INFORMATIONAL ONLY, NON-DIAGNOSTIC)
// ============================================================================

export function calculateBmi(heightCmStr: string, weightKgStr: string): number | null {
  const h = Number(heightCmStr);
  const w = Number(weightKgStr);
  if (!h || !w || h < 50 || h > 260 || w < 10 || w > 350) return null;
  const meters = h / 100;
  return Number((w / (meters * meters)).toFixed(1));
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getBpReferenceTag(
  systolic: number,
  diastolic: number
): { labelEn: string; labelOr: string; tone: 'nominal' | 'caution' | 'high' } {
  if (systolic >= 140 || diastolic >= 90) {
    return { labelEn: 'Above Ref. Range', labelOr: 'ସାଧାରଣ ସୀମାରୁ ଅଧିକ', tone: 'high' };
  }
  if (systolic >= 120 || diastolic >= 80) {
    return { labelEn: 'Borderline Ref.', labelOr: 'ମଧ୍ୟମ ସୀମା', tone: 'caution' };
  }
  if (systolic < 90 || diastolic < 60) {
    return { labelEn: 'Below Ref. Range', labelOr: 'ସାଧାରଣ ସୀମାରୁ କମ୍', tone: 'caution' };
  }
  return { labelEn: 'Within Ref. Range', labelOr: 'ସାଧାରଣ ସୀମା ମଧ୍ୟରେ', tone: 'nominal' };
}

export function getSugarReferenceTag(
  value: number,
  context: BloodSugarContext
): { labelEn: string; labelOr: string; tone: 'nominal' | 'caution' | 'high' } {
  if (context === 'hba1c') {
    if (value >= 6.5) return { labelEn: 'Above Ref. Range', labelOr: 'ସୀମାରୁ ଅଧିକ', tone: 'high' };
    if (value >= 5.7) return { labelEn: 'Borderline Ref.', labelOr: 'ମଧ୍ୟମ ସୀମା', tone: 'caution' };
    return { labelEn: 'Within Ref. Range', labelOr: 'ସାଧାରଣ ସୀମା ମଧ୍ୟରେ', tone: 'nominal' };
  }
  if (context === 'fasting') {
    if (value >= 126) return { labelEn: 'Above Ref. Range', labelOr: 'ସୀମାରୁ ଅଧିକ', tone: 'high' };
    if (value >= 100 || value < 70) {
      return { labelEn: 'Outside Typical Fasting', labelOr: 'ସତର୍କତା ସୀମା', tone: 'caution' };
    }
    return { labelEn: 'Within Ref. Range', labelOr: 'ସାଧାରଣ ସୀମା ମଧ୍ୟରେ', tone: 'nominal' };
  }
  if (context === 'post_meal') {
    if (value >= 200) return { labelEn: 'Above Ref. Range', labelOr: 'ସୀମାରୁ ଅଧିକ', tone: 'high' };
    if (value >= 140 || value < 70) {
      return { labelEn: 'Borderline Ref.', labelOr: 'ମଧ୍ୟମ ସୀମା', tone: 'caution' };
    }
    return { labelEn: 'Within Ref. Range', labelOr: 'ସାଧାରଣ ସୀମା ମଧ୍ୟରେ', tone: 'nominal' };
  }
  if (value >= 200) return { labelEn: 'Above Ref. Range', labelOr: 'ସୀମାରୁ ଅଧିକ', tone: 'high' };
  if (value < 70) return { labelEn: 'Below Ref. Range', labelOr: 'ସୀମାରୁ କମ୍', tone: 'caution' };
  return { labelEn: 'Logged Reading', labelOr: 'ନଥିଭୁକ୍ତ ମୂଲ୍ୟ', tone: 'nominal' };
}

export function createSampleVitalsForDemo(): HealthVitalLog[] {
  const daysAgo = (d: number, hour: string) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}T${hour}`;
  };

  return [
    {
      id: `vital-demo-bp-1-${Date.now()}`,
      type: 'bp',
      recordedAt: daysAgo(0, '08:15'),
      systolic: 124,
      diastolic: 80,
      pulseBpm: 74,
      notes: 'Morning sitting check before tea',
    },
    {
      id: `vital-demo-sugar-1-${Date.now()}`,
      type: 'sugar',
      recordedAt: daysAgo(1, '07:45'),
      sugarValue: 108,
      sugarContext: 'fasting',
      notes: 'Fasting glucometer log at home',
    },
    {
      id: `vital-demo-bp-2-${Date.now()}`,
      type: 'bp',
      recordedAt: daysAgo(4, '18:30'),
      systolic: 132,
      diastolic: 86,
      pulseBpm: 78,
      notes: 'Evening clinic follow-up check',
    },
    {
      id: `vital-demo-sugar-2-${Date.now()}`,
      type: 'sugar',
      recordedAt: daysAgo(6, '14:10'),
      sugarValue: 146,
      sugarContext: 'post_meal',
      notes: '2 hours after lunch',
    },
    {
      id: `vital-demo-weight-1-${Date.now()}`,
      type: 'weight',
      recordedAt: daysAgo(10, '07:30'),
      weightKg: 68.5,
      notes: 'Monthly weight check-in',
    },
  ];
}
