import type { QuestionPaperResult } from '../types';
import {
  getTlmTypeLabel,
  type TlmAsset,
  type TlmAudioOverviewContent,
  type TlmFlashcardsContent,
  type TlmNotesContent,
  type TlmQuizContent,
  type TlmSlidesContent,
  type TlmVideoOverviewContent,
} from '../types/tlm';

export type OfflineMaterialKind = 'tlm' | 'question_paper' | 'panchapadi';
export type OfflineScopeRole = 'student' | 'teacher' | 'admin' | 'developer';

export interface OfflineStorageScope {
  schoolId: string;
  role: OfflineScopeRole;
  teacherId?: string;
  studentId?: string;
}

export interface OfflineMaterialRecord<T = unknown> {
  id: string;
  logicalId?: string;
  namespace?: string;
  schoolId?: string;
  ownerId?: string;
  kind: OfflineMaterialKind;
  title: string;
  subtitle: string;
  savedAt: string;
  payload: T;
}

interface OfflineKvRecord {
  scopedKey: string;
  namespace: string;
  key: string;
  value: unknown;
  updatedAt: string;
}

const DB_NAME = 'sahayata_offline_materials_v1';
const DB_VERSION = 2;
const STORE_NAME = 'materials';
const KV_STORE_NAME = 'kv_store';
const FALLBACK_LS_KEY = 'sahayata_offline_materials_fallback_v1';
const FALLBACK_KV_PREFIX = 'sahayata_kv::';

const DEFAULT_LEGACY_SCHOOL_ID = 'default-school';
const DEFAULT_LEGACY_TEACHER_ID = '';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function sanitizeSegment(value: string | undefined | null, fallback: string): string {
  const cleaned = (value ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || fallback;
}

export function resolveOfflineOwnerId(scope: OfflineStorageScope): string {
  if (scope.role === 'student') {
    return sanitizeSegment(scope.studentId, 'student-default');
  }
  if (scope.teacherId) {
    return sanitizeSegment(scope.teacherId, `${scope.role}-default`);
  }
  return `${scope.role}-default`;
}

export function buildOfflineNamespace(scope: OfflineStorageScope): string {
  const schoolSeg = sanitizeSegment(scope.schoolId, DEFAULT_LEGACY_SCHOOL_ID);
  const ownerSeg = resolveOfflineOwnerId(scope);
  return `${schoolSeg}::${scope.role}::${ownerSeg}`;
}

let activeScope: OfflineStorageScope = {
  schoolId: DEFAULT_LEGACY_SCHOOL_ID,
  role: 'teacher',
  teacherId: DEFAULT_LEGACY_TEACHER_ID,
};

/**
 * Binds all offline IndexedDB/fallback storage reads and writes strictly to the active
 * teacherId or studentId inside the schoolId namespace without deleting other users' data.
 */
export function setActiveOfflineScope(scope: OfflineStorageScope): string {
  activeScope = {
    schoolId: sanitizeSegment(scope.schoolId, DEFAULT_LEGACY_SCHOOL_ID),
    role: scope.role,
    teacherId: scope.teacherId ? sanitizeSegment(scope.teacherId, DEFAULT_LEGACY_TEACHER_ID) : undefined,
    studentId: scope.studentId ? sanitizeSegment(scope.studentId, 'student-default') : undefined,
  };
  return buildOfflineNamespace(activeScope);
}

export function getActiveOfflineScope(): OfflineStorageScope {
  return { ...activeScope };
}

export function getActiveOfflineNamespace(scopeOverride?: OfflineStorageScope): string {
  return buildOfflineNamespace(scopeOverride ?? activeScope);
}

function makeScopedMaterialId(logicalId: string, namespace: string): string {
  const prefix = `${namespace}::`;
  return logicalId.startsWith(prefix) ? logicalId : `${prefix}${logicalId}`;
}

function migrateLegacyRecord(record: OfflineMaterialRecord): OfflineMaterialRecord {
  if (record.namespace && record.schoolId && record.ownerId) return record;
  const legacyNs = buildOfflineNamespace({
    schoolId: DEFAULT_LEGACY_SCHOOL_ID,
    role: 'teacher',
    teacherId: DEFAULT_LEGACY_TEACHER_ID,
  });
  return {
    ...record,
    logicalId: record.logicalId ?? record.id,
    namespace: record.namespace ?? legacyNs,
    schoolId: record.schoolId ?? DEFAULT_LEGACY_SCHOOL_ID,
    ownerId: record.ownerId ?? DEFAULT_LEGACY_TEACHER_ID,
  };
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = req.result;
        const tx = req.transaction;
        const oldVersion = event.oldVersion;

        let store: IDBObjectStore;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        } else if (tx) {
          store = tx.objectStore(STORE_NAME);
        } else {
          return;
        }

        if (!store.indexNames.contains('kind')) {
          store.createIndex('kind', 'kind', { unique: false });
        }
        if (!store.indexNames.contains('savedAt')) {
          store.createIndex('savedAt', 'savedAt', { unique: false });
        }
        if (!store.indexNames.contains('namespace')) {
          store.createIndex('namespace', 'namespace', { unique: false });
        }
        if (!store.indexNames.contains('schoolId')) {
          store.createIndex('schoolId', 'schoolId', { unique: false });
        }
        if (!store.indexNames.contains('ownerId')) {
          store.createIndex('ownerId', 'ownerId', { unique: false });
        }

        if (!db.objectStoreNames.contains(KV_STORE_NAME)) {
          const kvStore = db.createObjectStore(KV_STORE_NAME, { keyPath: 'scopedKey' });
          kvStore.createIndex('namespace', 'namespace', { unique: false });
        }

        // Losslessly migrate pre-v2 records into the default school/teacher namespace (never delete data).
        if (oldVersion > 0 && oldVersion < 2) {
          const cursorReq = store.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            const current = cursor.value as OfflineMaterialRecord;
            if (!current.namespace || !current.schoolId || !current.ownerId) {
              cursor.update(migrateLegacyRecord(current));
            }
            cursor.continue();
          };
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function readFallback(): OfflineMaterialRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as OfflineMaterialRecord[]).map(migrateLegacyRecord);
  } catch {
    return [];
  }
}

