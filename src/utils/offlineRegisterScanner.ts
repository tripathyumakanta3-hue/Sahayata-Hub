import type {
  AttendanceStatus,
  Language,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
} from '../types';
import type { PersistedSubjectiveAnswerKey } from './subjectiveAnswerKeyStore';
import type { SubjectiveEvaluationRecord } from './subjectiveExports';
import { formatClassSectionLabel, formatRollDigits } from './omrRosterStore';

export type HomeworkStatus = 'DONE' | 'PARTIAL' | 'MISSING';

export const REGISTER_SUBJECT_CATALOG = [
  { code: 'MTH', label: 'Mathematics', orLabel: 'ଗଣିତ' },
  { code: 'SCI', label: 'Science', orLabel: 'ବିଜ୍ଞାନ' },
  { code: 'ENG', label: 'English', orLabel: 'ଇଂରାଜୀ' },
  { code: 'SSC', label: 'Social Science', orLabel: 'ସାମାଜିକ ବିଜ୍ଞାନ' },
  { code: 'ODI', label: 'Odia Literature', orLabel: 'ଓଡ଼ିଆ ସାହିତ୍ୟ' },
  { code: 'HIN', label: 'Hindi / Sanskrit', orLabel: 'ହିନ୍ଦୀ / ସଂସ୍କୃତ' },
  { code: 'GEN', label: 'General / All Subjects', orLabel: 'ସାଧାରଣ / ସମସ୍ତ ବିଷୟ' },
] as const;

export type RegisterScanMode =
  | 'OPTICAL_BARCODE_OFFLINE'
  | 'DATABASE_CONTEXT_OFFLINE'
  | 'AI_VISION_ONLINE';

export interface ScannedRegisterStudentRow {
  studentId: string;
  rollNumber: string;
  studentName: string;
  attendance: AttendanceStatus;
  homework: HomeworkStatus;
  periodicScore: number | null;
  maxScore: number;
  confidence: number; // 0 - 100
  matchedFromRoster: boolean;
  needsReview: boolean;
}

export interface AutoDetectedRegisterContext {
  classId: string;
  className: string;
  section: string;
  classLabel: string;
  subject: string;
  subjectCode: string;
  assessmentTitle: string;
  maxTestScore: number;
  detectionSource: string;
  detectionConfidence: number; // 0 - 100
  linkedOmrExamTitle?: string;
  linkedSubjectiveKeyTitle?: string;
}

export interface OfflineRegisterScanResult {
  scanId: string;
  scannedAt: string;
  date: string;
  mode: RegisterScanMode;
  context: AutoDetectedRegisterContext;
  rows: ScannedRegisterStudentRow[];
  overlayPreviewDataUrl: string | null;
  summary: {
    totalStudents: number;
    presentCount: number;
    absentCount: number;
    lateCount: number;
    homeworkDoneCount: number;
    homeworkMissingCount: number;
    scoredCount: number;
    averageScorePercent: number | null;
    averageConfidence: number;
  };
}

export interface DatabaseContextSources {
  rosters: OmrClassSection[];
  omrExams: OmrExam[];
  omrResults: OmrBatchRecord[];
  subjectiveKeys: PersistedSubjectiveAnswerKey[];
  subjectiveEvals: SubjectiveEvaluationRecord[];
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function inferSubjectFromText(raw: string): { code: string; label: string } | null {
  const norm = normalizeToken(raw);
  if (!norm) return null;
  if (/(math|mth|algebra|geometry|arith|ଗଣିତ)/.test(norm)) {
    return { code: 'MTH', label: 'Mathematics' };
  }
  if (/(science|sci|physics|chem|bio|ବିଜ୍ଞାନ)/.test(norm)) {
    return { code: 'SCI', label: 'Science' };
  }
  if (/(english|eng|sle|grammar|ଇଂରାଜୀ)/.test(norm)) {
    return { code: 'ENG', label: 'English' };
  }
  if (/(social|ssc|history|geo|civics|ସାମାଜିକ)/.test(norm)) {
    return { code: 'SSC', label: 'Social Science' };
  }
  if (/(odia|odi|flo|mil|ଓଡ଼ିଆ)/.test(norm)) {
    return { code: 'ODI', label: 'Odia Literature' };
  }
  if (/(hindi|sanskrit|hin|san|ହିନ୍ଦୀ)/.test(norm)) {
    return { code: 'HIN', label: 'Hindi / Sanskrit' };
  }
  return null;
}

/**
 * Automatically identifies Class, Section, and Subject by integrating across:
 * 1) Optical barcode bits (if decoded from a printed School Sahayak register)
 * 2) File name / OCR header hints
 * 3) Existing OMR exams & results database
 * 4) Existing Subjective answer keys & evaluations database
 */
export function detectClassAndSubjectFromDatabases(params: {
  sources: DatabaseContextSources;
  opticalClassIndex?: number | null;
  opticalSubjectIndex?: number | null;
  opticalMaxScore?: number | null;
  fileNameHint?: string;
  ocrClassHint?: string;
  ocrSubjectHint?: string;
  fallbackClassId?: string;
}): AutoDetectedRegisterContext {
  const {
    sources,
    opticalClassIndex,
    opticalSubjectIndex,
    opticalMaxScore,
    fileNameHint = '',
    ocrClassHint = '',
    ocrSubjectHint = '',
    fallbackClassId,
  } = params;

  const rosters = sources.rosters;
  let matchedRoster: OmrClassSection | undefined;
  let detectionSource = 'Shared OMR & Subjective Roster';
  let confidence = 78;

  // 1. Deterministic Optical Barcode Class Match (100% Offline)
  if (
    typeof opticalClassIndex === 'number' &&
    opticalClassIndex >= 0 &&
    opticalClassIndex < rosters.length
  ) {
    matchedRoster = rosters[opticalClassIndex];
    detectionSource = 'Optical Register Header Barcode (Offline)';
    confidence = 99;
  }

  // 2. Match via OCR or Filename hint against saved Class Rosters
  const combinedHint = normalizeToken(`${ocrClassHint} ${fileNameHint}`);
  if (!matchedRoster && combinedHint) {
    matchedRoster = rosters.find((r) => {
      const labelNorm = normalizeToken(`${r.className} ${r.section}`);
      const numMatch = r.className.match(/\d+/)?.[0];
      const secNorm = normalizeToken(r.section);
      if (labelNorm && combinedHint.includes(labelNorm)) return true;
      if (numMatch && secNorm) {
        const compact = `${numMatch}${secNorm}`;
        if (combinedHint.includes(`class ${numMatch} ${secNorm}`) || combinedHint.includes(compact)) {
          return true;
        }
      }
      return false;
    });
    if (matchedRoster) {
      detectionSource = ocrClassHint
        ? 'Register Header Text + Shared Roster Match'
        : 'Filename + Shared Roster Match';
      confidence = 93;
    }
  }

  // 3. Cross-reference latest OMR Exam or Subjective Answer Key class
  const latestOmrExam = [...sources.omrExams].sort((a, b) =>
    (b.updatedAt || b.examDate || '').localeCompare(a.updatedAt || a.examDate || '')
  )[0];
  const latestSubjectiveKey = [...sources.subjectiveKeys].sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  )[0];

