import type { OmrSetCode, RollDigitCount } from '../types';

export const OMR_OPTIONS = ['A', 'B', 'C', 'D'] as const;
export type OmrOptionLetter = (typeof OMR_OPTIONS)[number];
export const OMR_ROLL_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Shared physical & fiducial-normalized geometry for School Sahayak A4 OMR Sheets (20–100 Questions)
 * with configurable 2–5 digit Roll Number Bubbling Grids and Question Set Code (A–D) row.
 *
 * Every coordinate is defined in millimeters on a fixed 190mm × 270mm printable sheet:
 * - 4 solid black 10mm × 10mm corner registration squares sit at:
 *   TL center = (9mm, 9mm)
 *   TR center = (181mm, 9mm)
 *   BL center = (9mm, 261mm)
 *   BR center = (181mm, 261mm)
 *
 * - Fiducial coordinate frame spans between the 4 corner mark centers:
 *   FIDUCIAL_W_MM = 172mm (x: 9mm .. 181mm)
 *   FIDUCIAL_H_MM = 252mm (y: 9mm .. 261mm)
 *
 * Normalized coordinates (nx, ny) ∈ [0, 1] × [0, 1] map directly to this exact
 * fiducial frame, guaranteeing 1:1 alignment between:
 * 1) Printed A4 PDF & HTML sheets (`downloadOmrSheetsPdf` / `downloadPrintableOmrSheet`)
 * 2) Synthetic test/demo camera photos (`renderSyntheticOmrSheetDataUrl`)
 * 3) Perspective-deskewed optical Roll Number & Answer bubble mapping (`omrVisionEngine`)
 */
export const OMR_SHEET_SPEC = {
  sheetWidthMm: 190,
  sheetHeightMm: 270,
  markSizeMm: 10,
  markOffsetMm: 4, // 4mm quiet margin from sheet edge -> center at 4 + 5 = 9mm
  perimeterDotRadiusMm: 3.6, // 7.2mm solid black perimeter midpoint registration dots
  markCenterXLeftMm: 9,
  markCenterXRightMm: 181,
  markCenterXMidMm: 95, // (9 + 181) / 2
  markCenterYTopMm: 9,
  markCenterYBottomMm: 261,
  markCenterYMidMm: 135, // (9 + 261) / 2
  fiducialWidthMm: 172,
  fiducialHeightMm: 252,
  // Roll Number Bubbling Grid outer box (top-right identification zone, clear of TR & TM marks)
  rollGridLeftMm: 116,
  rollGridRightMm: 173,
  rollGridTopMm: 16.5,
  rollGridBottomMm: 75.0,
  // Question Set Code (A/B/C/D) bubble row outer box (below student info card, left of Roll Grid)
  setCodeLeftMm: 16,
  setCodeRightMm: 111,
  setCodeTopMm: 63.5,
  setCodeBottomMm: 75.0,
  // Answer bubble grid outer box in normalized fiducial coordinates [0..1]
  // Starts at y = 9 + 0.278 * 252 = 79.06mm (4mm below Roll Number Grid & Set Code Row)
  gridLeftN: 0.035,
  gridRightN: 0.965,
  gridTopN: 0.278,
  gridBottomN: 0.952,
} as const;

export type PerimeterSlot = 'tl' | 'tm' | 'tr' | 'rm' | 'br' | 'bm' | 'bl' | 'lm';

export const PERIMETER_SLOTS: PerimeterSlot[] = ['tl', 'tm', 'tr', 'rm', 'br', 'bm', 'bl', 'lm'];

export interface PerimeterDotSpec {
  slot: PerimeterSlot;
  kind: 'corner' | 'midpoint';
  xMm: number;
  yMm: number;
  nx: number;
  ny: number;
}

export const OMR_PERIMETER_DOTS: readonly PerimeterDotSpec[] = [
  { slot: 'tl', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: OMR_SHEET_SPEC.markCenterYTopMm, nx: 0, ny: 0 },
  { slot: 'tm', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXMidMm, yMm: OMR_SHEET_SPEC.markCenterYTopMm, nx: 0.5, ny: 0 },
  { slot: 'tr', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: OMR_SHEET_SPEC.markCenterYTopMm, nx: 1, ny: 0 },
  { slot: 'rm', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: OMR_SHEET_SPEC.markCenterYMidMm, nx: 1, ny: 0.5 },
  { slot: 'br', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, nx: 1, ny: 1 },
  { slot: 'bm', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXMidMm, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, nx: 0.5, ny: 1 },
  { slot: 'bl', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, nx: 0, ny: 1 },
  { slot: 'lm', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: OMR_SHEET_SPEC.markCenterYMidMm, nx: 0, ny: 0.5 },
] as const;

