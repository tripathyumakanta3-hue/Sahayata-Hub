import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export interface MasterSyllabusEntry {
  id: string;
  className: string;
  subject: string;
  chapterNumber: number;
  chapterTitle: string;
  topics: string;
  allottedMonth: number; // 1 = Jan ... 12 = Dec
  academicYear: string;
  createdAtMs: number;
}

export const MONTHS_META: Array<{ num: number; en: string; shortEn: string; or: string }> = [
  { num: 4, en: 'April', shortEn: 'Apr', or: 'ଏପ୍ରିଲ୍' },
  { num: 5, en: 'May', shortEn: 'May', or: 'ମେ' },
  { num: 6, en: 'June', shortEn: 'Jun', or: 'ଜୁନ୍' },
  { num: 7, en: 'July', shortEn: 'Jul', or: 'ଜୁଲାଇ' },
  { num: 8, en: 'August', shortEn: 'Aug', or: 'ଅଗଷ୍ଟ' },
  { num: 9, en: 'September', shortEn: 'Sep', or: 'ସେପ୍ଟେମ୍ବର' },
  { num: 10, en: 'October', shortEn: 'Oct', or: 'ଅକ୍ଟୋବର' },
  { num: 11, en: 'November', shortEn: 'Nov', or: 'ନଭେମ୍ବର' },
  { num: 12, en: 'December', shortEn: 'Dec', or: 'ଡିସେମ୍ବର' },
  { num: 1, en: 'January', shortEn: 'Jan', or: 'ଜାନୁଆରୀ' },
  { num: 2, en: 'February', shortEn: 'Feb', or: 'ଫେବୃଆରୀ' },
  { num: 3, en: 'March', shortEn: 'Mar', or: 'ମାର୍ଚ୍ଚ' },
];

export const SYLLABUS_CLASSES = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

export const SYLLABUS_SUBJECTS = [
  'Science',
  'Mathematics',
  'Social Studies',
  'English',
  'Odia Literature',
  'Hindi',
  'General Knowledge',
  'Computer Science',
];

const CACHE_KEY = 'sahayata_master_syllabus_cache_v1';
const UPDATE_EVENT = 'sahayata:master-syllabus-updated';

export function getCurrentCalendarMonth(): number {
  return new Date().getMonth() + 1;
}

export function getMonthLabel(monthNum: number, lang: string): string {
  const found = MONTHS_META.find((m) => m.num === monthNum);
  if (!found) return `Month ${monthNum}`;
  return lang === 'or' ? found.or : found.en;
}

export function getAcademicMonthOrder(monthNum: number): number {
  const idx = MONTHS_META.findIndex((m) => m.num === monthNum);
  return idx >= 0 ? idx : monthNum;
}

export function readCachedMasterSyllabus(): MasterSyllabusEntry[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MasterSyllabusEntry[]) : [];
  } catch {
    return [];
  }
}

function writeCache(rows: MasterSyllabusEntry[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(rows));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
    }
  } catch {
    // ignore storage errors
  }
}

export function subscribeMasterSyllabus(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(UPDATE_EVENT, listener);
  return () => window.removeEventListener(UPDATE_EVENT, listener);
}

function normalizeClassMatch(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanB = b.trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanA === cleanB) return true;
  const digitA = cleanA.match(/\d+/)?.[0];
  const digitB = cleanB.match(/\d+/)?.[0];
  return Boolean(digitA && digitB && digitA === digitB);
}

export function filterSyllabusForStudent(
  entries: MasterSyllabusEntry[],
  className: string,
  subject?: string
): MasterSyllabusEntry[] {
  return entries
    .filter((e) => normalizeClassMatch(e.className, className))
    .filter((e) => !subject || subject === 'All' || e.subject.toLowerCase() === subject.toLowerCase())
    .sort(
      (a, b) =>
        getAcademicMonthOrder(a.allottedMonth) - getAcademicMonthOrder(b.allottedMonth) ||
        a.subject.localeCompare(b.subject) ||
        a.chapterNumber - b.chapterNumber
    );
}

export function pickMonthlyDailyChapter(
  entries: MasterSyllabusEntry[],
  className: string,
  dateIso: string
): MasterSyllabusEntry | null {
  const classEntries = filterSyllabusForStudent(entries, className);
  if (classEntries.length === 0) return null;
  const currentMonth = getCurrentCalendarMonth();
  const thisMonthEntries = classEntries.filter((e) => e.allottedMonth === currentMonth);
  const pool = thisMonthEntries.length > 0 ? thisMonthEntries : classEntries;
  const [y, m, d] = dateIso.split('-').map(Number);
  const daySeed = Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86_400_000);
  return pool[Math.abs(daySeed) % pool.length];
}