function writeFallback(items: OfflineMaterialRecord[]): void {
  try {
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore storage quota errors
  }
}

export async function saveOfflineMaterial<T>(
  record: Omit<OfflineMaterialRecord<T>, 'savedAt'> & { savedAt?: string },
  scopeOverride?: OfflineStorageScope
): Promise<boolean> {
  const scope = scopeOverride ?? activeScope;
  const namespace = buildOfflineNamespace(scope);
  const schoolId = sanitizeSegment(scope.schoolId, DEFAULT_LEGACY_SCHOOL_ID);
  const ownerId = resolveOfflineOwnerId(scope);
  const logicalId = record.logicalId ?? record.id;
  const scopedId = makeScopedMaterialId(logicalId, namespace);

  const full: OfflineMaterialRecord<T> = {
    ...record,
    id: scopedId,
    logicalId,
    namespace,
    schoolId,
    ownerId,
    savedAt: record.savedAt ?? new Date().toISOString(),
  };

  const db = await openOfflineDb();
  if (!db) {
    const list = readFallback().filter((item) => item.id !== full.id);
    list.unshift(full);
    writeFallback(list);
    return true;
  }

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(full);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => {
        const list = readFallback().filter((item) => item.id !== full.id);
        list.unshift(full);
        writeFallback(list);
        resolve(true);
      };
    } catch {
      resolve(false);
    }
  });
}