  if (!matchedRoster && fallbackClassId) {
    matchedRoster = rosters.find((r) => r.id === fallbackClassId);
  }

  if (!matchedRoster && latestOmrExam?.classSectionId) {
    matchedRoster = rosters.find((r) => r.id === latestOmrExam.classSectionId);
    if (matchedRoster) {
      detectionSource = `Synced from Active OMR Exam (${latestOmrExam.name})`;
      confidence = 91;
    }
  }

  if (!matchedRoster && latestSubjectiveKey?.className) {
    const keyNorm = normalizeToken(latestSubjectiveKey.className);
    matchedRoster = rosters.find(
      (r) =>
        normalizeToken(r.className) === keyNorm ||
        normalizeToken(formatClassSectionLabel(r)).includes(keyNorm)
    );
    if (matchedRoster) {
      detectionSource = `Synced from Subjective Key (${latestSubjectiveKey.examTitle})`;
      confidence = 89;
    }
  }

  if (!matchedRoster) {
    matchedRoster = rosters[0];
  }

  // Find OMR & Subjective records specifically linked to this matched class
  const classOmrExams = matchedRoster
    ? sources.omrExams.filter((e) => e.classSectionId === matchedRoster?.id)
    : [];
  const linkedOmrExam =
    classOmrExams.sort((a, b) =>
      (b.updatedAt || b.examDate || '').localeCompare(a.updatedAt || a.examDate || '')
    )[0] || latestOmrExam;

  const classSubjKeys = matchedRoster
    ? sources.subjectiveKeys.filter((k) => {
        const kn = normalizeToken(k.className);
        const rn = normalizeToken(matchedRoster?.className || '');
        return Boolean(kn && rn && (kn.includes(rn) || rn.includes(kn)));
      })
    : [];
  const linkedSubjKey =
    classSubjKeys.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0] ||
    latestSubjectiveKey;

  const classSubjEvals = matchedRoster
    ? sources.subjectiveEvals.filter(
        (ev) =>
          ev.classSectionId === matchedRoster?.id ||
          normalizeToken(ev.className).includes(normalizeToken(matchedRoster?.className || ''))
      )
    : [];
  const latestClassSubjEval = classSubjEvals[0];

  // Determine Subject with priority:
  // 1) Optical Barcode Subject Index
  // 2) OCR Subject Hint / Filename
  // 3) Linked Subjective Key / Evaluation Subject
  // 4) Inferred from Linked OMR Exam Title
  // 5) Default Science / Mathematics
  let subject = 'Mathematics';
  let subjectCode = 'MTH';

  if (
    typeof opticalSubjectIndex === 'number' &&
    opticalSubjectIndex >= 0 &&
    opticalSubjectIndex < REGISTER_SUBJECT_CATALOG.length
  ) {
    const entry = REGISTER_SUBJECT_CATALOG[opticalSubjectIndex];
    subject = entry.label;
    subjectCode = entry.code;
  } else {
    const fromOcr = inferSubjectFromText(`${ocrSubjectHint} ${fileNameHint}`);
    if (fromOcr) {
      subject = fromOcr.label;
      subjectCode = fromOcr.code;
    } else if (linkedSubjKey?.subject) {
      const inferred = inferSubjectFromText(linkedSubjKey.subject);
      subject = inferred ? inferred.label : linkedSubjKey.subject;
      subjectCode = inferred ? inferred.code : linkedSubjKey.subject.slice(0, 3).toUpperCase();
      if (confidence < 95) {
        detectionSource = `Auto-matched via Subjective DB (${linkedSubjKey.subject})`;
        confidence = Math.max(confidence, 92);
      }
    } else if (latestClassSubjEval?.subject) {
      const inferred = inferSubjectFromText(latestClassSubjEval.subject);
      subject = inferred ? inferred.label : latestClassSubjEval.subject;
      subjectCode = inferred
        ? inferred.code
        : latestClassSubjEval.subject.slice(0, 3).toUpperCase();
    } else if (linkedOmrExam?.name) {
      const inferred = inferSubjectFromText(linkedOmrExam.name);
      if (inferred) {
        subject = inferred.label;
        subjectCode = inferred.code;
        if (confidence < 95) {
          detectionSource = `Auto-matched via OMR Exam DB (${linkedOmrExam.name})`;
          confidence = Math.max(confidence, 91);
        }
      }
    }
  }

  const maxTestScore =
    typeof opticalMaxScore === 'number' && opticalMaxScore > 0 ? opticalMaxScore : 20;

  const assessmentTitle = linkedOmrExam
    ? `${subject} Periodic Test (${linkedOmrExam.name})`
    : linkedSubjKey
    ? `${subject} Periodic Test (${linkedSubjKey.examTitle})`
    : `${subject} Periodic Test`;

  return {
    classId: matchedRoster?.id || '',
    className: matchedRoster?.className || 'Class 10',
    section: matchedRoster?.section || 'A',
    classLabel: matchedRoster ? formatClassSectionLabel(matchedRoster) : 'Class 10 - A',
    subject,
    subjectCode,
    assessmentTitle,
    maxTestScore,
    detectionSource,
    detectionConfidence: confidence,
    linkedOmrExamTitle: linkedOmrExam?.name,
    linkedSubjectiveKeyTitle: linkedSubjKey?.examTitle,
  };
}

