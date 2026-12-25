import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { requireRole } from './rbacAuth.ts';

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

export interface GoogleSheetCmsState extends GoogleSheetCmsMeta {
  resources: SheetResource[];
}

export interface SheetChapterSummary {
  indexKey: string;
  className: string;
  subject: string;
  chapterName: string;
  chapterNumber: number;
  resourceCount: number;
  aiContextCount: number;
  topics: string[];
  resources: SheetResource[];
}

export interface SheetAiSource {
  id: string;
  title: string;
  type: SheetResourceType;
  url: string;
  className: string;
  subject: string;
  chapter: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CMS_STORE_PATH = path.join(DATA_DIR, 'google-sheet-cms.json');
const MAX_ROWS = 5000;
const FETCH_TIMEOUT_MS = 15000;

let cachedState: GoogleSheetCmsState | null = null;

function createEmptyState(): GoogleSheetCmsState {
  return {
    sheetUrl: '',
    csvUrl: '',
    lastSyncedAt: null,
    totalRows: 0,
    aiContextRows: 0,
    classCount: 0,
    subjectCount: 0,
    chapterCount: 0,
    error: null,
    resources: [],
  };
}

/**
 * Strictly validates and converts a Public Google Sheet URL or published CSV URL
 * into a direct CSV export URL while preventing SSRF (docs.google.com HTTPS only).
 */
export function normalizeGoogleSheetCsvUrl(rawInput: string): {
  sheetUrl: string;
  csvUrl: string;
} {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    throw new Error('Please paste a valid public Google Sheet URL or published CSV link.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format. Paste a full https://docs.google.com/spreadsheets/... link.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS Google Sheets URLs are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'docs.google.com') {
    throw new Error('URL must point to docs.google.com/spreadsheets/ (public or published CSV).');
  }

  if (!parsed.pathname.startsWith('/spreadsheets/')) {
    throw new Error('URL path must start with /spreadsheets/.');
  }

  // Case 1: Published sheet URL (/spreadsheets/d/e/{PUB_ID}/pub...)
  const pubMatch = parsed.pathname.match(/^\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)(?:\/.*)?$/);
  if (pubMatch) {
    const pubId = pubMatch[1];
    const gid = parsed.searchParams.get('gid');
    const qs = new URLSearchParams({ output: 'csv' });
    if (gid && /^\d+$/.test(gid)) {
      qs.set('gid', gid);
      qs.set('single', 'true');
    }
    return {
      sheetUrl: trimmed,
      csvUrl: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?${qs.toString()}`,
    };
  }

  // Case 2: Standard sheet URL (/spreadsheets/d/{SHEET_ID}/...)
  const stdMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)(?:\/.*)?$/);
  if (stdMatch) {
    const sheetId = stdMatch[1];
    let gid = parsed.searchParams.get('gid');
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=(\d+)/);
      if (hashMatch) gid = hashMatch[1];
    }
    const qs = new URLSearchParams({ format: 'csv' });
    if (gid && /^\d+$/.test(gid)) {
      qs.set('gid', gid);
    }
    return {
      sheetUrl: trimmed,
      csvUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/export?${qs.toString()}`,
    };
  }

  throw new Error(
    'Could not find a Google Sheet ID in the link. Use a standard Share link or Published CSV link.'
  );
}

/**
 * Lightweight RFC-4180 CSV parser supporting quoted fields, escaped quotes,
 * UTF-8 Odia/Hindi/English text, BOM stripping, and CRLF/LF line endings.
 */