export interface FiducialPoint16Spec {
  id: string;
  kind: 'corner' | 'midpoint' | 'quarter';
  xMm: number;
  yMm: number;
  radiusMm: number;
  nx: number;
  ny: number;
}

const Q_X_LEFT = OMR_SHEET_SPEC.markCenterXLeftMm + OMR_SHEET_SPEC.fiducialWidthMm * 0.25;
const Q_X_RIGHT = OMR_SHEET_SPEC.markCenterXLeftMm + OMR_SHEET_SPEC.fiducialWidthMm * 0.75;
const Q_Y_TOP = OMR_SHEET_SPEC.markCenterYTopMm + OMR_SHEET_SPEC.fiducialHeightMm * 0.25;
const Q_Y_BOTTOM = OMR_SHEET_SPEC.markCenterYTopMm + OMR_SHEET_SPEC.fiducialHeightMm * 0.75;

/**
 * Silent 16-point perimeter fiducial grid:
 * 4 corner registration squares + 12 perimeter alignment dots (quarter & midpoint on every edge).
 */
export const OMR_16_POINT_FIDUCIALS: readonly FiducialPoint16Spec[] = [
  { id: 'c-tl', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: OMR_SHEET_SPEC.markCenterYTopMm, radiusMm: 0, nx: 0, ny: 0 },
  { id: 't-25', kind: 'quarter', xMm: Q_X_LEFT, yMm: OMR_SHEET_SPEC.markCenterYTopMm, radiusMm: 2.2, nx: 0.25, ny: 0 },
  { id: 't-50', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXMidMm, yMm: OMR_SHEET_SPEC.markCenterYTopMm, radiusMm: OMR_SHEET_SPEC.perimeterDotRadiusMm, nx: 0.5, ny: 0 },
  { id: 't-75', kind: 'quarter', xMm: Q_X_RIGHT, yMm: OMR_SHEET_SPEC.markCenterYTopMm, radiusMm: 2.2, nx: 0.75, ny: 0 },
  { id: 'c-tr', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: OMR_SHEET_SPEC.markCenterYTopMm, radiusMm: 0, nx: 1, ny: 0 },
  { id: 'r-25', kind: 'quarter', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: Q_Y_TOP, radiusMm: 2.2, nx: 1, ny: 0.25 },
  { id: 'r-50', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: OMR_SHEET_SPEC.markCenterYMidMm, radiusMm: OMR_SHEET_SPEC.perimeterDotRadiusMm, nx: 1, ny: 0.5 },
  { id: 'r-75', kind: 'quarter', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: Q_Y_BOTTOM, radiusMm: 2.2, nx: 1, ny: 0.75 },
  { id: 'c-br', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXRightMm, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, radiusMm: 0, nx: 1, ny: 1 },
  { id: 'b-75', kind: 'quarter', xMm: Q_X_RIGHT, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, radiusMm: 2.2, nx: 0.75, ny: 1 },
  { id: 'b-50', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXMidMm, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, radiusMm: OMR_SHEET_SPEC.perimeterDotRadiusMm, nx: 0.5, ny: 1 },
  { id: 'b-25', kind: 'quarter', xMm: Q_X_LEFT, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, radiusMm: 2.2, nx: 0.25, ny: 1 },
  { id: 'c-bl', kind: 'corner', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: OMR_SHEET_SPEC.markCenterYBottomMm, radiusMm: 0, nx: 0, ny: 1 },
  { id: 'l-75', kind: 'quarter', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: Q_Y_BOTTOM, radiusMm: 2.2, nx: 0, ny: 0.75 },
  { id: 'l-50', kind: 'midpoint', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: OMR_SHEET_SPEC.markCenterYMidMm, radiusMm: OMR_SHEET_SPEC.perimeterDotRadiusMm, nx: 0, ny: 0.5 },
  { id: 'l-25', kind: 'quarter', xMm: OMR_SHEET_SPEC.markCenterXLeftMm, yMm: Q_Y_TOP, radiusMm: 2.2, nx: 0, ny: 0.25 },
] as const;

