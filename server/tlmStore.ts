import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { TlmLanguage } from './tlmLanguageValidator.ts';
import { DEFAULT_SCHOOL_ID, sanitizeSchoolId } from './rbacAuth.ts';

export type TlmAssetType =
  | 'chapter_pdf'
  | 'lesson_plan'
  | 'notes'
  | 'slides'
  | 'flashcards'
  | 'quiz'
  | 'simulation'
  | 'audio_overview'
  | 'video_overview';

export const VALID_TLM_ASSET_TYPES: readonly TlmAssetType[] = [
  'chapter_pdf',
  'lesson_plan',
  'notes',
  'slides',
  'flashcards',
  'quiz',
  'simulation',
  'audio_overview',
  'video_overview',
];

export type TlmAssetStatus = 'draft' | 'published';

export interface TlmAssetRecord {
  id: string;
  schoolId: string;
  teacherId?: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  assetType: TlmAssetType;
  language: TlmLanguage;
  title: string;
  summary: string;
  content: Record<string, unknown>;
  pdfUrl?: string | null;
  status: TlmAssetStatus;
  authorUid: string;
  authorName: string;
  publishedBy: string | null;
  publishedAt: string | null;
  groundedChunkCount: number;
  pdfVaultId?: string;
  generationSource?: 'rag_vault' | 'direct_pdf_vault' | 'hybrid';
  createdAt: string;
  updatedAt: string;
}

export interface StudentSafeTlmAsset {
  id: string;
  schoolId: string;
  teacherId?: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  assetType: TlmAssetType;
  language: TlmLanguage;
  title: string;
  summary: string;
  content: Record<string, unknown>;
  pdfUrl?: string | null;
  status: 'published';
  authorName: string;
  publishedAt: string | null;
  updatedAt: string;
}

interface TlmStoreFile {
  version: 1;
  assets: TlmAssetRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const TLM_STORE_PATH = path.resolve(DATA_DIR, 'tlm-assets.json');

let storeLock: Promise<unknown> = Promise.resolve();

async function readStore(): Promise<TlmStoreFile> {
  try {
    const raw = await fs.readFile(TLM_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as TlmStoreFile;
    if (parsed && Array.isArray(parsed.assets)) {
      return parsed;
    }
  } catch {
    // First boot
  }
  return { version: 1, assets: [] };
}

async function mutateStore<T>(fn: (store: TlmStoreFile) => T | Promise<T>): Promise<T> {
  const exec = async (): Promise<T> => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const store = await readStore();
    const result = await fn(store);
    const tmp = `${TLM_STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
    await fs.rename(tmp, TLM_STORE_PATH);
    return result;
  };
  const next = storeLock.then(exec, exec);
  storeLock = next.catch(() => undefined);
  return next;
}

export interface TlmListFilters {
  schoolId?: string;
  teacherId?: string;
  className?: string;
  subject?: string;
  chapterId?: string;
  assetType?: TlmAssetType;
  language?: TlmLanguage;
  status?: TlmAssetStatus;
}

export async function listTlmAssets(filters: TlmListFilters = {}): Promise<TlmAssetRecord[]> {
  const store = await readStore();
  const safeSchool = sanitizeSchoolId(filters.schoolId || DEFAULT_SCHOOL_ID);
  const safeTeacher = filters.teacherId?.trim().toLowerCase();
  return store.assets.filter((item) => {
    if (item.schoolId !== safeSchool) return false;
    if (safeTeacher && item.teacherId && item.teacherId.toLowerCase() !== safeTeacher) {
      return false;
    }
    if (filters.status && item.status !== filters.status) return false;
    if (filters.className && item.className.toLowerCase() !== filters.className.toLowerCase()) {
      return false;
    }
    if (filters.subject && item.subject.toLowerCase() !== filters.subject.toLowerCase()) {
      return false;
    }
    if (filters.chapterId && item.chapterId !== filters.chapterId) return false;
    if (filters.assetType && item.assetType !== filters.assetType) return false;
    if (filters.language && item.language !== filters.language) return false;
    return true;
  });
}

export async function getTlmAssetById(
  id: string,
  schoolId?: string
): Promise<TlmAssetRecord | null> {
  const store = await readStore();
  const found = store.assets.find((item) => item.id === id);
  if (!found) return null;
  if (schoolId && found.schoolId !== sanitizeSchoolId(schoolId)) return null;
  return found;
}

export async function createTlmAsset(
  input: Omit<TlmAssetRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<TlmAssetRecord> {
  return mutateStore((store) => {
    const now = new Date().toISOString();
    const record: TlmAssetRecord = {
      ...input,
      id: `tlm-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      schoolId: sanitizeSchoolId(input.schoolId || DEFAULT_SCHOOL_ID),
      createdAt: now,
      updatedAt: now,
    };
    store.assets.unshift(record);
    // Permanent retention: never automatically evict or delete stored TLM assets.
    return record;
  });
}

export async function updateTlmAsset(
  id: string,
  schoolId: string,
  patch: Partial<
    Pick<
      TlmAssetRecord,
      'title' | 'summary' | 'content' | 'status' | 'publishedBy' | 'publishedAt' | 'pdfUrl'
    >
  >
): Promise<TlmAssetRecord | null> {
  const safeSchool = sanitizeSchoolId(schoolId);
  return mutateStore((store) => {
    const idx = store.assets.findIndex((item) => item.id === id && item.schoolId === safeSchool);
    if (idx === -1) return null;
    const next: TlmAssetRecord = {
      ...store.assets[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    store.assets[idx] = next;
    return next;
  });
}

export async function deleteTlmAsset(id: string, schoolId: string): Promise<boolean> {
  const safeSchool = sanitizeSchoolId(schoolId);
  return mutateStore((store) => {
    const before = store.assets.length;
    store.assets = store.assets.filter((item) => !(item.id === id && item.schoolId === safeSchool));
    return store.assets.length < before;
  });
}

/**
 * Strips teacher-only/internal fields before sending published assets to Students Hub.
 */
export function toStudentSafeAsset(asset: TlmAssetRecord): StudentSafeTlmAsset {
  return {
    id: asset.id,
    schoolId: asset.schoolId,
    teacherId: asset.teacherId,
    className: asset.className,
    subject: asset.subject,
    chapterId: asset.chapterId,
    chapterTitle: asset.chapterTitle,
    assetType: asset.assetType,
    language: asset.language,
    title: asset.title,
    summary: asset.summary,
    content: asset.content,
    pdfUrl: asset.pdfUrl ?? null,
    status: 'published',
    authorName: asset.authorName,
    publishedAt: asset.publishedAt,
    updatedAt: asset.updatedAt,
  };
}
