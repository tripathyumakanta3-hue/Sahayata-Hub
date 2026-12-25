import type { Express } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  generateContentWithFallback,
  Type,
  stripDataUrlPrefix,
  parseJsonSafe,
  formatGeminiError,
} from './gemini.ts';

export type ImportedDayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface ImportedBellEventDraft {
  type: 'prayer' | 'period' | 'break';
  label: string;
  startTime: string;
  endTime: string;
}

export interface ImportedSlotDraft {
  day: ImportedDayId;
  periodNumber: number;
  className: string;
  subject: string;
  teacherName: string;
  isCollectiveActivity?: boolean;
}

export interface ImportedTimetableDraft {
  schoolName: string;
  days: ImportedDayId[];
  classes: string[];
  teachers: Array<{
    name: string;
    subject: string;
    designation?: string;
  }>;
  classTeachers?: Record<string, string>;
  weekdayEvents: ImportedBellEventDraft[];
  saturdayEvents?: ImportedBellEventDraft[];
  entries: ImportedSlotDraft[];
  notes?: string;
}

const VALID_DAYS: ImportedDayId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MAX_URL_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_UPLOAD_BASE64_LEN = 14 * 1024 * 1024; // ~10 MB binary
const MAX_TEXT_CHARS = 120_000;
const ALLOWED_BINARY_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);
const TIMETABLE_GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const ipType = net.isIP(ip);
  if (ipType === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (ipType === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // Link-local
    }
    const mappedV4 = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedV4) {
      return isPrivateOrReservedIpv4(mappedV4[1]);
    }
    return false;
  }
  return true;
}

/**
 * Converts common Google Sheets share links into their direct public CSV export URL
 * so teachers can paste a regular Google Sheet link directly.
 */
function normalizeExternalTimetableUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Please enter a valid timetable link.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format. Please include https:// at the beginning of your link.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// timetable links are supported.');
  }

  // Auto-convert Google Sheets links like /spreadsheets/d/<id>/edit#gid=123 into CSV export URLs
  if (parsed.hostname === 'docs.google.com') {
    const sheetMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (sheetMatch && !parsed.pathname.includes('/export') && !parsed.pathname.includes('/pub')) {
      const sheetId = sheetMatch[1];
      const gidFromQuery = parsed.searchParams.get('gid');
      const gidFromHash = parsed.hash.match(/gid=(\d+)/)?.[1];
      const gid = gidFromQuery || gidFromHash || '0';
      const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
      exportUrl.searchParams.set('format', 'csv');
      exportUrl.searchParams.set('gid', gid);
      return exportUrl;
    }
  }

  return parsed;
}

async function assertSafePublicUrl(url: URL): Promise<void> {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Only http:// and https:// links are allowed.');
  }
  if (url.username || url.password) {
    throw new Error('Links containing embedded credentials are not supported.');
  }

  const host = url.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Local or private network links cannot be accessed.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses are not permitted.');
    }
    return;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('Could not resolve that website address. Please verify the link.');
  }

  if (!addresses || addresses.length === 0) {
    throw new Error('Could not resolve that website address.');
  }

  for (const record of addresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Links pointing to private or internal addresses are blocked.');
    }
  }
}

