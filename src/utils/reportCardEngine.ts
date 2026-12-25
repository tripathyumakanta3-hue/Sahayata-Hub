import * as XLSX from 'xlsx-js-style';
import { broadcastEcosystemSync } from './schoolMasterSync';

export type SubjectCode = 'FLO' | 'SLE' | 'TLHS' | 'MTH' | 'GSC' | 'SSC';

export type GradeCode = 'A1' | 'A2' | 'B1' | 'B2' | 'C' | 'D' | 'E' | 'F';

export interface SubjectMeta {
  code: SubjectCode;
  shortLabel: string;
  fullName: string;
  odiaName: string;
}

export const SUBJECT_LIST: readonly SubjectMeta[] = [
  { code: 'FLO', shortLabel: 'FLO', fullName: 'First Language (Odia)', odiaName: 'ପ୍ରଥମ ଭାଷା (ଓଡ଼ିଆ)' },
  { code: 'SLE', shortLabel: 'SLE', fullName: 'Second Language (English)', odiaName: 'ଦ୍ୱିତୀୟ ଭାଷା (ଇଂରାଜୀ)' },
  { code: 'TLHS', shortLabel: 'TLH/S', fullName: 'Third Language (Hindi / Sanskrit)', odiaName: 'ତୃତୀୟ ଭାଷା (ହିନ୍ଦୀ / ସଂସ୍କୃତ)' },
  { code: 'MTH', shortLabel: 'MTH', fullName: 'Mathematics', odiaName: 'ଗଣିତ' },
  { code: 'GSC', shortLabel: 'GSC', fullName: 'General Science', odiaName: 'ସାଧାରଣ ବିଜ୍ଞାନ' },
  { code: 'SSC', shortLabel: 'SSC', fullName: 'Social Science', odiaName: 'ସାମାଜିକ ବିଜ୍ଞାନ' },
] as const;

export interface GradeBand {
  grade: GradeCode;
  rangeLabel: string;
  min: number;
  max: number;
  remark: string;
}

export const GRADE_SCALE: readonly GradeBand[] = [
  { grade: 'A1', rangeLabel: '90 – 100', min: 90, max: 100, remark: 'Outstanding' },
  { grade: 'A2', rangeLabel: '80 – 89', min: 80, max: 89.99, remark: 'Excellent' },
  { grade: 'B1', rangeLabel: '70 – 79', min: 70, max: 79.99, remark: 'Very Good' },
  { grade: 'B2', rangeLabel: '60 – 69', min: 60, max: 69.99, remark: 'Good' },
  { grade: 'C', rangeLabel: '50 – 59', min: 50, max: 59.99, remark: 'Average' },
  { grade: 'D', rangeLabel: '41 – 49', min: 41, max: 49.99, remark: 'Fair' },
  { grade: 'E', rangeLabel: '33 – 40', min: 33, max: 40.99, remark: 'Needs Attention' },
  { grade: 'F', rangeLabel: 'Below 33', min: 0, max: 32.99, remark: 'Needs Attention' },
] as const;

export function computeGrade(scoreOutOf100: number): { grade: GradeCode; remark: string } {
  const s = Number.isFinite(scoreOutOf100) ? scoreOutOf100 : 0;
  if (s >= 90) return { grade: 'A1', remark: 'Outstanding' };
  if (s >= 80) return { grade: 'A2', remark: 'Excellent' };
  if (s >= 70) return { grade: 'B1', remark: 'Very Good' };
  if (s >= 60) return { grade: 'B2', remark: 'Good' };
  if (s >= 50) return { grade: 'C', remark: 'Average' };
  if (s >= 41) return { grade: 'D', remark: 'Fair' };
  if (s >= 33) return { grade: 'E', remark: 'Needs Attention' };
  return { grade: 'F', remark: 'Needs Attention' };
}

/**
 * Exact Final Subject Marks formula:
 * Final Marks (out of 100) = Math.ceil((Annual_Marks / 100) * 80 + IA_Marks)
 */
export function computeFinalSubjectMarks(annualMarks: number | null, iaMarks: number | null): number {
  const ann = annualMarks !== null && Number.isFinite(annualMarks) ? Math.max(0, Math.min(100, annualMarks)) : 0;
  const ia = iaMarks !== null && Number.isFinite(iaMarks) ? Math.max(0, Math.min(20, iaMarks)) : 0;
  return Math.min(100, Math.ceil((ann / 100) * 80 + ia));
}

export interface SchoolMetadata {
  schoolName: string;
  address: string;
  phone: string;
  email: string;
  academicYear: string;
  className: string;
  section: string;
  classTeacher: string;
  principalName: string;
  promotedToClass: string;
  totalWorkingDays: number;
  hyWorkingDays: number;
  annualWorkingDays: number;
  logoDataUrl: string | null;
}

export interface SubjectMarkDetail {
  hyMarks: number | null;
  hyAbsent: boolean;
  hyPercent: number;
  hyGrade: GradeCode;
  hyRemark: string;
  annualMarks: number | null;
  annualAbsent: boolean;
  annualPercent: number;
  annualGrade: GradeCode;
  annualRemark: string;
  iaMarks: number | null;
  iaAbsent: boolean;
  iaPercent: number;
  iaGrade: GradeCode;
  finalMarks: number;
  finalPercent: number;
  finalGrade: GradeCode;
  finalRemark: string;
  passed: boolean;
}

export interface StudentResult {
  rollNo: string;
  name: string;
  classDiv: string;
  grNumber: string;
  codeOfConduct: string;
  attendanceHy: number | null;
  attendanceAnnual: number | null;
  attendanceTotal: number | null;
  workingDaysTotal: number | null;
  subjects: Record<SubjectCode, SubjectMarkDetail>;
  hyTotal: number;
  hyPercent: number;
  hyGrade: GradeCode;
  hyRemark: string;
  annualTotal: number;
  annualPercent: number;
  annualGrade: GradeCode;
  annualRemark: string;
  iaTotal: number;
  iaPercent: number;
  iaGrade: GradeCode;
  finalTotal: number;
  finalPercent: number;
  finalGrade: GradeCode;
  finalRemark: string;
  appeared: boolean;
  failedSubjects: SubjectCode[];
  isPass: boolean;
  rank: number;
}

export interface ParsedWorkbookData {
  fileName: string;
  uploadedAt: string;
  detectedSheets: string[];
  metadata: SchoolMetadata;
  students: StudentResult[];
  warnings: string[];
}

export interface SubjectAnalyticsRow {
  code: SubjectCode;
  shortLabel: string;
  fullName: string;
  appearedCount: number;
  hyMean: number;
  annualMean: number;
  iaMean: number;
  finalMean: number;
  highestFinal: number;
  lowestFinal: number;
  passCount: number;
  passPercent: number;
}

export interface ClassAnalyticsSummary {
  totalStudents: number;
  appearedCount: number;
  passCount: number;
  failCount: number;
  passPercent: number;
  classMeanPercent: number;
  classMeanTotal: number;
  highestStudent: StudentResult | null;
  lowestStudent: StudentResult | null;
  subjectStats: SubjectAnalyticsRow[];
  gradeDistribution: { grade: GradeCode; remark: string; count: number; percent: number }[];
  meritList: StudentResult[];
  remedialList: StudentResult[];
}

export const STORAGE_KEY_REPORT_CARD = 'sahayata_hub_report_card_v1';

export function deriveNextClass(className: string): string {
  const cleaned = (className || '').trim();
  if (!cleaned) return 'Class 10';

  const romanMap: Record<string, string> = {
    I: 'II',
    II: 'III',
    III: 'IV',
    IV: 'V',
    V: 'VI',
    VI: 'VII',
    VII: 'VIII',
    VIII: 'IX',
    IX: 'X',
    X: 'XI',
    XI: 'XII',
  };

  const numMatch = cleaned.match(/(\d+)/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= 11) {
      return cleaned.replace(numMatch[1], String(n + 1));
    }
    return `Class ${n + 1}`;
  }

  const upper = cleaned.toUpperCase();
  for (const [rom, nextRom] of Object.entries(romanMap)) {
    const re = new RegExp(`\\b${rom}\\b`);
    if (re.test(upper)) {
      return cleaned.replace(new RegExp(`\\b${rom}\\b`, 'i'), nextRom);
    }
  }

  return 'Class 10';
}