export function parseCsvRows(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (next === '\n') i += 1;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function sanitizeSafeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function normalizeResourceType(raw: string): SheetResourceType {
  const v = raw.trim().toLowerCase();
  if (v.includes('pdf') || v.includes('ebook') || v.includes('textbook')) return 'PDF';
  if (v.includes('ppt') || v.includes('slide') || v.includes('presentation')) return 'PPT';
  if (v.includes('flashcard') || v.includes('flash card')) return 'Flashcards';
  if (v.includes('quiz') || v.includes('mcq') || v.includes('test') || v.includes('assessment')) {
    return 'Quiz';
  }
  if (v.includes('simulation') || v.includes('sim') || v.includes('virtual lab') || v.includes('3d')) {
    return 'Simulation';
  }
  if (v.includes('video') || v.includes('youtube') || v.includes('youtu.be') || v.includes('lecture')) {
    return 'Video';
  }
  if (v.includes('audio') || v.includes('mp3') || v.includes('podcast')) return 'Audio';
  if (v.includes('note') || v.includes('doc') || v.includes('text') || v.includes('summary')) {
    return 'Notes';
  }
  return 'Other';
}

function normalizeRole(raw: string): SheetRole {
  const v = raw.trim().toLowerCase();
  if (v === 'student' || v === 'students' || v === 'learner') return 'Student';
  if (v === 'teacher' || v === 'teachers' || v === 'faculty') return 'Teacher';
  return 'Both';
}

function normalizeAiContext(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === 'yes' || v === 'true' || v === '1' || v === 'y' || v === 'on';
}

function extractClassLevel(label: string): number {
  const match = label.match(/\d+/);
  return match ? Number(match[0]) : 99;
}

const ROMAN_CLASS_MAP: Record<string, number> = {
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

export function normalizeClassName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'General';
  if (/^\d+$/.test(trimmed)) return `Class ${Number(trimmed)}`;
  const romanDirect = ROMAN_CLASS_MAP[trimmed.toLowerCase()];
  if (romanDirect) return `Class ${romanDirect}`;
  const numMatch = trimmed.match(/^(?:class|grade|std\.?|cl\.?)\s*(\d+)$/i);
  if (numMatch) return `Class ${Number(numMatch[1])}`;
  const romanPrefixed = trimmed.match(/^(?:class|grade|std\.?|cl\.?)\s*([ivx]+)$/i);
  if (romanPrefixed) {
    const mapped = ROMAN_CLASS_MAP[romanPrefixed[1].toLowerCase()];
    if (mapped) return `Class ${mapped}`;
  }
  return trimmed;
}

export function normalizeSubjectName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'General';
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
  if (cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned)) {
    return cleaned
      .toLowerCase()
      .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }
  return cleaned;
}

function extractUrlsFromCell(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const matches = trimmed.match(/https?:\/\/[^\s,;"'<>]+/gi);
  if (!matches || matches.length === 0) return [];
  const out: string[] = [];
  for (const m of matches) {
    const safe = sanitizeSafeUrl(m.replace(/[),.;]+$/, ''));
    if (safe) out.push(safe);
  }
  return out;
}

function inferTypeAndLabelFromUrl(
  url: string,
  fallbackType: SheetResourceType,
  fallbackHeader: string
): { type: SheetResourceType; sourceLabel: string } {
  const low = url.toLowerCase();

  if (low.includes('youtube.com') || low.includes('youtu.be')) {
    return { type: fallbackType === 'Audio' ? 'Audio' : 'Video', sourceLabel: 'YouTube Video' };
  }
  if (low.includes('docs.google.com/presentation') || low.endsWith('.ppt') || low.endsWith('.pptx')) {
    return { type: 'PPT', sourceLabel: 'Google Slides PPT' };
  }
  if (low.includes('docs.google.com/forms') || low.includes('/quiz') || low.includes('/quizzes')) {
    return { type: 'Quiz', sourceLabel: 'Interactive Quiz' };
  }
  if (
    low.includes('phet.colorado.edu') ||
    low.includes('olabs.edu.in') ||
    low.includes('sketchfab.com') ||
    low.includes('turbosquid.com') ||
    low.includes('labinapp.com') ||
    low.includes('artsexperiments.withgoogle.com')
  ) {
    const labName = low.includes('phet')
      ? 'PhET Simulation'
      : low.includes('olabs')
        ? 'OLabs Virtual Lab'
        : low.includes('sketchfab') || low.includes('turbosquid')
          ? '3D Model'
          : low.includes('labinapp')
            ? 'LabInApp 3D Lab'
            : 'Interactive Simulation';
    return { type: 'Simulation', sourceLabel: labName };
  }
  if (low.includes('.pdf') || (low.includes('osepa.odisha.gov.in') && low.includes('ebook'))) {
    const label = low.includes('osepa') ? 'OSEPA eBook PDF' : 'PDF Document';
    return { type: 'PDF', sourceLabel: label };
  }
  if (low.includes('drive.google.com')) {
    const label = fallbackType === 'PDF' ? 'PDF Textbook' : fallbackType === 'PPT' ? 'Presentation' : fallbackHeader || 'Drive Resource';
    return { type: fallbackType !== 'Other' ? fallbackType : 'PDF', sourceLabel: label };
  }
  if (low.endsWith('.mp3') || low.includes('podcast') || low.includes('audio')) {
    return { type: 'Audio', sourceLabel: 'Audio Overview' };
  }
  if (low.includes('flashcard')) {
    return { type: 'Flashcards', sourceLabel: 'Flashcards' };
  }
  return {
    type: fallbackType,
    sourceLabel: fallbackHeader ? fallbackHeader.trim() : fallbackType,
  };
}

function slugId(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9\u0B00-\u0B7F]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'item'
  );
}

