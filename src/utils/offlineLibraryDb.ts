import type { DigitalLibraryResource } from '../../server/digitalLibrary';

export type OfflineLibraryItem = {
  resource: DigitalLibraryResource;
  savedAt: string;
  cachedAudioDataUrl?: string;
};

const DB_NAME = 'sahayata_digital_library_offline_v1';
const DB_VERSION = 1;
const STORE_NAME = 'resources';
const LS_FALLBACK_KEY = 'sahayata_digital_library_offline_fallback_v1';
const CACHE_NAME = 'sahayata-digital-library-media-v1';

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'resource.id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalFallback(): Record<string, OfflineLibraryItem> {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, OfflineLibraryItem>) : {};
  } catch {
    return {};
  }
}

function writeLocalFallback(map: Record<string, OfflineLibraryItem>): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(map));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}

export async function getAllOfflineLibraryItems(): Promise<Record<string, OfflineLibraryItem>> {
  const db = await openOfflineDb();
  if (!db) return readLocalFallback();

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result: Record<string, OfflineLibraryItem> = {};
        const rows = Array.isArray(req.result) ? (req.result as OfflineLibraryItem[]) : [];
        for (const row of rows) {
          if (row?.resource?.id) {
            result[row.resource.id] = row;
          }
        }
        resolve(result);
      };
      req.onerror = () => resolve(readLocalFallback());
    } catch {
      resolve(readLocalFallback());
    }
  });
}

export async function saveLibraryResourceOffline(
  resource: DigitalLibraryResource,
  cachedAudioDataUrl?: string
): Promise<OfflineLibraryItem> {
  const entry: OfflineLibraryItem = {
    resource,
    savedAt: new Date().toISOString(),
    ...(cachedAudioDataUrl ? { cachedAudioDataUrl } : {}),
  };

  // Cache direct audio URL in Cache API when available
  if (
    resource.resourceType === 'audio' &&
    resource.resourceUrl &&
    typeof caches !== 'undefined'
  ) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.add(resource.resourceUrl).catch(() => {});
    } catch {
      // Cross-origin audio URLs may not support Cache API without CORS; continue cleanly
    }
  }

  const db = await openOfflineDb();
  if (!db) {
    const map = readLocalFallback();
    map[resource.id] = entry;
    writeLocalFallback(map);
    return entry;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve(entry);
      tx.onerror = () => {
        const map = readLocalFallback();
        map[resource.id] = entry;
        writeLocalFallback(map);
        resolve(entry);
      };
    } catch {
      const map = readLocalFallback();
      map[resource.id] = entry;
      writeLocalFallback(map);
      resolve(entry);
    }
  });
}

export async function removeLibraryResourceOffline(resourceId: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    const map = readLocalFallback();
    delete map[resourceId];
    writeLocalFallback(map);
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(resourceId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