export function buildSubjectDetail(
  hyRaw: { val: number | null; absent: boolean },
  annRaw: { val: number | null; absent: boolean },
  iaRaw: { val: number | null; absent: boolean }
): SubjectMarkDetail {
  const hyMarks = hyRaw.val !== null ? Math.max(0, Math.min(100, hyRaw.val)) : null;
  const annualMarks = annRaw.val !== null ? Math.max(0, Math.min(100, annRaw.val)) : null;
  const iaMarks = iaRaw.val !== null ? Math.max(0, Math.min(20, iaRaw.val)) : null;

  const hyPercent = hyMarks ?? 0;
  const hyG = computeGrade(hyPercent);

  const annualPercent = annualMarks ?? 0;
  const annualG = computeGrade(annualPercent);

  const iaPercent = iaMarks !== null ? Number(((iaMarks / 20) * 100).toFixed(1)) : 0;
  const iaG = computeGrade(iaPercent);

  const finalMarks = computeFinalSubjectMarks(annualMarks, iaMarks);
  const finalPercent = finalMarks;
  const finalG = computeGrade(finalMarks);

  return {
    hyMarks,
    hyAbsent: hyRaw.absent,
    hyPercent,
    hyGrade: hyG.grade,
    hyRemark: hyG.remark,
    annualMarks,
    annualAbsent: annRaw.absent,
    annualPercent,
    annualGrade: annualG.grade,
    annualRemark: annualG.remark,
    iaMarks,
    iaAbsent: iaRaw.absent,
    iaPercent,
    iaGrade: iaG.grade,
    finalMarks,
    finalPercent,
    finalGrade: finalG.grade,
    finalRemark: finalG.remark,
    passed: finalMarks >= 33,
  };
}

export function finalizeStudentsList(rawStudents: Omit<StudentResult, 'rank'>[]): StudentResult[] {
  // Sort by Roll No numerically where possible for display order
  const sortedByRoll = [...rawStudents].sort((a, b) => {
    const na = parseFloat(a.rollNo.replace(/[^0-9.]/g, ''));
    const nb = parseFloat(b.rollNo.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true });
  });

  // Compute competition ranks among appeared students based on finalTotal
  const appearedSorted = [...sortedByRoll]
    .filter((s) => s.appeared)
    .sort((a, b) => {
      if (b.finalTotal !== a.finalTotal) return b.finalTotal - a.finalTotal;
      if (b.annualTotal !== a.annualTotal) return b.annualTotal - a.annualTotal;
      return b.hyTotal - a.hyTotal;
    });

  const rankByRoll = new Map<string, number>();
  let currentRank = 0;
  let lastScore = -1;
  appearedSorted.forEach((student, idx) => {
    if (student.finalTotal !== lastScore) {
      currentRank = idx + 1;
      lastScore = student.finalTotal;
    }
    rankByRoll.set(student.rollNo, currentRank);
  });

  return sortedByRoll.map((s) => ({
    ...s,
    rank: s.appeared ? rankByRoll.get(s.rollNo) ?? 0 : 0,
  }));
}

export function buildStudentResult(input: {
  rollNo: string;
  name: string;
  classDiv: string;
  grNumber: string;
  codeOfConduct: string;
  attendanceHy: number | null;
  attendanceAnnual: number | null;
  attendanceTotal: number | null;
  workingDaysTotal: number | null;
  subjects: Record<SubjectCode, SubjectMarkDetail>;
}): Omit<StudentResult, 'rank'> {
  let hyTotal = 0;
  let annualTotal = 0;
  let iaTotal = 0;
  let finalTotal = 0;
  let hasAnyMark = false;
  const failedSubjects: SubjectCode[] = [];

  for (const subj of SUBJECT_LIST) {
    const d = input.subjects[subj.code];
    if (d.hyMarks !== null || d.annualMarks !== null || d.iaMarks !== null) {
      hasAnyMark = true;
    }
    hyTotal += d.hyMarks ?? 0;
    annualTotal += d.annualMarks ?? 0;
    iaTotal += d.iaMarks ?? 0;
    finalTotal += d.finalMarks;
    if (d.finalMarks < 33) {
      failedSubjects.push(subj.code);
    }
  }

  const hyPercent = Number(((hyTotal / 600) * 100).toFixed(2));
  const annualPercent = Number(((annualTotal / 600) * 100).toFixed(2));
  const iaPercent = Number(((iaTotal / 120) * 100).toFixed(2));
  const finalPercent = Number(((finalTotal / 600) * 100).toFixed(2));

  const hyG = computeGrade(hyPercent);
  const annualG = computeGrade(annualPercent);
  const iaG = computeGrade(iaPercent);
  const finalG = computeGrade(finalPercent);

  const computedAttTotal =
    input.attendanceTotal !== null
      ? input.attendanceTotal
      : input.attendanceHy !== null || input.attendanceAnnual !== null
      ? (input.attendanceHy ?? 0) + (input.attendanceAnnual ?? 0)
      : null;

  return {
    ...input,
    attendanceTotal: computedAttTotal,
    hyTotal: Number(hyTotal.toFixed(1)),
    hyPercent,
    hyGrade: hyG.grade,
    hyRemark: hyG.remark,
    annualTotal: Number(annualTotal.toFixed(1)),
    annualPercent,
    annualGrade: annualG.grade,
    annualRemark: annualG.remark,
    iaTotal: Number(iaTotal.toFixed(1)),
    iaPercent,
    iaGrade: iaG.grade,
    finalTotal,
    finalPercent,
    finalGrade: finalG.grade,
    finalRemark: finalG.remark,
    appeared: hasAnyMark,
    failedSubjects,
    isPass: hasAnyMark && failedSubjects.length === 0,
  };
}

export function computeClassAnalytics(students: StudentResult[]): ClassAnalyticsSummary {
  const totalStudents = students.length;
  const appeared = students.filter((s) => s.appeared);
  const appearedCount = appeared.length;
  const passCount = appeared.filter((s) => s.isPass).length;
  const failCount = appearedCount - passCount;
  const passPercent = appearedCount > 0 ? Number(((passCount / appearedCount) * 100).toFixed(1)) : 0;

  const classMeanTotal =
    appearedCount > 0
      ? Number((appeared.reduce((sum, s) => sum + s.finalTotal, 0) / appearedCount).toFixed(1))
      : 0;
  const classMeanPercent =
    appearedCount > 0
      ? Number((appeared.reduce((sum, s) => sum + s.finalPercent, 0) / appearedCount).toFixed(1))
      : 0;

  const meritList = [...appeared].sort((a, b) => {
    if (b.finalTotal !== a.finalTotal) return b.finalTotal - a.finalTotal;
    if (b.annualTotal !== a.annualTotal) return b.annualTotal - a.annualTotal;
    return a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true });
  });

  const highestStudent = meritList.length > 0 ? meritList[0] : null;
  const lowestStudent = meritList.length > 0 ? meritList[meritList.length - 1] : null;

  const subjectStats: SubjectAnalyticsRow[] = SUBJECT_LIST.map((subj) => {
    const valid = appeared;
    const n = valid.length;
    if (n === 0) {
      return {
        code: subj.code,
        shortLabel: subj.shortLabel,
        fullName: subj.fullName,
        appearedCount: 0,
        hyMean: 0,
        annualMean: 0,
        iaMean: 0,
        finalMean: 0,
        highestFinal: 0,
        lowestFinal: 0,
        passCount: 0,
        passPercent: 0,
      };
    }

    const hySum = valid.reduce((acc, s) => acc + (s.subjects[subj.code].hyMarks ?? 0), 0);
    const annSum = valid.reduce((acc, s) => acc + (s.subjects[subj.code].annualMarks ?? 0), 0);
    const iaSum = valid.reduce((acc, s) => acc + (s.subjects[subj.code].iaMarks ?? 0), 0);
    const finalScores = valid.map((s) => s.subjects[subj.code].finalMarks);
    const finalSum = finalScores.reduce((a, b) => a + b, 0);
    const subPass = finalScores.filter((m) => m >= 33).length;

    return {
      code: subj.code,
      shortLabel: subj.shortLabel,
      fullName: subj.fullName,
      appearedCount: n,
      hyMean: Number((hySum / n).toFixed(1)),
      annualMean: Number((annSum / n).toFixed(1)),
      iaMean: Number((iaSum / n).toFixed(1)),
      finalMean: Number((finalSum / n).toFixed(1)),
      highestFinal: Math.max(...finalScores),
      lowestFinal: Math.min(...finalScores),
      passCount: subPass,
      passPercent: Number(((subPass / n) * 100).toFixed(1)),
    };
  });

  const gradeDistribution = GRADE_SCALE.map((band) => {
    const count = appeared.filter((s) => s.finalGrade === band.grade).length;
    return {
      grade: band.grade,
      remark: band.remark,
      count,
      percent: appearedCount > 0 ? Number(((count / appearedCount) * 100).toFixed(1)) : 0,
    };
  });

  const remedialList = appeared
    .filter((s) => s.failedSubjects.length > 0)
    .sort((a, b) => b.failedSubjects.length - a.failedSubjects.length || a.finalTotal - b.finalTotal);

  return {
    totalStudents,
    appearedCount,
    passCount,
    failCount,
    passPercent,
    classMeanPercent,
    classMeanTotal,
    highestStudent,
    lowestStudent,
    subjectStats,
    gradeDistribution,
    meritList,
    remedialList,
  };
}