async function fetchPublicTimetableUrl(rawUrl: string): Promise<{
  finalUrl: string;
  contentType: string;
  buffer: Buffer;
}> {
  let currentUrl = normalizeExternalTimetableUrl(rawUrl);

  for (let hop = 0; hop <= 3; hop++) {
    await assertSafePublicUrl(currentUrl);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let resp: Response;
    try {
      resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SchoolSahayak-TimetableSync/1.0',
          Accept: 'text/csv, application/json, text/plain, text/html, application/pdf, image/*;q=0.8',
        },
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Timed out while fetching the linked timetable. Please try again.');
      }
      throw new Error('Could not reach the linked timetable URL. Please check sharing permissions.');
    } finally {
      clearTimeout(timeout);
    }

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) {
        throw new Error('The timetable link returned an invalid redirect.');
      }
      currentUrl = new URL(loc, currentUrl);
      continue;
    }

    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        throw new Error(
          'Access denied to the timetable link. If using Google Sheets, set sharing to "Anyone with the link can view" or use Publish to Web (CSV).'
        );
      }
      throw new Error(`Could not download timetable from link (HTTP ${resp.status}).`);
    }

    const declaredLen = Number(resp.headers.get('content-length') || '0');
    if (declaredLen > MAX_URL_BYTES) {
      throw new Error('The linked timetable file is too large (max 3 MB).');
    }

    const reader = resp.body?.getReader();
    if (!reader) {
      const ab = await resp.arrayBuffer();
      if (ab.byteLength > MAX_URL_BYTES) {
        throw new Error('The linked timetable file is too large (max 3 MB).');
      }
      return {
        finalUrl: currentUrl.toString(),
        contentType: (resp.headers.get('content-type') || 'text/plain').split(';')[0].trim().toLowerCase(),
        buffer: Buffer.from(ab),
      };
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_URL_BYTES) {
          reader.cancel().catch(() => {});
          throw new Error('The linked timetable file exceeds the 3 MB limit.');
        }
        chunks.push(value);
      }
    }

    return {
      finalUrl: currentUrl.toString(),
      contentType: (resp.headers.get('content-type') || 'text/plain').split(';')[0].trim().toLowerCase(),
      buffer: Buffer.concat(chunks),
    };
  }

  throw new Error('Too many redirects while loading the timetable link.');
}

function stripHtmlToReadableText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(tr|p|div|li|h[1-6]|br)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeHHMM(raw: string | undefined, fallback: string): string {
  const s = (raw ?? '').trim();
  if (!s) return fallback;

  // Match 12h or 24h formats like "9:30 AM", "01:20 PM", "13:20", "9.45"
  const m = s.match(/^(\d{1,2})[:.](\d{2})(?:\s*(am|pm))?$/i);
  if (!m) return fallback;

  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3]?.toLowerCase();

  if (Number.isNaN(h) || Number.isNaN(min) || min < 0 || min > 59) return fallback;

  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;

  if (h < 0 || h > 23) return fallback;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function normalizeDayId(raw: string | undefined): ImportedDayId | null {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('mon') || s.includes('ସୋମ')) return 'mon';
  if (s.startsWith('tue') || s.includes('ମଙ୍ଗଳ')) return 'tue';
  if (s.startsWith('wed') || s.includes('ବୁଧ')) return 'wed';
  if (s.startsWith('thu') || s.includes('ଗୁରୁ')) return 'thu';
  if (s.startsWith('fri') || s.includes('ଶୁକ୍ର')) return 'fri';
  if (s.startsWith('sat') || s.includes('ଶନି')) return 'sat';
  return null;
}