export async function loadMasterSyllabus(): Promise<MasterSyllabusEntry[]> {
  try {
    const col = collection(db, 'masterSyllabus');
    const q = query(col, orderBy('chapterNumber', 'asc'), limit(300));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: d.id,
        className: String(data.className || 'Class 10'),
        subject: String(data.subject || 'Science'),
        chapterNumber: Math.max(1, Number(data.chapterNumber || 1)),
        chapterTitle: String(data.chapterTitle || ''),
        topics: typeof data.topics === 'string' ? data.topics : '',
        allottedMonth: Math.max(1, Math.min(12, Number(data.allottedMonth || getCurrentCalendarMonth()))),
        academicYear: typeof data.academicYear === 'string' ? data.academicYear : '2026-27',
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    });
    const sorted = rows.sort(
      (a, b) =>
        getAcademicMonthOrder(a.allottedMonth) - getAcademicMonthOrder(b.allottedMonth) ||
        a.className.localeCompare(b.className) ||
        a.subject.localeCompare(b.subject) ||
        a.chapterNumber - b.chapterNumber
    );
    writeCache(sorted);
    return sorted;
  } catch (err) {
    const cached = readCachedMasterSyllabus();
    if (cached.length > 0) return cached;
    handleFirestoreError(err, OperationType.LIST, 'masterSyllabus');
  }
}

export async function createMasterSyllabusEntry(input: {
  className: string;
  subject: string;
  chapterNumber: number;
  chapterTitle: string;
  topics?: string;
  allottedMonth: number;
  academicYear?: string;
}): Promise<MasterSyllabusEntry> {
  try {
    const payload: Record<string, unknown> = {
      className: input.className.trim().slice(0, 32),
      subject: input.subject.trim().slice(0, 80),
      chapterNumber: Math.max(1, Math.min(200, Math.round(input.chapterNumber))),
      chapterTitle: input.chapterTitle.trim().slice(0, 160),
      allottedMonth: Math.max(1, Math.min(12, Math.round(input.allottedMonth))),
      academicYear: (input.academicYear || '2026-27').trim().slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.topics?.trim()) payload.topics = input.topics.trim().slice(0, 600);

    const ref = await addDoc(collection(db, 'masterSyllabus'), payload);
    const created: MasterSyllabusEntry = {
      id: ref.id,
      className: String(payload.className),
      subject: String(payload.subject),
      chapterNumber: Number(payload.chapterNumber),
      chapterTitle: String(payload.chapterTitle),
      topics: input.topics?.trim() || '',
      allottedMonth: Number(payload.allottedMonth),
      academicYear: String(payload.academicYear),
      createdAtMs: Date.now(),
    };
    writeCache([...readCachedMasterSyllabus(), created]);
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'masterSyllabus');
  }
}

export async function updateMasterSyllabusEntry(
  id: string,
  patch: Partial<{
    className: string;
    subject: string;
    chapterNumber: number;
    chapterTitle: string;
    topics: string;
    allottedMonth: number;
    academicYear: string;
  }>
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.className !== undefined) payload.className = patch.className.trim().slice(0, 32);
    if (patch.subject !== undefined) payload.subject = patch.subject.trim().slice(0, 80);
    if (patch.chapterNumber !== undefined)
      payload.chapterNumber = Math.max(1, Math.min(200, Math.round(patch.chapterNumber)));
    if (patch.chapterTitle !== undefined)
      payload.chapterTitle = patch.chapterTitle.trim().slice(0, 160);
    if (patch.topics !== undefined) payload.topics = patch.topics.trim().slice(0, 600);
    if (patch.allottedMonth !== undefined)
      payload.allottedMonth = Math.max(1, Math.min(12, Math.round(patch.allottedMonth)));
    if (patch.academicYear !== undefined)
      payload.academicYear = patch.academicYear.trim().slice(0, 20);

    await updateDoc(doc(db, 'masterSyllabus', id), payload);
    const updated = readCachedMasterSyllabus().map((row) =>
      row.id === id ? { ...row, ...patch } : row
    );
    writeCache(updated);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `masterSyllabus/${id}`);
  }
}

export async function deleteMasterSyllabusEntry(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'masterSyllabus', id));
    writeCache(readCachedMasterSyllabus().filter((row) => row.id !== id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `masterSyllabus/${id}`);
  }
}
