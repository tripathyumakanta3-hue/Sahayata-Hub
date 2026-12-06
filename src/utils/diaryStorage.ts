import type { Language } from '../types';

export type DiaryStarRating = 1 | 2 | 3 | 4 | 5;

export type DiaryQuickTagId =
  | 'productive_day'
  | 'completed_tasks'
  | 'family_time'
  | 'learned_new'
  | 'health_exercise'
  | 'travel_outdoor'
  | 'peaceful_relaxed'
  | 'busy_tiring';

export interface DiaryPhotoAttachment {
  id: string;
  dataUrl: string;
  name?: string;
  sizeKb?: number;
}

export interface DiaryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  rating: DiaryStarRating;
  tags: DiaryQuickTagId[];
  highlights: string;
  reflection: string;
  photos: DiaryPhotoAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface DiaryPinSettings {
  pinHash: string;
  isDefaultDemoPin: boolean;
  securityQuestion: string;
  securityAnswerHash: string;
  updatedAt: string;
}

export interface DiaryQuickTagMeta {
  id: DiaryQuickTagId;
  labelEn: string;
  labelOr: string;
  sentenceEn: string;
  sentenceOr: string;
}

export const DIARY_QUICK_TAGS: DiaryQuickTagMeta[] = [
  {
    id: 'productive_day',
    labelEn: 'Productive Work/School Day',
    labelOr: 'ଫଳପ୍ରଦ କର୍ମ/ବିଦ୍ୟାଳୟ ଦିନ',
    sentenceEn: 'Had a focused and productive work/school day.',
    sentenceOr: 'ଆଜି କାମ ଓ ପାଠପଢ଼ାରେ ବହୁତ ଫଳପ୍ରଦ ଦିନ ଥିଲା।',
  },
  {
    id: 'completed_tasks',
    labelEn: 'Completed All Tasks',
    labelOr: 'ସବୁ କାର୍ଯ୍ୟ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା',
    sentenceEn: 'Completed all my planned daily tasks on time.',
    sentenceOr: 'ଆଜିର ସମସ୍ତ ଯୋଜନାବଦ୍ଧ କାର୍ଯ୍ୟ ସମୟ ମଧ୍ୟରେ ଶେଷ ହେଲା।',
  },
  {
    id: 'family_time',
    labelEn: 'Family Time',
    labelOr: 'ପରିବାର ସହ ସମୟ',
    sentenceEn: 'Spent warm, meaningful time with family.',
    sentenceOr: 'ପରିବାର ସଦସ୍ୟଙ୍କ ସହ ଆନନ୍ଦଦାୟକ ସମୟ କଟାଇଲି।',
  },
  {
    id: 'learned_new',
    labelEn: 'Learned Something New',
    labelOr: 'ନୂଆ କିଛି ଶିଖିଲି',
    sentenceEn: 'Learned something new and useful today.',
    sentenceOr: 'ଆଜି ଏକ ନୂଆ ଓ ଉପଯୋଗୀ ବିଷୟ ଶିଖିବାକୁ ପାଇଲି।',
  },
  {
    id: 'health_exercise',
    labelEn: 'Health/Exercise Done',
    labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ / ବ୍ୟାୟାମ କଲି',
    sentenceEn: 'Stayed active with morning walk and exercise.',
    sentenceOr: 'ସକାଳ ବ୍ୟାୟାମ ଓ ସ୍ୱାସ୍ଥ୍ୟ ପ୍ରତି ଯତ୍ନ ନେଲି।',
  },
  {
    id: 'travel_outdoor',
    labelEn: 'Travel / Outdoor Visit',
    labelOr: 'ଭ୍ରମଣ / ବାହାର ଯାତ୍ରା',
    sentenceEn: 'Enjoyed an outdoor visit and a refreshing change of pace.',
    sentenceOr: 'ଆଜି ବାହାରକୁ ଯାତ୍ରା କରି ମନ ପ୍ରଫୁଲ୍ଲ ହେଲା।',
  },
  {
    id: 'peaceful_relaxed',
    labelEn: 'Peaceful & Relaxed',
    labelOr: 'ଶାନ୍ତ ଓ ଆରାମଦାୟକ',
    sentenceEn: 'Felt calm, grateful, and peaceful throughout the day.',
    sentenceOr: 'ସାରା ଦିନ ମନ ଶାନ୍ତ, ସନ୍ତୁଷ୍ଟ ଓ ଆରାମଦାୟକ ରହିଲା।',
  },
  {
    id: 'busy_tiring',
    labelEn: 'Busy / Tiring Day',
    labelOr: 'ବ୍ୟସ୍ତ ଓ କ୍ଳାନ୍ତିକର ଦିନ',
    sentenceEn: 'It was a busy and tiring day, ready for good rest tonight.',
    sentenceOr: 'ଆଜି ବହୁତ ବ୍ୟସ୍ତ ଓ କ୍ଳାନ୍ତିକର ଦିନ ଥିଲା — ଭଲ ବିଶ୍ରାମ ଆବଶ୍ୟକ।',
  },
];

