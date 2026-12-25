import { notifyVaultIndexUpdated } from './vaultIndexSync';

export type SheetResourceType =
  | 'PDF'
  | 'PPT'
  | 'Notes'
  | 'Quiz'
  | 'Flashcards'
  | 'Video'
  | 'Audio'
  | 'Simulation'
  | 'Other';
export type SheetRole = 'Student' | 'Teacher' | 'Both';

export interface SheetResource {
  id: string;
  className: string;
  subject: string;
  chapter: string;
  title: string;
  type: SheetResourceType;
  url: string;
  role: SheetRole;
  aiContext: boolean;
}

export interface SheetChapterNode {
  id: string;
  chapterNumber: number;
  title: string;
  resources: SheetResource[];
  aiContextCount: number;
}

export interface SheetSubjectNode {
  id: string;
  name: string;
  chapters: SheetChapterNode[];
}

export interface SheetClassNode {
  id: string;
  level: number;
  label: string;
  subjects: SheetSubjectNode[];
}

export interface GoogleSheetCmsMeta {
  sheetUrl: string;
  csvUrl: string;
  lastSyncedAt: string | null;
  totalRows: number;
  aiContextRows: number;
  classCount: number;
  subjectCount: number;
  chapterCount: number;
  error: string | null;
}

export const GOOGLE_SHEET_CMS_STORAGE_KEY = 'sahayata_google_sheet_cms_v1';
export const GOOGLE_SHEET_CMS_EVENT = 'sahayata-sheet-cms-updated';

export const EXPECTED_SHEET_HEADERS = [
  'Class',
  'Subject',
  'Chapter',
  'Title',
  'Type',
  'URL',
  'Role',
  'AI_Context',
] as const;

export function readCachedSheetMeta(): GoogleSheetCmsMeta | null {
  try {
    const raw = localStorage.getItem(GOOGLE_SHEET_CMS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleSheetCmsMeta>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      sheetUrl: typeof parsed.sheetUrl === 'string' ? parsed.sheetUrl : '',
      csvUrl: typeof parsed.csvUrl === 'string' ? parsed.csvUrl : '',
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      totalRows: Number(parsed.totalRows) || 0,
      aiContextRows: Number(parsed.aiContextRows) || 0,
      classCount: Number(parsed.classCount) || 0,
      subjectCount: Number(parsed.subjectCount) || 0,
      chapterCount: Number(parsed.chapterCount) || 0,
      error: typeof parsed.error === 'string' ? parsed.error : null,
    };
  } catch {
    return null;
  }
}

export function writeCachedSheetMeta(meta: GoogleSheetCmsMeta | null): void {
  try {
    if (!meta) {
      localStorage.removeItem(GOOGLE_SHEET_CMS_STORAGE_KEY);
    } else {
      localStorage.setItem(GOOGLE_SHEET_CMS_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function emitSheetCmsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GOOGLE_SHEET_CMS_EVENT));
    window.dispatchEvent(new CustomEvent('sahayata-library-updated'));
  }
  notifyVaultIndexUpdated();
}

export function subscribeSheetCmsUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(GOOGLE_SHEET_CMS_EVENT, listener);
  return () => window.removeEventListener(GOOGLE_SHEET_CMS_EVENT, listener);
}

export function getSafeExternalUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const CLIENT_ROMAN_MAP: Record<string, number> = {
  i: 1,
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
  vii: 7,
  viii: 8,
  ix: 9,
  x: 10,
  xi: 11,
  xii: 12,
};

export function normalizeClientClassName(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) return `Class ${Number(trimmed)}`;
  const romanDirect = CLIENT_ROMAN_MAP[trimmed.toLowerCase()];
  if (romanDirect) return `Class ${romanDirect}`;
  const numMatch = trimmed.match(/^(?:class|grade|std\.?|cl\.?)\s*(\d+)$/i);
  if (numMatch) return `Class ${Number(numMatch[1])}`;
  const romanPrefixed = trimmed.match(/^(?:class|grade|std\.?|cl\.?)\s*([ivx]+)$/i);
  if (romanPrefixed) {
    const mapped = CLIENT_ROMAN_MAP[romanPrefixed[1].toLowerCase()];
    if (mapped) return `Class ${mapped}`;
  }
  return trimmed;
}

export function normalizeClientSubjectName(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const low = cleaned.toLowerCase();
  if (low === 'phy science' || low === 'phy. science' || low === 'physical science' || low === 'phy sci') {
    return 'Physical Science';
  }
  if (low === 'life science' || low === 'bio science' || low === 'biology') {
    return 'Life Science';
  }
  if (low === 'math' || low === 'maths' || low === 'mathematics') {
    return 'Mathematics';
  }
  if (low === 'social science' || low === 'social studies' || low === 'sst') {
    return 'Social Studies';
  }
  return cleaned;
}

export function extractYouTubeEmbedUrl(raw: string): string | null {
  const safe = getSafeExternalUrl(raw);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)
        ? `https://www.youtube.com/embed/${id}`
        : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
      const embedMatch = u.pathname.match(/^\/(?:embed|shorts)\/([a-zA-Z0-9_-]{6,20})/);
      if (embedMatch) {
        return `https://www.youtube.com/embed/${embedMatch[1]}`;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchSheetCmsResources(params: {
  role?: 'student' | 'teacher' | 'both';
  className?: string;
  subject?: string;
  chapter?: string;
  type?: string;
  search?: string;
  aiOnly?: boolean;
}): Promise<{ meta: GoogleSheetCmsMeta; resources: SheetResource[]; classes: SheetClassNode[] }> {
  const qs = new URLSearchParams();
  if (params.role) qs.set('role', params.role);
  if (params.className) qs.set('class', params.className);
  if (params.subject) qs.set('subject', params.subject);
  if (params.chapter) qs.set('chapter', params.chapter);
  if (params.type) qs.set('type', params.type);
  if (params.search) qs.set('search', params.search);
  if (params.aiOnly) qs.set('aiOnly', 'true');

  const res = await fetch(`/api/cms/resources?${qs.toString()}`);
  const data = (await res.json()) as {
    ok?: boolean;
    meta?: GoogleSheetCmsMeta;
    resources?: SheetResource[];
    classes?: SheetClassNode[];
    error?: string;
  };
  if (!res.ok || !data.meta) {
    throw new Error(data.error || 'Could not load Google Sheet CMS resources.');
  }
  writeCachedSheetMeta(data.meta);
  return {
    meta: data.meta,
    resources: Array.isArray(data.resources) ? data.resources : [],
    classes: Array.isArray(data.classes) ? data.classes : [],
  };
}