/* -------------------------------------------------------------------------- */
/* EXCEL WORKBOOK PARSING (MULTI-ROW MERGED HEADER & MULTI-SHEET RESILIENT)   */
/* -------------------------------------------------------------------------- */

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function parseMarkCell(val: unknown): { val: number | null; absent: boolean } {
  if (val === null || val === undefined || val === '') {
    return { val: null, absent: false };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { val: null, absent: false };
    return { val: Number(val.toFixed(2)), absent: false };
  }
  const s = String(val).trim().toUpperCase();
  if (!s || s === '-' || s === '--' || s === 'N/A' || s === 'NA') {
    return { val: null, absent: false };
  }
  if (s === 'AB' || s === 'ABS' || s === 'ABSENT' || s === 'A') {
    return { val: 0, absent: true };
  }
  const num = Number(s.replace(/[^0-9.-]/g, ''));
  if (Number.isFinite(num)) {
    return { val: Number(num.toFixed(2)), absent: false };
  }
  return { val: null, absent: false };
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  const s = String(val).trim();
  if (!s) return null;
  // Handle "168/190" -> extract 168
  const slashMatch = s.match(/^(\d+(?:\.\d+)?)\s*\//);
  if (slashMatch) return Math.round(Number(slashMatch[1]));
  const num = Number(s.replace(/[^0-9.]/g, ''));
  return Number.isFinite(num) ? Math.round(num) : null;
}

function parseWorkingDaysFromAttendanceString(val: unknown): number | null {
  if (typeof val !== 'string') return null;
  const slashMatch = val.trim().match(/\/\s*(\d+)/);
  if (slashMatch) return Number(slashMatch[1]);
  return null;
}

function buildExpandedSheetGrid(sheet: XLSX.WorkSheet): {
  rawGrid: unknown[][];
  mergedHeaderGrid: string[][];
  maxCols: number;
} {
  const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  let maxCols = 0;
  for (const row of rawGrid) {
    if (Array.isArray(row) && row.length > maxCols) {
      maxCols = row.length;
    }
  }

  const mergedHeaderGrid: string[][] = rawGrid.map((row) => {
    const arr: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      arr.push(cellToString(Array.isArray(row) ? row[c] : ''));
    }
    return arr;
  });

  // Propagate merged cell labels across spanned columns/rows (especially critical for multi-row Excel headers)
  const merges = sheet['!merges'] ?? [];
  for (const merge of merges) {
    const sr = merge.s.r;
    const sc = merge.s.c;
    const er = Math.min(merge.e.r, mergedHeaderGrid.length - 1);
    const ec = Math.min(merge.e.c, maxCols - 1);
    if (sr < mergedHeaderGrid.length && sc < maxCols) {
      const label = mergedHeaderGrid[sr][sc];
      if (label) {
        for (let r = sr; r <= er; r++) {
          for (let c = sc; c <= ec; c++) {
            if (!mergedHeaderGrid[r][c]) {
              mergedHeaderGrid[r][c] = label;
            }
          }
        }
      }
    }
  }

  return { rawGrid, mergedHeaderGrid, maxCols };
}

function parseBasicInformationSheet(sheet: XLSX.WorkSheet | undefined): Partial<SchoolMetadata> {
  if (!sheet) return {};
  const { rawGrid } = buildExpandedSheetGrid(sheet);
  const out: Partial<SchoolMetadata> = {};

  const assignField = (labelRaw: string, valueRaw: string) => {
    const label = labelRaw.toLowerCase().replace(/[^a-z0-9/\s&]+/g, ' ').trim();
    const val = valueRaw.trim();
    if (!label || !val) return;

    if (!out.schoolName && /(school\s*name|name\s*of\s*(the\s*)?school|institution\s*name|vidyalaya)/i.test(label)) {
      out.schoolName = val;
    } else if (!out.address && /(address|at\s*\/?\s*po|village|location|place)/i.test(label)) {
      out.address = val;
    } else if (!out.phone && /(phone|mobile|contact|tel|ph\s*no)/i.test(label)) {
      out.phone = val;
    } else if (!out.email && /(email|e\s*mail|mail\s*id)/i.test(label)) {
      out.email = val;
    } else if (!out.academicYear && /(academic\s*year|session|year)/i.test(label)) {
      out.academicYear = val;
    } else if (!out.classTeacher && /(class\s*teacher|mentor|teacher\s*in\s*charge)/i.test(label)) {
      out.classTeacher = val;
    } else if (!out.principalName && /(principal|head\s*master|headmaster|\bhm\b|head\s*of\s*inst)/i.test(label)) {
      out.principalName = val;
    } else if (!out.section && /(section|\bsec\b|\bdiv\b|division)/i.test(label)) {
      out.section = val;
    } else if (!out.className && /(\bclass\b|standard|\bstd\b|\bgrade\b)/i.test(label) && !/teacher/i.test(label)) {
      out.className = val;
    } else if (!out.promotedToClass && /(promoted\s*to|next\s*class)/i.test(label)) {
      out.promotedToClass = val;
    } else if (!out.totalWorkingDays && /(total\s*working\s*days|working\s*days|school\s*days)/i.test(label)) {
      const n = parseOptionalNumber(val);
      if (n && n > 0) out.totalWorkingDays = n;
    } else if (!out.hyWorkingDays && /(half\s*yearly.*days|hy.*working)/i.test(label)) {
      const n = parseOptionalNumber(val);
      if (n && n > 0) out.hyWorkingDays = n;
    } else if (!out.annualWorkingDays && /(annual.*working\s*days|term\s*2.*days)/i.test(label)) {
      const n = parseOptionalNumber(val);
      if (n && n > 0) out.annualWorkingDays = n;
    }
  };

  for (const row of rawGrid) {
    if (!Array.isArray(row)) continue;
    const cells = row.map(cellToString);
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c];
      if (!cell) continue;

      // Single-cell "Key : Value" pattern
      const colonIdx = cell.indexOf(':');
      if (colonIdx > 1 && colonIdx < cell.length - 1) {
        const k = cell.slice(0, colonIdx);
        const v = cell.slice(colonIdx + 1);
        assignField(k, v);
      }

      // Adjacent cell key -> value pattern
      for (let next = c + 1; next < Math.min(cells.length, c + 4); next++) {
        if (cells[next]) {
          assignField(cell, cells[next]);
          break;
        }
      }
    }
  }

  return out;
}