export const DIARY_STAR_LABELS: Record<
  DiaryStarRating,
  { en: string; or: string; toneClass: string }
> = {
  1: { en: 'Tough Day', or: 'କଷ୍ଟକର ଦିନ', toneClass: 'text-red-700' },
  2: { en: 'Below Average', or: 'ସାଧାରଣଠାରୁ କମ୍', toneClass: 'text-orange-700' },
  3: { en: 'Normal Day', or: 'ସାଧାରଣ ଦିନ', toneClass: 'text-slate-700' },
  4: { en: 'Productive Day', or: 'ଫଳପ୍ରଦ ଦିନ', toneClass: 'text-emerald-800' },
  5: { en: 'Memorable / Great Day', or: 'ସ୍ମରଣୀୟ ଓ ଉତ୍ତମ ଦିନ', toneClass: 'text-amber-700' },
};

export const SECURITY_QUESTION_PRESETS = [
  {
    en: 'What is the name of your hometown or village?',
    or: 'ଆପଣଙ୍କ ଜନ୍ମସ୍ଥାନ ବା ଗାଁର ନାମ କ’ଣ?',
  },
  {
    en: 'What is your favorite childhood memory or festival?',
    or: 'ଆପଣଙ୍କ ପ୍ରିୟ ପର୍ବ ବା ପିଲାଦିନର ସ୍ମୃତି କ’ଣ?',
  },
  {
    en: 'What was the name of your first school?',
    or: 'ଆପଣଙ୍କ ପ୍ରଥମ ବିଦ୍ୟାଳୟର ନାମ କ’ଣ ଥିଲା?',
  },
  {
    en: 'What is your favorite food or sweet?',
    or: 'ଆପଣଙ୍କ ପ୍ରିୟ ଖାଦ୍ୟ ବା ମିଠା କ’ଣ?',
  },
];

export function getQuickTagMeta(id: DiaryQuickTagId): DiaryQuickTagMeta {
  return DIARY_QUICK_TAGS.find((t) => t.id === id) || DIARY_QUICK_TAGS[0];
}

export function getDiaryTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

// ============================================================================
// PIN SECURITY HASHING & LOCALSTORAGE PERSISTENCE
// ============================================================================
const STORAGE_PIN_KEY = 'sahayata_hub_diary_pin_v1';
const STORAGE_FALLBACK_ENTRIES_KEY = 'sahayata_hub_diary_entries_fallback_v1';
const PIN_SALT = 'sahayata_diary_v1_salt_2026';

export const DEFAULT_DEMO_PIN = '1234';
export const DEFAULT_SECURITY_QUESTION = SECURITY_QUESTION_PRESETS[0].en;
export const DEFAULT_SECURITY_ANSWER = 'odisha';

/**
 * Deterministic client-side digest so PIN and recovery answers are never saved in plaintext.
 */
function fallbackHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fh_${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)}`;
}

export async function hashDiarySecret(raw: string): Promise<string> {
  const normalized = `${PIN_SALT}:${raw.trim().toLowerCase()}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(normalized);
      const buf = await window.crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `sha256_${hex}`;
    } catch {
      return fallbackHash(normalized);
    }
  }
  return fallbackHash(normalized);
}

export async function loadDiaryPinSettings(): Promise<DiaryPinSettings> {
  try {
    const raw = localStorage.getItem(STORAGE_PIN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DiaryPinSettings>;
      if (parsed && typeof parsed.pinHash === 'string' && parsed.pinHash.length > 0) {
        return {
          pinHash: parsed.pinHash,
          isDefaultDemoPin: Boolean(parsed.isDefaultDemoPin),
          securityQuestion: parsed.securityQuestion || DEFAULT_SECURITY_QUESTION,
          securityAnswerHash:
            parsed.securityAnswerHash || (await hashDiarySecret(DEFAULT_SECURITY_ANSWER)),
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // Ignore storage read error
  }

  const seeded: DiaryPinSettings = {
    pinHash: await hashDiarySecret(DEFAULT_DEMO_PIN),
    isDefaultDemoPin: true,
    securityQuestion: DEFAULT_SECURITY_QUESTION,
    securityAnswerHash: await hashDiarySecret(DEFAULT_SECURITY_ANSWER),
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(STORAGE_PIN_KEY, JSON.stringify(seeded));
  } catch {
    // Ignore storage write error
  }
  return seeded;
}

export async function verifyDiaryPin(pin: string, settings: DiaryPinSettings): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  const candidate = await hashDiarySecret(pin);
  return candidate === settings.pinHash;
}

export async function verifyDiaryRecoveryAnswer(
  answer: string,
  settings: DiaryPinSettings
): Promise<boolean> {
  if (!answer.trim()) return false;
  const candidate = await hashDiarySecret(answer);
  return candidate === settings.securityAnswerHash;
}

export async function saveDiaryPinSettings(
  newPin: string,
  securityQuestion: string,
  securityAnswer: string
): Promise<DiaryPinSettings> {
  const cleanPin = newPin.trim();
  const next: DiaryPinSettings = {
    pinHash: await hashDiarySecret(cleanPin),
    isDefaultDemoPin: cleanPin === DEFAULT_DEMO_PIN,
    securityQuestion: securityQuestion.trim() || DEFAULT_SECURITY_QUESTION,
    securityAnswerHash: await hashDiarySecret(securityAnswer.trim() || DEFAULT_SECURITY_ANSWER),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_PIN_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write error
  }
  return next;
}

// ============================================================================
// PRE-LOADED DEMO DIARY ENTRIES (Ready for Live Demonstration)
// ============================================================================
export function buildDemoDiaryEntries(): DiaryEntry[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'demo-diary-1',
      date: isoDateDaysAgo(1),
      rating: 5,
      tags: ['productive_day', 'completed_tasks', 'family_time'],
      highlights:
        'Completed all classroom lessons ahead of schedule, helped students revise for upcoming science exhibition, and enjoyed dinner together with family.',
      reflection:
        'Grateful for a smooth, energetic day where everything fell into place. Seeing students understand tough concepts made the hard work worthwhile.',
      photos: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo-diary-2',
      date: isoDateDaysAgo(4),
      rating: 4,
      tags: ['health_exercise', 'learned_new', 'peaceful_relaxed'],
      highlights:
        'Started early with a 30-minute morning walk, organized monthly household budget records, and read a new chapter on smart farming methods.',
      reflection:
        'Keeping mornings calm and structured sets a positive tone for the rest of the day. Want to continue the morning walk streak.',
      photos: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo-diary-3',
      date: isoDateDaysAgo(32),
      rating: 3,
      tags: ['travel_outdoor', 'busy_tiring'],
      highlights:
        'Visited the block office and local market for supplies. Traffic was heavier than usual, but all errands were completed in one trip.',
      reflection:
        'A busy and tiring day outdoors, yet satisfying to clear the pending errands list before the new month started.',
      photos: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

// ============================================================================
// INDEXEDDB ENGINE FOR DIARY ENTRIES + COMPRESSED PHOTO MEMORIES
// ============================================================================
const DB_NAME = 'sahayata_hub_diary_db';
const DB_VERSION = 1;
const STORE_ENTRIES = 'entries';

function openDiaryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        const store = db.createObjectStore(STORE_ENTRIES, { keyPath: 'id' });
        store.createIndex('by_date', 'date', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open Diary IndexedDB'));
  });
}

function sortEntriesDesc(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
  );
}

