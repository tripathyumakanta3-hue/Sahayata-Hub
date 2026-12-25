import type { OmrBreakdownRow, OmrBreakdownStatus, OmrResult } from '../types';

export type StrictMarkedChoice = 'A' | 'B' | 'C' | 'D' | 'E' | 'BLANK' | 'MULTIPLE';

export function normalizeMarkedChoice(raw: string | undefined | null): StrictMarkedChoice {
  const cleaned = (raw ?? '').trim().toUpperCase();
  if (
    cleaned === 'A' ||
    cleaned === 'B' ||
    cleaned === 'C' ||
    cleaned === 'D' ||
    cleaned === 'E'
  ) {
    return cleaned;
  }
  if (
    cleaned === 'MULTIPLE' ||
    cleaned === 'M' ||
    cleaned === 'MULTI' ||
    cleaned === 'INVALID' ||
    cleaned.startsWith('MULT')
  ) {
    return 'MULTIPLE';
  }
  return 'BLANK';
}

export interface StrictQuestionInput {
  questionNumber: number;
  markedOption: string;
  originalMarkedOption?: string;
  isOverridden?: boolean;
  /** Per-student grace override (in addition to exam-wide flawed/ambiguous questions) */
  studentGrace?: boolean;
}

/**
 * Strict Boolean OMR Grading Engine:
 * - Flawed/Ambiguous Question Grace Mark: awards +1 mark (status: GRACE) regardless of response.
 * - Strictly Blank ('BLANK'): recorded as UNATTEMPTED, 0 marks awarded, zero negative impact.
 * - Multiple Darkened Bubbles ('MULTIPLE'): strictly flagged INVALID_MULTIPLE, 0 marks awarded
 *   (never counted as correct).
 * - Single Valid Choice matching Master Key: CORRECT (+1 mark).
 * - Single Valid Choice mismatching Master Key: INCORRECT (0 marks).
 */
export function evaluateStrictOmrBreakdown(params: {
  questionInputs: StrictQuestionInput[];
  answerKeyMap: Map<number, string>;
  examGraceQuestions?: ReadonlySet<number>;
}): {
  totalQuestions: number;
  attemptedCount: number;
  score: number;
  correctCount: number;
  graceCount: number;
  incorrectCount: number;
  invalidMultipleCount: number;
  unattemptedCount: number;
  accuracyPercent: number;
  breakdown: OmrBreakdownRow[];
} {
  const { questionInputs, answerKeyMap, examGraceQuestions } = params;

  let correctCount = 0;
  let graceCount = 0;
  let incorrectCount = 0;
  let invalidMultipleCount = 0;
  let unattemptedCount = 0;

  const sortedInputs = [...questionInputs].sort((a, b) => a.questionNumber - b.questionNumber);

  const breakdown: OmrBreakdownRow[] = sortedInputs.map((item) => {
    const qNum = item.questionNumber;
    const marked = normalizeMarkedChoice(item.markedOption);
    const original = normalizeMarkedChoice(item.originalMarkedOption ?? item.markedOption);
    const correctOption = (answerKeyMap.get(qNum) || '—').trim().toUpperCase();
    const isGrace = Boolean(item.studentGrace || examGraceQuestions?.has(qNum));

    let status: OmrBreakdownStatus;
    let marksAwarded = 0;

    if (isGrace) {
      status = 'GRACE';
      marksAwarded = 1;
      graceCount++;
    } else if (marked === 'BLANK') {
      status = 'UNATTEMPTED';
      marksAwarded = 0;
      unattemptedCount++;
    } else if (marked === 'MULTIPLE') {
      status = 'INVALID_MULTIPLE';
      marksAwarded = 0;
      invalidMultipleCount++;
    } else if (correctOption !== '—' && marked === correctOption) {
      status = 'CORRECT';
      marksAwarded = 1;
      correctCount++;
    } else {
      status = 'INCORRECT';
      marksAwarded = 0;
      incorrectCount++;
    }

    return {
      questionNumber: qNum,
      markedOption: marked,
      originalMarkedOption: original,
      correctOption,
      status,
      isOverridden: item.isOverridden ?? marked !== original,
      isGrace,
      isStudentGrace: Boolean(item.studentGrace),
      marksAwarded,
    };
  });

  const totalQuestions = breakdown.length;
  const attemptedCount = Math.max(0, totalQuestions - unattemptedCount);
  const score = correctCount + graceCount;
  const accuracyPercent =
    totalQuestions > 0 ? Math.round((score / totalQuestions) * 1000) / 10 : 0;

  return {
    totalQuestions,
    attemptedCount,
    score,
    correctCount,
    graceCount,
    incorrectCount,
    invalidMultipleCount,
    unattemptedCount,
    accuracyPercent,
    breakdown,
  };
}

/**
 * Re-tallies an existing OmrResult cleanly after post-scan Answer Key edits,
 * manual per-question student choice overrides, or Grace Mark updates.
 */
export function retallyOmrResult(
  existing: OmrResult,
  answerKeyMap: Map<number, string>,
  examGraceQuestions: ReadonlySet<number>,
  patch?: {
    overrideQuestion?: { questionNumber: number; nextChoice: StrictMarkedChoice };
    revertQuestionNumber?: number;
    toggleStudentGraceQuestion?: number;
  }
): OmrResult {
  const existingByQ = new Map(existing.breakdown.map((row) => [row.questionNumber, row]));

  // Union of existing questions and any newly added answer key questions
  const allQuestionNumbers = Array.from(
    new Set([
      ...existing.breakdown.map((r) => r.questionNumber),
      ...Array.from(answerKeyMap.keys()),
    ])
  )
    .filter((q) => q >= 1)
    .sort((a, b) => a - b);

  // Only include questions that belong to the existing sheet or valid key range
  const targetQuestions =
    existing.breakdown.length > 0
      ? existing.breakdown.map((r) => r.questionNumber)
      : allQuestionNumbers;

  const inputs: StrictQuestionInput[] = targetQuestions.map((qNum) => {
    const prev = existingByQ.get(qNum);
    const originalChoice = normalizeMarkedChoice(prev?.originalMarkedOption ?? prev?.markedOption);
    let nextChoice = normalizeMarkedChoice(prev?.markedOption);
    let studentGrace = Boolean(prev?.isStudentGrace);

    if (patch?.overrideQuestion && patch.overrideQuestion.questionNumber === qNum) {
      nextChoice = patch.overrideQuestion.nextChoice;
    }
    if (patch?.revertQuestionNumber === qNum) {
      nextChoice = originalChoice;
    }
    if (patch?.toggleStudentGraceQuestion === qNum) {
      studentGrace = !studentGrace;
    }

    return {
      questionNumber: qNum,
      markedOption: nextChoice,
      originalMarkedOption: originalChoice,
      isOverridden: nextChoice !== originalChoice,
      studentGrace,
    };
  });

  const evaluated = evaluateStrictOmrBreakdown({
    questionInputs: inputs,
    answerKeyMap,
    examGraceQuestions,
  });

  return {
    ...existing,
    ...evaluated,
  };
}