/* ============================================================================
 * 100% OFFLINE OPTICAL REGISTER LAYOUT GEOMETRY & CANVAS SCANNER
 * Normalized coordinate geometry (0..1) inside the 4-corner fiducial frame:
 * - Top Barcode Strip: y = 0.055 .. 0.095, 16 equal cells across x = 0.08 .. 0.92
 *   - Bits 0..1: Magic preamble [1, 0]
 *   - Bits 2..5: classIndex (0..15)
 *   - Bits 6..8: subjectIndex (0..7)
 *   - Bits 9..11: maxScoreCode (0 => 10, 1 => 20, 2 => 25, 3 => 50, 4 => 100)
 *   - Bits 12..15: rowCountEncoded (1..15 => up to 30 rows, stored as min(15, ceil(rows/2)))
 * - Student Grid Rows: start y = 0.165, end y = 0.945 (equally spaced for N rows)
 *   Columns (normalized x inside frame):
 *   - Attendance Bubbles: P = 0.43, A = 0.48, L = 0.53
 *   - Homework Bubbles:   DONE = 0.61, PARTIAL = 0.66, MISSING = 0.71
 *   - Periodic Score (5 quick bands representing 20%, 40%, 60%, 80%, 95% of maxScore):
 *                         S1 = 0.785, S2 = 0.82, S3 = 0.855, S4 = 0.89, S5 = 0.925
 * ========================================================================== */

const MAX_SCORE_TABLE = [10, 20, 25, 50, 100] as const;
const SCORE_BAND_RATIOS = [0.25, 0.45, 0.65, 0.82, 0.95] as const;

const GRID_COLUMNS = {
  att: [
    { status: 'PRESENT' as AttendanceStatus, label: 'P', x: 0.43 },
    { status: 'ABSENT' as AttendanceStatus, label: 'A', x: 0.48 },
    { status: 'LATE' as AttendanceStatus, label: 'L', x: 0.53 },
  ],
  hw: [
    { status: 'DONE' as HomeworkStatus, label: 'D', x: 0.61 },
    { status: 'PARTIAL' as HomeworkStatus, label: 'H', x: 0.66 },
    { status: 'MISSING' as HomeworkStatus, label: 'X', x: 0.71 },
  ],
  score: [
    { bandIndex: 0, ratio: SCORE_BAND_RATIOS[0], x: 0.785 },
    { bandIndex: 1, ratio: SCORE_BAND_RATIOS[1], x: 0.82 },
    { bandIndex: 2, ratio: SCORE_BAND_RATIOS[2], x: 0.855 },
    { bandIndex: 3, ratio: SCORE_BAND_RATIOS[3], x: 0.89 },
    { bandIndex: 4, ratio: SCORE_BAND_RATIOS[4], x: 0.925 },
  ],
} as const;

function encodeHeaderBits(classIdx: number, subjectIdx: number, maxScore: number, rowCount: number): number[] {
  const safeClass = Math.max(0, Math.min(15, classIdx));
  const safeSubj = Math.max(0, Math.min(7, subjectIdx));
  const maxIdx = Math.max(
    0,
    MAX_SCORE_TABLE.findIndex((v) => v === maxScore)
  );
  const safeRowCode = Math.max(1, Math.min(15, Math.ceil(rowCount / 2)));

  const bits: number[] = [
    1,
    0, // Magic preamble
    (safeClass >> 3) & 1,
    (safeClass >> 2) & 1,
    (safeClass >> 1) & 1,
    safeClass & 1,
    (safeSubj >> 2) & 1,
    (safeSubj >> 1) & 1,
    safeSubj & 1,
    (maxIdx >> 2) & 1,
    (maxIdx >> 1) & 1,
    maxIdx & 1,
    (safeRowCode >> 3) & 1,
    (safeRowCode >> 2) & 1,
    (safeRowCode >> 1) & 1,
    safeRowCode & 1,
  ];
  return bits;
}