function sanitizeImportedDraft(raw: Partial<ImportedTimetableDraft>): ImportedTimetableDraft {
  const schoolName =
    typeof raw.schoolName === 'string' && raw.schoolName.trim()
      ? raw.schoolName.trim().slice(0, 120)
      : 'Imported School Timetable';

  const rawEntries = Array.isArray(raw.entries) ? raw.entries : [];
  const entries: ImportedSlotDraft[] = [];

  for (const item of rawEntries) {
    if (!item || typeof item !== 'object') continue;
    const day = normalizeDayId(String(item.day ?? ''));
    const periodNumber = Math.round(Number(item.periodNumber));
    const className = typeof item.className === 'string' ? item.className.trim().slice(0, 40) : '';
    const subject = typeof item.subject === 'string' ? item.subject.trim().slice(0, 60) : '';
    const teacherName =
      typeof item.teacherName === 'string' ? item.teacherName.trim().slice(0, 60) : '';

    if (!day || !Number.isFinite(periodNumber) || periodNumber < 1 || periodNumber > 9) continue;
    if (!className || (!subject && !teacherName)) continue;

    entries.push({
      day,
      periodNumber,
      className,
      subject: subject || 'General',
      teacherName: teacherName || 'Assigned Teacher',
      isCollectiveActivity: Boolean(item.isCollectiveActivity),
    });
  }

  const classSet = new Set<string>();
  if (Array.isArray(raw.classes)) {
    for (const c of raw.classes) {
      if (typeof c === 'string' && c.trim()) classSet.add(c.trim().slice(0, 40));
    }
  }
  for (const e of entries) classSet.add(e.className);
  const classes = Array.from(classSet);

  const daySet = new Set<ImportedDayId>();
  if (Array.isArray(raw.days)) {
    for (const d of raw.days) {
      const nd = normalizeDayId(String(d ?? ''));
      if (nd) daySet.add(nd);
    }
  }
  for (const e of entries) daySet.add(e.day);
  const days = VALID_DAYS.filter((d) => daySet.has(d));

  const teacherMap = new Map<string, { name: string; subject: string; designation?: string }>();
  if (Array.isArray(raw.teachers)) {
    for (const t of raw.teachers) {
      if (!t || typeof t.name !== 'string' || !t.name.trim()) continue;
      const name = t.name.trim().slice(0, 60);
      const key = name.toLowerCase();
      if (!teacherMap.has(key)) {
        teacherMap.set(key, {
          name,
          subject:
            typeof t.subject === 'string' && t.subject.trim()
              ? t.subject.trim().slice(0, 60)
              : 'General',
          designation:
            typeof t.designation === 'string' && t.designation.trim()
              ? t.designation.trim().slice(0, 80)
              : undefined,
        });
      }
    }
  }
  for (const e of entries) {
    if (e.isCollectiveActivity) continue;
    const key = e.teacherName.toLowerCase();
    if (!teacherMap.has(key)) {
      teacherMap.set(key, {
        name: e.teacherName,
        subject: e.subject,
      });
    }
  }

  const normalizeEvents = (arr: unknown): ImportedBellEventDraft[] => {
    if (!Array.isArray(arr)) return [];
    const out: ImportedBellEventDraft[] = [];
    for (const ev of arr) {
      if (!ev || typeof ev !== 'object') continue;
      const rec = ev as Partial<ImportedBellEventDraft>;
      const type =
        rec.type === 'prayer' || rec.type === 'break' || rec.type === 'period'
          ? rec.type
          : 'period';
      const label =
        typeof rec.label === 'string' && rec.label.trim()
          ? rec.label.trim().slice(0, 60)
          : type === 'prayer'
          ? 'Morning Prayer / Assembly'
          : type === 'break'
          ? 'Recess / Break'
          : `Period ${out.filter((x) => x.type === 'period').length + 1}`;
      const startTime = normalizeHHMM(rec.startTime, '');
      const endTime = normalizeHHMM(rec.endTime, '');
      if (!startTime || !endTime) continue;
      out.push({ type, label, startTime, endTime });
    }
    return out;
  };

  const weekdayEvents = normalizeEvents(raw.weekdayEvents);
  const saturdayEvents = normalizeEvents(raw.saturdayEvents);

  const classTeachers: Record<string, string> = {};
  if (raw.classTeachers && typeof raw.classTeachers === 'object') {
    for (const [cls, tName] of Object.entries(raw.classTeachers)) {
      if (typeof cls === 'string' && typeof tName === 'string' && cls.trim() && tName.trim()) {
        classTeachers[cls.trim().slice(0, 40)] = tName.trim().slice(0, 60);
      }
    }
  }

  return {
    schoolName,
    days: days.length > 0 ? days : [...VALID_DAYS],
    classes,
    teachers: Array.from(teacherMap.values()),
    classTeachers: Object.keys(classTeachers).length > 0 ? classTeachers : undefined,
    weekdayEvents,
    saturdayEvents: saturdayEvents.length > 0 ? saturdayEvents : undefined,
    entries,
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 240) : undefined,
  };
}

