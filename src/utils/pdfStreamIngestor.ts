import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  analyzeTextEncodingQuality,
  convertLegacyOdiaRunToUnicode,
  detectLegacyOdiaFont,
  normalizeIndicUnicode,
} from './odiaPdfEncoding';

const LOCAL_PUBLIC_WORKER_URL = '/pdf.worker.min.mjs';
const CDN_WORKER_URL = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
const CDN_CMAP_URL = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/cmaps/`;
const CDN_STANDARD_FONT_URL = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/standard_fonts/`;

function isSafeWorkerUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    url.length > 0 &&
    !url.includes('/node_modules/') &&
    !url.includes('?import')
  );
}

function getInitialWorkerSrc(): string {
  // In Vite production builds, `pdfWorker` resolves to a clean bundled asset URL (e.g. /assets/...mjs).
  // In Vite dev mode, `?url` resolves to `/node_modules/...mjs`, which Vite transforms by injecting
  // `/@vite/client` (crashing Web Workers and failing fake-worker `?import` fetches).
  // Use the verbatim static copy at `/pdf.worker.min.mjs` served from `public/` instead.
  return isSafeWorkerUrl(pdfWorker) ? pdfWorker : LOCAL_PUBLIC_WORKER_URL;
}

function isWorkerLoadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('fake worker') ||
    msg.includes('dynamically imported module') ||
    msg.includes('setting up fake worker') ||
    msg.includes('worker') ||
    msg.includes('failed to fetch')
  );
}

let activeWorkerSrc: string = getInitialWorkerSrc();

function applyWorkerSrc(src: string): void {
  activeWorkerSrc = src;
  if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions.workerSrc !== src) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = src;
  }
}

if (typeof window !== 'undefined') {
  applyWorkerSrc(activeWorkerSrc);
}

// ============================================================================
// CONSTANTS & TYPES
// ============================================================================

export const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB
export const PDF_RANGE_CHUNK_BYTES = 256 * 1024; // 256 KB lazy byte-range slice
export const CHUNK_MIN_CHARS = 1500;
export const CHUNK_TARGET_CHARS = 1800; // ~400–500 tokens (kept >=1,500 to minimize embedding calls)
export const CHUNK_MAX_CHARS = 2000;
export const CHUNK_OVERLAP_CHARS = 150;
export const YIELD_EVERY_PAGES = 2; // yield every 2–3 pages for React repaint
export const FLUSH_BATCH_SIZE = 6; // flush chunks immediately in small batches

export interface StreamedPdfChunk {
  sequenceIndex: number;
  topic: string;
  content: string;
  summary: string;
  keywords: string[];
  keyTerms: string[];
  pageHint: string;
}

export interface PdfStreamProgress {
  processedPages: number;
  totalPages: number;
  chunksEmitted: number;
  percent: number;
  stage: 'validating' | 'loading' | 'extracting' | 'flushing' | 'complete';
}

export interface PdfValidationResult {
  ok: boolean;
  errorEn?: string;
  errorOr?: string;
}

export interface IngestMetadataRecord {
  jobKey: string;
  className: string;
  subject: string;
  chapterName: string;
  chapterNumber?: number;
  originalFileName: string;
  originalFileSizeBytes: number;
  sha256Prefix: string;
  totalPages: number;
  chunksIndexed: number;
  ingestedAt: string;
}

// ============================================================================
// VALIDATION (RUNS BEFORE arrayBuffer() IS EVER CALLED)
// ============================================================================

export function formatPdfBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Validates file MIME type (`application/pdf`) and size (<= 50 MB)
 * strictly before calling `file.arrayBuffer()`.
 */
export function validatePdfFile(file: File | null | undefined): PdfValidationResult {
  if (!file) {
    return {
      ok: false,
      errorEn: 'Please select a PDF textbook file.',
      errorOr: 'ଦୟାକରି ଏକ PDF ପାଠ୍ୟପୁସ୍ତକ ଫାଇଲ୍ ବାଛନ୍ତୁ।',
    };
  }

  if (file.type !== 'application/pdf') {
    return {
      ok: false,
      errorEn: `Invalid file type (${file.type || 'unknown'}). Only application/pdf files are accepted.`,
      errorOr: 'ଅମାନ୍ୟ ଫାଇଲ୍ ପ୍ରକାର। କେବଳ application/pdf ଫାଇଲ୍ ଅନୁମୋଦିତ।',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      errorEn: 'The selected PDF file is empty.',
      errorOr: 'ବାଛିଥିବା PDF ଫାଇଲ୍ ଖାଲି ଅଛି।',
    };
  }

  if (file.size > MAX_PDF_BYTES) {
    return {
      ok: false,
      errorEn: `PDF size (${formatPdfBytes(file.size)}) exceeds the 50 MB limit. Please split the textbook into smaller chapter PDFs.`,
      errorOr: `PDF ଆକାର (${formatPdfBytes(file.size)}) 50 MB ସୀମାଠାରୁ ବଡ଼। ଦୟାକରି ଛୋଟ ଅଧ୍ୟାୟ PDF ବାଛନ୍ତୁ।`,
    };
  }

  return { ok: true };
}

// ============================================================================
// SAFE METADATA-ONLY INDEXEDDB PERSISTENCE (ZERO RAW PDFs / FULL TEXT)
// ============================================================================

const IDB_NAME = 'bse_knowledge_meta_db';
const IDB_STORE = 'ingest_metadata';
const IDB_VERSION = 1;

function openMetaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'jobKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

/**
 * Stores strictly compact ingestion metadata (no raw PDF bytes, no base64,
 * no full textbook text) in IndexedDB.
 */
export async function saveIngestMetadataToIndexedDb(record: IngestMetadataRecord): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openMetaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    });
  } catch {
    // Non-fatal: backend vector store remains source of truth
  } finally {
    db?.close();
  }
}

// ============================================================================
// TEXT EXTRACTION, TOPIC & KEYWORD HELPERS
// ============================================================================

function normalizePageText(raw: string): string {
  return normalizeIndicUnicode(raw);
}

function extractNormalizedPageText(
  textContent: Awaited<ReturnType<pdfjsLib.PDFPageProxy['getTextContent']>>
): { text: string; legacyFonts: string[]; isLikelyCorrupted: boolean } {
  const styles = (textContent.styles ?? undefined) as
    | Record<string, { fontFamily?: string } | undefined>
    | undefined;
  const legacyFontSet = new Set<string>();
  const parts: string[] = [];

  for (const item of textContent.items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    if (item.str.length > 0) {
      const fontName = 'fontName' in item && typeof item.fontName === 'string' ? item.fontName : undefined;
      const detectedLegacy = detectLegacyOdiaFont(styles, fontName);
      if (detectedLegacy) {
        legacyFontSet.add(detectedLegacy);
      }
      const mapped = convertLegacyOdiaRunToUnicode(item.str, detectedLegacy);
      if (mapped.converted && detectedLegacy) {
        legacyFontSet.add(detectedLegacy);
      }
      parts.push(mapped.text);
      parts.push('hasEOL' in item && item.hasEOL ? '\n' : ' ');
    } else if ('hasEOL' in item && item.hasEOL) {
      parts.push('\n');
    }
  }

  const joined = parts.join('');
  parts.length = 0;

  // Fallback check: detect unlabelled legacy Odia mojibake across the full page text
  const wholeConverted = convertLegacyOdiaRunToUnicode(joined, null);
  const rawQuality = analyzeTextEncodingQuality(joined);
  const normalized = normalizePageText(wholeConverted.converted ? wholeConverted.text : joined);
  return {
    text: normalized,
    legacyFonts: Array.from(legacyFontSet),
    isLikelyCorrupted: rawQuality.isLikelyCorrupted && !wholeConverted.converted,
  };
}

