import type { GradingStrictness } from './subjectiveExports';

export interface PersistedKeyAttachment {
  id: string;
  name: string;
  dataUrl: string;
  isPdf: boolean;
  convertedFromHeic?: boolean;
}

export interface PersistedSubjectiveAnswerKey {
  id: string;
  examTitle: string;
  classSectionId: string;
  className: string;
  subject: string;
  strictness: GradingStrictness;
  answerKeyText: string;
  files: PersistedKeyAttachment[];
  updatedAt: string;
}

const STORAGE_KEYS_LIST = 'sahayata_hub_subjective_answer_keys_v1';
const STORAGE_ACTIVE_DRAFT = 'sahayata_hub_subjective_active_key_draft_v1';
const STORAGE_OMR_MASTER_IMAGES = 'sahayata_hub_omr_master_key_images_v1';

// IndexedDB overflow store for large PDF/image Answer Key attachments when localStorage quota is tight
const IDB_NAME = 'sahayata_answer_key_blobs_v1';
const IDB_STORE = 'key_files';

function openKeyBlobDb(): Promise<IDBDatabase | null> {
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

async function putBlobAttachment(fileId: string, dataUrl: string): Promise<void> {
  const db = await openKeyBlobDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getBlobAttachment(fileId: string): Promise<string | null> {
  const db = await openKeyBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(fileId);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function deleteBlobAttachments(fileIds: string[]): Promise<void> {
  if (fileIds.length === 0) return;
  const db = await openKeyBlobDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      fileIds.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const IDB_REF_PREFIX = 'idb://';

function stripLargeFilesForQuotaFallback(
  key: PersistedSubjectiveAnswerKey
): PersistedSubjectiveAnswerKey {
  return {
    ...key,
    files: key.files.map((f) => ({
      ...f,
      dataUrl: f.dataUrl.length > 120_000 ? `${IDB_REF_PREFIX}${f.id}` : f.dataUrl,
    })),
  };
}

export async function hydrateAnswerKeyFiles(
  key: PersistedSubjectiveAnswerKey
): Promise<PersistedSubjectiveAnswerKey> {
  const hydratedFiles: PersistedKeyAttachment[] = [];
  for (const f of key.files || []) {
    if (f.dataUrl.startsWith(IDB_REF_PREFIX)) {
      const stored = await getBlobAttachment(f.id);
      if (stored) {
        hydratedFiles.push({ ...f, dataUrl: stored });
      }
    } else if (f.dataUrl) {
      hydratedFiles.push(f);
    }
  }
  return { ...key, files: hydratedFiles };
}

export function loadActiveSubjectiveKeyDraftSync(): PersistedSubjectiveAnswerKey | null {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_DRAFT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSubjectiveAnswerKey>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      id: parsed.id || 'active-draft',
      examTitle: parsed.examTitle || 'Unit Test 1 — Subjective Paper',
      classSectionId: parsed.classSectionId || '',
      className: parsed.className || 'Class 10',
      subject: parsed.subject || 'Science',
      strictness:
        parsed.strictness === 'strict' || parsed.strictness === 'lenient'
          ? parsed.strictness
          : 'balanced',
      answerKeyText: parsed.answerKeyText || '',
      files: Array.isArray(parsed.files) ? parsed.files : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveActiveSubjectiveKeyDraft(
  draft: PersistedSubjectiveAnswerKey
): Promise<void> {
  // Always mirror large attachments in IndexedDB so fallback never loses files
  await Promise.all(
    draft.files
      .filter((f) => f.dataUrl && !f.dataUrl.startsWith(IDB_REF_PREFIX))
      .map((f) => putBlobAttachment(f.id, f.dataUrl))
  );

  try {
    localStorage.setItem(STORAGE_ACTIVE_DRAFT, JSON.stringify(draft));
  } catch {
    // Quota reached in localStorage -> store metadata + IDB references in localStorage
    try {
      localStorage.setItem(
        STORAGE_ACTIVE_DRAFT,
        JSON.stringify(stripLargeFilesForQuotaFallback(draft))
      );
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export async function clearActiveSubjectiveKeyDraft(
  existingFiles: PersistedKeyAttachment[] = []
): Promise<void> {
  try {
    localStorage.removeItem(STORAGE_ACTIVE_DRAFT);
  } catch {
    // Ignore storage errors
  }
  await deleteBlobAttachments(existingFiles.map((f) => f.id));
}

export function loadSavedSubjectiveAnswerKeysSync(): PersistedSubjectiveAnswerKey[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS_LIST);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersistedSubjectiveAnswerKey[]) : [];
  } catch {
    return [];
  }
}

export async function saveSubjectiveAnswerKeysList(
  keys: PersistedSubjectiveAnswerKey[]
): Promise<void> {
  const bounded = keys.slice(0, 20);
  for (const k of bounded) {
    await Promise.all(
      k.files
        .filter((f) => f.dataUrl && !f.dataUrl.startsWith(IDB_REF_PREFIX))
        .map((f) => putBlobAttachment(f.id, f.dataUrl))
    );
  }

  try {
    localStorage.setItem(STORAGE_KEYS_LIST, JSON.stringify(bounded));
  } catch {
    try {
      localStorage.setItem(
        STORAGE_KEYS_LIST,
        JSON.stringify(bounded.map(stripLargeFilesForQuotaFallback))
      );
    } catch {
      // Ignore storage quota overflow
    }
  }
}

export async function deleteSavedSubjectiveAnswerKeyById(
  keyId: string,
  currentList: PersistedSubjectiveAnswerKey[]
): Promise<PersistedSubjectiveAnswerKey[]> {
  const target = currentList.find((k) => k.id === keyId);
  const next = currentList.filter((k) => k.id !== keyId);
  await saveSubjectiveAnswerKeysList(next);
  if (target) {
    await deleteBlobAttachments(target.files.map((f) => f.id));
  }
  return next;
}

// ============================================================================
// OMR Master Answer Key Uploaded Sheet Local Persistence (with Manual Delete)
// ============================================================================

export interface PersistedOmrMasterImage {
  dataUrl: string;
  fileName: string;
  savedAt: string;
}

function omrMasterStorageKey(examId: string, setCode: string): string {
  return `${examId || 'default'}::${setCode || 'A'}`;
}

export function loadPersistedOmrMasterImage(
  examId: string,
  setCode: string
): PersistedOmrMasterImage | null {
  try {
    const raw = localStorage.getItem(STORAGE_OMR_MASTER_IMAGES);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, PersistedOmrMasterImage>;
    return map[omrMasterStorageKey(examId, setCode)] ?? null;
  } catch {
    return null;
  }
}

export function savePersistedOmrMasterImage(
  examId: string,
  setCode: string,
  item: PersistedOmrMasterImage
): void {
  try {
    const raw = localStorage.getItem(STORAGE_OMR_MASTER_IMAGES);
    const map: Record<string, PersistedOmrMasterImage> = raw ? JSON.parse(raw) : {};
    map[omrMasterStorageKey(examId, setCode)] = item;
    // Keep at most 8 cached master images to preserve localStorage budget
    const entries = Object.entries(map).sort((a, b) =>
      b[1].savedAt.localeCompare(a[1].savedAt)
    );
    const trimmed = Object.fromEntries(entries.slice(0, 8));
    localStorage.setItem(STORAGE_OMR_MASTER_IMAGES, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors for large images (parsed key string still persists in localStorage)
  }
}

export function deletePersistedOmrMasterImage(examId: string, setCode: string): void {
  try {
    const raw = localStorage.getItem(STORAGE_OMR_MASTER_IMAGES);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, PersistedOmrMasterImage>;
    delete map[omrMasterStorageKey(examId, setCode)];
    localStorage.setItem(STORAGE_OMR_MASTER_IMAGES, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}