function ensureUniqueResourceIds(resources: SheetResource[]): {
  resources: SheetResource[];
  changed: boolean;
} {
  const seen = new Set<string>();
  let changed = false;
  const unique = resources.map((item, idx) => {
    const baseId = (item.id || `gs-item-${idx + 1}`).trim();
    if (!seen.has(baseId)) {
      seen.add(baseId);
      return item;
    }
    changed = true;
    let suffix = 2;
    let candidate = `${baseId}-${suffix}`;
    while (seen.has(candidate)) {
      suffix += 1;
      candidate = `${baseId}-${suffix}`;
    }
    seen.add(candidate);
    return { ...item, id: candidate };
  });
  return { resources: unique, changed };
}

function detectWideResourceColumnType(normalizedHeader: string): SheetResourceType | null {
  if (!normalizedHeader) return null;
  if (normalizedHeader.includes('pdf') || normalizedHeader.includes('textbook') || normalizedHeader.includes('ebook')) {
    return 'PDF';
  }
  if (normalizedHeader.includes('ppt') || normalizedHeader.includes('slide') || normalizedHeader.includes('presentation')) {
    return 'PPT';
  }
  if (normalizedHeader.includes('flashcard')) {
    return 'Flashcards';
  }
  if (normalizedHeader.includes('quiz') || normalizedHeader.includes('mcq') || normalizedHeader.includes('assessment')) {
    return 'Quiz';
  }
  if (normalizedHeader.includes('audio') || normalizedHeader.includes('podcast') || normalizedHeader.includes('mp3')) {
    return 'Audio';
  }
  if (normalizedHeader.includes('simulation') || normalizedHeader === 'sim' || normalizedHeader.includes('virtuallab') || normalizedHeader.includes('3d')) {
    return 'Simulation';
  }
  if (normalizedHeader.includes('video') || normalizedHeader.includes('youtube') || normalizedHeader.includes('lecture')) {
    return 'Video';
  }
  if (normalizedHeader.includes('note') || normalizedHeader.includes('summary') || normalizedHeader.includes('handout')) {
    return 'Notes';
  }
  if (normalizedHeader.includes('other') || normalizedHeader.includes('extra') || normalizedHeader.includes('additional')) {
    return 'Other';
  }
  return null;
}

/**
 * Parses Google Sheet CSV rows into normalized SheetResource records.
 * Supports BOTH:
 * 1) Wide column-per-type format: Class | Subject | Chapter | PDF TEXT BOOK | Notes | PPT | Video | Quiz | Flashcards | Audio overview | Simulation | other | ...
 * 2) Narrow row-per-resource format: Class | Subject | Chapter | Title | Type | URL | Role | AI_Context
 */