function decodeHeaderBits(bits: number[]): {
  valid: boolean;
  classIndex: number;
  subjectIndex: number;
  maxScore: number;
  rowCountHint: number;
} {
  if (bits.length !== 16 || bits[0] !== 1 || bits[1] !== 0) {
    return { valid: false, classIndex: 0, subjectIndex: 0, maxScore: 20, rowCountHint: 0 };
  }
  const classIndex = (bits[2] << 3) | (bits[3] << 2) | (bits[4] << 1) | bits[5];
  const subjectIndex = (bits[6] << 2) | (bits[7] << 1) | bits[8];
  const maxIdx = (bits[9] << 2) | (bits[10] << 1) | bits[11];
  const rowCode = (bits[12] << 3) | (bits[13] << 2) | (bits[14] << 1) | bits[15];

  return {
    valid: true,
    classIndex,
    subjectIndex: subjectIndex < REGISTER_SUBJECT_CATALOG.length ? subjectIndex : 0,
    maxScore: MAX_SCORE_TABLE[maxIdx] ?? 20,
    rowCountHint: rowCode * 2,
  };
}

function sampleRegionDarkness(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  cx: number,
  cy: number,
  radiusPx: number
): number {
  const x0 = Math.max(0, Math.floor(cx - radiusPx));
  const x1 = Math.min(imgW - 1, Math.ceil(cx + radiusPx));
  const y0 = Math.max(0, Math.floor(cy - radiusPx));
  const y1 = Math.min(imgH - 1, Math.ceil(cy + radiusPx));

  let darkPixels = 0;
  let totalPixels = 0;
  let luminanceSum = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * imgW + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      luminanceSum += lum;
      if (lum < 145) darkPixels++;
      totalPixels++;
    }
  }
  if (totalPixels === 0) return 0;
  const darkRatio = darkPixels / totalPixels;
  const invLum = 1 - luminanceSum / (totalPixels * 255);
  return darkRatio * 0.65 + invLum * 0.35;
}

/**
 * Finds the active register frame bounding box by scanning for the 4 black corner fiducials.
 * Falls back cleanly to a centered 92% crop if the image is a non-template register photo.
 */
function detectRegisterFrameBounds(
  data: Uint8ClampedArray,
  w: number,
  h: number
): { left: number; top: number; width: number; height: number; fiducialsFound: boolean } {
  const findCornerBox = (
    rx0: number,
    ry0: number,
    rx1: number,
    ry1: number
  ): { x: number; y: number; darkness: number } | null => {
    const step = Math.max(3, Math.floor(Math.min(w, h) / 180));
    const boxR = Math.max(4, Math.floor(Math.min(w, h) * 0.012));
    let best: { x: number; y: number; darkness: number } | null = null;

    for (let y = Math.floor(ry0 * h); y < Math.floor(ry1 * h); y += step) {
      for (let x = Math.floor(rx0 * w); x < Math.floor(rx1 * w); x += step) {
        const d = sampleRegionDarkness(data, w, h, x, y, boxR);
        if (!best || d > best.darkness) {
          best = { x, y, darkness: d };
        }
      }
    }
    return best && best.darkness > 0.58 ? best : null;
  };

  const tl = findCornerBox(0.01, 0.01, 0.16, 0.16);
  const tr = findCornerBox(0.84, 0.01, 0.99, 0.16);
  const bl = findCornerBox(0.01, 0.84, 0.16, 0.99);
  const br = findCornerBox(0.84, 0.84, 0.99, 0.99);

  if (tl && tr && bl && br) {
    const left = Math.min(tl.x, bl.x);
    const right = Math.max(tr.x, br.x);
    const top = Math.min(tl.y, tr.y);
    const bottom = Math.max(bl.y, br.y);
    const fw = right - left;
    const fh = bottom - top;
    if (fw > w * 0.55 && fh > h * 0.55) {
      return { left, top, width: fw, height: fh, fiducialsFound: true };
    }
  }

  return {
    left: Math.round(w * 0.04),
    top: Math.round(h * 0.04),
    width: Math.round(w * 0.92),
    height: Math.round(h * 0.92),
    fiducialsFound: false,
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode register image.'));
    img.src = src;
  });
}

/**
 * 100% OFFLINE Canvas Optical Register Scanner.
 * Reads the 16-bit Class/Subject/MaxScore barcode strip and decodes every student row's
 * Attendance (P/A/L), Homework (DONE/PARTIAL/MISSING), and Periodic Test Score bubbles,
 * instantaneously mapping every row to the shared OMR/Subjective student roster.
 */