function buildTopicHeading(chunkText: string, chapterName: string, chunkIndex: number): string {
  const lines = chunkText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && l.length <= 120);

  // Prefer a short heading-like opening line if present
  const firstLine = lines[0];
  if (firstLine && firstLine.length <= 90 && !/[.।?!]$/.test(firstLine)) {
    return firstLine;
  }

  // Fallback to concise preview phrase anchored to chapter
  const preview = chunkText.replace(/\s+/g, ' ').trim().slice(0, 56).replace(/\s+\S*$/, '');
  if (preview.length >= 12) {
    return `${chapterName} — ${preview}…`;
  }
  return `${chapterName} (Part ${chunkIndex})`;
}

function buildSummary(chunkText: string): string {
  const collapsed = chunkText.replace(/\s+/g, ' ').trim();
  const sentenceMatch = collapsed.match(/^(.{40,260}?[.।?!])(\s|$)/);
  if (sentenceMatch?.[1]) return sentenceMatch[1].trim();
  return collapsed.slice(0, 220).replace(/\s+\S*$/, '').trim() + (collapsed.length > 220 ? '…' : '');
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'will', 'can', 'into',
  'than', 'then', 'when', 'where', 'which', 'what', 'who', 'how', 'why',
  'its', 'our', 'their', 'they', 'them', 'also', 'more', 'most', 'such',
  'about', 'after', 'before', 'between', 'during', 'each', 'other', 'over',
  'through', 'under', 'very', 'been', 'being', 'does', 'did', 'some', 'any',
]);

function extractKeywords(text: string): string[] {
  const counts = new Map<string, number>();
  const tokens = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/gu)
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !STOPWORDS.has(t));

  for (const tok of tokens) {
    counts.set(tok, (counts.get(tok) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word.slice(0, 60));
}

function findCleanSplitIndex(buffer: string): number {
  const maxIdx = Math.min(CHUNK_MAX_CHARS, buffer.length);
  if (buffer.length <= CHUNK_TARGET_CHARS) return buffer.length;

  const slice = buffer.slice(0, maxIdx);

  // 1. Prefer paragraph break inside [CHUNK_MIN_CHARS, maxIdx]
  const paraIdx = slice.lastIndexOf('\n\n');
  if (paraIdx >= CHUNK_MIN_CHARS) return paraIdx + 2;

  // 2. Prefer sentence boundary (English period or Odia danda `।`)
  let sentenceIdx = -1;
  for (let i = maxIdx - 1; i >= CHUNK_MIN_CHARS; i--) {
    const ch = slice[i];
    if ((ch === '.' || ch === '।' || ch === '?' || ch === '!') && (i + 1 >= maxIdx || /\s/.test(slice[i + 1]))) {
      sentenceIdx = i + 1;
      break;
    }
  }
  if (sentenceIdx >= CHUNK_MIN_CHARS) return sentenceIdx;

  // 3. Prefer newline break
  const nlIdx = slice.lastIndexOf('\n');
  if (nlIdx >= CHUNK_MIN_CHARS) return nlIdx + 1;

  // 4. Prefer word boundary near target
  const spaceIdx = slice.lastIndexOf(' ', CHUNK_TARGET_CHARS);
  if (spaceIdx >= CHUNK_MIN_CHARS) return spaceIdx + 1;

  // 5. Last resort: space anywhere before maxIdx, else target hard cut
  const lateSpace = slice.lastIndexOf(' ');
  if (lateSpace >= CHUNK_MIN_CHARS) return lateSpace + 1;

  return CHUNK_TARGET_CHARS;
}

function getOverlapTail(text: string, overlapChars: number): string {
  if (text.length <= overlapChars) return text;
  const tail = text.slice(text.length - overlapChars);
  const firstSpace = tail.indexOf(' ');
  if (firstSpace > 0 && firstSpace < overlapChars * 0.4) {
    return tail.slice(firstSpace + 1).trimStart();
  }
  return tail.trimStart();
}

function formatPageHint(startPage: number, endPage: number): string {
  if (startPage === endPage) return `p. ${startPage}`;
  return `pp. ${startPage}–${endPage}`;
}

/**
 * Computes a short 12-hex SHA-256 audit prefix without allocating a 50MB buffer.
 * Files <= 8 MB are hashed completely; larger files hash [size | first 2MB | mid 2MB | last 2MB]
 * so peak heap stays <= 6 MB even for 50 MB textbooks.
 */
async function computeFileFingerprint(file: File): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const FULL_HASH_THRESHOLD = 8 * 1024 * 1024;
      const SAMPLE_SLICE_BYTES = 2 * 1024 * 1024;
      let hashInput: ArrayBuffer;

      if (file.size <= FULL_HASH_THRESHOLD) {
        hashInput = await file.arrayBuffer();
      } else {
        const midStart = Math.max(0, Math.floor((file.size - SAMPLE_SLICE_BYTES) / 2));
        const headBuf = await file.slice(0, SAMPLE_SLICE_BYTES).arrayBuffer();
        const midBuf = await file.slice(midStart, midStart + SAMPLE_SLICE_BYTES).arrayBuffer();
        const tailBuf = await file.slice(Math.max(0, file.size - SAMPLE_SLICE_BYTES), file.size).arrayBuffer();

        const combined = new Uint8Array(8 + headBuf.byteLength + midBuf.byteLength + tailBuf.byteLength);
        const sizeView = new DataView(combined.buffer);
        sizeView.setUint32(0, Math.floor(file.size / 0x100000000), false);
        sizeView.setUint32(4, file.size >>> 0, false);
        let offset = 8;
        combined.set(new Uint8Array(headBuf), offset);
        offset += headBuf.byteLength;
        combined.set(new Uint8Array(midBuf), offset);
        offset += midBuf.byteLength;
        combined.set(new Uint8Array(tailBuf), offset);
        hashInput = combined.buffer;
      }

      const hashBuffer = await crypto.subtle.digest('SHA-256', hashInput);
      const hashBytes = new Uint8Array(hashBuffer);
      let hex = '';
      for (let i = 0; i < 6; i++) {
        hex += hashBytes[i].toString(16).padStart(2, '0');
      }
      return hex;
    }
  } catch {
    // Fallback if subtle crypto unavailable
  }
  return `${file.size.toString(16).slice(0, 12)}`.padStart(12, '0');
}

/**
 * Blob-backed PDF.js range transport that streams 256 KB byte slices directly from `File`
 * so a 50 MB PDF never needs to be buffered entirely in JS heap memory.
 */
class FileBlobRangeTransport extends pdfjsLib.PDFDataRangeTransport {
  private file: File | null;
  private isAborted = false;

  constructor(file: File, initialData: Uint8Array) {
    super(file.size, initialData, false, file.name);
    this.file = file;
  }

  override requestDataRange(begin: number, end: number): void {
    if (this.isAborted || !this.file) return;
    const safeBegin = Math.max(0, Math.min(begin, this.file.size));
    const safeEnd = Math.max(safeBegin, Math.min(end, this.file.size));
    void this.file
      .slice(safeBegin, safeEnd)
      .arrayBuffer()
      .then((sliceBuf) => {
        if (this.isAborted) return;
        this.onDataRange(safeBegin, new Uint8Array(sliceBuf));
      })
      .catch(() => {
        if (this.isAborted) return;
        this.onDataRange(safeBegin, null);
      });
  }