function detectSubjectCode(text: string): SubjectCode | null {
  const u = text.toUpperCase();
  if (/\bFLO\b|FIRST\s*LANG|ODIA|\bMIL\b|1ST\s*LANG/.test(u)) return 'FLO';
  if (/\bSLE\b|SECOND\s*LANG|ENGLISH|\bENG\b|2ND\s*LANG/.test(u)) return 'SLE';
  if (/TLH\s*\/?\s*S|\bTLH\b|\bTLS\b|THIRD\s*LANG|HINDI|SANSKRIT|3RD\s*LANG/.test(u)) return 'TLHS';
  if (/\bMTH\b|\bMATHS?\b|MATHEMATICS/.test(u)) return 'MTH';
  if (/\bGSC\b|GEN(?:ERAL)?\.?\s*SCI(?:ENCE)?|\bSCIENCE\b|\bSCI\b/.test(u)) return 'GSC';
  if (/\bSSC\b|SOC(?:IAL)?\.?\s*SCI(?:ENCE)?|SOCIAL\s*STUD/.test(u)) return 'SSC';
  return null;
}

type ExamBucket = 'hy' | 'annual' | 'ia' | 'final';

function detectExamBucket(text: string): ExamBucket | null {
  const u = text.toUpperCase();
  if (/FINAL|CUMULATIVE|80%\s*\+\s*20%|OVERALL/.test(u)) return 'final';
  if (/HALF[\s-]*YEARLY|\bH\.?\s*Y\.?\b|TERM[\s-]*1|\bSA[\s-]*1\b|MID[\s-]*TERM/.test(u)) return 'hy';
  if (/\bIA\b|\bI\.?\s*A\.?\b|IA\s*&\s*AC|INTERNAL|ACTIVITY|\bAC\b/.test(u)) return 'ia';
  if (/ANNUAL|\bANN\.?\b|TERM[\s-]*2|\bSA[\s-]*2\b|YEAR[\s-]*END/.test(u)) return 'annual';
  return null;
}

function isNonMarksSubColumn(leafLabel: string): boolean {
  const u = leafLabel.toUpperCase().trim();
  if (!u) return false;
  if (/^%$|PERCENT|PER\b|GRADE|\bGR\.?\b|REMARK|STATUS|RESULT|MAX\.?\s*MARK|FULL\s*MARK|TOTAL\s*MARK/.test(u)) {
    return true;
  }
  return false;
}

function isExplicitMarksLeaf(leafLabel: string): boolean {
  const u = leafLabel.toUpperCase().trim();
  return /MARK|OBT|SCORE|SECURED|\b100\b|\b20\b/.test(u) && !/TOTAL\s*MARK|MAX\.?\s*MARK|FULL\s*MARK/.test(u);
}

interface ParsedAttendanceEntry {
  hy: number | null;
  annual: number | null;
  total: number | null;
  workingDays: number | null;
}

function parseAttendanceSheet(
  sheet: XLSX.WorkSheet | undefined
): { byRoll: Map<string, ParsedAttendanceEntry>; byName: Map<string, ParsedAttendanceEntry>; workingDays: number | null } {
  const byRoll = new Map<string, ParsedAttendanceEntry>();
  const byName = new Map<string, ParsedAttendanceEntry>();
  let detectedWorkingDays: number | null = null;

  if (!sheet) return { byRoll, byName, workingDays: null };

  const { rawGrid, mergedHeaderGrid, maxCols } = buildExpandedSheetGrid(sheet);
  if (rawGrid.length < 2) return { byRoll, byName, workingDays: null };

  // Find header row in first 10 rows
  let headerRowIdx = -1;
  for (let r = 0; r < Math.min(10, mergedHeaderGrid.length); r++) {
    const joined = mergedHeaderGrid[r].join(' ').toUpperCase();
    if (/(ROLL|SL\.?\s*NO)/.test(joined) && /(NAME|STUDENT)/.test(joined)) {
      headerRowIdx = r;
      break;
    }
    const wdMatch = joined.match(/WORKING\s*DAYS\s*[:=-]?\s*(\d+)/);
    if (wdMatch) {
      detectedWorkingDays = Number(wdMatch[1]);
    }
  }
  if (headerRowIdx < 0) return { byRoll, byName, workingDays: detectedWorkingDays };

  // Combine headerRowIdx and headerRowIdx+1 if subheaders exist
  const dataStartRow =
    headerRowIdx + 1 < mergedHeaderGrid.length &&
    !/^\d+$/.test(cellToString(rawGrid[headerRowIdx + 1]?.[0])) &&
    mergedHeaderGrid[headerRowIdx + 1].some((c) => /HY|HALF|ANNUAL|TOTAL|PRESENT|WORKING/i.test(c))
      ? headerRowIdx + 2
      : headerRowIdx + 1;

  let rollCol = -1;
  let nameCol = -1;
  let hyCol = -1;
  let annCol = -1;
  let totalCol = -1;
  let workingCol = -1;

  for (let c = 0; c < maxCols; c++) {
    const stack = mergedHeaderGrid
      .slice(Math.max(0, headerRowIdx - 1), dataStartRow)
      .map((r) => r[c] || '')
      .join(' ')
      .toUpperCase();

    if (rollCol < 0 && /\bROLL\b/.test(stack)) rollCol = c;
    else if (nameCol < 0 && /(STUDENT\s*NAME|\bNAME\b)/.test(stack)) nameCol = c;
    else if (workingCol < 0 && /WORKING\s*DAYS|TOTAL\s*DAYS/.test(stack)) workingCol = c;
    else if (hyCol < 0 && /(HALF\s*YEARLY|\bH\.?Y\.?\b|TERM\s*1)/.test(stack) && !/%/.test(stack)) hyCol = c;
    else if (annCol < 0 && /(ANNUAL|TERM\s*2)/.test(stack) && !/%/.test(stack)) annCol = c;
    else if (totalCol < 0 && /(TOTAL|PRESENT|ATTENDANCE)/.test(stack) && !/%|WORKING/.test(stack)) totalCol = c;
  }

  for (let r = dataStartRow; r < rawGrid.length; r++) {
    const row = rawGrid[r];
    if (!Array.isArray(row)) continue;
    const roll = rollCol >= 0 ? cellToString(row[rollCol]) : '';
    const name = nameCol >= 0 ? cellToString(row[nameCol]) : '';
    if (!roll && !name) continue;
    if (/^(TOTAL|AVERAGE|MEAN|SUMMARY)/i.test(roll) || /^(TOTAL|AVERAGE|MEAN|SUMMARY)/i.test(name)) continue;

    const hy = hyCol >= 0 ? parseOptionalNumber(row[hyCol]) : null;
    const annual = annCol >= 0 ? parseOptionalNumber(row[annCol]) : null;
    const total = totalCol >= 0 ? parseOptionalNumber(row[totalCol]) : null;
    const wd =
      (workingCol >= 0 ? parseOptionalNumber(row[workingCol]) : null) ??
      (totalCol >= 0 ? parseWorkingDaysFromAttendanceString(row[totalCol]) : null) ??
      detectedWorkingDays;

    if (wd && !detectedWorkingDays) detectedWorkingDays = wd;

    const entry: ParsedAttendanceEntry = {
      hy,
      annual,
      total: total ?? (hy !== null || annual !== null ? (hy ?? 0) + (annual ?? 0) : null),
      workingDays: wd,
    };

    if (roll) byRoll.set(roll.toLowerCase(), entry);
    if (name) byName.set(name.toLowerCase(), entry);
  }

  return { byRoll, byName, workingDays: detectedWorkingDays };
}