export interface CanonicalBubbleSpec {
  questionNumber: number;
  option: OmrOptionLetter;
  optionIndex: number;
  colIndex: number;
  rowIndex: number;
  /** Center X normalized in fiducial frame [0..1] (0 = TL/BL mark center, 1 = TR/BR mark center) */
  nx: number;
  /** Center Y normalized in fiducial frame [0..1] (0 = TL/TR mark center, 1 = BL/BR mark center) */
  ny: number;
  /** Bubble radius normalized relative to fiducialWidth */
  radiusNx: number;
  /** Center X in mm on the 190×270mm printable sheet */
  xMm: number;
  /** Center Y in mm on the 190×270mm printable sheet */
  yMm: number;
  /** Bubble radius in mm on the 190×270mm printable sheet */
  radiusMm: number;
}

export interface CanonicalRollBubbleSpec {
  colIndex: number; // 0 .. rollDigits-1 (most-significant digit on left)
  digit: number; // 0 .. 9
  nx: number;
  ny: number;
  radiusNx: number;
  xMm: number;
  yMm: number;
  radiusMm: number;
}

export interface CanonicalRollColumnSpec {
  colIndex: number;
  centerXMm: number;
  boxLeftMm: number;
  boxTopMm: number;
  boxWidthMm: number;
  boxHeightMm: number;
}

export interface CanonicalRollGridSpec {
  digitCount: RollDigitCount;
  leftMm: number;
  topMm: number;
  widthMm: number;
  heightMm: number;
  titleHeightMm: number;
  digitBoxRowHeightMm: number;
  labelRailWidthMm: number;
  bubblesTopMm: number;
  rowHeightMm: number;
  colStepMm: number;
  radiusMm: number;
  leftN: number;
  topN: number;
  widthN: number;
  heightN: number;
  columns: CanonicalRollColumnSpec[];
  bubbles: CanonicalRollBubbleSpec[];
  bubblesByColumn: Map<number, CanonicalRollBubbleSpec[]>;
}

export interface CanonicalColumnSpec {
  colIndex: number;
  startQ: number;
  endQ: number;
  leftN: number;
  widthN: number;
  topN: number;
  heightN: number;
  headerHeightN: number;
  rowHeightN: number;
  qNumColWidthN: number;
  leftMm: number;
  widthMm: number;
  topMm: number;
  heightMm: number;
  headerHeightMm: number;
  rowHeightMm: number;
  qNumColWidthMm: number;
}

export interface CanonicalSetCodeBubbleSpec {
  code: OmrSetCode;
  index: number;
  nx: number;
  ny: number;
  radiusNx: number;
  xMm: number;
  yMm: number;
  radiusMm: number;
}

export interface CanonicalSetCodeSpec {
  leftMm: number;
  topMm: number;
  widthMm: number;
  heightMm: number;
  labelWidthMm: number;
  bubbles: CanonicalSetCodeBubbleSpec[];
}

export interface CanonicalOmrLayout {
  totalQuestions: number;
  rollDigits: RollDigitCount;
  numCols: number;
  rowsPerCol: number;
  rollGrid: CanonicalRollGridSpec;
  setCodeGrid: CanonicalSetCodeSpec;
  columns: CanonicalColumnSpec[];
  bubbles: CanonicalBubbleSpec[];
  bubblesByQuestion: Map<number, CanonicalBubbleSpec[]>;
}

export function normalizeRollDigitCount(value: number | undefined): RollDigitCount {
  if (value === 2 || value === 3 || value === 4 || value === 5) return value;
  const rounded = Math.round(Number(value) || 3);
  if (rounded <= 2) return 2;
  if (rounded === 3) return 3;
  if (rounded === 4) return 4;
  return 5;
}