export async function scanRegisterImageOffline(params: {
  imageDataUrl: string;
  date: string;
  sources: DatabaseContextSources;
  fileNameHint?: string;
  overrideClassId?: string;
  overrideSubject?: string;
  overrideMaxScore?: number;
}): Promise<OfflineRegisterScanResult> {
  const {
    imageDataUrl,
    date,
    sources,
    fileNameHint = '',
    overrideClassId,
    overrideSubject,
    overrideMaxScore,
  } = params;

  const img = await loadImageElement(imageDataUrl);
  const targetW = Math.min(1200, Math.max(680, img.naturalWidth || 960));
  const scale = targetW / Math.max(1, img.naturalWidth || 960);
  const targetH = Math.max(820, Math.round((img.naturalHeight || 1280) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for offline scanning.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const frame = detectRegisterFrameBounds(imageData.data, targetW, targetH);

  // Decode 16-bit header barcode strip at y = 0.075 across x = 0.08..0.92
  const headerBits: number[] = [];
  const bitCellW = (0.84 * frame.width) / 16;
  const bitY = frame.top + frame.height * 0.075;
  const bitRadius = Math.max(3, Math.min(bitCellW * 0.25, frame.height * 0.011));

  for (let i = 0; i < 16; i++) {
    const bitX = frame.left + frame.width * 0.08 + bitCellW * (i + 0.5);
    const darkness = sampleRegionDarkness(
      imageData.data,
      targetW,
      targetH,
      bitX,
      bitY,
      bitRadius
    );
    headerBits.push(darkness > 0.48 ? 1 : 0);
  }

  const decodedHeader = decodeHeaderBits(headerBits);
  const barcodeValid = frame.fiducialsFound && decodedHeader.valid;

  // Auto-identify Class & Subject from OMR & Subjective databases
  const autoContext = detectClassAndSubjectFromDatabases({
    sources,
    opticalClassIndex: barcodeValid && !overrideClassId ? decodedHeader.classIndex : null,
    opticalSubjectIndex: barcodeValid && !overrideSubject ? decodedHeader.subjectIndex : null,
    opticalMaxScore: barcodeValid && !overrideMaxScore ? decodedHeader.maxScore : null,
    fileNameHint,
    fallbackClassId: overrideClassId,
  });

  if (overrideClassId) {
    const forced = sources.rosters.find((r) => r.id === overrideClassId);
    if (forced) {
      autoContext.classId = forced.id;
      autoContext.className = forced.className;
      autoContext.section = forced.section;
      autoContext.classLabel = formatClassSectionLabel(forced);
    }
  }
  if (overrideSubject) {
    autoContext.subject = overrideSubject;
    const found = REGISTER_SUBJECT_CATALOG.find(
      (s) => s.label.toLowerCase() === overrideSubject.toLowerCase()
    );
    autoContext.subjectCode = found ? found.code : overrideSubject.slice(0, 3).toUpperCase();
    autoContext.assessmentTitle = `${autoContext.subject} Periodic Test`;
  }
  if (overrideMaxScore && overrideMaxScore > 0) {
    autoContext.maxTestScore = overrideMaxScore;
  }

  const targetRoster =
    sources.rosters.find((r) => r.id === autoContext.classId) || sources.rosters[0];
  const rosterStudents = targetRoster
    ? [...targetRoster.students].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber))
    : [];

  const rowCount = Math.max(1, rosterStudents.length);
  const gridTop = frame.top + frame.height * 0.165;
  const gridBottom = frame.top + frame.height * 0.945;
  const rowStep = (gridBottom - gridTop) / rowCount;
  const bubbleRadius = Math.max(4, Math.min(frame.width * 0.011, rowStep * 0.24));

  // Draw clean visual verification overlay directly onto a clone canvas
  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = targetW;
  overlayCanvas.height = targetH;
  const octx = overlayCanvas.getContext('2d');
  if (octx) {
    octx.drawImage(canvas, 0, 0);
    octx.strokeStyle = barcodeValid ? '#059669' : '#d97706';
    octx.lineWidth = 3;
    octx.strokeRect(frame.left, frame.top, frame.width, frame.height);
  }

  const rows: ScannedRegisterStudentRow[] = rosterStudents.map((student, idx) => {
    const rowCy = gridTop + rowStep * (idx + 0.5);

    // 1. Attendance Bubbles (P / A / L)
    const attScores = GRID_COLUMNS.att.map((col) => {
      const cx = frame.left + frame.width * col.x;
      const darkness = sampleRegionDarkness(
        imageData.data,
        targetW,
        targetH,
        cx,
        rowCy,
        bubbleRadius
      );
      return { ...col, cx, darkness };
    });
    attScores.sort((a, b) => b.darkness - a.darkness);
    const attWinner = attScores[0];
    const attRunnerUp = attScores[1];
    const attMargin = attWinner.darkness - attRunnerUp.darkness;
    const hasStrongAttMark = attWinner.darkness > 0.36 && attMargin > 0.08;

    const attendance: AttendanceStatus = hasStrongAttMark ? attWinner.status : 'PRESENT';

    // 2. Homework Bubbles (DONE / PARTIAL / MISSING)
    const hwScores = GRID_COLUMNS.hw.map((col) => {
      const cx = frame.left + frame.width * col.x;
      const darkness = sampleRegionDarkness(
        imageData.data,
        targetW,
        targetH,
        cx,
        rowCy,
        bubbleRadius
      );
      return { ...col, cx, darkness };
    });
    hwScores.sort((a, b) => b.darkness - a.darkness);
    const hwWinner = hwScores[0];
    const hwMargin = hwWinner.darkness - hwScores[1].darkness;
    const hasStrongHwMark = hwWinner.darkness > 0.36 && hwMargin > 0.08;
    const homework: HomeworkStatus = hasStrongHwMark
      ? hwWinner.status
      : attendance === 'ABSENT'
      ? 'MISSING'
      : 'DONE';

    // 3. Periodic Test Score Bubbles (5 bands)
    const testScores = GRID_COLUMNS.score.map((col) => {
      const cx = frame.left + frame.width * col.x;
      const darkness = sampleRegionDarkness(
        imageData.data,
        targetW,
        targetH,
        cx,
        rowCy,
        bubbleRadius
      );
      return { ...col, cx, darkness };
    });
    testScores.sort((a, b) => b.darkness - a.darkness);
    const scoreWinner = testScores[0];
    const scoreMargin = scoreWinner.darkness - testScores[1].darkness;
    const hasStrongScoreMark = scoreWinner.darkness > 0.36 && scoreMargin > 0.07;
    const periodicScore =
      hasStrongScoreMark && attendance !== 'ABSENT'
        ? Math.round(scoreWinner.ratio * autoContext.maxTestScore)
        : null;

    const confidence = barcodeValid
      ? Math.min(99, Math.round(78 + (hasStrongAttMark ? 12 : 0) + (hasStrongHwMark ? 9 : 0)))
      : Math.min(82, Math.round(62 + (hasStrongAttMark ? 14 : 0) + (hasStrongScoreMark ? 6 : 0)));

    // Draw overlay rings for detected marks
    if (octx) {
      if (hasStrongAttMark) {
        octx.strokeStyle =
          attendance === 'PRESENT' ? '#059669' : attendance === 'ABSENT' ? '#dc2626' : '#d97706';
        octx.lineWidth = 3;
        octx.beginPath();
        octx.arc(attWinner.cx, rowCy, bubbleRadius + 3, 0, Math.PI * 2);
        octx.stroke();
      }
      if (hasStrongHwMark) {
        octx.strokeStyle =
          homework === 'DONE' ? '#0284c7' : homework === 'PARTIAL' ? '#d97706' : '#dc2626';
        octx.lineWidth = 2.5;
        octx.beginPath();
        octx.arc(hwWinner.cx, rowCy, bubbleRadius + 3, 0, Math.PI * 2);
        octx.stroke();
      }
      if (hasStrongScoreMark && periodicScore !== null) {
        octx.strokeStyle = '#4f46e5';
        octx.lineWidth = 2.5;
        octx.beginPath();
        octx.arc(scoreWinner.cx, rowCy, bubbleRadius + 3, 0, Math.PI * 2);
        octx.stroke();
      }
    }

    return {
      studentId: student.id,
      rollNumber: formatRollDigits(student.rollNumber, targetRoster?.rollDigits || 2),
      studentName: student.name,
      attendance,
      homework,
      periodicScore,
      maxScore: autoContext.maxTestScore,
      confidence,
      matchedFromRoster: true,
      needsReview: !barcodeValid || (!hasStrongAttMark && !hasStrongHwMark),
    };
  });

  const summary = summarizeScannedRows(rows);

  return {
    scanId: `regscan_${Date.now().toString(36)}`,
    scannedAt: new Date().toISOString(),
    date,
    mode: barcodeValid ? 'OPTICAL_BARCODE_OFFLINE' : 'DATABASE_CONTEXT_OFFLINE',
    context: autoContext,
    rows,
    overlayPreviewDataUrl: overlayCanvas.toDataURL('image/jpeg', 0.85),
    summary,
  };
}