const EXTRACTION_SYSTEM_PROMPT = `You are a precision Indian school timetable and bell schedule parser.
Extract the school's real timetable structure into strict JSON so it can synchronize BOTH:
1. The school's Automatic Smart Bell Timer (prayer, period start/end times, short recess, lunch/MDM break, dismissal, and optional half-day Saturday timings).
2. The Daily Adjustment / Substitution Class Manager (exact day, period number, class, subject, and assigned teacher).

Rules:
- Use 24-hour HH:MM format for ALL startTime and endTime values (e.g., "09:30", "13:20", "15:50"). Convert Indian school afternoon times like "1:20" or "2:00" accurately to 24-hour ("13:20", "14:00") based on sequence!
- Use lowercase 3-letter day IDs strictly from: "mon", "tue", "wed", "thu", "fri", "sat".
- Period numbers must be 1-based integers (1..9).
- Preserve real teacher names, class names (e.g., "Class VI", "Class X", "8A"), and subject names as shown in the source.
- If a teacher's name is only listed on one grid or as initials/codes, keep consistent names across entries and teachers[].
- If the source is a Class-Wise timetable without teacher names, infer teacher names like "Maths Teacher" / "Science Teacher" only if absent, otherwise use the real teacher names.
- If the source only provides bell timings (no class/teacher grid), return weekdayEvents (and saturdayEvents if present) with an empty entries array.
- If the source only provides class/teacher timetable without explicit clock timings, leave weekdayEvents empty so the app preserves or applies default bell timings.`;

const EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    schoolName: { type: Type.STRING },
    days: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    classes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    teachers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          subject: { type: Type.STRING },
          designation: { type: Type.STRING },
        },
        required: ['name', 'subject'],
      },
    },
    weekdayEvents: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, description: 'prayer | period | break' },
          label: { type: Type.STRING },
          startTime: { type: Type.STRING, description: '24h HH:MM' },
          endTime: { type: Type.STRING, description: '24h HH:MM' },
        },
        required: ['type', 'label', 'startTime', 'endTime'],
      },
    },
    saturdayEvents: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, description: 'prayer | period | break' },
          label: { type: Type.STRING },
          startTime: { type: Type.STRING, description: '24h HH:MM' },
          endTime: { type: Type.STRING, description: '24h HH:MM' },
        },
        required: ['type', 'label', 'startTime', 'endTime'],
      },
    },
    entries: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          day: { type: Type.STRING, description: 'mon|tue|wed|thu|fri|sat' },
          periodNumber: { type: Type.INTEGER },
          className: { type: Type.STRING },
          subject: { type: Type.STRING },
          teacherName: { type: Type.STRING },
          isCollectiveActivity: { type: Type.BOOLEAN },
        },
        required: ['day', 'periodNumber', 'className', 'subject', 'teacherName'],
      },
    },
    notes: { type: Type.STRING },
  },
  required: ['schoolName', 'days', 'classes', 'teachers', 'weekdayEvents', 'entries'],
};

async function extractTimetableWithGemini(input: {
  textContent?: string;
  binaryDataUrl?: string;
  fileName?: string;
}): Promise<ImportedTimetableDraft> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (input.binaryDataUrl) {
    const { mimeType, data } = stripDataUrlPrefix(input.binaryDataUrl);
    if (!ALLOWED_BINARY_MIMES.has(mimeType)) {
      throw new Error(
        `Unsupported file format (${mimeType}). Please upload a JPG, PNG, WebP, PDF, Excel (.xlsx), CSV, or JSON timetable.`
      );
    }
    parts.push({
      inlineData: { mimeType, data },
    });
  }

  const hint = input.fileName ? `Source file/title: ${input.fileName}\n` : '';
  if (input.textContent) {
    parts.push({
      text: `${hint}Extract the complete school timetable, bell timings, classes, teachers, and period assignments from the following school schedule data:\n\n${input.textContent.slice(0, MAX_TEXT_CHARS)}`,
    });
  } else {
    parts.push({
      text: `${hint}Read this school timetable document/image carefully and extract the school name, bell timings (prayer, periods, recess/lunch breaks, weekday vs Saturday if shown), classes, teachers, and every day/period assignment.`,
    });
  }

  const response = await generateContentWithFallback(
    {
      contents: { parts },
      config: {
        systemInstruction: EXTRACTION_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_SCHEMA,
      },
    },
    TIMETABLE_GEMINI_MODELS
  );

  const parsed = parseJsonSafe<Partial<ImportedTimetableDraft>>(
    response.text,
    'Could not read timetable structure from this file. Please try a clearer image, PDF, or use our Excel/CSV template.'
  );
  return sanitizeImportedDraft(parsed);
}