export async function listOfflineMaterials<T = unknown>(
  kind?: OfflineMaterialKind,
  scopeOverride?: OfflineStorageScope
): Promise<OfflineMaterialRecord<T>[]> {
  const namespace = buildOfflineNamespace(scopeOverride ?? activeScope);
  const db = await openOfflineDb();
  if (!db) {
    const all = readFallback() as OfflineMaterialRecord<T>[];
    return all
      .filter((item) => item.namespace === namespace && (!kind || item.kind === kind))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  return new Promise<OfflineMaterialRecord<T>[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.indexNames.contains('namespace')
        ? store.index('namespace').getAll(namespace)
        : store.getAll();
      req.onsuccess = () => {
        const raw = (req.result as OfflineMaterialRecord<T>[]) ?? [];
        const items = raw
          .map((item) => migrateLegacyRecord(item) as OfflineMaterialRecord<T>)
          .filter((item) => item.namespace === namespace && (!kind || item.kind === kind));
        items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        resolve(items);
      };
      req.onerror = () => {
        const all = readFallback() as OfflineMaterialRecord<T>[];
        resolve(
          all.filter((item) => item.namespace === namespace && (!kind || item.kind === kind))
        );
      };
    } catch {
      resolve([]);
    }
  });
}

export async function deleteOfflineMaterial(
  id: string,
  scopeOverride?: OfflineStorageScope
): Promise<boolean> {
  const namespace = buildOfflineNamespace(scopeOverride ?? activeScope);
  const scopedId = makeScopedMaterialId(id, namespace);
  const db = await openOfflineDb();
  if (!db) {
    writeFallback(
      readFallback().filter((item) => {
        if (item.namespace !== namespace) return true;
        return item.id !== scopedId && item.id !== id && item.logicalId !== id;
      })
    );
    return true;
  }

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(scopedId);
      getReq.onsuccess = () => {
        const existing = getReq.result as OfflineMaterialRecord | undefined;
        if (existing && existing.namespace === namespace) {
          store.delete(scopedId);
        }
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Persistent user-scoped key-value storage bound to active schoolId + teacherId/studentId.
 * Never cleared on logout or app upgrades.
 */
export async function setScopedOfflineItem<T>(
  key: string,
  value: T,
  scopeOverride?: OfflineStorageScope
): Promise<boolean> {
  const namespace = buildOfflineNamespace(scopeOverride ?? activeScope);
  const scopedKey = `${namespace}::${key}`;
  const entry: OfflineKvRecord = {
    scopedKey,
    namespace,
    key,
    value,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(`${FALLBACK_KV_PREFIX}${scopedKey}`, JSON.stringify(entry));
  } catch {
    // ignore quota error
  }

  const db = await openOfflineDb();
  if (!db || !db.objectStoreNames.contains(KV_STORE_NAME)) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(KV_STORE_NAME, 'readwrite');
      tx.objectStore(KV_STORE_NAME).put(entry);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(true);
    } catch {
      resolve(true);
    }
  });
}