export function summarizeScannedRows(
  rows: ScannedRegisterStudentRow[]
): OfflineRegisterScanResult['summary'] {
  const presentCount = rows.filter((r) => r.attendance === 'PRESENT').length;
  const absentCount = rows.filter((r) => r.attendance === 'ABSENT').length;
  const lateCount = rows.filter((r) => r.attendance === 'LATE').length;
  const homeworkDoneCount = rows.filter((r) => r.homework === 'DONE').length;
  const homeworkMissingCount = rows.filter((r) => r.homework === 'MISSING').length;
  const scoredRows = rows.filter((r) => typeof r.periodicScore === 'number' && r.maxScore > 0);
  const averageScorePercent =
    scoredRows.length > 0
      ? Math.round(
          (scoredRows.reduce(
            (sum, r) => sum + ((r.periodicScore || 0) / Math.max(1, r.maxScore)) * 100,
            0
          ) /
            scoredRows.length) *
            10
        ) / 10
      : null;
  const averageConfidence =
    rows.length > 0
      ? Math.round(rows.reduce((sum, r) => sum + r.confidence, 0) / rows.length)
      : 0;

  return {
    totalStudents: rows.length,
    presentCount,
    absentCount,
    lateCount,
    homeworkDoneCount,
    homeworkMissingCount,
    scoredCount: scoredRows.length,
    averageScorePercent,
    averageConfidence,
  };
}

/**
 * Generates a realistic synthetic filled optical register sheet image (Canvas -> DataURL)
 * for instant 1-tap offline optical verification & demonstration without needing a physical printer.
 */
