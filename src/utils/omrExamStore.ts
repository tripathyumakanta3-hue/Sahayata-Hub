import type { OmrClassSection, OmrExam, OmrSetCode } from '../types';
import { clampRollDigits, formatClassSectionLabel } from './omrRosterStore';

const STORAGE_KEY_EXAMS = 'sahayata_hub_omr_exams_v1';

export const OMR_SET_CODES: readonly OmrSetCode[] = ['A', 'B', 'C', 'D'] as const;

export const OMR_QUESTION_PRESETS = [20, 25, 30, 40, 50, 60, 75, 80, 100] as const;

export function clampExamQuestionCount(value: number | string | undefined | null): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 20;
  return Math.max(20, Math.min(100, n));
}

export function normalizeSetCode(raw: unknown, fallback: OmrSetCode = 'A'): OmrSetCode {
  const str = String(raw ?? '').trim().toUpperCase();
  if (str === 'A' || str === 'B' || str === 'C' || str === 'D') {
    return str;
  }
  return fallback;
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
  const matches = (rawKey || '').toUpperCase().matchAll(/(\d+)\s*[:=\-.\s]\s*([A-E])/g);
  for (const m of matches) {
    const q = Number(m[1]);
    const opt = m[2];
    if (q >= 1 && q <= maxQ && opt) {
      map.set(q, opt);
    }
  }
  return map;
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
      base[code] = obj[code].trim().slice(0, 1200);
    }
  }
  return base;
}

export function buildDefaultExams(rosters: OmrClassSection[]): OmrExam[] {
  const now = new Date().toISOString();
  const today = getTodayIsoDate();
  const firstClass = rosters[0];
  const secondClass = rosters[1] || rosters[0];

  const firstClassId = firstClass?.id || '';
  const firstClassLabel = firstClass ? formatClassSectionLabel(firstClass) : 'Class 10 - Sec A';
  const firstRollDigits = firstClass ? clampRollDigits(firstClass.rollDigits) : 2;

  const secondClassId = secondClass?.id || firstClassId;
  const secondClassLabel = secondClass ? formatClassSectionLabel(secondClass) : firstClassLabel;
  const secondRollDigits = secondClass ? clampRollDigits(secondClass.rollDigits) : 3;

  return [
    {
      id: 'exam-unit-test-1',
      name: 'Unit Test 1 — Science',
      examDate: today,
      classSectionId: firstClassId,
      classSectionLabel: firstClassLabel,
      questionCount: 20,
      rollDigits: firstRollDigits,
      activeSetCode: 'A',
      answerKeys: {
        A: generateSampleKeyForSet(20, 'A'),
        B: generateSampleKeyForSet(20, 'B'),
        C: generateSampleKeyForSet(20, 'C'),
        D: generateSampleKeyForSet(20, 'D'),
      },
      examGraceQuestions: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'exam-half-yearly-50q',
      name: 'Half-Yearly Assessment',
      examDate: today,
      classSectionId: secondClassId,
      classSectionLabel: secondClassLabel,
      questionCount: 50,
      rollDigits: secondRollDigits,
      activeSetCode: 'A',
      answerKeys: {
        A: generateSampleKeyForSet(50, 'A'),
        B: generateSampleKeyForSet(50, 'B'),
        C: '',
        D: '',
      },
      examGraceQuestions: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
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
    valid.push({
      id: String(obj.id),
      name: String(obj.name).trim().slice(0, 120),
      examDate: normalizeExamDate(obj.examDate),
      classSectionId: String(obj.classSectionId ?? '').trim(),
      classSectionLabel: String(obj.classSectionLabel ?? '').trim().slice(0, 80),
      questionCount,
      rollDigits: clampRollDigits(obj.rollDigits),
      activeSetCode: normalizeSetCode(obj.activeSetCode, 'A'),
      answerKeys: sanitizeAnswerKeys(obj.answerKeys),
      examGraceQuestions: grace,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    });
  }
  return valid;
}

export function loadLocalOmrExams(rosters: OmrClassSection[]): OmrExam[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXAMS);
    if (raw) {
      const parsed = sanitizeExamList(JSON.parse(raw));
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  const seeded = buildDefaultExams(rosters);
  saveLocalOmrExams(seeded);
  return seeded;
}

export function saveLocalOmrExams(exams: OmrExam[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_EXAMS, JSON.stringify(exams));
  } catch {
    // Ignore storage quota errors
  }
}

export function countConfiguredSets(exam: OmrExam): number {
  return OMR_SET_CODES.filter((code) => parseAnswerKeyToMap(exam.answerKeys[code], exam.questionCount).size > 0).length;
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
  const maxQ = clampExamQuestionCount(exam.questionCount);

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
