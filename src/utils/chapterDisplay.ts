/**
 * Universal Chapter & Topic Display Helpers
 *
 * Ensures every dropdown and topic card across Teachers Hub, TLM,
 * Question Generator, Resource Library, and Student Practice renders:
 *   1. Exact clean numbered titles: "1. Chapter Name", "2. Chapter Name"
 *   2. Never book names, filenames, subject names, "Ch 1:", or "All Chapters"
 *   3. Properly normalized Unicode (NFC) for crisp Odia & English rendering
 */

const GENERIC_PLACEHOLDER_PATTERNS = [
  /^all\s*chapters?$/i,
  /^full\s*(book|textbook|syllabus|pdf|content)$/i,
  /^entire\s*(book|textbook|syllabus)$/i,
  /^complete\s*(book|textbook|syllabus)$/i,
  /^table\s*of\s*contents?$/i,
  /^contents?$/i,
  /^toc$/i,
  /^index$/i,
  /^preface$/i,
  /^foreword$/i,
  /^acknowledgements?$/i,
  /^cover(\s*page)?$/i,
  /^unknown(\s*chapter)?$/i,
  /^untitled(\s*chapter)?$/i,
  /^general(\s*content)?$/i,
  /^none$/i,
  /^n\/?a$/i,
  /^ସମସ୍ତ\s*ଅଧ୍ୟାୟ$/,
  /^ସୂଚୀପତ୍ର$/,
  /^ବିଷୟସୂଚୀ$/,
  /^ପ୍ରସ୍ତାବନା$/,
  /^ମୁଖବନ୍ଧ$/,
];

const ODIA_TO_ASCII_DIGITS: Record<string, string> = {
  '୦': '0',
  '୧': '1',
  '୨': '2',
  '୩': '3',
  '୪': '4',
  '୫': '5',
  '୬': '6',
  '୭': '7',
  '୮': '8',
  '୯': '9',
};

function normalizeDigits(str: string): string {
  return str.replace(/[୦-୯]/g, (d) => ODIA_TO_ASCII_DIGITS[d] || d);
}

/**
 * Normalizes Unicode to NFC, strips replacement characters and stray control chars,
 * and collapses excessive whitespace while preserving valid Odia conjuncts/matras.
 */