  override abort(): void {
    this.isAborted = true;
    this.file = null;
    super.abort();
  }
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// ============================================================================
// STREAMING PAGE-BY-PAGE PDF INGESTOR
// ============================================================================

export interface StreamPdfOptions {
  file: File;
  chapterName: string;
  onProgress?: (progress: PdfStreamProgress) => void;
  /**
   * Called immediately as each small batch of ~1,500–2,000 char chunks completes,
   * so completed chunks are flushed out of memory right away.
   */
  onFlushBatch: (
    chunks: StreamedPdfChunk[],
    isFinalBatch: boolean,
    meta: {
      totalPages: number;
      originalFileSizeBytes: number;
      sha256Prefix: string;
      detectedLanguage: 'en' | 'or' | 'bilingual';
    }
  ) => Promise<void>;
  /** Optional abort check (e.g., if component unmounts or user cancels) */
  signal?: AbortSignal;
}

export interface StreamPdfResult {
  totalPages: number;
  totalChunks: number;
  originalFileSizeBytes: number;
  sha256Prefix: string;
  detectedLanguage: 'en' | 'or' | 'bilingual';
}

function detectLanguageFromCounts(odiaChars: number, latinChars: number): 'en' | 'or' | 'bilingual' {
  const total = odiaChars + latinChars;
  if (total === 0) return 'en';
  const odiaRatio = odiaChars / total;
  if (odiaRatio > 0.65) return 'or';
  if (odiaRatio > 0.15) return 'bilingual';
  return 'en';
}

/**
 * Streams a PDF file page-by-page using PDF.js without holding the full
 * extracted textbook text in memory:
 *  - Validates `file.type === 'application/pdf'` & size <= 50 MB before `arrayBuffer()`
 *  - Opens with `isEvalSupported: false`, `disableAutoFetch: true`, `disableStream: false`
 *  - Calls `page.cleanup()` and releases `textContent` immediately after each page
 *  - Uses a 1,500–2,000 char sliding-window buffer with 200-char overlap
 *  - Flushes completed chunks immediately and clears page strings
 *  - Yields via `setTimeout(r, 0)` every 2 pages so React can repaint progress
 *  - Always executes `await pdf.destroy()` in `finally {}`
 */
export async function streamPdfIntoChunks(options: StreamPdfOptions): Promise<StreamPdfResult> {
  const { file, chapterName, onProgress, onFlushBatch, signal } = options;

  // 1. Strict MIME & 50 MB validation BEFORE calling arrayBuffer()
  const validation = validatePdfFile(file);
  if (!validation.ok) {
    throw new Error(validation.errorEn || 'Invalid PDF file.');
  }

  onProgress?.({
    processedPages: 0,
    totalPages: 0,
    chunksEmitted: 0,
    percent: 2,
    stage: 'validating',
  });

  // 2. Validate magic header by reading ONLY the first 5 bytes (zero full-file allocation)
  const originalFileSizeBytes = file.size;
  const headerSlice = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (
    headerSlice.byteLength < 5 ||
    headerSlice[0] !== 0x25 || // %
    headerSlice[1] !== 0x50 || // P
    headerSlice[2] !== 0x44 || // D
    headerSlice[3] !== 0x46 || // F
    headerSlice[4] !== 0x2d    // -
  ) {
    throw new Error('Invalid PDF header: file does not appear to be a valid PDF document.');
  }

  // Compute bounded SHA-256 fingerprint (<= 6 MB peak even for 50 MB files)
  const sha256Prefix = await computeFileFingerprint(file);

  onProgress?.({
    processedPages: 0,
    totalPages: 0,
    chunksEmitted: 0,
    percent: 5,
    stage: 'loading',
  });

  let rangeTransport: FileBlobRangeTransport | null = null;
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;

  // Sliding-window chunking state
  let chunkBuffer = '';
  let bufferStartPage = 1;
  let bufferEndPage = 1;
  let sequenceIndex = 0;
  let pendingBatch: StreamedPdfChunk[] = [];
  let odiaCharCount = 0;
  let latinCharCount = 0;
  let totalPages = 0;

  const makeChunk = (rawChunk: string, startPage: number, endPage: number): StreamedPdfChunk => {
    sequenceIndex += 1;
    const content = normalizeIndicUnicode(rawChunk);
    const cleanChapter = normalizeIndicUnicode(chapterName);
    const keywords = extractKeywords(content);
    return {
      sequenceIndex,
      topic: normalizeIndicUnicode(buildTopicHeading(content, cleanChapter, sequenceIndex)),
      content,
      summary: normalizeIndicUnicode(buildSummary(content)),
      keywords,
      keyTerms: keywords.slice(0, 5),
      pageHint: formatPageHint(startPage, endPage),
    };
  };

  try {
    // 3. Stream PDF lazily in 256 KB byte-range slices via PDFDataRangeTransport
    //    (never allocates a full 50 MB ArrayBuffer in JS heap memory)
    const initialSize = Math.min(PDF_RANGE_CHUNK_BYTES, originalFileSizeBytes);
    const initialData = new Uint8Array(await file.slice(0, initialSize).arrayBuffer());

    const openDocumentWithWorker = async (workerSrc: string): Promise<pdfjsLib.PDFDocumentProxy> => {
      applyWorkerSrc(workerSrc);
      const nextTransport = new FileBlobRangeTransport(file, initialData.slice());

      // pdfjs-dist v6 removed eval unconditionally; keep isEvalSupported: false for defense-in-depth across versions
      const docInit: Parameters<typeof pdfjsLib.getDocument>[0] & { isEvalSupported: boolean } = {
        range: nextTransport,
        rangeChunkSize: PDF_RANGE_CHUNK_BYTES,
        cMapUrl: CDN_CMAP_URL,
        cMapPacked: true,
        standardFontDataUrl: CDN_STANDARD_FONT_URL,
        useSystemFonts: true,
        isEvalSupported: false,
        disableAutoFetch: true,
        disableStream: false,
      };
      const nextTask = pdfjsLib.getDocument(docInit);
      try {
        const openedPdf = await nextTask.promise;
        rangeTransport = nextTransport;
        loadingTask = nextTask;
        return openedPdf;
      } catch (err) {
        try {
          nextTransport.abort();
        } catch {
          // Ignore teardown errors
        }
        try {
          await nextTask.destroy();
        } catch {
          // Ignore teardown errors
        }
        throw err;
      }
    };

    try {
      pdf = await openDocumentWithWorker(activeWorkerSrc);
    } catch (workerErr) {
      if (activeWorkerSrc === CDN_WORKER_URL || !isWorkerLoadError(workerErr)) {
        throw workerErr;
      }
      pdf = await openDocumentWithWorker(CDN_WORKER_URL);
    }

    totalPages = pdf.numPages;

    onProgress?.({
      processedPages: 0,
      totalPages,
      chunksEmitted: 0,
      percent: 8,
      stage: 'extracting',
    });
    await yieldToMainThread();

    // 4. Loop page 1..numPages sequentially with immediate cleanup
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (signal?.aborted) {
        throw new Error('PDF ingestion was cancelled.');
      }

      const page = await pdf.getPage(pageNum);
      let pageText = '';
      try {
        let textContent: Awaited<ReturnType<typeof page.getTextContent>> | null =
          await page.getTextContent();
        const extracted = extractNormalizedPageText(textContent);
        // Release textContent reference immediately after reading items
        textContent = null;
        pageText = extracted.text;
      } finally {
        // Free per-page PDF.js caches immediately
        page.cleanup();
      }

      // Count language script samples without retaining page text
      if (pageText.length > 0) {
        for (let i = 0; i < pageText.length; i++) {
          const code = pageText.charCodeAt(i);
          if (code >= 0x0b00 && code <= 0x0b7f) odiaCharCount += 1;
          else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
            latinCharCount += 1;
          }
        }

        if (chunkBuffer.length === 0) {
          bufferStartPage = pageNum;
          chunkBuffer = pageText;
        } else {
          chunkBuffer += `\n\n${pageText}`;
        }
        bufferEndPage = pageNum;
      }

      // Clear page string reference before proceeding
      pageText = '';

      // 5. Flush completed sliding-window chunks (~1,500–2,000 chars, 200-char overlap)
      while (chunkBuffer.length >= CHUNK_TARGET_CHARS) {
        const splitIdx = findCleanSplitIndex(chunkBuffer);
        const emittedText = chunkBuffer.slice(0, splitIdx).trim();
        const remainingText = chunkBuffer.slice(splitIdx).trimStart();

        if (emittedText.length >= 40) {
          pendingBatch.push(makeChunk(emittedText, bufferStartPage, bufferEndPage));
        }

        // Preserve 200-char sliding overlap for context continuity
        const overlap = getOverlapTail(emittedText, CHUNK_OVERLAP_CHARS);
        chunkBuffer = overlap ? `${overlap}\n${remainingText}` : remainingText;
        bufferStartPage = bufferEndPage;

        if (pendingBatch.length > FLUSH_BATCH_SIZE) {
          onProgress?.({
            processedPages: pageNum,
            totalPages,
            chunksEmitted: sequenceIndex,
            percent: Math.min(95, 8 + Math.round((pageNum / Math.max(1, totalPages)) * 84)),
            stage: 'flushing',
          });
          const batchToSend = pendingBatch.splice(0, FLUSH_BATCH_SIZE);
          await onFlushBatch(batchToSend, false, {
            totalPages,
            originalFileSizeBytes,
            sha256Prefix,
            detectedLanguage: detectLanguageFromCounts(odiaCharCount, latinCharCount),
          });
        }
      }

      // 6. Yield to main thread every 2 pages so React can repaint progress smoothly
      if (pageNum === 1 || pageNum % YIELD_EVERY_PAGES === 0 || pageNum === totalPages) {
        onProgress?.({
          processedPages: pageNum,
          totalPages,
          chunksEmitted: sequenceIndex,
          percent: Math.min(95, 8 + Math.round((pageNum / Math.max(1, totalPages)) * 84)),
          stage: 'extracting',
        });
        await yieldToMainThread();
      }
    }