export function parseSheetResourcesFromCsv(csvText: string): SheetResource[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error(
      'The Google Sheet appears empty or missing data rows. Add columns for Class, Subject, Chapter, and resource links (PDF, Notes, PPT, Video, Quiz, Flashcards, Audio, Simulation, etc.).'
    );
  }

  const rawHeaders = rows[0];
  const headers = rawHeaders.map(normalizeHeader);
  const colIndex = (candidates: string[]) =>
    headers.findIndex((h) => h && candidates.some((c) => h === c || h.includes(c)));

  const classIdx = colIndex(['class', 'grade', 'std']);
  const subjectIdx = colIndex(['subject', 'subj']);
  const chapterIdx = colIndex(['chapter', 'unit', 'lesson', 'topic']);
  const titleIdx = colIndex(['title', 'name']);
  const typeIdx = colIndex(['type', 'format', 'kind']);
  const urlIdx = colIndex(['url', 'link', 'href']);
  const roleIdx = colIndex(['role', 'audience', 'access']);
  const aiIdx = colIndex(['aicontext', 'ai', 'context']);

  // Identify wide resource columns (e.g. PDF TEXT BOOK, Notes, PPT, Video, Quiz, Flashcards, Audio overview, Simulation, other)
  const reservedMetaCols = new Set(
    [classIdx, subjectIdx, chapterIdx, titleIdx, typeIdx, urlIdx, roleIdx, aiIdx].filter(
      (idx) => idx >= 0
    )
  );

  const wideColumns: Array<{ idx: number; header: string; type: SheetResourceType }> = [];
  for (let c = 0; c < rawHeaders.length; c += 1) {
    if (reservedMetaCols.has(c)) continue;
    const detected = detectWideResourceColumnType(headers[c] || '');
    if (detected) {
      wideColumns.push({ idx: c, header: rawHeaders[c].trim(), type: detected });
    }
  }

  // If the sheet has a URL/Type column and NO wide resource columns, use Narrow format
  const isWideFormat = wideColumns.length >= 2 || (urlIdx === -1 && wideColumns.length >= 1);

  if (classIdx === -1 && subjectIdx === -1 && titleIdx === -1 && urlIdx === -1 && wideColumns.length === 0) {
    throw new Error(
      'Required column headers not found. Expected Class, Subject, Chapter, and either resource columns (PDF, Notes, PPT, Video, Quiz, Flashcards, Audio, Simulation) or Title/Type/URL columns.'
    );
  }

  const resources: SheetResource[] = [];

  if (isWideFormat) {
    const wideColSet = new Set(wideColumns.map((wc) => wc.idx));
    const maxColsAcrossRows = rows.reduce((max, r) => Math.max(max, r.length), rawHeaders.length);
    let lastClass = '';
    let lastSubject = '';

    for (let i = 1; i < rows.length && resources.length < MAX_ROWS; i += 1) {
      const r = rows[i];
      const get = (idx: number) => (idx >= 0 && idx < r.length ? r[idx].trim() : '');

      const rawClass = get(classIdx);
      const rawSubject = get(subjectIdx);
      const rawChapter = get(chapterIdx);
      const rawRole = get(roleIdx);
      const rawAi = get(aiIdx);

      // Forward-fill merged-style blank Class/Subject cells when Chapter is present
      if (rawClass) lastClass = rawClass;
      if (rawSubject) lastSubject = rawSubject;
      const effectiveClassRaw = rawClass || (rawChapter ? lastClass : '');
      const effectiveSubjectRaw = rawSubject || (rawChapter ? lastSubject : '');

      if (!effectiveClassRaw && !effectiveSubjectRaw && !rawChapter) continue;

      const className = normalizeClassName(effectiveClassRaw || 'General');
      const subject = normalizeSubjectName(effectiveSubjectRaw || 'General');
      const chapter = (rawChapter || 'General').replace(/\s+/g, ' ').trim();
      const role = normalizeRole(rawRole);
      const aiContext = normalizeAiContext(rawAi);

      const seenRowUrls = new Set<string>();
      const typeCounts = new Map<string, number>();

      const pushWideLink = (
        url: string,
        colType: SheetResourceType,
        colHeader: string
      ) => {
        if (resources.length >= MAX_ROWS) return;
        const normKey = url.toLowerCase();
        if (seenRowUrls.has(normKey)) return;
        seenRowUrls.add(normKey);

        const inferred = inferTypeAndLabelFromUrl(url, colType, colHeader);
        const finalType: SheetResourceType = inferred.type;
        const nextCount = (typeCounts.get(finalType) ?? 0) + 1;
        typeCounts.set(finalType, nextCount);

        const cleanLabel =
          finalType === 'PDF'
            ? colHeader && /text\s*book/i.test(colHeader) && url.includes('drive.google.com')
              ? 'PDF Textbook'
              : inferred.sourceLabel
            : inferred.sourceLabel || colHeader || finalType;

        const suffix = nextCount > 1 ? ` ${nextCount}` : '';
        const title = `${chapter} — ${cleanLabel}${suffix}`;

        const baseSlug = slugId(`${className}-${subject}-${chapter}`).slice(0, 32);
        const typeSlug = slugId(finalType).slice(0, 12);

        resources.push({
          id: `gs-${i}-${baseSlug}-${typeSlug}-${nextCount}`,
          className,
          subject,
          chapter,
          title,
          type: finalType,
          url,
          role,
          aiContext,
        });
      };

      // 1. Named resource columns (PDF TEXT BOOK, Notes, PPT, Video, Quiz, Flashcards, Audio overview, Simulation, other)
      for (const wc of wideColumns) {
        const cellVal = get(wc.idx);
        if (!cellVal) continue;
        const urls = extractUrlsFromCell(cellVal);
        for (const u of urls) {
          pushWideLink(u, wc.type, wc.header);
        }
      }

      // 2. Trailing unheaded overflow columns containing URLs (extra videos, simulations, eBooks, etc.)
      for (let c = 0; c < maxColsAcrossRows; c += 1) {
        if (reservedMetaCols.has(c) || wideColSet.has(c)) continue;
        const cellVal = get(c);
        if (!cellVal || !/https?:\/\//i.test(cellVal)) continue;
        const urls = extractUrlsFromCell(cellVal);
        for (const u of urls) {
          pushWideLink(u, 'Other', rawHeaders[c]?.trim() || '');
        }
      }
    }

    return ensureUniqueResourceIds(resources).resources;
  }

  // Narrow format (one resource per row: Class | Subject | Chapter | Title | Type | URL | Role | AI_Context)
  for (let i = 1; i < rows.length && resources.length < MAX_ROWS; i += 1) {
    const r = rows[i];
    const get = (idx: number) => (idx >= 0 && idx < r.length ? r[idx].trim() : '');

    const rawClass = get(classIdx);
    const rawSubject = get(subjectIdx);
    const rawChapter = get(chapterIdx);
    const rawTitle = get(titleIdx);
    const rawType = get(typeIdx);
    const rawUrl = get(urlIdx);
    const rawRole = get(roleIdx);
    const rawAi = get(aiIdx);

    if (!rawClass && !rawSubject && !rawChapter && !rawTitle && !rawUrl) continue;

    const className = normalizeClassName(rawClass || 'General');
    const subject = normalizeSubjectName(rawSubject || 'General');
    const chapter = (rawChapter || 'General').replace(/\s+/g, ' ').trim();
    const url = sanitizeSafeUrl(rawUrl);
    const type = normalizeResourceType(
      rawType || (url ? inferTypeAndLabelFromUrl(url, 'Notes', '').type : 'Notes')
    );
    const title = rawTitle || `${chapter} — ${type}`;
    const role = normalizeRole(rawRole);
    const aiContext = normalizeAiContext(rawAi);

    resources.push({
      id: `gs-${i}-${slugId(`${className}-${subject}-${chapter}-${title}`).slice(0, 32)}`,
      className,
      subject,
      chapter,
      title,
      type,
      url,
      role,
      aiContext,
    });
  }

  return ensureUniqueResourceIds(resources).resources;
}