export function normalizeReadableUnicode(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .normalize('NFC')
    .replace(/\uFFFD/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cleans a raw chapter title by removing leading numbering prefixes ("Chapter 1:", "Ch 1 -",
 * "1.", "ଅଧ୍ୟାୟ-୧:") and trailing TOC dot leaders / page numbers ("...... 14").
 */
export function cleanDisplayChapterTitle(raw?: string | null): string {
  let text = normalizeReadableUnicode(raw);
  if (!text) return '';

  // Remove trailing TOC dot leaders & page numbers: "..... 12" or "— p. 12"
  text = text
    .replace(/[.\u2026·•]{2,}\s*[\d୦-୯ivxlcdm]+\s*$/i, '')
    .replace(/\s*[-–—|]\s*(?:p(?:age|\.)?|ପୃଷ୍ଠା)\s*[\d୦-୯]+\s*$/i, '')
    .trim();

  // Repeatedly strip redundant leading labels/numbers
  for (let i = 0; i < 2; i++) {
    text = text
      .replace(/^(?:chapter|ch\.?|unit|lesson|module|ଅଧ୍ୟାୟ|ପାଠ|ଏକକ|ବିଷୟ)\s*[-–—.:#]?\s*[\d୦-୯]+\s*[-–—.:)]*\s*/i, '')
      .replace(/^[\d୦-୯]+\s*[.)\-–—:]+\s*/, '')
      .trim();
  }

  // Strip surrounding quotes or trailing punctuation artifacts
  text = text
    .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '')
    .replace(/\s*[-–—.:;,]+\s*$/, '')
    .trim();

  return text;
}

/**
 * Cleans a topic / sub-topic string for readable display with proper line breaks.
 */
export function cleanDisplayTopicText(raw?: string | null): string {
  let text = normalizeReadableUnicode(raw);
  if (!text) return '';
  text = text
    .replace(/^[\u2022•▪▸►◦‣\-–—*]+\s*/, '')
    .replace(/^[(\[]?[\d୦-୯]+[.)\]]\s+/, '')
    .replace(/[.\u2026·•]{2,}\s*[\d୦-୯]+\s*$/i, '')
    .trim();
  return text;
}

/**
 * Returns true if the string is a generic placeholder, TOC header, bare filename,
 * or exact match for the subject name rather than a genuine chapter title.
 */
export function isGenericChapterPlaceholder(
  rawTitle?: string | null,
  subject?: string | null,
  bookOrFileName?: string | null
): boolean {
  const cleaned = cleanDisplayChapterTitle(rawTitle);
  if (!cleaned || cleaned.length < 2) return true;

  for (const re of GENERIC_PLACEHOLDER_PATTERNS) {
    if (re.test(cleaned)) return true;
  }

  if (/\.(pdf|docx?|pptx?|xlsx?)$/i.test(cleaned)) return true;

  const norm = cleaned.toLowerCase();
  if (subject) {
    const subjNorm = normalizeReadableUnicode(subject).toLowerCase();
    if (subjNorm && (norm === subjNorm || norm === `${subjNorm} textbook` || norm === `${subjNorm} book`)) {
      return true;
    }
  }

  if (bookOrFileName) {
    const base = normalizeReadableUnicode(bookOrFileName)
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .toLowerCase();
    if (base && norm === base) return true;
  }

  return false;
}

/**
 * Parses a positive integer chapter number if present, otherwise returns the fallback.
 */
export function resolveChapterNumber(
  chapterNumber?: number | string | null,
  fallbackIndex?: number
): number {
  if (typeof chapterNumber === 'number' && Number.isFinite(chapterNumber) && chapterNumber > 0) {
    return Math.floor(chapterNumber);
  }
  if (typeof chapterNumber === 'string') {
    const parsed = parseInt(normalizeDigits(chapterNumber).replace(/[^\d]/g, ''), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (typeof fallbackIndex === 'number' && fallbackIndex >= 0) {
    return fallbackIndex + 1;
  }
  return 1;
}

/**
 * Formats a chapter option label strictly as: "1. Chapter Name"
 */
export function formatNumberedChapterOption(
  chapterNumber?: number | string | null,
  rawTitle?: string | null,
  fallbackIndex?: number,
  odiaTitle?: string | null
): string {
  const num = resolveChapterNumber(chapterNumber, fallbackIndex);
  const title = cleanDisplayChapterTitle(rawTitle) || cleanDisplayChapterTitle(odiaTitle);
  const fallback = title || normalizeReadableUnicode(rawTitle) || normalizeReadableUnicode(odiaTitle) || `Chapter ${num}`;
  return `${num}. ${fallback}`;
}

/**
 * Filters out generic placeholder entries whenever at least one genuine numbered chapter exists.
 */
export function filterRealChapters<
  T extends { chapter_title?: string; chapterName?: string; chapterNameOr?: string; chapter_number?: number; chapterNumber?: number }
>(chapters: T[], subject?: string | null): T[] {
  if (!Array.isArray(chapters) || chapters.length === 0) return [];
  const genuine = chapters.filter((ch) => {
    const title = ch.chapter_title || ch.chapterName || ch.chapterNameOr || '';
    return !isGenericChapterPlaceholder(title, subject);
  });
  const list = genuine.length > 0 ? genuine : chapters;
  return [...list].sort((a, b) => {
    const an = resolveChapterNumber(a.chapter_number ?? a.chapterNumber, 9999);
    const bn = resolveChapterNumber(b.chapter_number ?? b.chapterNumber, 9999);
    return an - bn;
  });
}

/**
 * Deduplicates and cleans a list of topics for readable rendering.
 */
export function cleanTopicList(topics?: string[] | null): string[] {
  if (!Array.isArray(topics)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of topics) {
    const cleaned = cleanDisplayTopicText(raw);
    if (!cleaned || cleaned.length < 2) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}