function buildCanonicalRollGrid(digitCount: RollDigitCount): CanonicalRollGridSpec {
  const {
    markCenterXLeftMm,
    markCenterYTopMm,
    fiducialWidthMm,
    fiducialHeightMm,
    rollGridLeftMm,
    rollGridRightMm,
    rollGridTopMm,
    rollGridBottomMm,
  } = OMR_SHEET_SPEC;

  const widthMm = rollGridRightMm - rollGridLeftMm; // 57mm
  const heightMm = rollGridBottomMm - rollGridTopMm; // 58.5mm
  const titleHeightMm = 4.5;
  const digitBoxRowHeightMm = 7.0;
  const labelRailWidthMm = 6.0;
  const bubblesTopMm = rollGridTopMm + titleHeightMm + digitBoxRowHeightMm + 0.4;
  const bubblesAreaHeightMm = rollGridBottomMm - bubblesTopMm - 0.3; // 46.3mm
  const rowHeightMm = bubblesAreaHeightMm / 10; // ~4.63mm per digit 0..9

  const bubbleColsAreaLeftMm = rollGridLeftMm + labelRailWidthMm;
  const bubbleColsAreaWidthMm = widthMm - labelRailWidthMm; // 51mm
  const colStepMm = bubbleColsAreaWidthMm / digitCount;
  const radiusMm = Math.min(colStepMm * 0.32, rowHeightMm * 0.355, 1.65);
  const radiusNx = radiusMm / fiducialWidthMm;

  const columns: CanonicalRollColumnSpec[] = [];
  const bubbles: CanonicalRollBubbleSpec[] = [];
  const bubblesByColumn = new Map<number, CanonicalRollBubbleSpec[]>();

  const boxWidthMm = Math.min(colStepMm * 0.78, 8.2);
  const boxHeightMm = digitBoxRowHeightMm - 1.4;
  const boxTopMm = rollGridTopMm + titleHeightMm + 0.7;

  for (let c = 0; c < digitCount; c++) {
    const centerXMm = bubbleColsAreaLeftMm + (c + 0.5) * colStepMm;
    columns.push({
      colIndex: c,
      centerXMm,
      boxLeftMm: centerXMm - boxWidthMm / 2,
      boxTopMm,
      boxWidthMm,
      boxHeightMm,
    });

    const colBubbles: CanonicalRollBubbleSpec[] = [];
    for (const digit of OMR_ROLL_DIGITS) {
      const yMm = bubblesTopMm + (digit + 0.5) * rowHeightMm;
      const nx = (centerXMm - markCenterXLeftMm) / fiducialWidthMm;
      const ny = (yMm - markCenterYTopMm) / fiducialHeightMm;

      const spec: CanonicalRollBubbleSpec = {
        colIndex: c,
        digit,
        nx,
        ny,
        radiusNx,
        xMm: centerXMm,
        yMm,
        radiusMm,
      };
      bubbles.push(spec);
      colBubbles.push(spec);
    }
    bubblesByColumn.set(c, colBubbles);
  }

  return {
    digitCount,
    leftMm: rollGridLeftMm,
    topMm: rollGridTopMm,
    widthMm,
    heightMm,
    titleHeightMm,
    digitBoxRowHeightMm,
    labelRailWidthMm,
    bubblesTopMm,
    rowHeightMm,
    colStepMm,
    radiusMm,
    leftN: (rollGridLeftMm - markCenterXLeftMm) / fiducialWidthMm,
    topN: (rollGridTopMm - markCenterYTopMm) / fiducialHeightMm,
    widthN: widthMm / fiducialWidthMm,
    heightN: heightMm / fiducialHeightMm,
    columns,
    bubbles,
    bubblesByColumn,
  };
}

function buildCanonicalSetCodeGrid(): CanonicalSetCodeSpec {
  const {
    markCenterXLeftMm,
    markCenterYTopMm,
    fiducialWidthMm,
    fiducialHeightMm,
    setCodeLeftMm,
    setCodeRightMm,
    setCodeTopMm,
    setCodeBottomMm,
  } = OMR_SHEET_SPEC;

  const widthMm = setCodeRightMm - setCodeLeftMm; // 95mm
  const heightMm = setCodeBottomMm - setCodeTopMm; // 11.5mm
  const labelWidthMm = 35; // x: 16..51mm label rail
  const bubbleAreaLeftMm = setCodeLeftMm + labelWidthMm + 1; // 52mm
  const bubbleAreaWidthMm = setCodeRightMm - bubbleAreaLeftMm - 2; // 57mm
  const stepMm = bubbleAreaWidthMm / 4; // 14.25mm
  const centerYMm = setCodeTopMm + heightMm / 2; // 69.25mm
  const radiusMm = 3.1;
  const radiusNx = radiusMm / fiducialWidthMm;

  const bubbles: CanonicalSetCodeBubbleSpec[] = OMR_OPTIONS.map((code, index) => {
    const xMm = bubbleAreaLeftMm + (index + 0.5) * stepMm;
    const nx = (xMm - markCenterXLeftMm) / fiducialWidthMm;
    const ny = (centerYMm - markCenterYTopMm) / fiducialHeightMm;
    return {
      code,
      index,
      nx,
      ny,
      radiusNx,
      xMm,
      yMm: centerYMm,
      radiusMm,
    };
  });

  return {
    leftMm: setCodeLeftMm,
    topMm: setCodeTopMm,
    widthMm,
    heightMm,
    labelWidthMm,
    bubbles,
  };
}