export function registerTimetableImportRoutes(app: Express): void {
  app.post('/api/teacher/timetable/import', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        mode?: 'file' | 'url' | 'text';
        fileName?: string;
        dataUrl?: string;
        textContent?: string;
        url?: string;
      };

      const mode = body.mode;
      if (mode !== 'file' && mode !== 'url' && mode !== 'text') {
        res.status(400).json({ error: 'Invalid import mode. Expected "file", "text", or "url".' });
        return;
      }

      if (mode === 'url') {
        if (typeof body.url !== 'string' || !body.url.trim()) {
          res.status(400).json({ error: 'Please paste a valid timetable URL or Google Sheet link.' });
          return;
        }

        const fetched = await fetchPublicTimetableUrl(body.url);
        const ct = fetched.contentType;

        if (ct === 'application/json') {
          const text = fetched.buffer.toString('utf8').slice(0, MAX_TEXT_CHARS);
          try {
            const directJson = JSON.parse(text) as Partial<ImportedTimetableDraft>;
            if (
              directJson &&
              (Array.isArray(directJson.entries) || Array.isArray(directJson.weekdayEvents))
            ) {
              const draft = sanitizeImportedDraft(directJson);
              res.json({
                draft,
                resolvedUrl: fetched.finalUrl,
                sourceType: 'json',
              });
              return;
            }
          } catch {
            // Fall through to Gemini parser if JSON uses a custom schema
          }
          const draft = await extractTimetableWithGemini({
            textContent: text,
            fileName: fetched.finalUrl,
          });
          res.json({ draft, resolvedUrl: fetched.finalUrl, sourceType: 'url_ai' });
          return;
        }

        if (ALLOWED_BINARY_MIMES.has(ct)) {
          const dataUrl = `data:${ct};base64,${fetched.buffer.toString('base64')}`;
          const draft = await extractTimetableWithGemini({
            binaryDataUrl: dataUrl,
            fileName: fetched.finalUrl,
          });
          res.json({ draft, resolvedUrl: fetched.finalUrl, sourceType: 'url_document' });
          return;
        }

        const rawText = fetched.buffer.toString('utf8');
        const cleanedText = ct.includes('html') ? stripHtmlToReadableText(rawText) : rawText;

        if (
          cleanedText.toLowerCase().includes('accounts.google.com') &&
          cleanedText.toLowerCase().includes('sign in')
        ) {
          res.status(400).json({
            error:
              'This Google Sheet is private. Please set sharing to "Anyone with the link can view" (or File → Share → Publish to web as CSV) and try again.',
          });
          return;
        }

        const draft = await extractTimetableWithGemini({
          textContent: cleanedText,
          fileName: fetched.finalUrl,
        });
        res.json({
          draft,
          rawText: ct.includes('csv') || ct.includes('plain') ? cleanedText.slice(0, MAX_TEXT_CHARS) : undefined,
          resolvedUrl: fetched.finalUrl,
          sourceType: 'url_ai',
        });
        return;
      }

      if (mode === 'text') {
        if (typeof body.textContent !== 'string' || !body.textContent.trim()) {
          res.status(400).json({ error: 'Uploaded spreadsheet or text file appears to be empty.' });
          return;
        }
        const draft = await extractTimetableWithGemini({
          textContent: body.textContent.slice(0, MAX_TEXT_CHARS),
          fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 120) : undefined,
        });
        res.json({ draft, sourceType: 'spreadsheet_ai' });
        return;
      }

      // mode === 'file' (image or PDF)
      if (typeof body.dataUrl !== 'string' || !body.dataUrl.trim()) {
        res.status(400).json({ error: 'Please select a timetable image or PDF file to upload.' });
        return;
      }
      if (body.dataUrl.length > MAX_UPLOAD_BASE64_LEN) {
        res.status(413).json({ error: 'Uploaded file is too large. Please keep files under 10 MB.' });
        return;
      }

      const draft = await extractTimetableWithGemini({
        binaryDataUrl: body.dataUrl,
        fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 120) : undefined,
      });
      res.json({ draft, sourceType: 'document_ai' });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      const isClientError =
        err instanceof Error &&
        /invalid|valid|private|denied|large|empty|unsupported|google sheet|redirect|resolve|timed out|only http/i.test(
          err.message
        );
      res.status(isClientError ? 400 : status).json({ error: message });
    }
  });
}
