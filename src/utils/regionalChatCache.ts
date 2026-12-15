/**
 * Smart Local Cache, Automatic Pruning & Offline Outbox Queue
 * Keeps Sahayata Hub's cloud-first regional chat ultra-lightweight on low-storage rural devices.
 */

export interface CachedChatEntry<TMessage> {
  groupId: string;
  cachedAt: number;
  messages: TMessage[];
}

export interface OfflineQueuedMessage {
  clientTempId: string;
  groupId: string;
  senderHandle: string;
  senderDisplayName: string;
  sourceLang: string;
  text: string;
  actionCards?: string[];
  queuedAt: string;
}

const CACHE_STORAGE_KEY = 'sahayata_regional_smart_cache_v2';
const OUTBOX_STORAGE_KEY = 'sahayata_regional_offline_outbox_v2';

const MAX_CACHED_GROUPS = 4;
const MAX_MESSAGES_PER_GROUP = 30;
const MAX_CACHE_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours
const MAX_TOTAL_BYTES = 240 * 1024; // 240 KB hard ceiling to prevent local storage overflow

interface SmartCacheStore<TMessage> {
  entries: Record<string, CachedChatEntry<TMessage>>;
}

function readRawCache<TMessage>(): SmartCacheStore<TMessage> {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return { entries: {} };
    const parsed = JSON.parse(raw) as Partial<SmartCacheStore<TMessage>>;
    if (!parsed || typeof parsed.entries !== 'object' || !parsed.entries) {
      return { entries: {} };
    }
    return { entries: parsed.entries };
  } catch {
    return { entries: {} };
  }
}

function dedupeMessages<TMessage extends { id: string; clientTempId?: string }>(
  messages: TMessage[]
): TMessage[] {
  const seenIds = new Set<string>();
  const seenTempIds = new Set<string>();
  const unique: TMessage[] = [];
  for (const msg of messages) {
    if (!msg?.id || seenIds.has(msg.id)) continue;
    if (msg.clientTempId && seenTempIds.has(msg.clientTempId)) continue;
    seenIds.add(msg.id);
    if (msg.clientTempId) seenTempIds.add(msg.clientTempId);
    unique.push(msg);
  }
  return unique;
}

export function pruneAndPersistCache<TMessage extends { id: string; clientTempId?: string }>(
  store: SmartCacheStore<TMessage>
): { prunedGroups: number; totalBytes: number } {
  const now = Date.now();
  let entriesList = Object.values(store.entries)
    .filter((entry) => entry && now - entry.cachedAt <= MAX_CACHE_AGE_MS)
    .map((entry) => ({
      ...entry,
      messages: dedupeMessages(entry.messages).slice(-MAX_MESSAGES_PER_GROUP),
    }))
    .sort((a, b) => b.cachedAt - a.cachedAt);

  const originalCount = Object.keys(store.entries).length;
  entriesList = entriesList.slice(0, MAX_CACHED_GROUPS);

  // Enforce hard byte budget so local storage never overflows
  let serialized = JSON.stringify({
    entries: Object.fromEntries(entriesList.map((e) => [e.groupId, e])),
  });

  while (serialized.length > MAX_TOTAL_BYTES && entriesList.length > 1) {
    entriesList.pop();
    serialized = JSON.stringify({
      entries: Object.fromEntries(entriesList.map((e) => [e.groupId, e])),
    });
  }

  try {
    localStorage.setItem(CACHE_STORAGE_KEY, serialized);
  } catch {
    // Emergency prune if device quota is tight
    try {
      const minimal = entriesList.slice(0, 1).map((e) => ({
        ...e,
        messages: e.messages.slice(-15),
      }));
      localStorage.setItem(
        CACHE_STORAGE_KEY,
        JSON.stringify({
          entries: Object.fromEntries(minimal.map((e) => [e.groupId, e])),
        })
      );
    } catch {
      // ignore
    }
  }

  return {
    prunedGroups: Math.max(0, originalCount - entriesList.length),
    totalBytes: serialized.length,
  };
}

export function saveActiveGroupCache<TMessage extends { id: string; clientTempId?: string }>(
  groupId: string,
  messages: TMessage[]
): { prunedGroups: number; totalBytes: number } {
  const store = readRawCache<TMessage>();
  store.entries[groupId] = {
    groupId,
    cachedAt: Date.now(),
    messages: dedupeMessages(messages).slice(-MAX_MESSAGES_PER_GROUP),
  };
  return pruneAndPersistCache(store);
}

export function loadCachedGroupMessages<TMessage extends { id: string; clientTempId?: string }>(
  groupId: string
): TMessage[] {
  const store = readRawCache<TMessage>();
  const entry = store.entries[groupId];
  if (!entry) return [];
  if (Date.now() - entry.cachedAt > MAX_CACHE_AGE_MS) {
    delete store.entries[groupId];
    pruneAndPersistCache(store);
    return [];
  }
  return dedupeMessages(entry.messages);
}

export function getSmartCacheStats(): {
  cachedGroupsCount: number;
  cachedMessagesCount: number;
  usedKb: number;
  maxKb: number;
} {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY) || '';
    const store = readRawCache<{ id: string }>();
    const values = Object.values(store.entries);
    const msgCount = values.reduce((sum, e) => sum + (e.messages?.length ?? 0), 0);
    return {
      cachedGroupsCount: values.length,
      cachedMessagesCount: msgCount,
      usedKb: Math.max(0, Math.round((raw.length / 1024) * 10) / 10),
      maxKb: Math.round(MAX_TOTAL_BYTES / 1024),
    };
  } catch {
    return { cachedGroupsCount: 0, cachedMessagesCount: 0, usedKb: 0, maxKb: 240 };
  }
}

export function clearRegionalSmartCache(): void {
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// OFFLINE MESSAGE OUTBOX QUEUE (Resilient Delivery on Connectivity Drops)
// ---------------------------------------------------------------------------
export function loadOfflineOutbox(): OfflineQueuedMessage[] {
  try {
    const raw = localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedMessage[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineOutbox(item: OfflineQueuedMessage): OfflineQueuedMessage[] {
  const current = loadOfflineOutbox();
  if (current.some((m) => m.clientTempId === item.clientTempId)) return current;
  const next = [...current, item].slice(-30);
  try {
    localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function removeOfflineOutboxItem(clientTempId: string): OfflineQueuedMessage[] {
  const next = loadOfflineOutbox().filter((m) => m.clientTempId !== clientTempId);
  try {
    localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