export function parseSchoolWorkbook(buffer: ArrayBuffer, fileName: string): ParsedWorkbookData {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetNames = wb.SheetNames;
  const warnings: string[] = [];

  // 1. Identify sheets
  const basicSheetName = sheetNames.find((n) =>
    /basic\s*info|school\s*info|information|details/i.test(n)
  );
  const attendanceSheetName = sheetNames.find((n) => /attendance|\batt\b/i.test(n));
  let markSheetName = sheetNames.find((n) => /mark\s*sheet|marksheet|broad\s*sheet|marks|result/i.test(n));

  if (!markSheetName) {
    // Fallback: pick first sheet containing FLO/SLE/MTH headers
    markSheetName =
      sheetNames.find((n) => {
        if (n === basicSheetName || n === attendanceSheetName) return false;
        const preview = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1 }).slice(0, 10);
        const text = preview.flat().map(cellToString).join(' ').toUpperCase();
        return /\bFLO\b|\bSLE\b|\bMTH\b|MATHEMATICS|ROLL/.test(text);
      }) ?? sheetNames[0];
  }

  // 2. Parse Basic Information & Attendance
  const basicMeta = parseBasicInformationSheet(basicSheetName ? wb.Sheets[basicSheetName] : undefined);
  const attParsed = parseAttendanceSheet(attendanceSheetName ? wb.Sheets[attendanceSheetName] : undefined);

  // 3. Parse Mark Sheet
  const markSheet = wb.Sheets[markSheetName];
  if (!markSheet) {
    throw new Error('Could not locate a valid Mark Sheet tab in the uploaded workbook.');
  }

  const { rawGrid, mergedHeaderGrid, maxCols } = buildExpandedSheetGrid(markSheet);

  // Detect header band rows: find rows containing subject codes or Roll/Name labels
  let firstHeaderRow = -1;
  let lastHeaderRow = -1;

  for (let r = 0; r < Math.min(12, mergedHeaderGrid.length); r++) {
    const rowText = mergedHeaderGrid[r].join(' ').toUpperCase();
    const hasHeaderKeywords =
      /\bROLL\b|STUDENT\s*NAME|\bFLO\b|\bSLE\b|\bMTH\b|\bGSC\b|\bSSC\b|HALF[\s-]*YEARLY|ANNUAL|\bIA\b|MARKS\s*OBT|GRADE/.test(
        rowText
      );
    // Check if this row is already a student data row (e.g. col 0 or col 1 is a numeric roll and another cell is a student name with >=2 alpha words)
    const nonEmpty = rawGrid[r]?.filter((v) => cellToString(v) !== '') ?? [];
    const numCells = nonEmpty.filter((v) => typeof v === 'number' || /^\d+(\.\d+)?$/.test(cellToString(v))).length;
    const looksLikeDataRow = firstHeaderRow >= 0 && numCells >= 5 && !/\bFLO\b|\bSLE\b|\bMTH\b|MARKS|GRADE|HALF|ANNUAL/i.test(rowText);

    if (looksLikeDataRow) break;
    if (hasHeaderKeywords) {
      if (firstHeaderRow < 0) firstHeaderRow = r;
      lastHeaderRow = r;
    }
  }

  if (firstHeaderRow < 0) {
    firstHeaderRow = 0;
    lastHeaderRow = Math.min(2, rawGrid.length - 1);
    warnings.push('Header rows were inferred automatically. Please verify column totals in Result Analysis.');
  }

  const dataStartRow = lastHeaderRow + 1;

  // Build per-column vertical header descriptors
  let rollCol = -1;
  let nameCol = -1;
  let classDivCol = -1;
  let grCol = -1;
  let conductCol = -1;
  let attHyCol = -1;
  let attAnnCol = -1;
  let attTotalCol = -1;

  // Map (subject, exam) -> candidate column indices with priority score
  const subjectExamCols: Record<SubjectCode, Record<'hy' | 'annual' | 'ia', { col: number; score: number }[]>> = {
    FLO: { hy: [], annual: [], ia: [] },
    SLE: { hy: [], annual: [], ia: [] },
    TLHS: { hy: [], annual: [], ia: [] },
    MTH: { hy: [], annual: [], ia: [] },
    GSC: { hy: [], annual: [], ia: [] },
    SSC: { hy: [], annual: [], ia: [] },
  };

  // Track which columns already look like metadata columns
  for (let c = 0; c < maxCols; c++) {
    const stackParts: string[] = [];
    for (let r = firstHeaderRow; r <= lastHeaderRow; r++) {
      const txt = mergedHeaderGrid[r]?.[c] || '';
      if (txt && stackParts[stackParts.length - 1] !== txt) {
        stackParts.push(txt);
      }
    }
    const fullStack = stackParts.join(' ');
    const leaf = stackParts[stackParts.length - 1] || '';
    const upperStack = fullStack.toUpperCase();

    if (!upperStack) continue;

    // Student info columns (only when no subject code is present in this column)
    const subj = detectSubjectCode(upperStack);
    const exam = detectExamBucket(upperStack);

    if (!subj) {
      if (rollCol < 0 && /\bROLL\b/.test(upperStack)) {
        rollCol = c;
        continue;
      }
      if (nameCol < 0 && /(STUDENT\s*NAME|NAME\s*OF\s*(THE\s*)?STUDENT|\bNAME\b)/.test(upperStack) && !/SCHOOL|TEACHER|FATHER|MOTHER/.test(upperStack)) {
        nameCol = c;
        continue;
      }
      if (classDivCol < 0 && /(CLASS\s*&?\s*(DIV|SEC)|CLASS\s*\/\s*(DIV|SEC)|\bCLASS\b)/.test(upperStack)) {
        classDivCol = c;
        continue;
      }
      if (grCol < 0 && /(\bG\.?\s*R\.?\s*NO\b|GR\s*NUMBER|REG(?:ISTRATION)?\.?\s*NO|ADMISSION\s*NO)/.test(upperStack)) {
        grCol = c;
        continue;
      }
      if (conductCol < 0 && /(CONDUCT|BEHAVIO?R|DISCIPLINE)/.test(upperStack)) {
        conductCol = c;
        continue;
      }
      if (/ATTENDANCE|\bATT\b|DAYS\s*PRESENT/.test(upperStack) && !/%/.test(upperStack)) {
        if (exam === 'hy' && attHyCol < 0) attHyCol = c;
        else if (exam === 'annual' && attAnnCol < 0) attAnnCol = c;
        else if (attTotalCol < 0) attTotalCol = c;
        continue;
      }
      continue;
    }

    // Subject mark column candidate
    if (exam === 'final') continue; // Always compute final via formula
    if (isNonMarksSubColumn(leaf)) continue;

    // Verify column actually contains numbers (not text grades like A1/B2 or constant max marks like 100/20 across all rows)
    const sampleValues = rawGrid
      .slice(dataStartRow, Math.min(rawGrid.length, dataStartRow + 15))
      .map((row) => (Array.isArray(row) ? row[c] : ''))
      .filter((v) => cellToString(v) !== '');

    const gradeLikeCount = sampleValues.filter((v) => /^(A1|A2|B1|B2|C|D|E|F)$/i.test(cellToString(v))).length;
    if (sampleValues.length > 0 && gradeLikeCount / sampleValues.length > 0.6) {
      continue;
    }

    // Check if column is a constant Max Marks column (e.g. every row is 100 or 20 and leaf mentions total/max/full)
    if (sampleValues.length >= 3) {
      const uniqueVals = new Set(sampleValues.map((v) => cellToString(v)));
      if (uniqueVals.size === 1 && (uniqueVals.has('100') || uniqueVals.has('20')) && /TOTAL|MAX|FULL/i.test(leaf)) {
        continue;
      }
    }

    let bucket: 'hy' | 'annual' | 'ia' | null = exam;
    if (!bucket) {
      // Infer bucket from order if 3 columns exist for the same subject without explicit exam headers
      const existing = subjectExamCols[subj];
      if (existing.hy.length === 0) bucket = 'hy';
      else if (existing.annual.length === 0) bucket = 'annual';
      else if (existing.ia.length === 0) bucket = 'ia';
    }

    if (bucket) {
      let score = 10;
      if (isExplicitMarksLeaf(leaf)) score += 10;
      if (/OBT|SECURED/i.test(leaf)) score += 5;
      if (/100/.test(upperStack) && (bucket === 'hy' || bucket === 'annual')) score += 2;
      if (/20/.test(upperStack) && bucket === 'ia') score += 2;
      subjectExamCols[subj][bucket].push({ col: c, score });
    }
  }

  // Fallback for rollCol / nameCol if header names were unconventional
  if (rollCol < 0) rollCol = 0;
  if (nameCol < 0) nameCol = rollCol === 0 ? 1 : 0;

  // Choose the highest-scoring column for each (subject, exam)
  const resolvedCols: Record<SubjectCode, { hy: number; annual: number; ia: number }> = {
    FLO: { hy: -1, annual: -1, ia: -1 },
    SLE: { hy: -1, annual: -1, ia: -1 },
    TLHS: { hy: -1, annual: -1, ia: -1 },
    MTH: { hy: -1, annual: -1, ia: -1 },
    GSC: { hy: -1, annual: -1, ia: -1 },
    SSC: { hy: -1, annual: -1, ia: -1 },
  };

  for (const subj of SUBJECT_LIST) {
    for (const exam of ['hy', 'annual', 'ia'] as const) {
      const candidates = subjectExamCols[subj.code][exam].sort((a, b) => b.score - a.score || a.col - b.col);
      if (candidates.length > 0) {
        resolvedCols[subj.code][exam] = candidates[0].col;
      }
    }
  }

  const mappedSubjectCount = SUBJECT_LIST.filter(
    (s) =>
      resolvedCols[s.code].hy >= 0 ||
      resolvedCols[s.code].annual >= 0 ||
      resolvedCols[s.code].ia >= 0
  ).length;

  if (mappedSubjectCount === 0) {
    throw new Error(
      'Could not detect subject columns (FLO, SLE, TLH/S, MTH, GSC, SSC) in the Mark Sheet. Please download the compatible Excel template to verify column headers.'
    );
  }
  if (mappedSubjectCount < 6) {
    warnings.push(
      `Detected ${mappedSubjectCount} of 6 subjects in '${markSheetName}'. Missing subjects default to 0.`
    );
  }

  // 4. Parse student rows
  const rawStudents: Omit<StudentResult, 'rank'>[] = [];
  let inferredClassDiv = '';
  let inferredWorkingDays: number | null = basicMeta.totalWorkingDays ?? attParsed.workingDays ?? null;

  for (let r = dataStartRow; r < rawGrid.length; r++) {
    const row = rawGrid[r];
    if (!Array.isArray(row)) continue;

    const rollStr = cellToString(row[rollCol]);
    const nameStr = cellToString(row[nameCol]);

    if (!rollStr && !nameStr) continue;
    // Skip summary/footer rows inside the sheet
    if (/^(TOTAL|GRAND\s*TOTAL|AVERAGE|CLASS\s*MEAN|MEAN|HIGHEST|LOWEST|PASS|SUMMARY|SL\.?\s*NO|ROLL\s*NO)/i.test(rollStr)) {
      continue;
    }
    if (/^(TOTAL|AVERAGE|CLASS\s*MEAN|HIGHEST|LOWEST|STUDENT\s*NAME)/i.test(nameStr)) {
      continue;
    }
    if (!nameStr && !/^\d+/.test(rollStr)) continue;

    const classDivVal = classDivCol >= 0 ? cellToString(row[classDivCol]) : '';
    if (classDivVal && !inferredClassDiv) inferredClassDiv = classDivVal;

    const grNumber = grCol >= 0 ? cellToString(row[grCol]) : '';
    const codeOfConduct = conductCol >= 0 ? cellToString(row[conductCol]) || 'Good' : 'Good';

    let attendanceHy = attHyCol >= 0 ? parseOptionalNumber(row[attHyCol]) : null;
    let attendanceAnnual = attAnnCol >= 0 ? parseOptionalNumber(row[attAnnCol]) : null;
    let attendanceTotal = attTotalCol >= 0 ? parseOptionalNumber(row[attTotalCol]) : null;
    let workingDaysTotal =
      (attTotalCol >= 0 ? parseWorkingDaysFromAttendanceString(row[attTotalCol]) : null) ?? inferredWorkingDays;

    // Cross-enrich from ATTENDANCE tab
    const attFromSheet =
      attParsed.byRoll.get(rollStr.toLowerCase()) ?? attParsed.byName.get(nameStr.toLowerCase());
    if (attFromSheet) {
      if (attendanceHy === null) attendanceHy = attFromSheet.hy;
      if (attendanceAnnual === null) attendanceAnnual = attFromSheet.annual;
      if (attendanceTotal === null) attendanceTotal = attFromSheet.total;
      if (workingDaysTotal === null) workingDaysTotal = attFromSheet.workingDays;
    }
    if (workingDaysTotal && !inferredWorkingDays) inferredWorkingDays = workingDaysTotal;

    const subjects = {} as Record<SubjectCode, SubjectMarkDetail>;
    for (const subj of SUBJECT_LIST) {
      const cols = resolvedCols[subj.code];
      const hyRaw = cols.hy >= 0 ? parseMarkCell(row[cols.hy]) : { val: null, absent: false };
      const annRaw = cols.annual >= 0 ? parseMarkCell(row[cols.annual]) : { val: null, absent: false };
      const iaRaw = cols.ia >= 0 ? parseMarkCell(row[cols.ia]) : { val: null, absent: false };
      subjects[subj.code] = buildSubjectDetail(hyRaw, annRaw, iaRaw);
    }

    const rollFinal = rollStr || String(rawStudents.length + 1);
    const nameFinal = nameStr || `Student ${rollFinal}`;

    rawStudents.push(
      buildStudentResult({
        rollNo: rollFinal,
        name: nameFinal,
        classDiv: classDivVal || `${basicMeta.className || 'Class IX'} ${basicMeta.section || 'A'}`.trim(),
        grNumber,
        codeOfConduct,
        attendanceHy,
        attendanceAnnual,
        attendanceTotal,
        workingDaysTotal,
        subjects,
      })
    );
  }

  if (rawStudents.length === 0) {
    throw new Error(
      `No student rows found in '${markSheetName}'. Ensure student rows begin directly beneath the header row.`
    );
  }

  const parsedClassName =
    basicMeta.className ||
    (inferredClassDiv ? inferredClassDiv.replace(/\s*[-/]\s*[A-Z0-9]+$/i, '').trim() : 'Class IX');
  const parsedSection =
    basicMeta.section ||
    (inferredClassDiv.match(/[-/\s]([A-Z])$/i)?.[1]?.toUpperCase() ?? 'A');

  const metadata: SchoolMetadata = {
    schoolName: basicMeta.schoolName || 'GOVT. HIGH SCHOOL, ODISHA',
    address: basicMeta.address || 'At/Po - Sadar, Dist - Sambalpur, Odisha - 768001',
    phone: basicMeta.phone || '+91 94370 00000',
    email: basicMeta.email || 'principal.ghs@odisha.gov.in',
    academicYear: basicMeta.academicYear || '2025–2026',
    className: parsedClassName,
    section: parsedSection,
    classTeacher: basicMeta.classTeacher || 'Smt. Rasmita Mohanty',
    principalName: basicMeta.principalName || 'Sri Bijay Kumar Panda',
    promotedToClass: basicMeta.promotedToClass || deriveNextClass(parsedClassName),
    totalWorkingDays: inferredWorkingDays ?? 210,
    hyWorkingDays: basicMeta.hyWorkingDays ?? 102,
    annualWorkingDays: basicMeta.annualWorkingDays ?? 108,
    logoDataUrl: null,
  };

  const students = finalizeStudentsList(rawStudents);

  return {
    fileName,
    uploadedAt: new Date().toISOString(),
    detectedSheets: sheetNames,
    metadata,
    students,
    warnings,
  };
}

