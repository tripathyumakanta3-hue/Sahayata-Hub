import type { OmrClassSection, OmrExam, OmrSetCode } from '../types';
import { clampRollDigits, formatClassSectionLabel } from './omrRosterStore';

const STORAGE_KEY_EXAMS = 'sahayata_hub_omr_exams_v1';
const STORAGE_KEY_ACTIVE_EXAM = 'sahayata_hub_omr_active_exam_id_v1';

export const OMR_SET_CODES: readonly OmrSetCode[] = ['A', 'B', 'C', 'D'] as const;

export const OMR_QUESTION_PRESETS = [10, 20, 25, 30, 40, 50, 60, 75, 80, 100] as const;

export function clampExamQuestionCount(value: number | string | undefined | null): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 20;
  return Math.max(1, Math.min(100, n));
}

export function clampMarksPerQuestion(value: number | string | undefined | null): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.round(Math.max(0.25, Math.min(10, n)) * 100) / 100;
}

export function clampNegativeMarks(value: number | string | undefined | null): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.max(0, Math.min(5, n)) * 100) / 100;
}

export function normalizeSetCode(raw: unknown, fallback: OmrSetCode = 'A'): OmrSetCode {
  const str = String(raw ?? '').trim().toUpperCase();
  if (str === 'A' || str === 'B' || str === 'C' || str === 'D') {
    return str;
  }
  return fallback;
}

export function sanitizeEnabledSetCodes(
  raw: unknown,
  fallbackUseSetCodes?: boolean
): OmrSetCode[] {
  if (Array.isArray(raw)) {
    const picked = new Set<OmrSetCode>();
    for (const item of raw) {
      const code = String(item ?? '').trim().toUpperCase();
      if (code === 'A' || code === 'B' || code === 'C' || code === 'D') {
        picked.add(code);
      }
    }
    return OMR_SET_CODES.filter((c) => picked.has(c));
  }
  return fallbackUseSetCodes ? [...OMR_SET_CODES] : [];
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeExamDate(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  return getTodayIsoDate();
}

export function parseAnswerKeyToMap(rawKey: string, maxQ = 100): Map<number, string> {
  const map = new Map<number, string>();
  const trimmed = (rawKey || '').trim();
  if (!trimmed) return map;

  // Support JSON object/array answer keys cleanly (e.g. {"1":"A",...,"50":"D"})
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        parsed.forEach((val, idx) => {
          const opt = String(val ?? '').trim().toUpperCase();
          const q = idx + 1;
          if (q >= 1 && q <= maxQ && /^[A-E]$/.test(opt)) {
            map.set(q, opt);
          }
        });
        if (map.size > 0) return map;
      } else if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          const q = Number(k.replace(/^\D+/, ''));
          const opt = String(v ?? '').trim().toUpperCase();
          if (Number.isInteger(q) && q >= 1 && q <= maxQ && /^[A-E]$/.test(opt)) {
            map.set(q, opt);
          }
        }
        if (map.size > 0) return map;
      }
    } catch {
      // Fall through to regex parser
    }
  }

  const matches = trimmed.toUpperCase().matchAll(/(\d+)\s*[:=\-.\s]\s*([A-E])/g);
  for (const m of matches) {
    const q = Number(m[1]);
    const opt = m[2];
    if (q >= 1 && q <= maxQ && opt) {
      map.set(q, opt);
    }
  }
  return map;
}

export function inferAnswerKeyTotalQuestions(map: ReadonlyMap<number, string>): number {
  if (map.size === 0) return 0;
  let maxKey = 0;
  for (const q of map.keys()) {
    if (q > maxKey) maxKey = q;
  }
  return Math.max(map.size, maxKey);
}

export function serializeAnswerKeyMap(map: Map<number, string>): string {
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([q, ans]) => `${q}:${ans}`)
    .join(', ');
}

export function generateSampleKeyForSet(count: number, setCode: OmrSetCode = 'A'): string {
  const clamped = clampExamQuestionCount(count);
  const basePattern = ['A', 'C', 'B', 'D', 'A', 'B', 'D', 'C', 'B', 'A'];
  const shift = OMR_SET_CODES.indexOf(setCode);
  const options = ['A', 'B', 'C', 'D'];
  const items: string[] = [];
  for (let i = 1; i <= clamped; i++) {
    const baseLetter = basePattern[(i - 1) % basePattern.length];
    const rotated = options[(options.indexOf(baseLetter) + shift) % 4];
    items.push(`${i}:${rotated}`);
  }
  return items.join(', ');
}

export function buildEmptyAnswerKeys(): Record<OmrSetCode, string> {
  return { A: '', B: '', C: '', D: '' };
}

export function sanitizeAnswerKeys(raw: unknown): Record<OmrSetCode, string> {
  const base = buildEmptyAnswerKeys();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  for (const code of OMR_SET_CODES) {
    if (typeof obj[code] === 'string') {
      base[code] = obj[code].trim().slice(0, 2400);
    }
  }
  return base;
}

export function buildDefaultExams(_rosters: OmrClassSection[]): OmrExam[] {
  return [];
}