export function getCanonicalOmrLayout(
  questionCount: number,
  rollDigits: RollDigitCount = 3
): CanonicalOmrLayout {
  const totalQuestions = Math.max(1, Math.min(200, Math.round(questionCount || 20)));
  const safeRollDigits = normalizeRollDigitCount(rollDigits);
  const numCols =
    totalQuestions <= 40 ? 2 : totalQuestions <= 60 ? 3 : totalQuestions <= 100 ? 4 : 5;
  const rowsPerCol = Math.ceil(totalQuestions / numCols);

  const {
    fiducialWidthMm,
    fiducialHeightMm,
    markCenterXLeftMm,
    markCenterYTopMm,
    gridLeftN,
    gridRightN,
    gridTopN,
    gridBottomN,
  } = OMR_SHEET_SPEC;

  const totalGridWidthN = gridRightN - gridLeftN;
  const totalGridHeightN = gridBottomN - gridTopN;

  const colGapN = numCols === 2 ? 0.045 : numCols === 3 ? 0.028 : 0.018;
  const colWidthN = (totalGridWidthN - colGapN * (numCols - 1)) / numCols;

  const headerHeightN = 0.03;
  const bodyTopOffsetN = headerHeightN + 0.007;
  const usableBodyHeightN = totalGridHeightN - bodyTopOffsetN - 0.006;

  // Keep consistent, generous row pitch while guaranteeing up to 20 rows fit effortlessly
  const maxRowHeightN = 0.04;
  const rowHeightN = Math.min(maxRowHeightN, usableBodyHeightN / Math.max(1, rowsPerCol));

  // Question number lane occupies ~23% of column width
  const qNumColWidthN = colWidthN * 0.23;
  const bubbleAreaLeftOffsetN = qNumColWidthN + colWidthN * 0.03;
  const bubbleAreaWidthN = colWidthN - bubbleAreaLeftOffsetN - colWidthN * 0.03;
  const bubbleStepN = bubbleAreaWidthN / 4;

  // Compute bubble radius cleanly in mm so circles never touch horizontally or vertically
  const bubbleStepMm = bubbleStepN * fiducialWidthMm;
  const rowHeightMm = rowHeightN * fiducialHeightMm;
  const radiusMm = Math.min(bubbleStepMm * 0.34, rowHeightMm * 0.34, 3.15);
  const radiusNx = radiusMm / fiducialWidthMm;

  const columns: CanonicalColumnSpec[] = [];
  const bubbles: CanonicalBubbleSpec[] = [];
  const bubblesByQuestion = new Map<number, CanonicalBubbleSpec[]>();

  for (let c = 0; c < numCols; c++) {
    const startQ = c * rowsPerCol + 1;
    const endQ = Math.min(totalQuestions, (c + 1) * rowsPerCol);
    if (startQ > totalQuestions) break;

    const colRows = endQ - startQ + 1;
    const leftN = gridLeftN + c * (colWidthN + colGapN);
    const colHeightN = bodyTopOffsetN + colRows * rowHeightN + 0.006;

    columns.push({
      colIndex: c,
      startQ,
      endQ,
      leftN,
      widthN: colWidthN,
      topN: gridTopN,
      heightN: colHeightN,
      headerHeightN,
      rowHeightN,
      qNumColWidthN,
      leftMm: markCenterXLeftMm + leftN * fiducialWidthMm,
      widthMm: colWidthN * fiducialWidthMm,
      topMm: markCenterYTopMm + gridTopN * fiducialHeightMm,
      heightMm: colHeightN * fiducialHeightMm,
      headerHeightMm: headerHeightN * fiducialHeightMm,
      rowHeightMm,
      qNumColWidthMm: qNumColWidthN * fiducialWidthMm,
    });

    for (let q = startQ; q <= endQ; q++) {
      const rIdx = q - startQ;
      const ny = gridTopN + bodyTopOffsetN + (rIdx + 0.5) * rowHeightN;
      const yMm = markCenterYTopMm + ny * fiducialHeightMm;
      const qBubbles: CanonicalBubbleSpec[] = [];

      OMR_OPTIONS.forEach((option, optionIndex) => {
        const nx = leftN + bubbleAreaLeftOffsetN + (optionIndex + 0.5) * bubbleStepN;
        const xMm = markCenterXLeftMm + nx * fiducialWidthMm;

        const spec: CanonicalBubbleSpec = {
          questionNumber: q,
          option,
          optionIndex,
          colIndex: c,
          rowIndex: rIdx,
          nx,
          ny,
          radiusNx,
          xMm,
          yMm,
          radiusMm,
        };
        bubbles.push(spec);
        qBubbles.push(spec);
      });

      bubblesByQuestion.set(q, qBubbles);
    }
  }

  return {
    totalQuestions,
    rollDigits: safeRollDigits,
    numCols,
    rowsPerCol,
    rollGrid: buildCanonicalRollGrid(safeRollDigits),
    setCodeGrid: buildCanonicalSetCodeGrid(),
    columns,
    bubbles,
    bubblesByQuestion,
  };
}