    // Flush trailing chunk buffer after final page
    const trailing = chunkBuffer.trim();
    chunkBuffer = '';
    if (trailing.length >= 20) {
      pendingBatch.push(makeChunk(trailing, bufferStartPage, bufferEndPage));
    }

    if (sequenceIndex === 0) {
      throw new Error(
        'No extractable text layer was found in this PDF. Scanned image-only PDFs cannot be streamed as text chunks.'
      );
    }

    if (pendingBatch.length > 0) {
      onProgress?.({
        processedPages: totalPages,
        totalPages,
        chunksEmitted: sequenceIndex,
        percent: 96,
        stage: 'flushing',
      });
      const finalBatch = pendingBatch;
      pendingBatch = [];
      await onFlushBatch(finalBatch, true, {
        totalPages,
        originalFileSizeBytes,
        sha256Prefix,
        detectedLanguage: detectLanguageFromCounts(odiaCharCount, latinCharCount),
      });
    }

    onProgress?.({
      processedPages: totalPages,
      totalPages,
      chunksEmitted: sequenceIndex,
      percent: 100,
      stage: 'complete',
    });

    return {
      totalPages,
      totalChunks: sequenceIndex,
      originalFileSizeBytes,
      sha256Prefix,
      detectedLanguage: detectLanguageFromCounts(odiaCharCount, latinCharCount),
    };
  } finally {
    // 7. Guaranteed cleanup of PDF.js range transport, Web Worker & memory
    chunkBuffer = '';
    pendingBatch.length = 0;

    if (rangeTransport) {
      try {
        rangeTransport.abort();
      } catch {
        // Ignore teardown errors
      }
      rangeTransport = null;
    }
    if (pdf) {
      try {
        await pdf.cleanup();
        const maybeDestroyable = pdf as unknown as { destroy?: () => Promise<void> };
        if (typeof maybeDestroyable.destroy === 'function') {
          await maybeDestroyable.destroy();
        }
      } catch {
        // Ignore teardown errors
      }
      pdf = null;
    }
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {
        // Ignore teardown errors
      }
      loadingTask = null;
    }
  }
}

// ============================================================================
// AUTO-DETECT CHAPTERS (TOC + HEADINGS + FONT-SIZE HEURISTICS)
// ============================================================================

export const CHAPTER_CHUNK_MIN_CHARS = 1200;
export const CHAPTER_CHUNK_TARGET_CHARS = 1400;
export const CHAPTER_CHUNK_MAX_CHARS = 1500;
export const CHAPTER_CHUNK_OVERLAP_CHARS = 150;

export interface DetectedChapter {
  id: string;
  selected: boolean;
  chapterNo: string;
  chapterName: string;
  startPage: number;
  endPage: number;
  confidence: 'high' | 'medium' | 'low';
  source: 'toc' | 'heading' | 'gemini' | 'manual' | 'fallback';
}

export interface ChapterScanProgress {
  processedPages: number;
  totalPages: number;
  percent: number;
  message: string;
}

export interface ChapterDetectionReport {
  totalPages: number;
  originalFileSizeBytes: number;
  sha256Prefix: string;
  detectedLanguage: 'en' | 'or' | 'bilingual';
  chapters: DetectedChapter[];
  tocSnippet: string;
  headingCandidates: Array<{ page: number; text: string }>;
  usedHeuristic: 'toc' | 'headings' | 'unclear' | 'scanned';
  needsAiFallback: boolean;
  hasTextLayer: boolean;
  legacyFontsDetected?: string[];
  hasEncodingArtifacts?: boolean;
}