export function sanitizeExamList(raw: unknown): OmrExam[] {
  if (!Array.isArray(raw)) return [];
  const valid: OmrExam[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<OmrExam>;
    if (!obj.id || !obj.name) continue;
    const questionCount = clampExamQuestionCount(obj.questionCount);
    const grace = Array.isArray(obj.examGraceQuestions)
      ? obj.examGraceQuestions
          .filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= questionCount)
          .slice(0, 100)
      : [];
    const subject = typeof obj.subject === 'string' ? obj.subject.trim().slice(0, 80) : undefined;
    const section = typeof obj.section === 'string' ? obj.section.trim().slice(0, 40) : undefined;
    const enabledSetCodes = sanitizeEnabledSetCodes(obj.enabledSetCodes, obj.useSetCodes === true);
    const useSetCodes = enabledSetCodes.length > 0;
    valid.push({
      id: String(obj.id),
      name: String(obj.name).trim().slice(0, 120),
      ...(subject ? { subject } : {}),
      ...(section ? { section } : {}),
      examDate: normalizeExamDate(obj.examDate),
      classSectionId: String(obj.classSectionId ?? '').trim(),
      classSectionLabel: String(obj.classSectionLabel ?? '').trim().slice(0, 80),
      questionCount,
      marksPerQuestion: clampMarksPerQuestion(obj.marksPerQuestion),
      negativeMarks: clampNegativeMarks(obj.negativeMarks),
      rollDigits: clampRollDigits(obj.rollDigits),
      useSetCodes,
      enabledSetCodes,
      activeSetCode: normalizeSetCode(obj.activeSetCode, enabledSetCodes[0] || 'A'),
      answerKeys: sanitizeAnswerKeys(obj.answerKeys),
      examGraceQuestions: grace,
      ...(Array.isArray(obj.savedKeySets)
        ? { savedKeySets: sanitizeEnabledSetCodes(obj.savedKeySets, false) }
        : {}),
      ...(typeof obj.isLocked === 'boolean' ? { isLocked: obj.isLocked } : {}),
      ...(typeof obj.savedAt === 'string' && obj.savedAt.length >= 10
        ? { savedAt: obj.savedAt.slice(0, 40) }
        : {}),
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    });
  }
  return valid;
}

export function loadLocalOmrExams(_rosters: OmrClassSection[]): OmrExam[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXAMS);
    if (raw) {
      const parsed = sanitizeExamList(JSON.parse(raw));
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveLocalOmrExams(exams: OmrExam[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_EXAMS, JSON.stringify(exams));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalActiveExamId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_ACTIVE_EXAM) || '';
  } catch {
    return '';
  }
}

export function saveLocalActiveExamId(examId: string): void {
  try {
    if (examId) {
      localStorage.setItem(STORAGE_KEY_ACTIVE_EXAM, examId);
    } else {
      localStorage.removeItem(STORAGE_KEY_ACTIVE_EXAM);
    }
  } catch {
    // Ignore storage errors
  }
}

export function countConfiguredSets(exam: OmrExam): number {
  return OMR_SET_CODES.filter((code) => parseAnswerKeyToMap(exam.answerKeys[code], 100).size > 0).length;
}

/**
 * Resolves the exact Master Answer Key to grade a scanned OMR sheet against,
 * prioritizing the optically detected Question Set Code (A/B/C/D) if that set has a saved key.
 */
export function resolveAnswerKeyForSet(
  exam: OmrExam,
  detectedSetCode: OmrSetCode | null | undefined
): {
  resolvedSetCode: OmrSetCode;
  keyString: string;
  keyMap: Map<number, string>;
  usedDetectedSet: boolean;
  fellBackFromSet: OmrSetCode | null;
} {
  const maxQ = Math.max(100, clampExamQuestionCount(exam.questionCount));

  if (detectedSetCode) {
    const detectedStr = exam.answerKeys[detectedSetCode] || '';
    const detectedMap = parseAnswerKeyToMap(detectedStr, maxQ);
    if (detectedMap.size > 0) {
      return {
        resolvedSetCode: detectedSetCode,
        keyString: detectedStr,
        keyMap: detectedMap,
        usedDetectedSet: true,
        fellBackFromSet: null,
      };
    }
  }

  // Fallback 1: exam's activeSetCode
  const activeCode = normalizeSetCode(exam.activeSetCode, 'A');
  const activeStr = exam.answerKeys[activeCode] || '';
  const activeMap = parseAnswerKeyToMap(activeStr, maxQ);
  if (activeMap.size > 0) {
    return {
      resolvedSetCode: activeCode,
      keyString: activeStr,
      keyMap: activeMap,
      usedDetectedSet: false,
      fellBackFromSet: detectedSetCode && detectedSetCode !== activeCode ? detectedSetCode : null,
    };
  }

  // Fallback 2: first set with any answers configured
  for (const code of OMR_SET_CODES) {
    const str = exam.answerKeys[code] || '';
    const map = parseAnswerKeyToMap(str, maxQ);
    if (map.size > 0) {
      return {
        resolvedSetCode: code,
        keyString: str,
        keyMap: map,
        usedDetectedSet: false,
        fellBackFromSet: detectedSetCode && detectedSetCode !== code ? detectedSetCode : null,
      };
    }
  }

  return {
    resolvedSetCode: activeCode,
    keyString: '',
    keyMap: new Map<number, string>(),
    usedDetectedSet: false,
    fellBackFromSet: detectedSetCode ?? null,
  };
}