export function renderSyntheticFilledRegisterDataUrl(params: {
  rosters: OmrClassSection[];
  classId: string;
  subjectCode: string;
  maxScore: number;
  date: string;
}): string {
  const { rosters, classId, subjectCode, maxScore, date } = params;
  const classIndex = Math.max(
    0,
    rosters.findIndex((r) => r.id === classId)
  );
  const roster = rosters[classIndex] || rosters[0];
  const subjectIndex = Math.max(
    0,
    REGISTER_SUBJECT_CATALOG.findIndex((s) => s.code === subjectCode)
  );
  const subjectMeta = REGISTER_SUBJECT_CATALOG[subjectIndex] || REGISTER_SUBJECT_CATALOG[0];

  const students = roster
    ? [...roster.students].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber))
    : [];

  const W = 960;
  const H = 1320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Frame bounds
  const fLeft = 48;
  const fTop = 48;
  const fW = W - 96;
  const fH = H - 96;

  // 4 Black corner fiducial squares
  const fidSize = 26;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(fLeft - fidSize / 2, fTop - fidSize / 2, fidSize, fidSize);
  ctx.fillRect(fLeft + fW - fidSize / 2, fTop - fidSize / 2, fidSize, fidSize);
  ctx.fillRect(fLeft - fidSize / 2, fTop + fH - fidSize / 2, fidSize, fidSize);
  ctx.fillRect(fLeft + fW - fidSize / 2, fTop + fH - fidSize / 2, fidSize, fidSize);

  // Outer light border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fLeft, fTop, fW, fH);

  // Title header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(
    `SAHAYATA HUB · OFFLINE ATTENDANCE & PERIODIC SCORE REGISTER`,
    fLeft + 24,
    fTop + 34
  );
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px sans-serif';
  ctx.fillText(
    `Class: ${roster ? formatClassSectionLabel(roster) : 'Class 10 - A'}   |   Subject: ${
      subjectMeta.label
    } (${subjectMeta.code})   |   Date: ${date}   |   Max Score: ${maxScore}`,
    fLeft + 24,
    fTop + 56
  );

  // 16-bit Optical Barcode Strip at y = 0.075 across x = 0.08..0.92
  const bits = encodeHeaderBits(classIndex, subjectIndex, maxScore, students.length);
  const bitCellW = (0.84 * fW) / 16;
  const bitY = fTop + fH * 0.075;
  const bitH = 22;

  for (let i = 0; i < 16; i++) {
    const bx = fLeft + fW * 0.08 + i * bitCellW;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 2, bitY - bitH / 2, bitCellW - 4, bitH);
    if (bits[i] === 1) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bx + 4, bitY - bitH / 2 + 2, bitCellW - 8, bitH - 4);
    }
  }

  // Column Header Row
  const headerY = fTop + fH * 0.135;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(fLeft + 10, headerY - 18, fW - 20, 32);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('ROLL & STUDENT NAME', fLeft + 20, headerY + 3);
  ctx.fillText('ATTENDANCE (P / A / L)', fLeft + fW * 0.405, headerY + 3);
  ctx.fillText('HOMEWORK (D / H / X)', fLeft + fW * 0.585, headerY + 3);
  ctx.fillText(`TEST SCORE (/${maxScore})`, fLeft + fW * 0.77, headerY + 3);

  // Student Rows
  const gridTop = fTop + fH * 0.165;
  const gridBottom = fTop + fH * 0.945;
  const rowStep = (gridBottom - gridTop) / Math.max(1, students.length);
  const bubbleR = Math.max(6, Math.min(11, rowStep * 0.25));

  students.forEach((student, idx) => {
    const cy = gridTop + rowStep * (idx + 0.5);

    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(fLeft + 10, cy - rowStep / 2, fW - 20, rowStep);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(formatRollDigits(student.rollNumber, roster?.rollDigits || 2), fLeft + 20, cy + 4);
    ctx.font = '600 13px sans-serif';
    ctx.fillText(student.name.slice(0, 26), fLeft + 62, cy + 4);

    // Deterministic realistic classroom pattern so some students are flagged for Early Intervention
    const hash = (idx * 37 + classIndex * 13 + subjectIndex * 7) % 10;
    const chosenAtt: AttendanceStatus =
      hash === 1 || hash === 6 ? 'ABSENT' : hash === 4 ? 'LATE' : 'PRESENT';
    const chosenHw: HomeworkStatus =
      chosenAtt === 'ABSENT'
        ? 'MISSING'
        : hash === 2 || hash === 8
        ? 'MISSING'
        : hash === 4 || hash === 7
        ? 'PARTIAL'
        : 'DONE';
    const chosenScoreBand =
      chosenAtt === 'ABSENT'
        ? -1
        : hash === 2
        ? 0
        : hash === 4 || hash === 8
        ? 1
        : hash === 7
        ? 2
        : hash === 0 || hash === 5
        ? 4
        : 3;

    // Draw Attendance Bubbles
    GRID_COLUMNS.att.forEach((col) => {
      const cx = fLeft + fW * col.x;
      ctx.beginPath();
      ctx.arc(cx, cy, bubbleR, 0, Math.PI * 2);
      if (col.status === chosenAtt) {
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(col.label, cx, cy + 3);
        ctx.textAlign = 'left';
      }
    });

    // Draw Homework Bubbles
    GRID_COLUMNS.hw.forEach((col) => {
      const cx = fLeft + fW * col.x;
      ctx.beginPath();
      ctx.arc(cx, cy, bubbleR, 0, Math.PI * 2);
      if (col.status === chosenHw) {
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(col.label, cx, cy + 3);
        ctx.textAlign = 'left';
      }
    });

    // Draw Score Band Bubbles
    GRID_COLUMNS.score.forEach((col) => {
      const cx = fLeft + fW * col.x;
      ctx.beginPath();
      ctx.arc(cx, cy, bubbleR, 0, Math.PI * 2);
      if (col.bandIndex === chosenScoreBand) {
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(Math.round(col.ratio * maxScore)), cx, cy + 3);
        ctx.textAlign = 'left';
      }
    });
  });

  return canvas.toDataURL('image/png');
}