/**
 * Organizes resources into strict hierarchy: Class -> Subject -> Chapter -> resources[]
 */
export function buildSheetHierarchy(
  resources: SheetResource[],
  roleFilter?: 'student' | 'teacher' | 'both'
): SheetClassNode[] {
  const filtered =
    !roleFilter || roleFilter === 'both'
      ? resources
      : resources.filter(
          (r) =>
            r.role === 'Both' ||
            (roleFilter === 'student' && r.role === 'Student') ||
            (roleFilter === 'teacher' && r.role === 'Teacher')
        );

  const classMap = new Map<string, SheetClassNode>();

  for (const item of filtered) {
    const classKey = item.className.toLowerCase();
    let cls = classMap.get(classKey);
    if (!cls) {
      cls = {
        id: item.className,
        level: extractClassLevel(item.className),
        label: item.className,
        subjects: [],
      };
      classMap.set(classKey, cls);
    }

    let subj = cls.subjects.find((s) => s.name.toLowerCase() === item.subject.toLowerCase());
    if (!subj) {
      subj = {
        id: item.subject,
        name: item.subject,
        chapters: [],
      };
      cls.subjects.push(subj);
    }

    let ch = subj.chapters.find((c) => c.title.toLowerCase() === item.chapter.toLowerCase());
    if (!ch) {
      ch = {
        id: `gs-${slugId(`${item.className}-${item.subject}-${item.chapter}`)}`,
        chapterNumber: subj.chapters.length + 1,
        title: item.chapter,
        resources: [],
        aiContextCount: 0,
      };
      subj.chapters.push(ch);
    }

    ch.resources.push(item);
    if (item.aiContext) ch.aiContextCount += 1;
  }

  const classes = Array.from(classMap.values()).sort(
    (a, b) => a.level - b.level || a.label.localeCompare(b.label)
  );
  for (const cls of classes) {
    cls.subjects.sort((a, b) => a.name.localeCompare(b.name));
    for (const subj of cls.subjects) {
      subj.chapters.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
      subj.chapters.forEach((ch, idx) => {
        ch.chapterNumber = idx + 1;
      });
    }
  }
  return classes;
}