/* -------------------------------------------------------------------------- */
/* BUILT-IN SAMPLE WORKBOOK (20 STUDENTS — REALISTIC ODISHA CLASS IX DATA)    */
/* -------------------------------------------------------------------------- */

export function buildSampleWorkbookData(): ParsedWorkbookData {
  const metadata: SchoolMetadata = {
    schoolName: 'GOVT. NODAL HIGH SCHOOL, SUBARNAPUR',
    address: 'At/Po - Sonepur, Dist - Subarnapur, Odisha - 767017',
    phone: '+91 94371 24890',
    email: 'govt.nodalhs.sonepur@odisha.gov.in',
    academicYear: '2025–2026',
    className: 'Class IX',
    section: 'A',
    classTeacher: 'Sri Umakanta Tripathy',
    principalName: 'Smt. Prativa Rani Mishra',
    promotedToClass: 'Class X',
    totalWorkingDays: 212,
    hyWorkingDays: 104,
    annualWorkingDays: 108,
    logoDataUrl: null,
  };

  type RawSampleRow = {
    roll: string;
    name: string;
    gr: string;
    conduct: string;
    attHy: number;
    attAnn: number;
    marks: Record<SubjectCode, [number, number, number]>; // [HY, Annual, IA]
  };

  const samples: RawSampleRow[] = [
    {
      roll: '1',
      name: 'Aarav Kumar Sahoo',
      gr: 'GR-2021-001',
      conduct: 'Exemplary',
      attHy: 101,
      attAnn: 105,
      marks: { FLO: [91, 93, 20], SLE: [88, 90, 19], TLHS: [92, 95, 20], MTH: [95, 96, 20], GSC: [90, 92, 19], SSC: [89, 91, 19] },
    },
    {
      roll: '2',
      name: 'Ananya Priyadarshini Behera',
      gr: 'GR-2021-002',
      conduct: 'Exemplary',
      attHy: 102,
      attAnn: 106,
      marks: { FLO: [94, 96, 20], SLE: [91, 92, 19], TLHS: [90, 94, 20], MTH: [87, 89, 19], GSC: [93, 95, 20], SSC: [92, 93, 19] },
    },
    {
      roll: '3',
      name: 'Biswajit Nayak',
      gr: 'GR-2021-003',
      conduct: 'Very Good',
      attHy: 95,
      attAnn: 98,
      marks: { FLO: [76, 80, 17], SLE: [71, 74, 16], TLHS: [78, 82, 17], MTH: [81, 84, 18], GSC: [75, 79, 17], SSC: [74, 77, 16] },
    },
    {
      roll: '4',
      name: 'Chinmayee Pradhan',
      gr: 'GR-2021-004',
      conduct: 'Exemplary',
      attHy: 99,
      attAnn: 103,
      marks: { FLO: [86, 89, 19], SLE: [84, 86, 18], TLHS: [88, 90, 19], MTH: [82, 85, 18], GSC: [87, 88, 19], SSC: [85, 87, 18] },
    },
    {
      roll: '5',
      name: 'Debasish Meher',
      gr: 'GR-2021-005',
      conduct: 'Good',
      attHy: 82,
      attAnn: 86,
      marks: { FLO: [52, 55, 13], SLE: [44, 48, 12], TLHS: [58, 60, 14], MTH: [31, 24, 11], GSC: [42, 46, 12], SSC: [50, 54, 13] },
    },
    {
      roll: '6',
      name: 'Ipsita Panda',
      gr: 'GR-2021-006',
      conduct: 'Very Good',
      attHy: 98,
      attAnn: 101,
      marks: { FLO: [82, 85, 18], SLE: [79, 83, 18], TLHS: [84, 86, 18], MTH: [76, 78, 17], GSC: [80, 82, 18], SSC: [81, 84, 18] },
    },
    {
      roll: '7',
      name: 'Jitendra Bhoi',
      gr: 'GR-2021-007',
      conduct: 'Good',
      attHy: 88,
      attAnn: 91,
      marks: { FLO: [64, 68, 15], SLE: [58, 62, 14], TLHS: [66, 70, 15], MTH: [61, 64, 15], GSC: [60, 63, 14], SSC: [65, 67, 15] },
    },
    {
      roll: '8',
      name: 'Lipsa Rani Swain',
      gr: 'GR-2021-008',
      conduct: 'Very Good',
      attHy: 96,
      attAnn: 100,
      marks: { FLO: [78, 81, 17], SLE: [75, 78, 17], TLHS: [80, 83, 18], MTH: [72, 75, 16], GSC: [77, 80, 17], SSC: [79, 82, 17] },
    },
    {
      roll: '9',
      name: 'Manas Ranjan Sethi',
      gr: 'GR-2021-009',
      conduct: 'Satisfactory',
      attHy: 74,
      attAnn: 79,
      marks: { FLO: [45, 48, 11], SLE: [28, 25, 10], TLHS: [49, 52, 12], MTH: [26, 22, 10], GSC: [36, 39, 11], SSC: [44, 47, 11] },
    },
    {
      roll: '10',
      name: 'Nibedita Mishra',
      gr: 'GR-2021-010',
      conduct: 'Exemplary',
      attHy: 100,
      attAnn: 104,
      marks: { FLO: [90, 92, 19], SLE: [89, 91, 19], TLHS: [93, 94, 20], MTH: [91, 93, 19], GSC: [88, 91, 19], SSC: [90, 92, 19] },
    },
    {
      roll: '11',
      name: 'Om Prakash Dash',
      gr: 'GR-2021-011',
      conduct: 'Very Good',
      attHy: 93,
      attAnn: 97,
      marks: { FLO: [72, 76, 16], SLE: [68, 71, 16], TLHS: [74, 77, 16], MTH: [79, 82, 17], GSC: [74, 77, 16], SSC: [71, 74, 16] },
    },
    {
      roll: '12',
      name: 'Pragyan Paramita Sahu',
      gr: 'GR-2021-012',
      conduct: 'Exemplary',
      attHy: 101,
      attAnn: 105,
      marks: { FLO: [87, 90, 19], SLE: [85, 88, 19], TLHS: [89, 91, 19], MTH: [88, 90, 19], GSC: [86, 89, 19], SSC: [88, 90, 19] },
    },
    {
      roll: '13',
      name: 'Rakesh Kumar Bag',
      gr: 'GR-2021-013',
      conduct: 'Good',
      attHy: 85,
      attAnn: 89,
      marks: { FLO: [58, 61, 14], SLE: [51, 55, 13], TLHS: [60, 63, 14], MTH: [54, 57, 13], GSC: [55, 59, 14], SSC: [57, 60, 14] },
    },
    {
      roll: '14',
      name: 'Sagarika Majhi',
      gr: 'GR-2021-014',
      conduct: 'Good',
      attHy: 86,
      attAnn: 90,
      marks: { FLO: [62, 65, 15], SLE: [56, 59, 14], TLHS: [64, 67, 15], MTH: [49, 52, 13], GSC: [58, 61, 14], SSC: [61, 64, 15] },
    },
    {
      roll: '15',
      name: 'Subham Kumar Patra',
      gr: 'GR-2021-015',
      conduct: 'Satisfactory',
      attHy: 71,
      attAnn: 75,
      marks: { FLO: [41, 44, 11], SLE: [38, 40, 10], TLHS: [46, 48, 11], MTH: [34, 36, 10], GSC: [29, 26, 9], SSC: [40, 42, 11] },
    },
    {
      roll: '16',
      name: 'Swati Sucharita Rout',
      gr: 'GR-2021-016',
      conduct: 'Very Good',
      attHy: 97,
      attAnn: 102,
      marks: { FLO: [80, 84, 18], SLE: [77, 80, 17], TLHS: [82, 85, 18], MTH: [75, 79, 17], GSC: [78, 82, 18], SSC: [80, 83, 18] },
    },
    {
      roll: '17',
      name: 'Tapaswini Kumbhar',
      gr: 'GR-2021-017',
      conduct: 'Good',
      attHy: 83,
      attAnn: 87,
      marks: { FLO: [54, 58, 13], SLE: [46, 50, 12], TLHS: [55, 59, 14], MTH: [45, 48, 12], GSC: [48, 52, 13], SSC: [52, 56, 13] },
    },
    {
      roll: '18',
      name: 'Udayanath Mallik',
      gr: 'GR-2021-018',
      conduct: 'Good',
      attHy: 79,
      attAnn: 84,
      marks: { FLO: [48, 51, 12], SLE: [42, 45, 11], TLHS: [50, 53, 12], MTH: [41, 44, 11], GSC: [43, 46, 12], SSC: [47, 50, 12] },
    },
    {
      roll: '19',
      name: 'Barsha Rani Tripathy',
      gr: 'GR-2021-019',
      conduct: 'Very Good',
      attHy: 94,
      attAnn: 98,
      marks: { FLO: [75, 79, 17], SLE: [73, 76, 17], TLHS: [77, 80, 17], MTH: [69, 73, 16], GSC: [74, 78, 17], SSC: [76, 79, 17] },
    },
    {
      roll: '20',
      name: 'Chandan Kumar Mirdha',
      gr: 'GR-2021-020',
      conduct: 'Good',
      attHy: 81,
      attAnn: 85,
      marks: { FLO: [43, 46, 12], SLE: [39, 41, 11], TLHS: [45, 49, 12], MTH: [37, 40, 11], GSC: [40, 43, 11], SSC: [44, 47, 12] },
    },
  ];

  const rawStudents = samples.map((s) => {
    const subjects = {} as Record<SubjectCode, SubjectMarkDetail>;
    for (const subj of SUBJECT_LIST) {
      const [hy, ann, ia] = s.marks[subj.code];
      subjects[subj.code] = buildSubjectDetail(
        { val: hy, absent: false },
        { val: ann, absent: false },
        { val: ia, absent: false }
      );
    }
    return buildStudentResult({
      rollNo: s.roll,
      name: s.name,
      classDiv: `${metadata.className} - ${metadata.section}`,
      grNumber: s.gr,
      codeOfConduct: s.conduct,
      attendanceHy: s.attHy,
      attendanceAnnual: s.attAnn,
      attendanceTotal: s.attHy + s.attAnn,
      workingDaysTotal: metadata.totalWorkingDays,
      subjects,
    });
  });

  return {
    fileName: 'Sample_Class_IX_Marksheet_2025-26.xlsx',
    uploadedAt: new Date().toISOString(),
    detectedSheets: ['Basic Information', 'Mark Sheet', 'ATTENDANCE'],
    metadata,
    students: finalizeStudentsList(rawStudents),
    warnings: [],
  };
}