const ODIA_DIGITS: Record<string, string> = {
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

function normalizeDigits(input: string): string {
  return input.replace(/[୦-୯]/g, (ch) => ODIA_DIGITS[ch] ?? ch);
}

function makeChapterId(idx: number): string {
  return `ch-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

function parseLeadingPositiveInt(raw: string): number | null {
  const normalized = normalizeDigits(raw.trim());
  const match = normalized.match(/\d{1,3}/);
  if (!match) return null;
  const val = Number(match[0]);
  return Number.isInteger(val) && val >= 1 && val <= 500 ? val : null;
}

const TOC_HEADER_REGEX = /(table of contents|\bcontents\b|\bindex\b|ସୂଚୀପତ୍ର|ସୂଚୀ ପତ୍ର|ବିଷୟ\s*ସୂଚୀ|ପାଠ\s*ସୂଚୀ|ଅନୁକ୍ରମଣିକା)/i;
const CHAPTER_LABEL_REGEX =
  /^(?:chapter|unit|lesson|module|section|ଅଧ୍ୟାୟ|ଏକକ|ପାଠ|ବିଷୟ|ପରିଚ୍ଛେଦ)\s*[-:.–—]?\s*([0-9୦-୯]+|[IVXLC]{1,5})\s*[-:.–—\s]*(.*)$/i;
const NUMBERED_TOC_LINE_REGEX =
  /^([0-9୦-୯]{1,2}|[IVXLC]{1,4})[.)\s:-]+(.{2,110}?)\s*(?:[.\-_·…]{2,}|\s{2,}|\s)([0-9୦-୯]{1,3})(?:\s*[-–—]\s*[0-9୦-୯]{1,3})?$/;
const LABELED_TOC_LINE_REGEX =
  /^(?:chapter|unit|lesson|ଅଧ୍ୟାୟ|ଏକକ|ପାଠ)\s*[-:.–—]?\s*([0-9୦-୯]{1,2}|[IVXLC]{1,4})\s*[-:.–—\s]+(.{2,110}?)\s*(?:[.\-_·…]{2,}|\s+)([0-9୦-୯]{1,3})(?:\s*[-–—]\s*[0-9୦-୯]{1,3})?$/i;

function romanToIntString(raw: string): string {
  const cleaned = normalizeDigits(raw.trim()).toUpperCase();
  if (/^\d+$/.test(cleaned)) return cleaned;
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  if (!/^[IVXLC]+$/.test(cleaned)) return cleaned;
  let total = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const cur = map[cleaned[i]] || 0;
    const next = map[cleaned[i + 1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return total > 0 ? String(total) : raw.trim();
}

function cleanChapterTitle(raw: string): string {
  return raw
    .replace(/[.\-_·…]{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-:.–—|,\s]+|[-:.–—|,\s]+$/g, '')
    .trim()
    .slice(0, 140);
}

interface RawTocEntry {
  chapterNo: string;
  chapterName: string;
  listedStartPage: number;
}

function parseTocFromPages(
  frontPages: Array<{ page: number; lines: string[] }>,
  totalPages: number
): RawTocEntry[] {
  const tocPages = frontPages.filter((p) =>
    p.lines.some((l) => TOC_HEADER_REGEX.test(l))
  );
  // If no explicit "Contents" header found, still inspect pages 1–5 if dot-leader TOC lines appear
  const candidatePages = tocPages.length > 0 ? tocPages : frontPages;

  const entries: RawTocEntry[] = [];
  const seenKeys = new Set<string>();

  for (const pageObj of candidatePages) {
    const lines = pageObj.lines;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.length < 4 || line.length > 180) continue;
      if (TOC_HEADER_REGEX.test(line)) continue;

      let no = '';
      let name = '';
      let startPageNum: number | null = null;

      const labeled = line.match(LABELED_TOC_LINE_REGEX);
      if (labeled) {
        no = romanToIntString(labeled[1]);
        name = cleanChapterTitle(labeled[2]);
        startPageNum = parseLeadingPositiveInt(labeled[3]);
      } else {
        const numbered = line.match(NUMBERED_TOC_LINE_REGEX);
        if (numbered) {
          no = romanToIntString(numbered[1]);
          name = cleanChapterTitle(numbered[2]);
          startPageNum = parseLeadingPositiveInt(numbered[3]);
        } else {
          // Handle wrapped 2-line TOC entries: "Chapter 1: Matter" followed by "... 12"
          const labelOnly = line.match(CHAPTER_LABEL_REGEX);
          const nextLine = lines[i + 1]?.trim() || '';
          const nextPageOnly = nextLine.match(/^[.\-_·…\s]*([0-9୦-୯]{1,3})(?:\s*[-–—]\s*[0-9୦-୯]{1,3})?$/);
          if (labelOnly && nextPageOnly) {
            no = romanToIntString(labelOnly[1]);
            name = cleanChapterTitle(labelOnly[2] || `Chapter ${no}`);
            startPageNum = parseLeadingPositiveInt(nextPageOnly[1]);
            i += 1;
          }
        }
      }

      if (!name || name.length < 2 || !startPageNum) continue;
      if (startPageNum > totalPages + 20) continue;
      // Filter obvious footer/date noise
      if (/^(page|fig|table|copyright|isbn|edition|\d{4})/i.test(name)) continue;

      const dedupe = `${no}::${name.toLowerCase().slice(0, 24)}::${startPageNum}`;
      if (seenKeys.has(dedupe)) continue;
      seenKeys.add(dedupe);
      entries.push({ chapterNo: no || String(entries.length + 1), chapterName: name, listedStartPage: startPageNum });
    }
  }

  return entries
    .sort((a, b) => a.listedStartPage - b.listedStartPage)
    .slice(0, 40);
}

function finalizeChapterRanges(
  items: Array<{
    chapterNo: string;
    chapterName: string;
    startPage: number;
    endPage?: number;
    confidence: 'high' | 'medium' | 'low';
    source: DetectedChapter['source'];
  }>,
  totalPages: number
): DetectedChapter[] {
  const safeTotal = Math.max(1, totalPages);
  const clamped = items
    .map((item, idx) => ({
      ...item,
      chapterNo: normalizeDigits(item.chapterNo || String(idx + 1)).trim().slice(0, 12) || String(idx + 1),
      chapterName: cleanChapterTitle(item.chapterName) || `Chapter ${idx + 1}`,
      startPage: Math.max(1, Math.min(safeTotal, Math.round(item.startPage || 1))),
      rawEnd:
        typeof item.endPage === 'number' && Number.isFinite(item.endPage)
          ? Math.max(1, Math.min(safeTotal, Math.round(item.endPage)))
          : undefined,
    }))
    .sort((a, b) => a.startPage - b.startPage);

  // Deduplicate entries starting on the exact same page with nearly identical names
  const unique: typeof clamped = [];
  for (const cur of clamped) {
    const prev = unique[unique.length - 1];
    if (prev && prev.startPage === cur.startPage) {
      if (cur.chapterName.length > prev.chapterName.length) {
        unique[unique.length - 1] = cur;
      }
      continue;
    }
    unique.push(cur);
  }

  return unique.map((item, idx) => {
    const next = unique[idx + 1];
    const computedEnd = next
      ? Math.max(item.startPage, next.startPage - 1)
      : safeTotal;
    const endPage = item.rawEnd && item.rawEnd >= item.startPage ? Math.min(safeTotal, item.rawEnd) : computedEnd;
    return {
      id: makeChapterId(idx + 1),
      selected: true,
      chapterNo: item.chapterNo,
      chapterName: item.chapterName,
      startPage: item.startPage,
      endPage: Math.max(item.startPage, endPage),
      confidence: item.confidence,
      source: item.source,
    };
  });
}

function detectPageOffsetFromHeadings(
  tocEntries: RawTocEntry[],
  headingCandidates: Array<{ page: number; text: string }>
): number {
  if (tocEntries.length === 0 || headingCandidates.length === 0) return 0;
  const offsets: number[] = [];
  for (const entry of tocEntries.slice(0, 6)) {
    const needle = entry.chapterName.toLowerCase().slice(0, 14);
    if (needle.length < 4) continue;
    const hit = headingCandidates.find(
      (h) => h.page >= entry.listedStartPage && h.page <= entry.listedStartPage + 25 && h.text.toLowerCase().includes(needle)
    );
    if (hit) {
      offsets.push(hit.page - entry.listedStartPage);
    }
  }
  if (offsets.length === 0) return 0;
  offsets.sort((a, b) => a - b);
  return offsets[Math.floor(offsets.length / 2)];
}

async function openPdfWithSafeWorker(
  file: File
): Promise<{
  pdf: pdfjsLib.PDFDocumentProxy;
  rangeTransport: FileBlobRangeTransport;
  loadingTask: pdfjsLib.PDFDocumentLoadingTask;
}> {
  const initialSize = Math.min(PDF_RANGE_CHUNK_BYTES, file.size);
  const initialData = new Uint8Array(await file.slice(0, initialSize).arrayBuffer());

  const openOnce = async (workerSrc: string) => {
    applyWorkerSrc(workerSrc);
    const nextTransport = new FileBlobRangeTransport(file, initialData.slice());
    const docInit: Parameters<typeof pdfjsLib.getDocument>[0] & { isEvalSupported: boolean } = {
      range: nextTransport,
      rangeChunkSize: PDF_RANGE_CHUNK_BYTES,
      cMapUrl: CDN_CMAP_URL,
      cMapPacked: true,
      standardFontDataUrl: CDN_STANDARD_FONT_URL,
      useSystemFonts: true,
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: false,
    };
    const nextTask = pdfjsLib.getDocument(docInit);
    try {
      const openedPdf = await nextTask.promise;
      return { pdf: openedPdf, rangeTransport: nextTransport, loadingTask: nextTask };
    } catch (err) {
      try {
        nextTransport.abort();
      } catch {
        // Ignore teardown errors
      }
      try {
        await nextTask.destroy();
      } catch {
        // Ignore teardown errors
      }
      throw err;
    }
  };

  try {
    return await openOnce(activeWorkerSrc);
  } catch (workerErr) {
    if (activeWorkerSrc === CDN_WORKER_URL || !isWorkerLoadError(workerErr)) {
      throw workerErr;
    }
    return await openOnce(CDN_WORKER_URL);
  }
}

async function teardownPdfHandles(handles: {
  pdf: pdfjsLib.PDFDocumentProxy | null;
  rangeTransport: FileBlobRangeTransport | null;
  loadingTask: pdfjsLib.PDFDocumentLoadingTask | null;
}): Promise<void> {
  if (handles.rangeTransport) {
    try {
      handles.rangeTransport.abort();
    } catch {
      // Ignore teardown errors
    }
    handles.rangeTransport = null;
  }
  if (handles.pdf) {
    try {
      await handles.pdf.cleanup();
      const maybeDestroyable = handles.pdf as unknown as { destroy?: () => Promise<void> };
      if (typeof maybeDestroyable.destroy === 'function') {
        await maybeDestroyable.destroy();
      }
    } catch {
      // Ignore teardown errors
    }
    handles.pdf = null;
  }
  if (handles.loadingTask) {
    try {
      await handles.loadingTask.destroy();
    } catch {
      // Ignore teardown errors
    }
    handles.loadingTask = null;
  }
}

interface ExtractedPageLine {
  text: string;
  maxFontHeight: number;
}

function extractLinesWithFontSize(
  textContent: Awaited<ReturnType<pdfjsLib.PDFPageProxy['getTextContent']>>
): {
  lines: ExtractedPageLine[];
  medianHeight: number;
  odiaChars: number;
  latinChars: number;
  legacyFonts: string[];
  isLikelyCorrupted: boolean;
} {
  const styles = (textContent.styles ?? undefined) as
    | Record<string, { fontFamily?: string } | undefined>
    | undefined;
  const legacyFontSet = new Set<string>();
  const lines: ExtractedPageLine[] = [];
  const heights: number[] = [];
  let curText = '';
  let curMaxH = 0;
  let odiaChars = 0;
  let latinChars = 0;
  let hasCorruptedLine = false;

  const pushLine = () => {
    const raw = curText.replace(/[ \t\f\v]+/g, ' ').trim();
    if (raw.length > 0) {
      const whole = convertLegacyOdiaRunToUnicode(raw, null);
      const q = analyzeTextEncodingQuality(raw);
      if (q.isLikelyCorrupted && !whole.converted) {
        hasCorruptedLine = true;
      }
      const cleaned = normalizeIndicUnicode(whole.converted ? whole.text : raw);
      if (cleaned.length > 0) {
        for (let i = 0; i < cleaned.length; i++) {
          const code = cleaned.charCodeAt(i);
          if (code >= 0x0b00 && code <= 0x0b7f) odiaChars += 1;
          else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
            latinChars += 1;
          }
        }
        lines.push({ text: cleaned, maxFontHeight: curMaxH });
      }
    }
    curText = '';
    curMaxH = 0;
  };

  for (const item of textContent.items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    const str = item.str;
    if (str.length > 0) {
      const fontName = 'fontName' in item && typeof item.fontName === 'string' ? item.fontName : undefined;
      const detectedLegacy = detectLegacyOdiaFont(styles, fontName);
      if (detectedLegacy) {
        legacyFontSet.add(detectedLegacy);
      }
      const mapped = convertLegacyOdiaRunToUnicode(str, detectedLegacy);
      if (mapped.converted && detectedLegacy) {
        legacyFontSet.add(detectedLegacy);
      }
      const tr = 'transform' in item && Array.isArray(item.transform) ? item.transform : null;
      const h = tr ? Math.max(Math.abs(Number(tr[0]) || 0), Math.abs(Number(tr[3]) || 0)) : 0;
      if (h > 4 && h < 80) {
        heights.push(h);
        if (h > curMaxH) curMaxH = h;
      }
      curText += mapped.text + ' ';
    }
    if ('hasEOL' in item && item.hasEOL) {
      pushLine();
    }
  }
  pushLine();

  heights.sort((a, b) => a - b);
  const medianHeight = heights.length > 0 ? heights[Math.floor(heights.length / 2)] : 11;
  return {
    lines,
    medianHeight,
    odiaChars,
    latinChars,
    legacyFonts: Array.from(legacyFontSet),
    isLikelyCorrupted: hasCorruptedLine,
  };
}

/**
 * Scans a textbook PDF page-by-page (lazy 256 KB byte ranges, zero full-file RAM hold)
 * to auto-detect chapters from the Table of Contents (pages 1–5) and chapter headings.
 * Returns compact chapter metadata + a small snippet/candidate summary for optional
 * Gemini AI refinement when headings are unclear or scanned.
 */
export async function scanPdfForChapters(options: {
  file: File;
  onProgress?: (progress: ChapterScanProgress) => void;
  signal?: AbortSignal;
}): Promise<ChapterDetectionReport> {
  const { file, onProgress, signal } = options;

  const validation = validatePdfFile(file);
  if (!validation.ok) {
    throw new Error(validation.errorEn || 'Invalid PDF file.');
  }

  const originalFileSizeBytes = file.size;
  const headerSlice = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (
    headerSlice.byteLength < 5 ||
    headerSlice[0] !== 0x25 ||
    headerSlice[1] !== 0x50 ||
    headerSlice[2] !== 0x44 ||
    headerSlice[3] !== 0x46 ||
    headerSlice[4] !== 0x2d
  ) {
    throw new Error('Invalid PDF header: file does not appear to be a valid PDF document.');
  }

  const sha256Prefix = await computeFileFingerprint(file);
  onProgress?.({
    processedPages: 0,
    totalPages: 0,
    percent: 5,
    message: 'Opening textbook PDF stream...',
  });

  const handles: {
    pdf: pdfjsLib.PDFDocumentProxy | null;
    rangeTransport: FileBlobRangeTransport | null;
    loadingTask: pdfjsLib.PDFDocumentLoadingTask | null;
  } = { pdf: null, rangeTransport: null, loadingTask: null };

  try {
    const opened = await openPdfWithSafeWorker(file);
    handles.pdf = opened.pdf;
    handles.rangeTransport = opened.rangeTransport;
    handles.loadingTask = opened.loadingTask;

    const totalPages = opened.pdf.numPages;
    const frontPages: Array<{ page: number; lines: string[] }> = [];
    const headingCandidates: Array<{ page: number; text: string }> = [];
    const explicitHeadingItems: Array<{
      chapterNo: string;
      chapterName: string;
      startPage: number;
      confidence: 'high' | 'medium';
    }> = [];
    let tocTextChars = 0;
    const tocParts: string[] = [];
    let totalChars = 0;
    let odiaChars = 0;
    let latinChars = 0;
    const detectedLegacyFontSet = new Set<string>();
    let corruptedPageCount = 0;

    // For very large books (> 180 pages), still inspect all pages quickly for headings
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (signal?.aborted) {
        const abortErr = new Error('Chapter scan was cancelled.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const page = await opened.pdf.getPage(pageNum);
      let extracted: ReturnType<typeof extractLinesWithFontSize> | null = null;
      try {
        let textContent: Awaited<ReturnType<typeof page.getTextContent>> | null =
          await page.getTextContent();
        extracted = extractLinesWithFontSize(textContent);
        textContent = null;
      } finally {
        page.cleanup();
      }

      odiaChars += extracted.odiaChars;
      latinChars += extracted.latinChars;
      for (const f of extracted.legacyFonts) detectedLegacyFontSet.add(f);
      if (extracted.isLikelyCorrupted) corruptedPageCount += 1;

      const pageLines = extracted.lines;
      for (const l of pageLines) totalChars += l.text.length;

      // Capture compact TOC pages (first 5 pages)
      if (pageNum <= 5) {
        frontPages.push({ page: pageNum, lines: pageLines.map((l) => l.text) });
        if (tocTextChars < 10000) {
          const pageDump = `--- Page ${pageNum} ---\n` + pageLines.slice(0, 60).map((l) => l.text).join('\n');
          const room = 10000 - tocTextChars;
          const clipped = pageDump.slice(0, room);
          tocParts.push(clipped);
          tocTextChars += clipped.length;
        }
      }

      // Inspect heading candidates across pages (top lines or noticeably larger headings)
      const bodyHeight = extracted.medianHeight || 11;
      for (let li = 0; li < Math.min(pageLines.length, 25); li++) {
        const lineObj = pageLines[li];
        const txt = lineObj.text;
        if (txt.length < 3 || txt.length > 130) continue;

        const labelMatch = txt.match(CHAPTER_LABEL_REGEX);
        const isLargeHeading = lineObj.maxFontHeight >= bodyHeight * 1.2 && li <= 10;

        if (labelMatch) {
          // Avoid treating TOC lines inside pages 1-5 as actual chapter starts
          const isInsideToc =
            pageNum <= 5 &&
            frontPages.some((fp) => fp.page === pageNum && fp.lines.some((fl) => TOC_HEADER_REGEX.test(fl)));
          if (!isInsideToc) {
            const no = romanToIntString(labelMatch[1]);
            let title = cleanChapterTitle(labelMatch[2] || '');
            // If heading is just "Chapter 1", grab the immediately following short line as title
            if (!title && pageLines[li + 1]) {
              const nextTxt = pageLines[li + 1].text;
              if (nextTxt.length >= 2 && nextTxt.length <= 100 && !CHAPTER_LABEL_REGEX.test(nextTxt)) {
                title = cleanChapterTitle(nextTxt);
              }
            }
            explicitHeadingItems.push({
              chapterNo: no,
              chapterName: title || `Chapter ${no}`,
              startPage: pageNum,
              confidence: title ? 'high' : 'medium',
            });
            if (headingCandidates.length < 120) {
              headingCandidates.push({
                page: pageNum,
                text: `${txt}${title && !labelMatch[2] ? ` — ${title}` : ''}`.slice(0, 140),
              });
            }
          }
        } else if (isLargeHeading && headingCandidates.length < 120) {
          headingCandidates.push({ page: pageNum, text: txt.slice(0, 140) });
        }
      }

      extracted = null;

      if (pageNum === 1 || pageNum % YIELD_EVERY_PAGES === 0 || pageNum === totalPages) {
        onProgress?.({
          processedPages: pageNum,
          totalPages,
          percent: Math.min(96, 8 + Math.round((pageNum / Math.max(1, totalPages)) * 88)),
          message: `Scanning page ${pageNum} of ${totalPages} for Table of Contents & chapter headings...`,
        });
        await yieldToMainThread();
      }
    }

    const detectedLanguage = detectLanguageFromCounts(odiaChars, latinChars);
    const hasTextLayer = totalChars >= 40;
    const tocSnippet = normalizeIndicUnicode(tocParts.join('\n'));
    const legacyFontsDetected = Array.from(detectedLegacyFontSet);
    const hasEncodingArtifacts = corruptedPageCount > 0;

    if (!hasTextLayer) {
      return {
        totalPages,
        originalFileSizeBytes,
        sha256Prefix,
        detectedLanguage,
        chapters: finalizeChapterRanges(
          [
            {
              chapterNo: '1',
              chapterName: file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Full Textbook',
              startPage: 1,
              endPage: totalPages,
              confidence: 'low',
              source: 'fallback',
            },
          ],
          totalPages
        ),
        tocSnippet: '',
        headingCandidates: [],
        usedHeuristic: 'scanned',
        needsAiFallback: true,
        hasTextLayer: false,
        legacyFontsDetected,
        hasEncodingArtifacts,
      };
    }

    // 1. Prefer clean TOC entries (adjusted by front-matter page offset when detectable)
    const tocEntries = parseTocFromPages(frontPages, totalPages);
    if (tocEntries.length >= 2) {
      const offset = detectPageOffsetFromHeadings(tocEntries, headingCandidates);
      const chapters = finalizeChapterRanges(
        tocEntries.map((entry) => ({
          chapterNo: entry.chapterNo,
          chapterName: normalizeIndicUnicode(entry.chapterName),
          startPage: Math.max(1, Math.min(totalPages, entry.listedStartPage + offset)),
          confidence: offset !== 0 || tocEntries.length >= 3 ? 'high' : 'medium',
          source: 'toc',
        })),
        totalPages
      );
      return {
        totalPages,
        originalFileSizeBytes,
        sha256Prefix,
        detectedLanguage,
        chapters,
        tocSnippet,
        headingCandidates,
        usedHeuristic: 'toc',
        needsAiFallback: chapters.length < 2,
        hasTextLayer: true,
        legacyFontsDetected,
        hasEncodingArtifacts,
      };
    }

    // 2. Otherwise use explicit in-body chapter headings ("Chapter 1", "Unit 1", "ଅଧ୍ୟାୟ ୧", etc.)
    if (explicitHeadingItems.length >= 2) {
      const chapters = finalizeChapterRanges(
        explicitHeadingItems.map((h) => ({
          chapterNo: h.chapterNo,
          chapterName: normalizeIndicUnicode(h.chapterName),
          startPage: h.startPage,
          confidence: h.confidence,
          source: 'heading',
        })),
        totalPages
      );
      return {
        totalPages,
        originalFileSizeBytes,
        sha256Prefix,
        detectedLanguage,
        chapters,
        tocSnippet,
        headingCandidates,
        usedHeuristic: 'headings',
        needsAiFallback: chapters.some((c) => /^Chapter\s+\d+$/i.test(c.chapterName)),
        hasTextLayer: true,
        legacyFontsDetected,
        hasEncodingArtifacts,
      };
    }

    // 3. Unclear structure — return single fallback range & trigger Gemini AI detection
    const fallbackTitle =
      explicitHeadingItems[0]?.chapterName ||
      file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() ||
      'Chapter 1';
    return {
      totalPages,
      originalFileSizeBytes,
      sha256Prefix,
      detectedLanguage,
      chapters: finalizeChapterRanges(
        [
          {
            chapterNo: explicitHeadingItems[0]?.chapterNo || '1',
            chapterName: normalizeIndicUnicode(fallbackTitle),
            startPage: 1,
            endPage: totalPages,
            confidence: 'low',
            source: 'fallback',
          },
        ],
        totalPages
      ),
      tocSnippet,
      headingCandidates,
      usedHeuristic: 'unclear',
      needsAiFallback: true,
      hasTextLayer: true,
      legacyFontsDetected,
      hasEncodingArtifacts,
    };
  } finally {
    await teardownPdfHandles(handles);
  }
}

function findChapterSplitIndex(buffer: string): number {
  const maxIdx = Math.min(CHAPTER_CHUNK_MAX_CHARS, buffer.length);
  if (buffer.length <= CHAPTER_CHUNK_TARGET_CHARS) return buffer.length;

  const slice = buffer.slice(0, maxIdx);

  const paraIdx = slice.lastIndexOf('\n\n');
  if (paraIdx >= CHAPTER_CHUNK_MIN_CHARS) return paraIdx + 2;

  let sentenceIdx = -1;
  for (let i = maxIdx - 1; i >= CHAPTER_CHUNK_MIN_CHARS; i--) {
    const ch = slice[i];
    if ((ch === '.' || ch === '।' || ch === '?' || ch === '!') && (i + 1 >= maxIdx || /\s/.test(slice[i + 1]))) {
      sentenceIdx = i + 1;
      break;
    }
  }
  if (sentenceIdx >= CHAPTER_CHUNK_MIN_CHARS) return sentenceIdx;

  const nlIdx = slice.lastIndexOf('\n');
  if (nlIdx >= CHAPTER_CHUNK_MIN_CHARS) return nlIdx + 1;

  const spaceIdx = slice.lastIndexOf(' ', CHAPTER_CHUNK_TARGET_CHARS);
  if (spaceIdx >= CHAPTER_CHUNK_MIN_CHARS) return spaceIdx + 1;

  const lateSpace = slice.lastIndexOf(' ');
  if (lateSpace >= CHAPTER_CHUNK_MIN_CHARS) return lateSpace + 1;

  return CHAPTER_CHUNK_TARGET_CHARS;
}

export interface MultiChapterStreamProgress {
  chapterIndex: number; // 1-based
  totalChapters: number;
  chapterNo: string;
  chapterName: string;
  currentPage: number;
  chapterStartPage: number;
  chapterEndPage: number;
  totalPages: number;
  chapterChunksEmitted: number;
  overallPercent: number;
}

/**
 * Streams selected chapters one by one directly from the PDF File handle,
 * slicing strictly by startPage–endPage and chunking each chapter at
 * 1,200–1,500 chars with 150-char overlap. Always destroys PDF.js & worker memory.
 */
export async function streamPdfChaptersIntoBatches(options: {
  file: File;
  chapters: DetectedChapter[];
  onChapterProgress?: (progress: MultiChapterStreamProgress) => void;
  onChapterComplete?: (chapter: DetectedChapter, chunksEmitted: number) => void;
  onFlushBatch: (
    chapter: DetectedChapter,
    chunks: StreamedPdfChunk[],
    isFirstBatch: boolean,
    isFinalBatch: boolean,
    meta: {
      totalPages: number;
      originalFileSizeBytes: number;
      sha256Prefix: string;
      detectedLanguage: 'en' | 'or' | 'bilingual';
    }
  ) => Promise<void>;
  signal?: AbortSignal;
}): Promise<{
  totalPages: number;
  chaptersProcessed: number;
  totalChunksIndexed: number;
  sha256Prefix: string;
}> {
  const { file, chapters, onChapterProgress, onChapterComplete, onFlushBatch, signal } = options;

  const validation = validatePdfFile(file);
  if (!validation.ok) {
    throw new Error(validation.errorEn || 'Invalid PDF file.');
  }
  if (chapters.length === 0) {
    throw new Error('Select at least one chapter to ingest.');
  }

  const originalFileSizeBytes = file.size;
  const sha256Prefix = await computeFileFingerprint(file);

  const handles: {
    pdf: pdfjsLib.PDFDocumentProxy | null;
    rangeTransport: FileBlobRangeTransport | null;
    loadingTask: pdfjsLib.PDFDocumentLoadingTask | null;
  } = { pdf: null, rangeTransport: null, loadingTask: null };

  let totalChunksIndexed = 0;
  let chaptersProcessed = 0;

  try {
    const opened = await openPdfWithSafeWorker(file);
    handles.pdf = opened.pdf;
    handles.rangeTransport = opened.rangeTransport;
    handles.loadingTask = opened.loadingTask;
    const totalPages = opened.pdf.numPages;

    for (let chIdx = 0; chIdx < chapters.length; chIdx++) {
      if (signal?.aborted) {
        const abortErr = new Error('PDF ingestion was cancelled.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const chapter = chapters[chIdx];
      const startPage = Math.max(1, Math.min(totalPages, Math.round(chapter.startPage)));
      const endPage = Math.max(startPage, Math.min(totalPages, Math.round(chapter.endPage)));

      let chunkBuffer = '';
      let bufferStartPage = startPage;
      let bufferEndPage = startPage;
      let sequenceIndex = 0;
      let batchSentCount = 0;
      let pendingBatch: StreamedPdfChunk[] = [];
      let odiaChars = 0;
      let latinChars = 0;

      const makeChapterChunk = (rawChunk: string, sp: number, ep: number): StreamedPdfChunk => {
        sequenceIndex += 1;
        const content = rawChunk.trim();
        const keywords = extractKeywords(content);
        return {
          sequenceIndex,
          topic: buildTopicHeading(content, chapter.chapterName, sequenceIndex),
          content,
          summary: buildSummary(content),
          keywords,
          keyTerms: keywords.slice(0, 5),
          pageHint: formatPageHint(sp, ep),
        };
      };

      const computeOverallPercent = (pageNum: number) => {
        const chSpan = Math.max(1, endPage - startPage + 1);
        const inside = Math.min(1, (pageNum - startPage + 1) / chSpan);
        return Math.min(99, Math.round(((chIdx + inside) / Math.max(1, chapters.length)) * 100));
      };

      const flushPending = async (isFinalBatch: boolean, currentPage: number) => {
        if (pendingBatch.length === 0) return;
        const batchToSend = isFinalBatch
          ? pendingBatch.splice(0, pendingBatch.length)
          : pendingBatch.splice(0, FLUSH_BATCH_SIZE);
        batchSentCount += 1;
        await onFlushBatch(chapter, batchToSend, batchSentCount === 1, isFinalBatch, {
          totalPages,
          originalFileSizeBytes,
          sha256Prefix,
          detectedLanguage: detectLanguageFromCounts(odiaChars, latinChars),
        });
        onChapterProgress?.({
          chapterIndex: chIdx + 1,
          totalChapters: chapters.length,
          chapterNo: chapter.chapterNo,
          chapterName: chapter.chapterName,
          currentPage,
          chapterStartPage: startPage,
          chapterEndPage: endPage,
          totalPages,
          chapterChunksEmitted: sequenceIndex,
          overallPercent: computeOverallPercent(currentPage),
        });
      };

      for (let pageNum = startPage; pageNum <= endPage; pageNum++) {
        if (signal?.aborted) {
          const abortErr = new Error('PDF ingestion was cancelled.');
          abortErr.name = 'AbortError';
          throw abortErr;
        }

        const page = await opened.pdf.getPage(pageNum);
        let pageText = '';
        try {
          let textContent: Awaited<ReturnType<typeof page.getTextContent>> | null =
            await page.getTextContent();
          const extracted = extractNormalizedPageText(textContent);
          textContent = null;
          pageText = extracted.text;
        } finally {
          page.cleanup();
        }

        if (pageText.length > 0) {
          for (let i = 0; i < pageText.length; i++) {
            const code = pageText.charCodeAt(i);
            if (code >= 0x0b00 && code <= 0x0b7f) odiaChars += 1;
            else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
              latinChars += 1;
            }
          }

          if (chunkBuffer.length === 0) {
            bufferStartPage = pageNum;
            chunkBuffer = pageText;
          } else {
            chunkBuffer += `\n\n${pageText}`;
          }
          bufferEndPage = pageNum;
        }

        pageText = '';

        // 1,200–1,500 chars with 150-char overlap per chapter
        while (chunkBuffer.length >= CHAPTER_CHUNK_TARGET_CHARS) {
          const splitIdx = findChapterSplitIndex(chunkBuffer);
          const emittedText = chunkBuffer.slice(0, splitIdx).trim();
          const remainingText = chunkBuffer.slice(splitIdx).trimStart();

          if (emittedText.length >= 40) {
            pendingBatch.push(makeChapterChunk(emittedText, bufferStartPage, bufferEndPage));
          }

          const overlap = getOverlapTail(emittedText, CHAPTER_CHUNK_OVERLAP_CHARS);
          chunkBuffer = overlap ? `${overlap}\n${remainingText}` : remainingText;
          bufferStartPage = bufferEndPage;

          if (pendingBatch.length > FLUSH_BATCH_SIZE) {
            await flushPending(false, pageNum);
          }
        }

        if (pageNum === startPage || pageNum % YIELD_EVERY_PAGES === 0 || pageNum === endPage) {
          onChapterProgress?.({
            chapterIndex: chIdx + 1,
            totalChapters: chapters.length,
            chapterNo: chapter.chapterNo,
            chapterName: chapter.chapterName,
            currentPage: pageNum,
            chapterStartPage: startPage,
            chapterEndPage: endPage,
            totalPages,
            chapterChunksEmitted: sequenceIndex,
            overallPercent: computeOverallPercent(pageNum),
          });
          await yieldToMainThread();
        }
      }

      const trailing = chunkBuffer.trim();
      chunkBuffer = '';
      if (trailing.length >= 20) {
        pendingBatch.push(makeChapterChunk(trailing, bufferStartPage, bufferEndPage));
      }

      // Flush remaining batches of this chapter in <= FLUSH_BATCH_SIZE chunks
      while (pendingBatch.length > FLUSH_BATCH_SIZE) {
        await flushPending(false, endPage);
      }
      if (pendingBatch.length > 0) {
        await flushPending(true, endPage);
      }

      // Immediately clear per-chapter state before next chapter
      pendingBatch.length = 0;
      if (sequenceIndex > 0) {
        chaptersProcessed += 1;
        totalChunksIndexed += sequenceIndex;
      }
      onChapterComplete?.(chapter, sequenceIndex);
    }

    if (totalChunksIndexed === 0) {
      throw new Error(
        'No extractable text layer was found inside the selected chapter page ranges.'
      );
    }

    return {
      totalPages,
      chaptersProcessed,
      totalChunksIndexed,
      sha256Prefix,
    };
  } finally {
    await teardownPdfHandles(handles);
  }
}