export async function getScopedOfflineItem<T>(
  key: string,
  scopeOverride?: OfflineStorageScope
): Promise<T | null> {
  const namespace = buildOfflineNamespace(scopeOverride ?? activeScope);
  const scopedKey = `${namespace}::${key}`;

  const db = await openOfflineDb();
  if (db && db.objectStoreNames.contains(KV_STORE_NAME)) {
    const fromDb = await new Promise<OfflineKvRecord | null>((resolve) => {
      try {
        const tx = db.transaction(KV_STORE_NAME, 'readonly');
        const req = tx.objectStore(KV_STORE_NAME).get(scopedKey);
        req.onsuccess = () => resolve((req.result as OfflineKvRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (fromDb && fromDb.namespace === namespace) {
      return fromDb.value as T;
    }
  }

  try {
    const raw = localStorage.getItem(`${FALLBACK_KV_PREFIX}${scopedKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineKvRecord;
    return parsed && parsed.namespace === namespace ? (parsed.value as T) : null;
  } catch {
    return null;
  }
}

export async function removeScopedOfflineItem(
  key: string,
  scopeOverride?: OfflineStorageScope
): Promise<boolean> {
  const namespace = buildOfflineNamespace(scopeOverride ?? activeScope);
  const scopedKey = `${namespace}::${key}`;
  try {
    localStorage.removeItem(`${FALLBACK_KV_PREFIX}${scopedKey}`);
  } catch {
    // ignore
  }
  const db = await openOfflineDb();
  if (!db || !db.objectStoreNames.contains(KV_STORE_NAME)) return true;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(KV_STORE_NAME, 'readwrite');
      tx.objectStore(KV_STORE_NAME).delete(scopedKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function listScopedOfflineKeys(
  scopeOverride?: OfflineStorageScope
): Promise<string[]> {
  const namespace = buildOfflineNamespace(scopeOverride ?? activeScope);
  const keys = new Set<string>();

  const db = await openOfflineDb();
  if (db && db.objectStoreNames.contains(KV_STORE_NAME)) {
    const dbKeys = await new Promise<string[]>((resolve) => {
      try {
        const tx = db.transaction(KV_STORE_NAME, 'readonly');
        const req = tx.objectStore(KV_STORE_NAME).index('namespace').getAll(namespace);
        req.onsuccess = () => {
          const rows = (req.result as OfflineKvRecord[]) ?? [];
          resolve(rows.map((r) => r.key));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    dbKeys.forEach((k) => keys.add(k));
  }

  try {
    const prefix = `${FALLBACK_KV_PREFIX}${namespace}::`;
    for (let i = 0; i < localStorage.length; i += 1) {
      const lsKey = localStorage.key(i);
      if (lsKey && lsKey.startsWith(prefix)) {
        keys.add(lsKey.slice(prefix.length));
      }
    }
  } catch {
    // ignore
  }

  return Array.from(keys).sort();
}

/** Builds a safe one-tap WhatsApp share intent URL with length guard for deep-links. */
export function buildWhatsAppShareUrl(text: string): string {
  const trimmed = text.trim();
  const safe = trimmed.length > 3600 ? `${trimmed.slice(0, 3590)}\n...` : trimmed;
  return `https://wa.me/?text=${encodeURIComponent(safe)}`;
}

/** Formats a generated Question Paper (+ optional Answer Key) cleanly for WhatsApp sharing. */
export function formatQuestionPaperForWhatsApp(
  paper: QuestionPaperResult,
  includeAnswerKey: boolean,
  isOr: boolean
): string {
  const lines: string[] = [
    `*${paper.schoolName}*`,
    `*${paper.examTitle}*`,
    `${isOr ? 'ଶ୍ରେଣୀ' : 'Class'}: ${paper.grade} | ${isOr ? 'ବିଷୟ' : 'Subject'}: ${paper.subject}`,
    `${isOr ? 'ଅଧ୍ୟାୟ' : 'Chapter'}: ${paper.chapter}`,
    `${isOr ? 'ପୂର୍ଣ୍ଣ ନମ୍ବର' : 'Full Marks'}: ${paper.totalMarks} | ${isOr ? 'ସମୟ' : 'Time'}: ${paper.duration}`,
    '---',
  ];

  const mpq = paper.marksPerQuestion;
  let qNo = 1;
  if (paper.mcqs.length > 0) {
    lines.push(`*${isOr ? 'କ. ବହୁବିକଳ୍ପ ପ୍ରଶ୍ନ (MCQ)' : 'A. Multiple Choice Questions'}*`);
    for (const q of paper.mcqs) {
      lines.push(`${qNo}. ${q.question} [${mpq.mcq}]`);
      if (q.options?.length) {
        lines.push(`   ${q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join('  ')}`);
      }
      qNo += 1;
    }
  }
  if (paper.fillBlanks.length > 0) {
    lines.push('', `*${isOr ? 'ଖ. ଶୂନ୍ୟସ୍ଥାନ ପୂରଣ' : 'B. Fill in the Blanks'}*`);
    for (const q of paper.fillBlanks) {
      lines.push(`${qNo}. ${q.question} [${mpq.fill}]`);
      qNo += 1;
    }
  }
  if (paper.shortAnswers.length > 0) {
    lines.push('', `*${isOr ? 'ଗ. ସଂକ୍ଷିପ୍ତ ଉତ୍ତର' : 'C. Short Answer Questions'}*`);
    for (const q of paper.shortAnswers) {
      lines.push(`${qNo}. ${q.question} [${mpq.short}]`);
      qNo += 1;
    }
  }
  if (paper.longAnswers.length > 0) {
    lines.push('', `*${isOr ? 'ଘ. ଦୀର୍ଘ ଉତ୍ତର' : 'D. Long Answer Questions'}*`);
    for (const q of paper.longAnswers) {
      lines.push(`${qNo}. ${q.question} [${mpq.long}]`);
      qNo += 1;
    }
  }

  if (includeAnswerKey && paper.mcqs.length > 0) {
    lines.push('', `*${isOr ? 'ଉତ୍ତର ସୂଚୀ (Answer Key)' : 'Answer Key (MCQ)'}*`);
    lines.push(
      paper.mcqs
        .map((q, idx) => `${idx + 1}: ${q.answer}`)
        .join(' | ')
    );
  }

  return lines.join('\n');
}

/** Formats any Teaching TLM asset cleanly for one-tap WhatsApp sharing. */
export function formatTlmAssetForWhatsApp(asset: TlmAsset, shareUrl?: string): string {
  const typeLabel = getTlmTypeLabel(asset.assetType, asset.language);
  const lines: string[] = [
    `*${asset.title}*`,
    `${typeLabel} · ${asset.className} · ${asset.subject}`,
    asset.chapterTitle ? `${asset.chapterTitle}` : '',
    asset.summary ? `\n${asset.summary}` : '',
  ].filter(Boolean);

  const c = asset.content;
  if (asset.assetType === 'notes' || asset.assetType === 'chapter_pdf') {
    const data = c as unknown as TlmNotesContent;
    (data.sections ?? []).slice(0, 4).forEach((sec) => {
      lines.push('', `*${sec.heading}*`);
      (sec.points ?? []).slice(0, 4).forEach((p) => lines.push(`• ${p}`));
    });
  } else if (asset.assetType === 'slides') {
    const data = c as unknown as TlmSlidesContent;
    (data.slides ?? []).slice(0, 6).forEach((sl, idx) => {
      lines.push('', `*${idx + 1}. ${sl.heading}*`);
      (sl.bullets ?? []).slice(0, 3).forEach((b) => lines.push(`• ${b}`));
    });
  } else if (asset.assetType === 'flashcards') {
    const data = c as unknown as TlmFlashcardsContent;
    (data.cards ?? []).slice(0, 8).forEach((card, idx) => {
      lines.push(`\n*Q${idx + 1}:* ${card.front}\n*A:* ${card.back}`);
    });
  } else if (asset.assetType === 'quiz') {
    const data = c as unknown as TlmQuizContent;
    (data.questions ?? []).slice(0, 8).forEach((q, idx) => {
      lines.push(`\n*${idx + 1}. ${q.question}*`);
      (q.options ?? []).forEach((opt, i) => lines.push(`  ${String.fromCharCode(65 + i)}) ${opt}`));
    });
  } else if (asset.assetType === 'audio_overview') {
    const data = c as unknown as TlmAudioOverviewContent;
    (data.keyTakeaways ?? []).slice(0, 5).forEach((t) => lines.push(`• ${t}`));
  } else if (asset.assetType === 'video_overview') {
    const data = c as unknown as TlmVideoOverviewContent;
    (data.scenes ?? []).slice(0, 5).forEach((sc, idx) => {
      lines.push(`\n*${idx + 1}. ${sc.heading}*\n${sc.narration}`);
    });
  }

  if (shareUrl) {
    lines.push('', shareUrl);
  }
  return lines.join('\n');
}

/**
 * Attempts native mobile file share (for attaching generated PDFs directly to WhatsApp),
 * falling back to downloading the PDF cleanly.
 */
export async function sharePdfFileIfSupported(
  blob: Blob,
  fileName: string,
  title: string,
  text: string
): Promise<'shared' | 'downloaded'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'application/pdf' });
      const navWithFiles = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (!navWithFiles.canShare || navWithFiles.canShare({ files: [file] })) {
        await navigator.share({ title, text, files: [file] });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