/**
 * Draws a crisp canonical OMR sheet onto an offscreen canvas using the exact
 * `getCanonicalOmrLayout` geometry (including the configurable 2–5 digit Roll Number
 * bubbling grid and optional personalized student metadata), optionally applying
 * realistic camera perspective tilt, rotation, and tabletop background.
 */
export function renderSyntheticOmrSheetDataUrl(
  totalQuestions: number,
  answersByQ: Map<number, string>,
  headerTitle: string,
  options?: {
    simulateCameraSkew?: boolean;
    rollDigits?: RollDigitCount;
    prefilledRollNumber?: string;
    studentName?: string;
    classSectionLabel?: string;
    examDate?: string;
    questionSetCode?: OmrSetCode | null;
    enabledSetCodes?: OmrSetCode[];
  }
): string {
  const simulateCameraSkew = options?.simulateCameraSkew ?? true;
  const rollDigits = normalizeRollDigitCount(options?.rollDigits ?? 3);
  const layout = getCanonicalOmrLayout(totalQuestions, rollDigits);

  // Render clean flat sheet at 5 px/mm -> 950 × 1350 px
  const pxPerMm = 5;
  const sheetW = OMR_SHEET_SPEC.sheetWidthMm * pxPerMm;
  const sheetH = OMR_SHEET_SPEC.sheetHeightMm * pxPerMm;

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = sheetW;
  sheetCanvas.height = sheetH;
  const ctx = sheetCanvas.getContext('2d');
  if (!ctx) return '';

  // Pure white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Silent 16-Point Perimeter Registration Grid (4 corner anchors + 12 edge alignment dots)
  ctx.fillStyle = '#000000';
  const markPx = OMR_SHEET_SPEC.markSizeMm * pxPerMm;
  const offsetPx = OMR_SHEET_SPEC.markOffsetMm * pxPerMm;
  ctx.fillRect(offsetPx, offsetPx, markPx, markPx); // TL
  ctx.fillRect(sheetW - offsetPx - markPx, offsetPx, markPx, markPx); // TR
  ctx.fillRect(offsetPx, sheetH - offsetPx - markPx, markPx, markPx); // BL
  ctx.fillRect(sheetW - offsetPx - markPx, sheetH - offsetPx - markPx, markPx, markPx); // BR

  for (const dot of OMR_16_POINT_FIDUCIALS) {
    if (dot.kind === 'corner') continue;
    ctx.beginPath();
    ctx.arc(dot.xMm * pxPerMm, dot.yMm * pxPerMm, dot.radiusMm * pxPerMm, 0, Math.PI * 2);
    ctx.fill();
  }

  // Left identification & exam header block (x: 16mm..111mm, y: 16.5mm..75mm)
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(headerTitle.slice(0, 34), 16 * pxPerMm, 22 * pxPerMm);

  ctx.font = '600 12px sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(
    `SAHAYATA SMART SCHOOL · ${layout.totalQuestions}Q OMR · ${rollDigits}-DIGIT ROLL${
      options?.examDate ? ` · ${options.examDate}` : ''
    }`,
    16 * pxPerMm,
    27.2 * pxPerMm
  );

  // Student info card box (y: 30.5..62.0mm)
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(16 * pxPerMm, 30.5 * pxPerMm, 95 * pxPerMm, 31.5 * pxPerMm);

  const normalizedRollDigits = (options?.prefilledRollNumber || '')
    .replace(/\D/g, '')
    .slice(-rollDigits)
    .padStart(rollDigits, '0');
  const hasRoll = Boolean(
    options?.prefilledRollNumber && options.prefilledRollNumber.replace(/\D/g, '').length > 0
  );

  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('NAME:', 19 * pxPerMm, 38.5 * pxPerMm);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(options?.studentName || '__________________________', 35 * pxPerMm, 38.5 * pxPerMm);

  ctx.fillStyle = '#334155';
  ctx.fillText('CLASS:', 19 * pxPerMm, 48 * pxPerMm);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(options?.classSectionLabel || '________________', 35 * pxPerMm, 48 * pxPerMm);

  ctx.fillStyle = '#334155';
  ctx.fillText('ROLL NO:', 19 * pxPerMm, 57.5 * pxPerMm);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(hasRoll ? normalizedRollDigits : '________', 40 * pxPerMm, 57.5 * pxPerMm);

  if (options?.examDate) {
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('DATE:', 75 * pxPerMm, 57.5 * pxPerMm);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(options.examDate, 86 * pxPerMm, 57.5 * pxPerMm);
  }

  // Question Set Code Bubble Row — conditional rendering:
  // When no set code option (A–D) is selected, render completely blank white space.
  // When specific set codes are selected, render only those codes.
  const activeSetCodes: OmrSetCode[] = Array.isArray(options?.enabledSetCodes)
    ? options.enabledSetCodes
    : options?.questionSetCode
    ? [options.questionSetCode]
    : [];

  if (activeSetCodes.length > 0) {
    const sc = layout.setCodeGrid;
    const filteredBubbles = sc.bubbles.filter((sb) => activeSetCodes.includes(sb.code));
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(sc.leftMm * pxPerMm, sc.topMm * pxPerMm, sc.widthMm * pxPerMm, sc.heightMm * pxPerMm);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sc.leftMm * pxPerMm, sc.topMm * pxPerMm, sc.widthMm * pxPerMm, sc.heightMm * pxPerMm);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sc.leftMm * pxPerMm, sc.topMm * pxPerMm, sc.labelWidthMm * pxPerMm, sc.heightMm * pxPerMm);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'QUESTION SET',
      (sc.leftMm + sc.labelWidthMm / 2) * pxPerMm,
      (sc.topMm + 5.1) * pxPerMm
    );
    ctx.font = '600 10px monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      filteredBubbles.length === 1 ? `SET ${filteredBubbles[0].code}` : 'DARKEN ONE',
      (sc.leftMm + sc.labelWidthMm / 2) * pxPerMm,
      (sc.topMm + 9.2) * pxPerMm
    );

    for (const sb of filteredBubbles) {
      const cx = sb.xMm * pxPerMm;
      const cy = sb.yMm * pxPerMm;
      const r = sb.radiusMm * pxPerMm;
      const isMarked = options?.questionSetCode === sb.code;

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (isMarked) {
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sb.code, cx, cy + 5);
      }
    }
  }

  // Render fiducial-locked Roll Number Bubbling Grid (top-right)
  const rg = layout.rollGrid;
  const rgX = rg.leftMm * pxPerMm;
  const rgY = rg.topMm * pxPerMm;
  const rgW = rg.widthMm * pxPerMm;
  const rgH = rg.heightMm * pxPerMm;
  const rgTitleH = rg.titleHeightMm * pxPerMm;
  const rgDigitH = rg.digitBoxRowHeightMm * pxPerMm;
  const rgRailW = rg.labelRailWidthMm * pxPerMm;

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(rgX, rgY, rgW, rgH);

  // Title bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(rgX, rgY, rgW, rgTitleH);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`ROLL NUMBER (${rollDigits} DIGITS)`, rgX + rgW / 2, rgY + rgTitleH * 0.72);

  // Digit write-in boxes row
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(rgX + 1, rgY + rgTitleH, rgW - 2, rgDigitH);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rgX, rgY + rgTitleH + rgDigitH);
  ctx.lineTo(rgX + rgW, rgY + rgTitleH + rgDigitH);
  ctx.stroke();

  for (const col of rg.columns) {
    const bx = col.boxLeftMm * pxPerMm;
    const by = col.boxTopMm * pxPerMm;
    const bw = col.boxWidthMm * pxPerMm;
    const bh = col.boxHeightMm * pxPerMm;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx, by, bw, bh);

    if (hasRoll) {
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(normalizedRollDigits[col.colIndex] || '', bx + bw / 2, by + bh * 0.76);
    }
  }

  // Left digit label rail (0..9)
  for (const d of OMR_ROLL_DIGITS) {
    const rowY = (rg.bubblesTopMm + (d + 0.5) * rg.rowHeightMm) * pxPerMm;
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(d), rgX + rgRailW / 2, rowY + 4);
  }

  // Roll Number bubbles (0..9 × rollDigits)
  for (const b of rg.bubbles) {
    const cx = b.xMm * pxPerMm;
    const cy = b.yMm * pxPerMm;
    const r = b.radiusMm * pxPerMm;
    const isMarked = hasRoll && Number(normalizedRollDigits[b.colIndex]) === b.digit;

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (isMarked) {
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '600 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(b.digit), cx, cy + 3);
    }
  }

  // Render exact canonical answer columns & bubbles
  for (const col of layout.columns) {
    const x = col.leftMm * pxPerMm;
    const y = col.topMm * pxPerMm;
    const w = col.widthMm * pxPerMm;
    const h = col.heightMm * pxPerMm;
    const hdrH = col.headerHeightMm * pxPerMm;
    const qColW = col.qNumColWidthMm * pxPerMm;

    // Column box outline
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, w, h);

    // Header bar
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x + 1, y + 1, w - 2, hdrH);
    ctx.fillStyle = '#0f172a';
    ctx.font = `bold ${layout.numCols >= 4 ? 13 : 15}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('Q#', x + qColW / 2, y + hdrH * 0.7);

    // Option letters in column header
    const firstRowBubbles = layout.bubblesByQuestion.get(col.startQ) || [];
    for (const b of firstRowBubbles) {
      ctx.fillText(b.option, b.xMm * pxPerMm, y + hdrH * 0.7);
    }

    // Rows
    for (let q = col.startQ; q <= col.endQ; q++) {
      const qBubbles = layout.bubblesByQuestion.get(q) || [];
      if (qBubbles.length === 0) continue;
      const cy = qBubbles[0].yMm * pxPerMm;
      const rowH = col.rowHeightMm * pxPerMm;
      const rIdx = q - col.startQ;

      if (rIdx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + 1, cy - rowH / 2, w - 2, rowH);
      }

      // Question number
      ctx.fillStyle = '#0f172a';
      ctx.font = `bold ${layout.numCols >= 4 ? 13 : 15}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(String(q).padStart(2, '0'), x + qColW / 2, cy + 5);

      const marked = (answersByQ.get(q) || '').toUpperCase();

      for (const b of qBubbles) {
        const cx = b.xMm * pxPerMm;
        const r = b.radiusMm * pxPerMm;

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);

        if (marked.includes(b.option)) {
          // Dark pen-filled bubble
          ctx.fillStyle = '#111827';
          ctx.fill();
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = '#64748b';
          ctx.font = `600 ${Math.max(9, Math.round(r * 0.9))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(b.option, cx, cy + r * 0.34);
        }
      }
    }
  }

  if (!simulateCameraSkew) {
    return sheetCanvas.toDataURL('image/jpeg', 0.9);
  }

  // Simulate a real smartphone desk capture: slate desk backdrop + 5.2° rotation + subtle illumination gradient
  const outW = 1080;
  const outH = 1480;
  const photoCanvas = document.createElement('canvas');
  photoCanvas.width = outW;
  photoCanvas.height = outH;
  const pCtx = photoCanvas.getContext('2d');
  if (!pCtx) return sheetCanvas.toDataURL('image/jpeg', 0.9);

  // Desk background
  pCtx.fillStyle = '#64748b';
  pCtx.fillRect(0, 0, outW, outH);

  pCtx.save();
  pCtx.translate(outW / 2, outH / 2);
  // Realistic handheld camera rotation + mild horizontal tilt shear
  pCtx.rotate((-5.2 * Math.PI) / 180);
  pCtx.transform(0.92, 0.02, -0.025, 0.92, 0, 0);

  // Subtle drop shadow under paper
  pCtx.shadowColor = 'rgba(15, 23, 42, 0.35)';
  pCtx.shadowBlur = 24;
  pCtx.shadowOffsetX = 6;
  pCtx.shadowOffsetY = 10;
  pCtx.drawImage(sheetCanvas, -sheetW / 2, -sheetH / 2, sheetW, sheetH);
  pCtx.restore();

  // Gentle real-world overhead lighting gradient
  const grad = pCtx.createLinearGradient(0, 0, outW, outH);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.10)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, outW, outH);

  return photoCanvas.toDataURL('image/jpeg', 0.88);
}