export function saveReportCardState(data: ParsedWorkbookData | null): void {
  try {
    if (!data) {
      localStorage.removeItem(STORAGE_KEY_REPORT_CARD);
      broadcastEcosystemSync('reportcard', { source: 'report-card-clear' });
      return;
    }
    localStorage.setItem(STORAGE_KEY_REPORT_CARD, JSON.stringify(data));
    broadcastEcosystemSync('reportcard', { source: 'report-card-save' });
  } catch {
    // Ignore quota errors (e.g. very large logo)
  }
}

export function loadReportCardState(): ParsedWorkbookData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REPORT_CARD);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ParsedWorkbookData;
    if (!parsed || !Array.isArray(parsed.students) || !parsed.metadata) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface StoredOmrRecordLite {
  id: string;
  studentName: string;
  rollNumber: string;
  examId?: string;
  examName?: string;
  examDate?: string;
  classSectionLabel?: string;
  questionCount: number;
  score: number;
  accuracyPercent: number;
}

function mapExamNameToSubjectCode(examName: string): SubjectCode {
  const lower = examName.toLowerCase();
  if (lower.includes('odia') || lower.includes('flo') || lower.includes('ଓଡ଼ିଆ')) return 'FLO';
  if (lower.includes('english') || lower.includes('sle') || lower.includes('ଇଂରାଜୀ')) return 'SLE';
  if (lower.includes('hindi') || lower.includes('sanskrit') || lower.includes('tlh')) return 'TLHS';
  if (lower.includes('math') || lower.includes('ଗଣିତ') || lower.includes('mth')) return 'MTH';
  if (lower.includes('social') || lower.includes('history') || lower.includes('geo') || lower.includes('ssc')) return 'SSC';
  return 'GSC';
}