/**
 * Generates a print-ready A4 HTML sheet for the exact optical register layout above,
 * allowing teachers to print registers for their class & subject and scan them 100% offline.
 */
export function openPrintableOpticalRegisterSheet(params: {
  rosters: OmrClassSection[];
  classId: string;
  subjectCode: string;
  maxScore: number;
  date: string;
  lang: Language;
}): void {
  const { rosters, classId, subjectCode, maxScore, date } = params;
  const classIndex = Math.max(
    0,
    rosters.findIndex((r) => r.id === classId)
  );
  const roster = rosters[classIndex] || rosters[0];
  if (!roster) return;

  const subjectIndex = Math.max(
    0,
    REGISTER_SUBJECT_CATALOG.findIndex((s) => s.code === subjectCode)
  );
  const subjectMeta = REGISTER_SUBJECT_CATALOG[subjectIndex] || REGISTER_SUBJECT_CATALOG[0];
  const students = [...roster.students].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
  const bits = encodeHeaderBits(classIndex, subjectIndex, maxScore, students.length);

  const bitCellsHtml = bits
    .map(
      (b) =>
        `<div style="flex:1;height:18px;border:1px solid #94a3b8;background:${
          b === 1 ? '#0f172a' : '#ffffff'
        };"></div>`
    )
    .join('');

  const rowsHtml = students
    .map((s, idx) => {
      const roll = formatRollDigits(s.rollNumber, roster.rollDigits || 2);
      const scoreLabels = SCORE_BAND_RATIOS.map((r) => Math.round(r * maxScore));
      return `
        <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
          <td style="padding:5px 8px;font-family:monospace;font-weight:700;width:54px;">${roll}</td>
          <td style="padding:5px 8px;font-weight:600;">${s.name}</td>
          <td style="padding:5px 4px;text-align:center;">
            <span class="bubble">P</span>
            <span class="bubble">A</span>
            <span class="bubble">L</span>
          </td>
          <td style="padding:5px 4px;text-align:center;">
            <span class="bubble">D</span>
            <span class="bubble">H</span>
            <span class="bubble">X</span>
          </td>
          <td style="padding:5px 4px;text-align:center;">
            ${scoreLabels.map((v) => `<span class="bubble">${v}</span>`).join('')}
          </td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Offline Optical Attendance Register - ${formatClassSectionLabel(roster)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; }
    .frame { position: relative; border: 1.5px solid #cbd5e1; padding: 18px 20px; min-height: 265mm; box-sizing: border-box; }
    .fid { position: absolute; width: 16px; height: 16px; background: #0f172a; }
    .tl { top: -8px; left: -8px; } .tr { top: -8px; right: -8px; }
    .bl { bottom: -8px; left: -8px; } .br { bottom: -8px; right: -8px; }
    .bubble { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 9999px; border: 1.5px solid #475569; font-size: 9px; font-weight: 700; color: #475569; margin: 0 3px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th { background: #f1f5f9; border-bottom: 1.5px solid #94a3b8; padding: 7px 6px; text-align: left; font-size: 11px; }
    td { border-bottom: 1px solid #e2e8f0; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="padding:10px 16px;background:#0f172a;color:#fff;display:flex;justify-content:space-between;align-items:center;">
    <span>School Sahayak Offline Optical Register · Darken bubbles completely with black/blue pen</span>
    <button onclick="window.print()" style="background:#059669;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;">Print A4 Register</button>
  </div>
  <div class="frame">
    <div class="fid tl"></div><div class="fid tr"></div><div class="fid bl"></div><div class="fid br"></div>
    <h2 style="margin:0 0 4px 0;font-size:16px;">SAHAYATA SMART SCHOOL · OFFLINE ATTENDANCE & PERIODIC SCORE REGISTER</h2>
    <p style="margin:0 0 10px 0;font-size:12px;color:#475569;">
      <strong>Class:</strong> ${formatClassSectionLabel(roster)} &nbsp;|&nbsp;
      <strong>Subject:</strong> ${subjectMeta.label} (${subjectMeta.code}) &nbsp;|&nbsp;
      <strong>Date:</strong> ${date} &nbsp;|&nbsp;
      <strong>Max Test Score:</strong> ${maxScore}
    </p>
    <div style="display:flex;gap:3px;margin:8px 24px 12px 24px;" title="Offline Auto-ID Barcode">${bitCellsHtml}</div>
    <table>
      <thead>
        <tr>
          <th>Roll</th>
          <th>Student Name</th>
          <th style="text-align:center;">Attendance (P/A/L)</th>
          <th style="text-align:center;">Homework (D/H/X)</th>
          <th style="text-align:center;">Periodic Score (/${maxScore})</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <p style="margin-top:12px;font-size:10px;color:#64748b;">
      Legend: P = Present, A = Absent, L = Late | Homework: D = Done, H = Half/Partial, X = Missing | Darken the nearest Periodic Test score bubble for instant offline scan mapping.
    </p>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 60_000);
    }
  };
}