function readFallbackEntries(): DiaryEntry[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_FALLBACK_ENTRIES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiaryEntry[]) : null;
  } catch {
    return null;
  }
}

function writeFallbackEntries(entries: DiaryEntry[]): void {
  try {
    localStorage.setItem(STORAGE_FALLBACK_ENTRIES_KEY, JSON.stringify(entries));
  } catch {
    // Ignore localStorage quota overflow (IndexedDB is primary)
  }
}

export async function loadAllDiaryEntries(): Promise<DiaryEntry[]> {
  try {
    const db = await openDiaryDb();
    const entries = await new Promise<DiaryEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ENTRIES, 'readonly');
      const req = tx.objectStore(STORE_ENTRIES).getAll();
      req.onsuccess = () => resolve((req.result as DiaryEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (entries.length > 0) {
      return sortEntriesDesc(entries);
    }

    // Seed demo entries on first visit
    const demo = buildDemoDiaryEntries();
    await replaceAllDiaryEntries(demo);
    return sortEntriesDesc(demo);
  } catch {
    const fallback = readFallbackEntries();
    if (fallback && fallback.length > 0) return sortEntriesDesc(fallback);
    const demo = buildDemoDiaryEntries();
    writeFallbackEntries(demo);
    return sortEntriesDesc(demo);
  }
}

export async function putDiaryEntry(entry: DiaryEntry): Promise<void> {
  try {
    const db = await openDiaryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ENTRIES, 'readwrite');
      tx.objectStore(STORE_ENTRIES).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const existing = readFallbackEntries() || [];
    const next = existing.some((e) => e.id === entry.id)
      ? existing.map((e) => (e.id === entry.id ? entry : e))
      : [entry, ...existing];
    writeFallbackEntries(next);
  }
}

export async function deleteDiaryEntryById(id: string): Promise<void> {
  try {
    const db = await openDiaryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ENTRIES, 'readwrite');
      tx.objectStore(STORE_ENTRIES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const existing = readFallbackEntries() || [];
    writeFallbackEntries(existing.filter((e) => e.id !== id));
  }
}

export async function replaceAllDiaryEntries(entries: DiaryEntry[]): Promise<void> {
  try {
    const db = await openDiaryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ENTRIES, 'readwrite');
      const store = tx.objectStore(STORE_ENTRIES);
      store.clear();
      for (const item of entries) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    writeFallbackEntries(entries);
  }
}

// ============================================================================
// CLIENT-SIDE IMAGE COMPRESSION (Max 800px Width before IndexedDB Save)
// ============================================================================
export function compressDiaryPhoto(
  file: File,
  maxWidth = 800,
  quality = 0.78
): Promise<DiaryPhotoAttachment> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            dataUrl: rawUrl,
            name: file.name,
            sizeKb: Math.round((rawUrl.length * 0.75) / 1024),
          });
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const compressedUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl: compressedUrl,
          name: file.name,
          sizeKb: Math.max(1, Math.round((compressedUrl.length * 0.75) / 1024)),
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function formatDiaryMonthLabel(yearMonth: string, lang: Language): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString(lang === 'or' ? 'or-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatDiaryDateReadable(dateIso: string, lang: Language): string {
  const [y, m, day] = dateIso.split('-').map(Number);
  if (!y || !m || !day) return dateIso;
  const d = new Date(y, m - 1, day);
  return d.toLocaleDateString(lang === 'or' ? 'or-IN' : 'en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