function computeMeta(
  sheetUrl: string,
  csvUrl: string,
  lastSyncedAt: string | null,
  resources: SheetResource[],
  error: string | null
): GoogleSheetCmsMeta {
  const tree = buildSheetHierarchy(resources);
  let subjectCount = 0;
  let chapterCount = 0;
  for (const c of tree) {
    subjectCount += c.subjects.length;
    for (const s of c.subjects) {
      chapterCount += s.chapters.length;
    }
  }
  return {
    sheetUrl,
    csvUrl,
    lastSyncedAt,
    totalRows: resources.length,
    aiContextRows: resources.filter((r) => r.aiContext).length,
    classCount: tree.length,
    subjectCount,
    chapterCount,
    error,
  };
}

async function persistState(state: GoogleSheetCmsState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${CMS_STORE_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  await fs.rename(tmpPath, CMS_STORE_PATH);
  cachedState = state;
}

export async function getSheetCmsState(): Promise<GoogleSheetCmsState> {
  if (cachedState) return cachedState;
  try {
    const raw = await fs.readFile(CMS_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<GoogleSheetCmsState>;
    const rawResources = Array.isArray(parsed.resources) ? parsed.resources : [];
    const { resources, changed } = ensureUniqueResourceIds(rawResources);
    const meta = computeMeta(
      typeof parsed.sheetUrl === 'string' ? parsed.sheetUrl : '',
      typeof parsed.csvUrl === 'string' ? parsed.csvUrl : '',
      typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      resources,
      typeof parsed.error === 'string' ? parsed.error : null
    );
    cachedState = { ...meta, resources };
    if (changed) {
      await persistState(cachedState).catch(() => {});
    }
    return cachedState;
  } catch {
    cachedState = createEmptyState();
    return cachedState;
  }
}

export async function syncGoogleSheetCms(rawUrl?: string): Promise<GoogleSheetCmsState> {
  const current = await getSheetCmsState();
  const targetUrl = (rawUrl ?? current.sheetUrl ?? '').trim();
  const { sheetUrl, csvUrl } = normalizeGoogleSheetCsvUrl(targetUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(csvUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8' },
    });

    if (!response.ok) {
      throw new Error(
        `Could not access Google Sheet (HTTP ${response.status}). Make sure sharing is set to "Anyone with the link can view" or publish it as CSV.`
      );
    }

    const contentType = response.headers.get('content-type') || '';
    const bodyText = await response.text();
    if (
      contentType.includes('text/html') &&
      /<!doctype html|<html/i.test(bodyText.slice(0, 400))
    ) {
      throw new Error(
        'Received a Google Sign-In or HTML page instead of CSV. Please make the sheet public ("Anyone with the link can view") or use File → Share → Publish to web → CSV.'
      );
    }

    const resources = parseSheetResourcesFromCsv(bodyText);
    const nowIso = new Date().toISOString();
    const meta = computeMeta(sheetUrl, csvUrl, nowIso, resources, null);
    const nextState: GoogleSheetCmsState = { ...meta, resources };
    await persistState(nextState);
    return nextState;
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Timed out while fetching Google Sheet. Please check the link and try again.'
        : err instanceof Error
          ? err.message
          : 'Failed to sync Google Sheet.';
    const errorState: GoogleSheetCmsState = {
      ...current,
      sheetUrl,
      csvUrl,
      error: message,
    };
    await persistState(errorState);
    throw new Error(message);
  } finally {
    clearTimeout(timeout);
  }
}

export async function clearGoogleSheetCms(): Promise<GoogleSheetCmsState> {
  const empty = createEmptyState();
  await persistState(empty);
  return empty;
}

export async function getSheetChapterSummaries(): Promise<SheetChapterSummary[]> {
  const state = await getSheetCmsState();
  const tree = buildSheetHierarchy(state.resources);
  const out: SheetChapterSummary[] = [];

  for (const cls of tree) {
    for (const subj of cls.subjects) {
      for (const ch of subj.chapters) {
        out.push({
          indexKey: ch.id,
          className: cls.label,
          subject: subj.name,
          chapterName: ch.title,
          chapterNumber: ch.chapterNumber,
          resourceCount: ch.resources.length,
          aiContextCount: ch.aiContextCount,
          topics: Array.from(new Set(ch.resources.map((r) => r.title))).slice(0, 12),
          resources: ch.resources,
        });
      }
    }
  }
  return out;
}

function looseMatch(a: string, b: string): boolean {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

/**
 * Builds a compact AI source-context block referencing matching Google Sheet resource links.
 * Zero embeddings, zero vector storage, zero memory bloat.
 */
export async function getSheetAiContextBlock(params: {
  className?: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  role?: 'student' | 'teacher';
  explicitLinks?: Array<{ title?: string; type?: string; url?: string }>;
}): Promise<{ contextBlock: string; sources: SheetAiSource[] }> {
  const state = await getSheetCmsState();
  const clsFilter = (params.className || '').trim();
  const subjFilter = (params.subject || '').trim();
  const chFilter = (params.chapter || '').trim();
  const topicFilter = (params.topic || '').trim();

  const seenUrls = new Set<string>();
  const matched: SheetAiSource[] = [];

  const pushSource = (src: SheetAiSource) => {
    const key = (src.url || `${src.className}|${src.subject}|${src.chapter}|${src.title}`).toLowerCase();
    if (seenUrls.has(key)) return;
    seenUrls.add(key);
    matched.push(src);
  };

  // Include explicit links chosen in the UI (e.g. Question Generator / AI Content Engine)
  if (Array.isArray(params.explicitLinks)) {
    for (const item of params.explicitLinks.slice(0, 12)) {
      const safeUrl = sanitizeSafeUrl(item?.url || '');
      const title = String(item?.title || '').trim();
      if (!safeUrl && !title) continue;
      pushSource({
        id: `ext-${matched.length + 1}`,
        title: title || safeUrl,
        type: normalizeResourceType(String(item?.type || 'Notes')),
        url: safeUrl,
        className: clsFilter,
        subject: subjFilter,
        chapter: chFilter,
      });
    }
  }

  // Pull matching indexed Google Sheet rows (prioritizing AI_Context = Yes)
  let pool = state.resources;
  if (params.role === 'student') {
    pool = pool.filter((r) => r.role === 'Student' || r.role === 'Both');
  } else if (params.role === 'teacher') {
    pool = pool.filter((r) => r.role === 'Teacher' || r.role === 'Both');
  }

  const chapterMatches = pool.filter((r) => {
    if (clsFilter && !looseMatch(r.className, clsFilter)) return false;
    if (subjFilter && !looseMatch(r.subject, subjFilter)) return false;
    if (chFilter && !looseMatch(r.chapter, chFilter) && !looseMatch(r.title, chFilter)) return false;
    if (!chFilter && topicFilter && !looseMatch(r.chapter, topicFilter) && !looseMatch(r.title, topicFilter)) {
      return false;
    }
    return true;
  });

  const preferred = chapterMatches.filter((r) => r.aiContext);
  const chosen = (preferred.length > 0 ? preferred : chapterMatches).slice(0, 12);

  for (const r of chosen) {
    pushSource({
      id: r.id,
      title: r.title,
      type: r.type,
      url: r.url,
      className: r.className,
      subject: r.subject,
      chapter: r.chapter,
    });
  }

  if (matched.length === 0) {
    return { contextBlock: '', sources: [] };
  }

  const lines = matched.map(
    (s, idx) =>
      `${idx + 1}. [${s.type}] ${s.title}${s.chapter ? ` (Chapter: ${s.chapter})` : ''}${
        s.url ? ` — Source URL: ${s.url}` : ''
      }`
  );

  const contextBlock = [
    'GOOGLE SHEET CMS SOURCE CONTEXT (align strictly with these chapter curriculum references):',
    ...lines,
  ].join('\n');

  return { contextBlock, sources: matched };
}

export function registerGoogleSheetCmsRoutes(app: Express): void {
  app.get('/api/cms/status', async (_req: Request, res: Response) => {
    const state = await getSheetCmsState();
    const { resources: _omit, ...meta } = state;
    res.json({ ok: true, ...meta });
  });

  app.get('/api/cms/hierarchy', async (req: Request, res: Response) => {
    const roleRaw = String(req.query.role || 'both').toLowerCase();
    const roleFilter: 'student' | 'teacher' | 'both' =
      roleRaw === 'student' || roleRaw === 'teacher' ? roleRaw : 'both';
    const state = await getSheetCmsState();
    const { resources: _omit, ...meta } = state;
    const hierarchy = buildSheetHierarchy(state.resources, roleFilter);
    res.json({ ok: true, meta, classes: hierarchy });
  });

  app.get('/api/cms/resources', async (req: Request, res: Response) => {
    const roleRaw = String(req.query.role || 'both').toLowerCase();
    const classFilter = String(req.query.class || '').trim();
    const subjectFilter = String(req.query.subject || '').trim();
    const chapterFilter = String(req.query.chapter || '').trim();
    const typeFilter = String(req.query.type || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const aiOnly = String(req.query.aiOnly || '').toLowerCase() === 'true';

    const state = await getSheetCmsState();
    let list = state.resources;

    if (roleRaw === 'student') {
      list = list.filter((r) => r.role === 'Student' || r.role === 'Both');
    } else if (roleRaw === 'teacher') {
      list = list.filter((r) => r.role === 'Teacher' || r.role === 'Both');
    }
    if (classFilter && classFilter.toLowerCase() !== 'all') {
      const targetClass = normalizeClassName(classFilter).toLowerCase();
      list = list.filter((r) => normalizeClassName(r.className).toLowerCase() === targetClass);
    }
    if (subjectFilter && subjectFilter.toLowerCase() !== 'all') {
      const targetSubj = normalizeSubjectName(subjectFilter);
      list = list.filter(
        (r) =>
          looseMatch(normalizeSubjectName(r.subject), targetSubj) ||
          looseMatch(r.subject, subjectFilter)
      );
    }
    if (chapterFilter && chapterFilter.toLowerCase() !== 'all') {
      list = list.filter((r) => looseMatch(r.chapter, chapterFilter));
    }
    if (typeFilter && typeFilter !== 'all') {
      list = list.filter((r) => r.type.toLowerCase() === typeFilter);
    }
    if (aiOnly) {
      list = list.filter((r) => r.aiContext);
    }
    if (search) {
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(search) ||
          r.chapter.toLowerCase().includes(search) ||
          r.subject.toLowerCase().includes(search) ||
          r.className.toLowerCase().includes(search)
      );
    }

    const { resources: _omit, ...meta } = state;
    const roleFilter: 'student' | 'teacher' | 'both' =
      roleRaw === 'student' || roleRaw === 'teacher' ? roleRaw : 'both';
    res.json({
      ok: true,
      meta,
      resources: list,
      classes: buildSheetHierarchy(
        state.resources,
        roleFilter
      ),
    });
  });

  app.post('/api/cms/sync', requireRole(['teacher', 'admin', 'developer']), async (req: Request, res: Response) => {
    try {
      const sheetUrl = typeof req.body?.sheetUrl === 'string' ? req.body.sheetUrl : undefined;
      const next = await syncGoogleSheetCms(sheetUrl);
      const { resources, ...meta } = next;
      res.json({
        ok: true,
        ...meta,
        classes: buildSheetHierarchy(resources),
        sample: resources.slice(0, 25),
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to sync Google Sheet.',
      });
    }
  });

  app.delete('/api/cms/config', requireRole(['teacher', 'admin', 'developer']), async (_req: Request, res: Response) => {
    const empty = await clearGoogleSheetCms();
    const { resources: _omit, ...meta } = empty;
    res.json({ ok: true, ...meta, classes: [] });
  });
}