export function getSavedOmrRecordsCount(): number {
  try {
    const raw = localStorage.getItem('sahayata_hub_omr_batch_v1');
    if (!raw) return 0;
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
}

export function buildWorkbookFromSavedOmrResults(): ParsedWorkbookData | null {
  try {
    const raw = localStorage.getItem('sahayata_hub_omr_batch_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredOmrRecordLite[];
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    // Group OMR records by student rollNumber (falling back to studentName)
    const grouped = new Map<
      string,
      {
        rollNo: string;
        name: string;
        classLabel: string;
        subjectScores: Partial<Record<SubjectCode, number[]>>;
      }
    >();

    let primaryClassLabel = 'Class 10 - Sec A';
    const examNames = new Set<string>();

    for (const rec of parsed) {
      const roll = String(rec.rollNumber || '').trim() || `OMR-${grouped.size + 1}`;
      const name = String(rec.studentName || '').trim() || `Student ${roll}`;
      const classLabel = String(rec.classSectionLabel || '').trim() || primaryClassLabel;
      if (rec.classSectionLabel) primaryClassLabel = rec.classSectionLabel;
      if (rec.examName) examNames.add(rec.examName);

      const subjCode = mapExamNameToSubjectCode(rec.examName || 'General Science');
      const pct = Math.max(
        0,
        Math.min(
          100,
          Number.isFinite(rec.accuracyPercent)
            ? Math.round(rec.accuracyPercent)
            : Math.round((Number(rec.score || 0) / Math.max(1, Number(rec.questionCount || 20))) * 100)
        )
      );

      const key = roll.toLowerCase();
      const entry = grouped.get(key) ?? {
        rollNo: roll,
        name,
        classLabel,
        subjectScores: {},
      };
      if (!entry.subjectScores[subjCode]) {
        entry.subjectScores[subjCode] = [];
      }
      entry.subjectScores[subjCode]!.push(pct);
      grouped.set(key, entry);
    }

    const parts = primaryClassLabel.split('-').map((p) => p.trim());
    const className = parts[0] || 'Class 10';
    const section = parts[1] || 'Sec A';

    const metadata: SchoolMetadata = {
      schoolName: 'School Sahayak',
      address: 'Odisha, India',
      phone: '',
      email: '',
      academicYear: `${new Date().getFullYear()}-${String((new Date().getFullYear() + 1) % 100).padStart(2, '0')}`,
      className,
      section,
      classTeacher: 'Class Teacher',
      principalName: 'Headmaster / Principal',
      promotedToClass: deriveNextClass(className),
      totalWorkingDays: 200,
      hyWorkingDays: 100,
      annualWorkingDays: 100,
      logoDataUrl: null,
    };

    const rawStudents: Array<Omit<StudentResult, 'rank'>> = [];
    let idx = 1;
    for (const item of grouped.values()) {
      const subjects = {} as Record<SubjectCode, SubjectMarkDetail>;
      const allScores = Object.values(item.subjectScores).flat();
      const avgFallback =
        allScores.length > 0
          ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length)
          : 0;

      for (const subj of SUBJECT_LIST) {
        const list = item.subjectScores[subj.code];
        const score100 =
          list && list.length > 0
            ? Math.round(list.reduce((a, b) => a + b, 0) / list.length)
            : avgFallback;
        const iaScore = Math.min(20, Math.max(0, Math.round((score100 / 100) * 20)));
        subjects[subj.code] = buildSubjectDetail(
          { val: score100, absent: false },
          { val: score100, absent: false },
          { val: iaScore, absent: false }
        );
      }

      rawStudents.push(
        buildStudentResult({
          rollNo: item.rollNo,
          name: item.name,
          classDiv: item.classLabel,
          grNumber: `OMR-${String(idx).padStart(3, '0')}`,
          codeOfConduct: 'Good',
          attendanceHy: 92,
          attendanceAnnual: 94,
          attendanceTotal: 186,
          workingDaysTotal: 200,
          subjects,
        })
      );
      idx += 1;
    }

    const examSummary = Array.from(examNames).slice(0, 3).join(', ') || 'OMR Assessments';

    return {
      fileName: `OMR_Synced_Results (${parsed.length} sheets)`,
      uploadedAt: new Date().toISOString(),
      detectedSheets: ['OMR Scanner Sync', examSummary],
      metadata,
      students: finalizeStudentsList(rawStudents),
      warnings: [
        `Imported ${parsed.length} scanned OMR sheet(s) for ${rawStudents.length} student(s). Unscanned subjects are auto-filled with the student's OMR average so full 6-subject A4 Progress Cards print cleanly.`,
      ],
    };
  } catch {
    return null;
  }
}

