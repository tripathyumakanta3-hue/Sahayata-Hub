import type { OmrSetCode, RollDigitCount } from '../types';
import {
  getCanonicalOmrLayout,
  normalizeRollDigitCount,
  OMR_16_POINT_FIDUCIALS,
  PERIMETER_SLOTS,
  type CanonicalBubbleSpec,
  type CanonicalOmrLayout,
  type CanonicalRollBubbleSpec,
  type CanonicalSetCodeBubbleSpec,
  type OmrOptionLetter,
  type PerimeterSlot,
} from './omrLayout';

export type { PerimeterSlot };
export { OMR_16_POINT_FIDUCIALS, PERIMETER_SLOTS };

export interface Point2D {
  x: number;
  y: number;
}

export interface CornerQuad {
  tl: Point2D;
  tr: Point2D;
  bl: Point2D;
  br: Point2D;
}

export interface RegistrationDetectionResult {
  found: boolean;
  detectedMarksCount: number; // 0, 3 (1 inferred), or 4 corners
  /** Total detected perimeter registration dots out of 8 (4 corners + 4 midpoints) */
  perimeterDotCount?: number;
  /** Total detected fiducial markers out of 16 (4 corners + 4 midpoints + 8 quarter dots) */
  detected16PointCount?: number;
  /** True strictly when all 16 fiducial markers are detected and aligned */
  all16PointsLocked?: boolean;
  /** Clear alignment rejection message when 16-point lock fails */
  alignmentError?: string;
  /** Normalized [0..1] 8-point perimeter coordinates on the original image */
  normalizedPerimeterPoints?: Partial<Record<PerimeterSlot, Point2D>>;
  /** Pixel 8-point perimeter coordinates on the full-resolution source canvas */
  pixelPerimeterPoints?: Partial<Record<PerimeterSlot, Point2D>>;
  /** Normalized [0..1] full 16-point perimeter coordinates on the original image */
  normalized16Points?: Record<string, Point2D>;
  /** Pixel full 16-point perimeter coordinates on the full-resolution source canvas */
  pixel16Points?: Record<string, Point2D>;
  /** RMS perpendicular dot-to-line collinearity error across perimeter edges (px on work canvas) */
  dotToLineErrorPx?: number;
  /** Normalized [0..1] corner coordinates on the original uploaded image */
  normalizedCorners: CornerQuad | null;
  /** Pixel corner coordinates on the full-resolution source canvas */
  pixelCorners: CornerQuad | null;
  /** Detected rotation / skew angle in degrees (positive = clockwise tilt) */
  skewAngleDeg: number;
  /** Perspective trapezoid ratio (0 = flat parallel, higher = stronger perspective tilt) */
  perspectiveSkewPercent: number;
  /** Confidence score (0..100) of the perimeter registration mark lock */
  markConfidence: number;
}

export type CornerSlot = 'tl' | 'tr' | 'bl' | 'br';
export type PerimeterLineSlot = 'top' | 'right' | 'bottom' | 'left';

export type AlignmentReasonCode =
  | 'LOCKED_PERFECT'
  | 'SEARCHING'
  | 'MISSING_CORNERS'
  | 'MOVE_CLOSER'
  | 'MOVE_BACK'
  | 'REDUCE_TILT'
  | 'REDUCE_PERSPECTIVE'
  | 'HOLD_STEADY_FOCUS'
  | 'ALIGN_CORNERS_TO_FRAME';

export interface LiveCornerTrackState {
  detected: boolean;
  /** Normalized [0..1] center position on the visible viewfinder frame */
  point: Point2D | null;
  /** True when this corner sits cleanly inside alignment tolerance of the target corner */
  aligned: boolean;
  /** Normalized Euclidean offset from target corner (0 = dead-on) */
  offsetError: number;
}

export interface LivePerimeterDotState {
  detected: boolean;
  /** Normalized [0..1] center position on the visible viewfinder frame */
  point: Point2D | null;
  /** True when this perimeter dot directly matches its target perimeter line & slot */
  matched: boolean;
  /** Normalized perpendicular distance from dot to target perimeter line */
  lineDistanceError: number;
  /** Normalized Euclidean distance from dot to target perimeter anchor */
  anchorDistanceError: number;
}

export interface LivePerimeterLineState {
  locked: boolean;
  matchedDots: number; // 0..3 dots locked on this perimeter line
  maxLineError: number;
}

export interface LiveFiducial16PointState {
  id: string;
  kind: 'corner' | 'midpoint' | 'quarter';
  detected: boolean;
  point: Point2D | null;
  matched: boolean;
  lineDistanceError: number;
  anchorDistanceError: number;
}

export interface LiveFiducialTrackingResult {
  found: boolean;
  detectedMarksCount: number;
  /** Total detected perimeter dots (0..8) */
  detectedPerimeterCount: number;
  /** Total perimeter dots matched onto the 8-point alignment frame lines (0..8) */
  matchedPerimeterCount: number;
  /** Total detected fiducial markers out of the strict 16-point perimeter grid */
  detected16PointCount: number;
  /** Total 16-point markers locked cleanly onto target perimeter lines */
  matched16PointCount: number;
  /** True strictly when all 16 fiducial markers are detected on the sheet */
  all16PointsLocked: boolean;
  /** RMS normalized dot-to-line error across the 16-point frame */
  dotToLineErrorNorm: number;
  normalizedCorners: CornerQuad | null;
  cornerStates: Record<CornerSlot, LiveCornerTrackState>;
  perimeterStates: Record<PerimeterSlot, LivePerimeterDotState>;
  fiducial16States: Record<string, LiveFiducial16PointState>;
  lineStates: Record<PerimeterLineSlot, LivePerimeterLineState>;
  skewAngleDeg: number;
  perspectiveSkewPercent: number;
  aspectErrorPercent: number;
  areaCoveragePercent: number;
  sharpnessScore: number;
  markConfidence: number;
  alignmentScore: number;
  isPerfectlyAligned: boolean;
  reasonCode: AlignmentReasonCode;
}

export interface BubbleReading {
  questionNumber: number;
  markedOption: OmrOptionLetter | 'BLANK' | 'MULTIPLE';
  fillScores: Record<OmrOptionLetter, number>;
  confidence: number; // 0..100
}

export interface GridBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  source: 'CANONICAL_LOCKED' | 'INK_PROJECTION_DETECTED' | 'FULL_FALLBACK';
}

export interface PreprocessedVisionGridResult {
  /** High-contrast monochrome, tightly clipped & resized data URL ready for Gemini Vision */
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  payloadKb: number;
  originalPayloadKb: number;
  sizeReductionPercent: number;
  boundingBox: GridBoundingBox;
  otsuThreshold: number;
  processingMs: number;
}

export interface RollDigitColumnReading {
  colIndex: number;
  digit: string; // '0'..'9', '' (blank), or '?' (multiple)
  confidence: number; // 0..100
}

export const STRICT_CERTAINTY_THRESHOLD = 98;

export interface OmrPreprocessingStageSummary {
  autoCroppedToFiducials: boolean;
  perspectiveCorrected: boolean;
  adaptiveThresholdApplied: boolean;
  otsuThreshold: number;
}

export interface OmrOpticalPipelineResult {
  registration: RegistrationDetectionResult;
  /** Perfectly deskewed upright sheet JPEG (ready for inspection or AI vision fallback) */
  deskewedSheetDataUrl: string | null;
  /** Original uploaded image with green registration-mark bounding targets & quad overlay */
  sourceOverlayDataUrl: string | null;
  /** Deskewed sheet with mapped bubble grid & color-coded scoring rings */
  mappedGridOverlayDataUrl: string | null;
  /** Clipped, monochrome-thresholded & resized bubble grid optimized for Gemini Vision */
  visionPreprocessedGrid: PreprocessedVisionGridResult | null;
  /** Cropped top identification header strip (student name, class/section & roll grid) for AI fallback */
  headerStripDataUrl: string | null;
  /** Micro-alignment offset found on the deskewed sheet (px) */
  gridOffsetPx: { dx: number; dy: number };
  /** Confidence (0..100) that the canonical bubble grid locked onto printed circles */
  gridLockConfidence: number;
  /** Strict overall scan certainty (0..100); below 98% triggers mandatory teacher review before scoring */
  overallCertaintyPercent: number;
  /** True whenever overall certainty is below 98% or any bubble reading is uncertain/ambiguous */
  requiresMandatoryReview: boolean;
  /** Sorted 1-based question numbers requiring teacher verification (< 98% certainty or multiple marks) */
  flaggedQuestions: number[];
  /** Explicit audit of enforced automated pre-processing stages */
  preprocessingStages: OmrPreprocessingStageSummary;
  /** Optical readings for Q1..QN (present whenever deskew succeeded) */
  readings: BubbleReading[];
  /** Optically decoded Roll Number from the 2–5 digit Roll Number bubbling grid */
  detectedRollNumber: string | null;
  /** Per-column Roll Number digit readings */
  rollColumnReadings: RollDigitColumnReading[];
  /** Overall confidence (0..100) of the detected Roll Number */
  rollConfidence: number;
  /** Optically decoded Question Set Code ('A' | 'B' | 'C' | 'D') from the top Set Code bubble row */
  detectedSetCode: OmrSetCode | null;
  /** Confidence (0..100) of the detected Question Set Code */
  setCodeConfidence: number;
  /** Total local CV execution time in milliseconds */
  processingMs: number;
}

// Canonical deskewed sheet dimensions matching the exact 172:252 fiducial aspect ratio + 50px margin
const CANONICAL_PAD_X = 50;
const CANONICAL_PAD_Y = 50;
const CANONICAL_FID_W = 940;
const CANONICAL_FID_H = 1377; // 1377 / 940 = 1.4649 ≈ 252 / 172 = 1.4651
const CANONICAL_W = CANONICAL_FID_W + CANONICAL_PAD_X * 2; // 1040
const CANONICAL_H = CANONICAL_FID_H + CANONICAL_PAD_Y * 2; // 1477

const DST_FIDUCIAL_CORNERS: CornerQuad = {
  tl: { x: CANONICAL_PAD_X, y: CANONICAL_PAD_Y },
  tr: { x: CANONICAL_PAD_X + CANONICAL_FID_W, y: CANONICAL_PAD_Y },
  bl: { x: CANONICAL_PAD_X, y: CANONICAL_PAD_Y + CANONICAL_FID_H },
  br: { x: CANONICAL_PAD_X + CANONICAL_FID_W, y: CANONICAL_PAD_Y + CANONICAL_FID_H },
};

const DST_PERIMETER_POINTS: Record<PerimeterSlot, Point2D> = {
  tl: DST_FIDUCIAL_CORNERS.tl,
  tm: { x: CANONICAL_PAD_X + CANONICAL_FID_W * 0.5, y: CANONICAL_PAD_Y },
  tr: DST_FIDUCIAL_CORNERS.tr,
  rm: { x: CANONICAL_PAD_X + CANONICAL_FID_W, y: CANONICAL_PAD_Y + CANONICAL_FID_H * 0.5 },
  br: DST_FIDUCIAL_CORNERS.br,
  bm: { x: CANONICAL_PAD_X + CANONICAL_FID_W * 0.5, y: CANONICAL_PAD_Y + CANONICAL_FID_H },
  bl: DST_FIDUCIAL_CORNERS.bl,
  lm: { x: CANONICAL_PAD_X, y: CANONICAL_PAD_Y + CANONICAL_FID_H * 0.5 },
};

const DST_16_POINTS: Record<string, Point2D> = Object.fromEntries(
  OMR_16_POINT_FIDUCIALS.map((spec) => [
    spec.id,
    {
      x: CANONICAL_PAD_X + spec.nx * CANONICAL_FID_W,
      y: CANONICAL_PAD_Y + spec.ny * CANONICAL_FID_H,
    },
  ])
);

interface MarkCandidate {
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  bw: number;
  bh: number;
  area: number;
  fillRatio: number;
  aspectRatio: number;
  innerMean: number;
  ringMean: number;
  contrast: number;
  score: number;
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode OMR image for registration detection.'));
    img.src = dataUrl;
  });
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Perpendicular distance from point `p` to the infinite line passing through `a` and `b`.
 * Core primitive of the Direct Dot-to-Line Matching Algorithm.
 */
function pointToLineDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return dist(p, a);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

/**
 * Computes all 8 canonical perimeter anchors (`tl, tm, tr, rm, br, bm, bl, lm`)
 * from a 4-corner quadrilateral.
 */
export function buildEightPointFrameFromQuad(quad: CornerQuad): Record<PerimeterSlot, Point2D> {
  return {
    tl: quad.tl,
    tm: { x: (quad.tl.x + quad.tr.x) * 0.5, y: (quad.tl.y + quad.tr.y) * 0.5 },
    tr: quad.tr,
    rm: { x: (quad.tr.x + quad.br.x) * 0.5, y: (quad.tr.y + quad.br.y) * 0.5 },
    br: quad.br,
    bm: { x: (quad.bl.x + quad.br.x) * 0.5, y: (quad.bl.y + quad.br.y) * 0.5 },
    bl: quad.bl,
    lm: { x: (quad.tl.x + quad.bl.x) * 0.5, y: (quad.tl.y + quad.bl.y) * 0.5 },
  };
}

/**
 * Bilinearly maps any normalized canonical OMR sheet coordinate (nx, ny) ∈ [0..1]²
 * onto a quadrilateral frame (used for 1:1 row/column overlay & 16-point anchors).
 */
export function mapCanonicalToQuad(nx: number, ny: number, quad: CornerQuad): Point2D {
  const topX = quad.tl.x + (quad.tr.x - quad.tl.x) * nx;
  const topY = quad.tl.y + (quad.tr.y - quad.tl.y) * nx;
  const botX = quad.bl.x + (quad.br.x - quad.bl.x) * nx;
  const botY = quad.bl.y + (quad.br.y - quad.bl.y) * nx;
  return {
    x: topX + (botX - topX) * ny,
    y: topY + (botY - topY) * ny,
  };
}

/**
 * Computes all 16 canonical perimeter anchors (4 corners + 4 midpoints + 8 quarter dots)
 * matching `OMR_16_POINT_FIDUCIALS` 1:1 on the given quadrilateral frame.
 */
export function build16PointFrameFromQuad(quad: CornerQuad): Record<string, Point2D> {
  const out: Record<string, Point2D> = {};
  for (const spec of OMR_16_POINT_FIDUCIALS) {
    out[spec.id] = mapCanonicalToQuad(spec.nx, spec.ny, quad);
  }
  return out;
}

function buildGrayscaleAndIntegral(
  rgba: Uint8ClampedArray,
  w: number,
  h: number
): { gray: Uint8Array; integral: Float64Array } {
  const gray = new Uint8Array(w * h);
  const stride = w + 1;
  const integral = new Float64Array((w + 1) * (h + 1));

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowOff = y * w;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < w; x++) {
      const idx = (rowOff + x) * 4;
      const g = Math.round(0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]);
      gray[rowOff + x] = g;
      rowSum += g;
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }

  return { gray, integral };
}

function boxMeanFromIntegral(
  integral: Float64Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  const cx0 = Math.max(0, Math.min(w - 1, x0));
  const cy0 = Math.max(0, Math.min(h - 1, y0));
  const cx1 = Math.max(cx0, Math.min(w - 1, x1));
  const cy1 = Math.max(cy0, Math.min(h - 1, y1));
  const stride = w + 1;
  const area = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
  if (area <= 0) return 255;
  const sum =
    integral[(cy1 + 1) * stride + (cx1 + 1)] -
    integral[cy0 * stride + (cx1 + 1)] -
    integral[(cy1 + 1) * stride + cx0] +
    integral[cy0 * stride + cx0];
  return sum / area;
}

/**
 * Evaluates the bright white quiet-zone halo immediately surrounding a candidate
 * black registration square. Taking the upper half of sampled side means ensures
 * detection succeeds even if one outer edge of the square sits close to a dark desk.
 */
function computeQuietZoneHaloLuma(
  integral: Float64Array,
  w: number,
  h: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  bw: number,
  bh: number
): number {
  const padX = Math.max(2, Math.round(bw * 0.25));
  const bandX = Math.max(3, Math.round(bw * 0.55));
  const padY = Math.max(2, Math.round(bh * 0.25));
  const bandY = Math.max(3, Math.round(bh * 0.55));

  const sides: number[] = [];

  // Top strip
  if (minY - padY > 1) {
    sides.push(
      boxMeanFromIntegral(integral, w, h, minX - padX, minY - padY - bandY, maxX + padX, minY - padY)
    );
  }
  // Bottom strip
  if (maxY + padY < h - 2) {
    sides.push(
      boxMeanFromIntegral(integral, w, h, minX - padX, maxY + padY, maxX + padX, maxY + padY + bandY)
    );
  }
  // Left strip
  if (minX - padX > 1) {
    sides.push(
      boxMeanFromIntegral(integral, w, h, minX - padX - bandX, minY - padY, minX - padX, maxY + padY)
    );
  }
  // Right strip
  if (maxX + padX < w - 2) {
    sides.push(
      boxMeanFromIntegral(integral, w, h, maxX + padX, minY - padY, maxX + padX + bandX, maxY + padY)
    );
  }

  if (sides.length === 0) return 0;
  sides.sort((a, b) => b - a);
  // Average the brightest 2 sides (the 2 inward-facing paper quiet zones remain bright even on a black desk)
  const take = Math.min(sides.length, 2);
  let sum = 0;
  for (let i = 0; i < take; i++) sum += sides[i];
  return sum / take;
}

/**
 * Locates high-contrast solid black registration squares at the 4 corners of the OMR sheet
 * using adaptive Bradley-Roth thresholding, connected component analysis, quiet-zone contrast
 * verification, and global quadrilateral geometry optimization.
 */
function detectRegistrationMarksOnWorkCanvas(
  rgba: Uint8ClampedArray,
  w: number,
  h: number
): {
  found: boolean;
  detectedMarksCount: number;
  perimeterDotCount?: number;
  detected16PointCount: number;
  all16PointsLocked: boolean;
  perimeterWork?: Partial<Record<PerimeterSlot, Point2D>>;
  perimeter16Work?: Record<string, Point2D>;
  dotToLineErrorPx?: number;
  cornersWork: CornerQuad | null;
  partialCorners?: Partial<Record<CornerSlot, Point2D>>;
  skewAngleDeg: number;
  perspectiveSkewPercent: number;
  markConfidence: number;
} {
  const { gray, integral } = buildGrayscaleAndIntegral(rgba, w, h);
  const minDim = Math.min(w, h);

  // Adaptive Bradley-Roth binary mask for dark ink regions (O(1) per pixel via integral image)
  const winRadius = Math.max(18, Math.round(minDim * 0.08));
  const binary = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = y - winRadius;
    const y1 = y + winRadius;
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const g = gray[rowOff + x];
      if (g > 135) continue;
      const localMean = boxMeanFromIntegral(integral, w, h, x - winRadius, y0, x + winRadius, y1);
      if (g < localMean * 0.78) {
        binary[rowOff + x] = 1;
      }
    }
  }

  // Connected Component Analysis (4-connected BFS)
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const candidates: MarkCandidate[] = [];

  const minSide = Math.max(7, Math.round(minDim * 0.015));
  const maxSide = Math.max(24, Math.round(minDim * 0.115));

  for (let startIdx = 0; startIdx < w * h; startIdx++) {
    if (binary[startIdx] === 0 || visited[startIdx] === 1) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    let area = 0;

    while (head < tail) {
      const idx = queue[head++];
      const y = (idx / w) | 0;
      const x = idx - y * w;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumX += x;
      sumY += y;
      area++;

      // 4-neighbors
      if (x > 0) {
        const n = idx - 1;
        if (binary[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (x < w - 1) {
        const n = idx + 1;
        if (binary[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - w;
        if (binary[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (y < h - 1) {
        const n = idx + w;
        if (binary[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (bw < minSide || bh < minSide || bw > maxSide || bh > maxSide) continue;

    const aspectRatio = Math.min(bw, bh) / Math.max(bw, bh);
    if (aspectRatio < 0.56) continue;

    const fillRatio = area / (bw * bh);
    // Solid squares (even rotated up to ~35°) maintain high rectangular fill ratio
    if (fillRatio < 0.54) continue;

    // Verify interior is truly solid dark ink (rejects hollow circles/bubbles & text)
    const insetX = Math.max(1, Math.floor(bw * 0.2));
    const insetY = Math.max(1, Math.floor(bh * 0.2));
    const innerMean = boxMeanFromIntegral(
      integral,
      w,
      h,
      minX + insetX,
      minY + insetY,
      maxX - insetX,
      maxY - insetY
    );
    if (innerMean > 115) continue;

    // Verify high-contrast white quiet zone surrounding the black square
    const ringMean = computeQuietZoneHaloLuma(integral, w, h, minX, minY, maxX, maxY, bw, bh);
    const contrast = ringMean - innerMean;
    if (contrast < 55 || ringMean < 130) continue;

    const cx = sumX / area;
    const cy = sumY / area;
    const sizeScore = Math.min(1.5, Math.sqrt(area) / (minDim * 0.032));
    const score = (contrast / 180) * fillRatio * aspectRatio * (0.65 + 0.35 * sizeScore);

    candidates.push({
      cx,
      cy,
      minX,
      minY,
      maxX,
      maxY,
      bw,
      bh,
      area,
      fillRatio,
      aspectRatio,
      innerMean,
      ringMean,
      contrast,
      score,
    });
  }

  // Helper to pick top-K candidates in a search quadrant favoring both score & outer corner proximity
  const selectQuadrantCandidates = (
    filterFn: (c: MarkCandidate) => boolean,
    cornerX: number,
    cornerY: number,
    limit = 10
  ): MarkCandidate[] => {
    const diag = Math.hypot(w, h);
    return candidates
      .filter(filterFn)
      .map((c) => {
        const cornerProximity = 1 - Math.hypot(c.cx - cornerX, c.cy - cornerY) / diag;
        return { c, rank: c.score * (0.45 + 0.55 * Math.max(0, cornerProximity)) };
      })
      .sort((a, b) => b.rank - a.rank)
      .slice(0, limit)
      .map((item) => item.c);
  };

  const tlPool = selectQuadrantCandidates((c) => c.cx < w * 0.65 && c.cy < h * 0.65, 0, 0);
  const trPool = selectQuadrantCandidates((c) => c.cx > w * 0.35 && c.cy < h * 0.65, w, 0);
  const blPool = selectQuadrantCandidates((c) => c.cx < w * 0.65 && c.cy > h * 0.35, 0, h);
  const brPool = selectQuadrantCandidates((c) => c.cx > w * 0.35 && c.cy > h * 0.35, w, h);

  // Build best individual corner candidates so live HUD can highlight 1–3 detected corners before full 4-corner lock
  const partialCorners: Partial<Record<CornerSlot, Point2D>> = {};
  const usedPartial = new Set<MarkCandidate>();
  const assignPartial = (slot: CornerSlot, pool: MarkCandidate[]) => {
    const pick = pool.find((c) => !usedPartial.has(c) && c.score >= 0.36);
    if (pick) {
      usedPartial.add(pick);
      partialCorners[slot] = { x: pick.cx, y: pick.cy };
    }
  };
  assignPartial('tl', tlPool);
  assignPartial('tr', trPool);
  assignPartial('bl', blPool);
  assignPartial('br', brPool);

  if (candidates.length < 4) {
    const partialCount = Object.keys(partialCorners).length;
    return {
      found: false,
      detectedMarksCount: partialCount,
      detected16PointCount: partialCount,
      all16PointsLocked: false,
      cornersWork: null,
      partialCorners,
      skewAngleDeg: 0,
      perspectiveSkewPercent: 0,
      markConfidence: 0,
    };
  }

  let bestQuad: {
    tl: MarkCandidate;
    tr: MarkCandidate;
    bl: MarkCandidate;
    br: MarkCandidate;
    score: number;
    confidence: number;
  } | null = null;

  const imgArea = w * h;

  for (const tl of tlPool) {
    for (const tr of trPool) {
      if (tr === tl || tr.cx <= tl.cx + w * 0.2) continue;
      for (const bl of blPool) {
        if (bl === tl || bl === tr || bl.cy <= tl.cy + h * 0.2) continue;
        for (const br of brPool) {
          if (br === tl || br === tr || br === bl) continue;
          if (br.cx <= bl.cx + w * 0.2 || br.cy <= tr.cy + h * 0.2) continue;

          // All 4 corner registration squares must have consistent printed area
          const minA = Math.min(tl.area, tr.area, bl.area, br.area);
          const maxA = Math.max(tl.area, tr.area, bl.area, br.area);
          const sizeConsistency = minA / maxA;
          if (sizeConsistency < 0.42) continue;

          const topW = dist({ x: tl.cx, y: tl.cy }, { x: tr.cx, y: tr.cy });
          const botW = dist({ x: bl.cx, y: bl.cy }, { x: br.cx, y: br.cy });
          const leftH = dist({ x: tl.cx, y: tl.cy }, { x: bl.cx, y: bl.cy });
          const rightH = dist({ x: tr.cx, y: tr.cy }, { x: br.cx, y: br.cy });

          const widthRatio = Math.min(topW, botW) / Math.max(topW, botW);
          const heightRatio = Math.min(leftH, rightH) / Math.max(leftH, rightH);
          if (widthRatio < 0.65 || heightRatio < 0.65) continue;

          const avgW = (topW + botW) / 2;
          const avgH = (leftH + rightH) / 2;
          const sheetAspect = avgH / avgW;
          if (sheetAspect < 0.65 || sheetAspect > 2.25) continue;

          // Verify all 4 interior angles are roughly right angles (between 62° and 118°)
          const cosAngle = (a: Point2D, b: Point2D, c: Point2D) => {
            const v1x = a.x - b.x;
            const v1y = a.y - b.y;
            const v2x = c.x - b.x;
            const v2y = c.y - b.y;
            const denom = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
            if (denom < 1e-6) return 1;
            return Math.abs((v1x * v2x + v1y * v2y) / denom);
          };

          const pTL = { x: tl.cx, y: tl.cy };
          const pTR = { x: tr.cx, y: tr.cy };
          const pBL = { x: bl.cx, y: bl.cy };
          const pBR = { x: br.cx, y: br.cy };

          const maxCos = Math.max(
            cosAngle(pTR, pTL, pBL),
            cosAngle(pTL, pTR, pBR),
            cosAngle(pTL, pBL, pBR),
            cosAngle(pTR, pBR, pBL)
          );
          if (maxCos > 0.46) continue;

          // Enclosed area via shoelace formula
          const quadArea =
            0.5 *
            Math.abs(
              pTL.x * pTR.y -
                pTR.x * pTL.y +
                (pTR.x * pBR.y - pBR.x * pTR.y) +
                (pBR.x * pBL.y - pBL.x * pBR.y) +
                (pBL.x * pTL.y - pTL.x * pBL.y)
            );
          const areaFraction = quadArea / imgArea;
          if (areaFraction < 0.14) continue;

          // Reward matching our A4 fiducial aspect ratio (1.465) while allowing other OMR sheets
          const aspectMatch = 1 - Math.min(0.45, Math.abs(sheetAspect - 1.465) / 1.465);
          const avgCandScore = (tl.score + tr.score + bl.score + br.score) / 4;
          const orthoBonus = 1 - maxCos * 0.8;

          // Strongly favor larger outer quads (true sheet corner squares always surround the bubble grid)
          const totalScore =
            avgCandScore *
            sizeConsistency *
            widthRatio *
            heightRatio *
            orthoBonus *
            aspectMatch *
            Math.pow(areaFraction, 1.35);

          if (!bestQuad || totalScore > bestQuad.score) {
            const conf = Math.min(
              99,
              Math.round(
                100 *
                  Math.min(
                    1,
                    0.35 * sizeConsistency +
                      0.25 * Math.min(1, avgCandScore / 0.85) +
                      0.2 * orthoBonus +
                      0.2 * Math.min(widthRatio, heightRatio)
                  )
              )
            );
            bestQuad = { tl, tr, bl, br, score: totalScore, confidence: conf };
          }
        }
      }
    }
  }

  if (bestQuad) {
    const cornersWork: CornerQuad = {
      tl: { x: bestQuad.tl.cx, y: bestQuad.tl.cy },
      tr: { x: bestQuad.tr.cx, y: bestQuad.tr.cy },
      bl: { x: bestQuad.bl.cx, y: bestQuad.bl.cy },
      br: { x: bestQuad.br.cx, y: bestQuad.br.cy },
    };

    // Detect the 4 perimeter midpoint registration dots (TM, RM, BM, LM) along the 4 edges
    // and enforce direct dot-to-line collinearity verification.
    const perimeterWork: Partial<Record<PerimeterSlot, Point2D>> = {
      tl: cornersWork.tl,
      tr: cornersWork.tr,
      bl: cornersWork.bl,
      br: cornersWork.br,
    };
    const perimeter16Work: Record<string, Point2D> = {
      'c-tl': cornersWork.tl,
      'c-tr': cornersWork.tr,
      'c-br': cornersWork.br,
      'c-bl': cornersWork.bl,
    };

    const avgCornerRadius = Math.max(
      3.5,
      (Math.sqrt(bestQuad.tl.area) +
        Math.sqrt(bestQuad.tr.area) +
        Math.sqrt(bestQuad.bl.area) +
        Math.sqrt(bestQuad.br.area)) /
        8
    );

    const midpointSpecs: Array<{
      slot: 'tm' | 'rm' | 'bm' | 'lm';
      id16: string;
      a: Point2D;
      b: Point2D;
    }> = [
      { slot: 'tm', id16: 't-50', a: cornersWork.tl, b: cornersWork.tr },
      { slot: 'rm', id16: 'r-50', a: cornersWork.tr, b: cornersWork.br },
      { slot: 'bm', id16: 'b-50', a: cornersWork.bl, b: cornersWork.br },
      { slot: 'lm', id16: 'l-50', a: cornersWork.tl, b: cornersWork.bl },
    ];

    let sumSqLineErr = 0;
    let midDetectedCount = 0;

    for (const spec of midpointSpecs) {
      const edgeLen = dist(spec.a, spec.b);
      const expected: Point2D = {
        x: (spec.a.x + spec.b.x) * 0.5,
        y: (spec.a.y + spec.b.y) * 0.5,
      };
      const searchR = Math.max(avgCornerRadius * 3.2, edgeLen * 0.085);

      // 1) First check existing high-contrast connected-component candidates near the edge midpoint
      let bestMidPt: Point2D | null = null;
      let bestMidDist = searchR;
      for (const cand of candidates) {
        if (
          cand === bestQuad.tl ||
          cand === bestQuad.tr ||
          cand === bestQuad.bl ||
          cand === bestQuad.br
        ) {
          continue;
        }
        const pt = { x: cand.cx, y: cand.cy };
        const dExp = dist(pt, expected);
        const dLine = pointToLineDistance(pt, spec.a, spec.b);
        if (dExp < bestMidDist && dLine <= Math.max(avgCornerRadius * 1.8, edgeLen * 0.045)) {
          bestMidDist = dExp;
          bestMidPt = pt;
        }
      }

      // 2) Fallback: direct local intensity-weighted dark-dot centroid search around edge midpoint
      if (!bestMidPt) {
        const winR = Math.max(5, Math.round(avgCornerRadius * 2.4));
        const x0 = Math.max(1, Math.floor(expected.x - winR));
        const x1 = Math.min(w - 2, Math.ceil(expected.x + winR));
        const y0 = Math.max(1, Math.floor(expected.y - winR));
        const y1 = Math.min(h - 2, Math.ceil(expected.y + winR));
        let sumW = 0;
        let sumX = 0;
        let sumY = 0;
        let darkCount = 0;
        let outerSum = 0;
        let outerCount = 0;
        for (let yy = y0; yy <= y1; yy++) {
          const rowOff = yy * w;
          for (let xx = x0; xx <= x1; xx++) {
            const g = gray[rowOff + xx];
            const dFromExp = Math.hypot(xx - expected.x, yy - expected.y);
            if (dFromExp <= avgCornerRadius * 1.45) {
              if (g < 115) {
                const weight = 140 - g;
                sumW += weight;
                sumX += xx * weight;
                sumY += yy * weight;
                darkCount++;
              }
            } else if (dFromExp >= avgCornerRadius * 1.7 && dFromExp <= avgCornerRadius * 2.4) {
              outerSum += g;
              outerCount++;
            }
          }
        }
        const minDarkArea = Math.max(8, Math.round(avgCornerRadius * avgCornerRadius * 0.65));
        const outerMean = outerCount > 0 ? outerSum / outerCount : 200;
        if (darkCount >= minDarkArea && sumW > 0 && outerMean >= 135) {
          const candidatePt = { x: sumX / sumW, y: sumY / sumW };
          const dLine = pointToLineDistance(candidatePt, spec.a, spec.b);
          if (dLine <= Math.max(avgCornerRadius * 1.5, edgeLen * 0.04)) {
            bestMidPt = candidatePt;
          }
        }
      }

      if (bestMidPt) {
        perimeterWork[spec.slot] = bestMidPt;
        perimeter16Work[spec.id16] = bestMidPt;
        const lineErr = pointToLineDistance(bestMidPt, spec.a, spec.b);
        sumSqLineErr += lineErr * lineErr;
        midDetectedCount++;
      }
    }

    // Detect all 8 perimeter quarter-point alignment dots (t = 0.25 and 0.75 on all 4 edges)
    // to strictly enforce the full 16-point perimeter fiducial grid (4 corners + 4 midpoints + 8 quarters).
    const quarterSpecs: Array<{ id16: string; a: Point2D; b: Point2D; t: number }> = [
      { id16: 't-25', a: cornersWork.tl, b: cornersWork.tr, t: 0.25 },
      { id16: 't-75', a: cornersWork.tl, b: cornersWork.tr, t: 0.75 },
      { id16: 'r-25', a: cornersWork.tr, b: cornersWork.br, t: 0.25 },
      { id16: 'r-75', a: cornersWork.tr, b: cornersWork.br, t: 0.75 },
      { id16: 'b-25', a: cornersWork.bl, b: cornersWork.br, t: 0.25 },
      { id16: 'b-75', a: cornersWork.bl, b: cornersWork.br, t: 0.75 },
      { id16: 'l-25', a: cornersWork.tl, b: cornersWork.bl, t: 0.25 },
      { id16: 'l-75', a: cornersWork.tl, b: cornersWork.bl, t: 0.75 },
    ];

    const avgQuarterRadius = Math.max(2.0, avgCornerRadius * 0.56);
    let quarterDetectedCount = 0;

    for (const qSpec of quarterSpecs) {
      const edgeLen = dist(qSpec.a, qSpec.b);
      const expected: Point2D = {
        x: qSpec.a.x + (qSpec.b.x - qSpec.a.x) * qSpec.t,
        y: qSpec.a.y + (qSpec.b.y - qSpec.a.y) * qSpec.t,
      };
      const lineTol = Math.max(avgQuarterRadius * 2.2, edgeLen * 0.045);

      // 1) Check connected-component candidates near expected quarter anchor
      let matchedQuarterPt: Point2D | null = null;
      let bestDist = Math.max(avgQuarterRadius * 3.8, edgeLen * 0.065);
      for (const cand of candidates) {
        if (
          cand === bestQuad.tl ||
          cand === bestQuad.tr ||
          cand === bestQuad.bl ||
          cand === bestQuad.br
        ) {
          continue;
        }
        const pt = { x: cand.cx, y: cand.cy };
        const dExp = dist(pt, expected);
        const dLine = pointToLineDistance(pt, qSpec.a, qSpec.b);
        if (dExp < bestDist && dLine <= lineTol) {
          bestDist = dExp;
          matchedQuarterPt = pt;
        }
      }

      // 2) Direct local intensity-weighted centroid check for crisp 4.4mm diameter quarter dots
      if (!matchedQuarterPt) {
        const winR = Math.max(4, Math.round(avgQuarterRadius * 2.8));
        const x0 = Math.max(1, Math.floor(expected.x - winR));
        const x1 = Math.min(w - 2, Math.ceil(expected.x + winR));
        const y0 = Math.max(1, Math.floor(expected.y - winR));
        const y1 = Math.min(h - 2, Math.ceil(expected.y + winR));
        let sumW = 0;
        let sumX = 0;
        let sumY = 0;
        let darkCount = 0;
        let outerSum = 0;
        let outerCount = 0;
        for (let yy = y0; yy <= y1; yy++) {
          const rowOff = yy * w;
          for (let xx = x0; xx <= x1; xx++) {
            const g = gray[rowOff + xx];
            const dFromExp = Math.hypot(xx - expected.x, yy - expected.y);
            if (dFromExp <= avgQuarterRadius * 1.6) {
              if (g < 120) {
                const weight = 145 - g;
                sumW += weight;
                sumX += xx * weight;
                sumY += yy * weight;
                darkCount++;
              }
            } else if (dFromExp >= avgQuarterRadius * 1.9 && dFromExp <= avgQuarterRadius * 2.8) {
              outerSum += g;
              outerCount++;
            }
          }
        }
        const minDarkArea = Math.max(3, Math.round(avgQuarterRadius * avgQuarterRadius * 0.45));
        const outerMean = outerCount > 0 ? outerSum / outerCount : 200;
        if (darkCount >= minDarkArea && sumW > 0 && outerMean >= 130) {
          const candidatePt = { x: sumX / sumW, y: sumY / sumW };
          const dLine = pointToLineDistance(candidatePt, qSpec.a, qSpec.b);
          if (dLine <= lineTol) {
            matchedQuarterPt = candidatePt;
          }
        }
      }

      if (matchedQuarterPt) {
        perimeter16Work[qSpec.id16] = matchedQuarterPt;
        const lineErr = pointToLineDistance(matchedQuarterPt, qSpec.a, qSpec.b);
        sumSqLineErr += lineErr * lineErr;
        quarterDetectedCount++;
      }
    }

    const totalEdgeDots = midDetectedCount + quarterDetectedCount;
    const detected16PointCount = 4 + totalEdgeDots;
    const all16PointsLocked = detected16PointCount === 16;

    const dotToLineErrorPx =
      totalEdgeDots > 0 ? Number(Math.sqrt(sumSqLineErr / totalEdgeDots).toFixed(2)) : 0;

    const topAngle =
      (Math.atan2(cornersWork.tr.y - cornersWork.tl.y, cornersWork.tr.x - cornersWork.tl.x) * 180) /
      Math.PI;
    const botAngle =
      (Math.atan2(cornersWork.br.y - cornersWork.bl.y, cornersWork.br.x - cornersWork.bl.x) * 180) /
      Math.PI;
    const skewAngleDeg = Number(((topAngle + botAngle) / 2).toFixed(2));

    const topW = dist(cornersWork.tl, cornersWork.tr);
    const botW = dist(cornersWork.bl, cornersWork.br);
    const leftH = dist(cornersWork.tl, cornersWork.bl);
    const rightH = dist(cornersWork.tr, cornersWork.br);
    const perspectiveSkewPercent = Number(
      (
        (Math.abs(topW - botW) / Math.max(topW, botW) +
          Math.abs(leftH - rightH) / Math.max(leftH, rightH)) *
        50
      ).toFixed(1)
    );

    return {
      found: all16PointsLocked,
      detectedMarksCount: 4,
      perimeterDotCount: 4 + midDetectedCount,
      detected16PointCount,
      all16PointsLocked,
      perimeterWork,
      perimeter16Work,
      dotToLineErrorPx,
      cornersWork,
      partialCorners: {
        tl: cornersWork.tl,
        tr: cornersWork.tr,
        bl: cornersWork.bl,
        br: cornersWork.br,
      },
      skewAngleDeg,
      perspectiveSkewPercent,
      markConfidence: all16PointsLocked ? Math.min(99, bestQuad.confidence + 2) : Math.min(72, bestQuad.confidence),
    };
  }

  // Strictly enforce full 16-point fiducial detection — zero 3-corner parallelogram fallback
  const partialCount = Object.keys(partialCorners).length;
  return {
    found: false,
    detectedMarksCount: partialCount,
    detected16PointCount: partialCount,
    all16PointsLocked: false,
    cornersWork: null,
    partialCorners,
    skewAngleDeg: 0,
    perspectiveSkewPercent: 0,
    markConfidence: 0,
  };
}

/**
 * Fast Laplacian-gradient sharpness score over the central OMR sheet region (0..100).
 * Prevents automatic capture from firing while the camera is still focusing or shaking.
 */
function computeCentralFocusSharpness(rgba: Uint8ClampedArray, w: number, h: number): number {
  const x0 = Math.max(2, Math.floor(w * 0.2));
  const x1 = Math.min(w - 3, Math.floor(w * 0.8));
  const y0 = Math.max(2, Math.floor(h * 0.2));
  const y1 = Math.min(h - 3, Math.floor(h * 0.8));
  const step = Math.max(2, Math.floor(Math.min(w, h) / 140));

  let sumAbsLap = 0;
  let count = 0;

  for (let y = y0; y <= y1; y += step) {
    for (let x = x0; x <= x1; x += step) {
      const idx = (y * w + x) * 4;
      const c = (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
      const lIdx = idx - 4;
      const rIdx = idx + 4;
      const uIdx = idx - w * 4;
      const dIdx = idx + w * 4;
      const l = (rgba[lIdx] * 77 + rgba[lIdx + 1] * 150 + rgba[lIdx + 2] * 29) >> 8;
      const r = (rgba[rIdx] * 77 + rgba[rIdx + 1] * 150 + rgba[rIdx + 2] * 29) >> 8;
      const u = (rgba[uIdx] * 77 + rgba[uIdx + 1] * 150 + rgba[uIdx + 2] * 29) >> 8;
      const d = (rgba[dIdx] * 77 + rgba[dIdx + 1] * 150 + rgba[dIdx + 2] * 29) >> 8;
      const lap = Math.abs(4 * c - l - r - u - d);
      sumAbsLap += lap;
      count++;
    }
  }

  if (count === 0) return 0;
  const meanLap = sumAbsLap / count;
  // Normalize into intuitive 0..100 sharpness scale (sharp printed OMR sheets typically score 24–75)
  return Math.min(100, Math.round(meanLap * 2.2));
}

function buildEmptyCornerStates(): Record<CornerSlot, LiveCornerTrackState> {
  return {
    tl: { detected: false, point: null, aligned: false, offsetError: 1 },
    tr: { detected: false, point: null, aligned: false, offsetError: 1 },
    bl: { detected: false, point: null, aligned: false, offsetError: 1 },
    br: { detected: false, point: null, aligned: false, offsetError: 1 },
  };
}

function buildEmptyPerimeterStates(): Record<PerimeterSlot, LivePerimeterDotState> {
  return {
    tl: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    tm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    tr: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    rm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    br: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    bm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    bl: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
    lm: { detected: false, point: null, matched: false, lineDistanceError: 1, anchorDistanceError: 1 },
  };
}

function buildEmptyFiducial16States(): Record<string, LiveFiducial16PointState> {
  const out: Record<string, LiveFiducial16PointState> = {};
  for (const spec of OMR_16_POINT_FIDUCIALS) {
    out[spec.id] = {
      id: spec.id,
      kind: spec.kind,
      detected: false,
      point: null,
      matched: false,
      lineDistanceError: 1,
      anchorDistanceError: 1,
    };
  }
  return out;
}

function buildEmptyLineStates(): Record<PerimeterLineSlot, LivePerimeterLineState> {
  return {
    top: { locked: false, matchedDots: 0, maxLineError: 1 },
    right: { locked: false, matchedDots: 0, maxLineError: 1 },
    bottom: { locked: false, matchedDots: 0, maxLineError: 1 },
    left: { locked: false, matchedDots: 0, maxLineError: 1 },
  };
}

/**
 * Real-time 8-point perimeter fiducial detector & Direct Dot-to-Line Matching verifier.
 * Evaluates perpendicular dot-to-line distance for all 8 perimeter dots (TL, TM, TR, RM, BR, BM, BL, LM)
 * against the 4 perimeter frame lines (Top, Right, Bottom, Left) to lock perspective instantly.
 */
export function detectLiveFiducialsOnCanvas(
  canvas: HTMLCanvasElement,
  targetQuad?: CornerQuad | null
): LiveFiducialTrackingResult {
  const w = canvas.width;
  const h = canvas.height;
  const empty: LiveFiducialTrackingResult = {
    found: false,
    detectedMarksCount: 0,
    detectedPerimeterCount: 0,
    matchedPerimeterCount: 0,
    detected16PointCount: 0,
    matched16PointCount: 0,
    all16PointsLocked: false,
    dotToLineErrorNorm: 1,
    normalizedCorners: null,
    cornerStates: buildEmptyCornerStates(),
    perimeterStates: buildEmptyPerimeterStates(),
    fiducial16States: buildEmptyFiducial16States(),
    lineStates: buildEmptyLineStates(),
    skewAngleDeg: 0,
    perspectiveSkewPercent: 0,
    aspectErrorPercent: 100,
    areaCoveragePercent: 0,
    sharpnessScore: 0,
    markConfidence: 0,
    alignmentScore: 0,
    isPerfectlyAligned: false,
    reasonCode: 'SEARCHING',
  };

  if (w < 80 || h < 80) return empty;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return empty;

  const imgData = ctx.getImageData(0, 0, w, h);
  const res = detectRegistrationMarksOnWorkCanvas(imgData.data, w, h);
  const sharpnessScore = computeCentralFocusSharpness(imgData.data, w, h);

  const cornerStates = buildEmptyCornerStates();
  const perimeterStates = buildEmptyPerimeterStates();
  const fiducial16States = buildEmptyFiducial16States();
  const lineStates = buildEmptyLineStates();
  const slots: CornerSlot[] = ['tl', 'tr', 'bl', 'br'];

  const targetEight = targetQuad ? buildEightPointFrameFromQuad(targetQuad) : null;
  const targetSixteen = targetQuad ? build16PointFrameFromQuad(targetQuad) : null;

  // Map each perimeter dot to the target line(s) it belongs to
  const dotLineMembership: Record<PerimeterSlot, PerimeterLineSlot[]> = {
    tl: ['top', 'left'],
    tm: ['top'],
    tr: ['top', 'right'],
    rm: ['right'],
    br: ['bottom', 'right'],
    bm: ['bottom'],
    bl: ['bottom', 'left'],
    lm: ['left'],
  };

  const getLineEndpoints = (quad: CornerQuad, line: PerimeterLineSlot): [Point2D, Point2D] => {
    switch (line) {
      case 'top':
        return [quad.tl, quad.tr];
      case 'right':
        return [quad.tr, quad.br];
      case 'bottom':
        return [quad.bl, quad.br];
      case 'left':
        return [quad.tl, quad.bl];
    }
  };

  if (!res.found || !res.cornersWork) {
    let detectedCount = 0;
    let matchedCount = 0;
    for (const slot of slots) {
      const pt = res.partialCorners?.[slot];
      if (pt) {
        detectedCount++;
        const normPt = { x: pt.x / w, y: pt.y / h };
        const offsetError = targetQuad ? dist(normPt, targetQuad[slot]) : 0;
        let lineErr = 0;
        if (targetQuad) {
          const lines = dotLineMembership[slot];
          lineErr = Math.max(
            ...lines.map((ln) => {
              const [a, b] = getLineEndpoints(targetQuad, ln);
              return pointToLineDistance(normPt, a, b);
            })
          );
        }
        const matched = !targetQuad || (lineErr <= 0.085 && offsetError <= 0.14);
        if (matched) matchedCount++;
        cornerStates[slot] = {
          detected: true,
          point: normPt,
          aligned: matched,
          offsetError,
        };
        perimeterStates[slot] = {
          detected: true,
          point: normPt,
          matched,
          lineDistanceError: lineErr,
          anchorDistanceError: offsetError,
        };
        const cornerId16 = `c-${slot}`;
        fiducial16States[cornerId16] = {
          id: cornerId16,
          kind: 'corner',
          detected: true,
          point: normPt,
          matched,
          lineDistanceError: lineErr,
          anchorDistanceError: offsetError,
        };
      }
    }
    // Also expose any partial 16-point coordinates detected on a found quad before full 16/16 lock
    if (res.perimeter16Work) {
      for (const spec of OMR_16_POINT_FIDUCIALS) {
        const rawPt = res.perimeter16Work[spec.id];
        if (!rawPt) continue;
        const normPt = { x: rawPt.x / w, y: rawPt.y / h };
        const anchorErr = targetSixteen ? dist(normPt, targetSixteen[spec.id]) : 0;
        const matched = !targetSixteen || anchorErr <= 0.16;
        fiducial16States[spec.id] = {
          id: spec.id,
          kind: spec.kind,
          detected: true,
          point: normPt,
          matched,
          lineDistanceError: 0,
          anchorDistanceError: anchorErr,
        };
      }
    }
    const matched16Partial = Object.values(fiducial16States).filter((s) => s.matched).length;
    return {
      ...empty,
      detectedMarksCount: detectedCount,
      detectedPerimeterCount: detectedCount,
      matchedPerimeterCount: matchedCount,
      detected16PointCount: res.detected16PointCount,
      matched16PointCount: matched16Partial,
      all16PointsLocked: false,
      cornerStates,
      perimeterStates,
      fiducial16States,
      lineStates,
      sharpnessScore,
      alignmentScore: Math.round((res.detected16PointCount / 16) * 55),
      reasonCode: detectedCount > 0 ? 'MISSING_CORNERS' : 'SEARCHING',
    };
  }

  const normalizedCorners: CornerQuad = {
    tl: { x: res.cornersWork.tl.x / w, y: res.cornersWork.tl.y / h },
    tr: { x: res.cornersWork.tr.x / w, y: res.cornersWork.tr.y / h },
    bl: { x: res.cornersWork.bl.x / w, y: res.cornersWork.bl.y / h },
    br: { x: res.cornersWork.br.x / w, y: res.cornersWork.br.y / h },
  };

  // Compute physical aspect ratio, coverage area, and safe frame margins in real canvas pixels
  const topW = dist(res.cornersWork.tl, res.cornersWork.tr);
  const botW = dist(res.cornersWork.bl, res.cornersWork.br);
  const leftH = dist(res.cornersWork.tl, res.cornersWork.bl);
  const rightH = dist(res.cornersWork.tr, res.cornersWork.br);
  const avgW = (topW + botW) / 2;
  const avgH = (leftH + rightH) / 2;
  const measuredAspect = avgH / Math.max(1, avgW);
  const targetAspect = 252 / 172; // 1.4651 canonical A4 fiducial aspect ratio
  const aspectErrorPercent = Number(
    ((Math.abs(measuredAspect - targetAspect) / targetAspect) * 100).toFixed(1)
  );

  const quadAreaPx =
    0.5 *
    Math.abs(
      res.cornersWork.tl.x * res.cornersWork.tr.y -
        res.cornersWork.tr.x * res.cornersWork.tl.y +
        (res.cornersWork.tr.x * res.cornersWork.br.y - res.cornersWork.br.x * res.cornersWork.tr.y) +
        (res.cornersWork.br.x * res.cornersWork.bl.y - res.cornersWork.bl.x * res.cornersWork.br.y) +
        (res.cornersWork.bl.x * res.cornersWork.tl.y - res.cornersWork.tl.x * res.cornersWork.bl.y)
    );
  const areaCoveragePercent = Number(((quadAreaPx / (w * h)) * 100).toFixed(1));

  // Direct Dot-to-Line Matching across all 8 perimeter dots
  // Tolerances allow smooth handheld alignment while strictly preventing skew or distortion
  const MAX_DOT_TO_LINE_ERR = 0.095;
  const MAX_ANCHOR_ERR = 0.21;

  let maxCornerOffset = 0;
  let allInsideMargins = true;
  let detectedPerimeterCount = 0;
  let matchedPerimeterCount = 0;
  let sumSqDotLineErr = 0;
  let dotLineErrSamples = 0;

  for (const slot of PERIMETER_SLOTS) {
    const isCorner = slot === 'tl' || slot === 'tr' || slot === 'bl' || slot === 'br';
    const rawPt = res.perimeterWork?.[slot] ?? (isCorner ? res.cornersWork[slot] : undefined);

    if (!rawPt) {
      // Legacy 4-corner sheets without printed midpoint dots: evaluate virtual edge midpoint collinearity
      // only as un-detected dot (doesn't fabricate fake dot)
      perimeterStates[slot] = {
        detected: false,
        point: null,
        matched: false,
        lineDistanceError: 1,
        anchorDistanceError: 1,
      };
      continue;
    }

    const normPt: Point2D = { x: rawPt.x / w, y: rawPt.y / h };
    const inMargin = normPt.x >= 0.018 && normPt.x <= 0.982 && normPt.y >= 0.018 && normPt.y <= 0.982;
    if (isCorner && !inMargin) allInsideMargins = false;

    const anchorErr = targetEight ? dist(normPt, targetEight[slot]) : 0;
    let lineErr = 0;
    if (targetQuad) {
      const lines = dotLineMembership[slot];
      lineErr = Math.max(
        ...lines.map((ln) => {
          const [a, b] = getLineEndpoints(targetQuad, ln);
          return pointToLineDistance(normPt, a, b);
        })
      );
    }

    const isActuallyDetected = isCorner
      ? res.detectedMarksCount >= 4 || Boolean(res.partialCorners?.[slot])
      : true;

    const matched =
      isActuallyDetected &&
      inMargin &&
      (!targetQuad || (lineErr <= MAX_DOT_TO_LINE_ERR && anchorErr <= MAX_ANCHOR_ERR));

    if (isActuallyDetected) {
      detectedPerimeterCount++;
      sumSqDotLineErr += lineErr * lineErr;
      dotLineErrSamples++;
    }
    if (matched) matchedPerimeterCount++;

    perimeterStates[slot] = {
      detected: isActuallyDetected,
      point: normPt,
      matched,
      lineDistanceError: lineErr,
      anchorDistanceError: anchorErr,
    };

    if (isCorner) {
      if (anchorErr > maxCornerOffset) maxCornerOffset = anchorErr;
      cornerStates[slot] = {
        detected: isActuallyDetected,
        point: normPt,
        aligned: matched,
        offsetError: anchorErr,
      };
    }
  }

  // Direct Dot-to-Line Matching across ALL 16 perimeter fiducial points
  const id16LineMembership: Record<string, PerimeterLineSlot[]> = {
    'c-tl': ['top', 'left'],
    't-25': ['top'],
    't-50': ['top'],
    't-75': ['top'],
    'c-tr': ['top', 'right'],
    'r-25': ['right'],
    'r-50': ['right'],
    'r-75': ['right'],
    'c-br': ['bottom', 'right'],
    'b-75': ['bottom'],
    'b-50': ['bottom'],
    'b-25': ['bottom'],
    'c-bl': ['bottom', 'left'],
    'l-75': ['left'],
    'l-50': ['left'],
    'l-25': ['left'],
  };

  let matched16PointCount = 0;
  for (const spec of OMR_16_POINT_FIDUCIALS) {
    const rawPt = res.perimeter16Work?.[spec.id];
    if (!rawPt) continue;
    const normPt: Point2D = { x: rawPt.x / w, y: rawPt.y / h };
    const inMargin = normPt.x >= 0.015 && normPt.x <= 0.985 && normPt.y >= 0.015 && normPt.y <= 0.985;
    const anchorErr = targetSixteen ? dist(normPt, targetSixteen[spec.id]) : 0;
    let lineErr = 0;
    if (targetQuad) {
      const lines = id16LineMembership[spec.id] || [];
      lineErr = Math.max(
        ...lines.map((ln) => {
          const [a, b] = getLineEndpoints(targetQuad, ln);
          return pointToLineDistance(normPt, a, b);
        })
      );
    }
    const matched =
      inMargin &&
      (!targetQuad || (lineErr <= MAX_DOT_TO_LINE_ERR && anchorErr <= MAX_ANCHOR_ERR));
    if (matched) matched16PointCount++;
    fiducial16States[spec.id] = {
      id: spec.id,
      kind: spec.kind,
      detected: true,
      point: normPt,
      matched,
      lineDistanceError: lineErr,
      anchorDistanceError: anchorErr,
    };
  }

  // Evaluate direct dot-to-line lock status for each of the 4 perimeter frame lines (all 5 points per edge)
  const line16Groups: Record<PerimeterLineSlot, [string, string, string, string, string]> = {
    top: ['c-tl', 't-25', 't-50', 't-75', 'c-tr'],
    right: ['c-tr', 'r-25', 'r-50', 'r-75', 'c-br'],
    bottom: ['c-bl', 'b-25', 'b-50', 'b-75', 'c-br'],
    left: ['c-tl', 'l-25', 'l-50', 'l-75', 'c-bl'],
  };

  let allFourLinesLocked = true;

  for (const lineKey of ['top', 'right', 'bottom', 'left'] as PerimeterLineSlot[]) {
    const ids = line16Groups[lineKey];
    const states = ids.map((id) => fiducial16States[id]);
    const matchedOnLine = states.filter((s) => s.matched).length;
    const activeErrs = states.filter((s) => s.detected).map((s) => s.lineDistanceError);
    const maxLineError = activeErrs.length > 0 ? Math.max(...activeErrs) : 1;

    // Strictly require all 5 fiducial points on this edge matched onto the target line
    const locked = matchedOnLine === 5;

    if (!locked) allFourLinesLocked = false;
    lineStates[lineKey] = {
      locked,
      matchedDots: matchedOnLine,
      maxLineError,
    };
  }

  const dotToLineErrorNorm =
    dotLineErrSamples > 0
      ? Number(Math.sqrt(sumSqDotLineErr / dotLineErrSamples).toFixed(4))
      : 1;

  const limitingDimSpanRatio = Math.max(avgH / Math.max(1, h), avgW / Math.max(1, w));
  const hasAll16 = res.all16PointsLocked && res.detected16PointCount === 16;
  const hasAllFour = hasAll16 && res.detectedMarksCount >= 4 && res.markConfidence >= 65;
  const tiltOk = Math.abs(res.skewAngleDeg) <= 4.0;
  const perspectiveOk = res.perspectiveSkewPercent <= 5.5 && aspectErrorPercent <= 14.0;
  const notTooClose = allInsideMargins && areaCoveragePercent <= 88;
  const notTooFar = areaCoveragePercent >= 9 && limitingDimSpanRatio >= 0.34;
  const coverageOk = notTooClose && notTooFar;
  const focusOk = sharpnessScore >= 8;
  const frameAlignOk = !targetQuad || allFourLinesLocked;

  const isPerfectlyAligned =
    hasAllFour && hasAll16 && tiltOk && perspectiveOk && coverageOk && focusOk && frameAlignOk;

  let reasonCode: AlignmentReasonCode = 'LOCKED_PERFECT';
  if (!hasAllFour) {
    reasonCode = 'MISSING_CORNERS';
  } else if (!notTooClose) {
    reasonCode = 'MOVE_BACK';
  } else if (!notTooFar) {
    reasonCode = 'MOVE_CLOSER';
  } else if (!tiltOk) {
    reasonCode = 'REDUCE_TILT';
  } else if (!perspectiveOk) {
    reasonCode = 'REDUCE_PERSPECTIVE';
  } else if (!frameAlignOk) {
    reasonCode = 'ALIGN_CORNERS_TO_FRAME';
  } else if (!focusOk) {
    reasonCode = 'HOLD_STEADY_FOCUS';
  }

  const tiltScore = Math.max(0, 1 - Math.abs(res.skewAngleDeg) / 10);
  const perspScore = Math.max(0, 1 - res.perspectiveSkewPercent / 14);
  const covScore = notTooClose ? Math.min(1, limitingDimSpanRatio / 0.65) : 0.4;
  const marksScore = Math.min(1, res.detected16PointCount / 16);
  const lineScore = targetQuad ? Math.max(0, 1 - dotToLineErrorNorm / 0.14) : 1;
  const alignmentScore = Math.min(
    100,
    Math.round(
      100 *
        (0.36 * marksScore +
          0.2 * tiltScore +
          0.2 * perspScore +
          0.1 * covScore +
          0.14 * lineScore)
    )
  );

  return {
    found: true,
    detectedMarksCount: res.detectedMarksCount,
    detectedPerimeterCount,
    matchedPerimeterCount,
    detected16PointCount: res.detected16PointCount,
    matched16PointCount,
    all16PointsLocked: hasAll16,
    dotToLineErrorNorm,
    normalizedCorners,
    cornerStates,
    perimeterStates,
    fiducial16States,
    lineStates,
    skewAngleDeg: res.skewAngleDeg,
    perspectiveSkewPercent: res.perspectiveSkewPercent,
    aspectErrorPercent,
    areaCoveragePercent,
    sharpnessScore,
    markConfidence: res.markConfidence,
    alignmentScore,
    isPerfectlyAligned,
    reasonCode,
  };
}

/**
 * Solves an overdetermined 2N×8 linear system A·h = b (N = 4..8 perimeter points)
 * via normal equations (A^T A) h = A^T b with Gaussian elimination & partial pivoting
 * to find the least-squares 3×3 projective homography mapping `fromPts` -> `toPts`.
 */
function solveHomographyFromPairs(fromPts: Point2D[], toPts: Point2D[]): number[] | null {
  if (fromPts.length < 4 || fromPts.length !== toPts.length) return null;

  const rows: number[][] = [];
  const rhs: number[] = [];

  for (let i = 0; i < fromPts.length; i++) {
    const u = fromPts[i].x;
    const v = fromPts[i].y;
    const x = toPts[i].x;
    const y = toPts[i].y;

    rows.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    rhs.push(x);
    rows.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    rhs.push(y);
  }

  const n = 8;
  // Form 8×8 normal equations M = A^T A and g = A^T b
  const M: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const g = new Array<number>(n).fill(0);

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const br = rhs[r];
    for (let i = 0; i < n; i++) {
      const ri = row[i];
      if (ri === 0) continue;
      g[i] += ri * br;
      for (let j = i; j < n; j++) {
        M[i][j] += ri * row[j];
      }
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      M[i][j] = M[j][i];
    }
  }

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-10) return null;

    if (pivotRow !== col) {
      const tmpM = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmpM;
      const tmpG = g[col];
      g[col] = g[pivotRow];
      g[pivotRow] = tmpG;
    }

    const pivot = M[col][col];
    for (let c = col; c < n; c++) M[col][c] /= pivot;
    g[col] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let c = col; c < n; c++) {
        M[r][c] -= factor * M[col][c];
      }
      g[r] -= factor * g[col];
    }
  }

  return [g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], 1];
}

function solveHomographyMatrix(fromQuad: CornerQuad, toQuad: CornerQuad): number[] | null {
  return solveHomographyFromPairs(
    [fromQuad.tl, fromQuad.tr, fromQuad.br, fromQuad.bl],
    [toQuad.tl, toQuad.tr, toQuad.br, toQuad.bl]
  );
}

/**
 * Inverse-warps the source image using an 8-point least-squares projective homography
 * (falling back seamlessly to 4-point when midpoint dots are absent) onto the
 * perfectly flat canonical upright canvas (1040 × 1477).
 */
function warpPerspectiveToCanonical(
  srcImageData: ImageData,
  srcCorners: CornerQuad,
  srcPerimeterPoints?: Partial<Record<PerimeterSlot, Point2D>>,
  src16Points?: Record<string, Point2D>
): { canvas: HTMLCanvasElement; imageData: ImageData } | null {
  let H: number[] | null = null;
  if (src16Points && Object.keys(src16Points).length >= 8) {
    const dstPts: Point2D[] = [];
    const srcPts: Point2D[] = [];
    for (const spec of OMR_16_POINT_FIDUCIALS) {
      const pt = src16Points[spec.id];
      if (pt && DST_16_POINTS[spec.id]) {
        dstPts.push(DST_16_POINTS[spec.id]);
        srcPts.push(pt);
      }
    }
    if (dstPts.length >= 4) {
      H = solveHomographyFromPairs(dstPts, srcPts);
    }
  }
  if (!H && srcPerimeterPoints) {
    const dstPts: Point2D[] = [];
    const srcPts: Point2D[] = [];
    for (const slot of PERIMETER_SLOTS) {
      const pt = srcPerimeterPoints[slot];
      if (pt) {
        dstPts.push(DST_PERIMETER_POINTS[slot]);
        srcPts.push(pt);
      }
    }
    if (dstPts.length >= 4) {
      H = solveHomographyFromPairs(dstPts, srcPts);
    }
  }
  if (!H) {
    H = solveHomographyMatrix(DST_FIDUCIAL_CORNERS, srcCorners);
  }
  if (!H) return null;

  const canvas = document.createElement('canvas');
  canvas.width = CANONICAL_W;
  canvas.height = CANONICAL_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const outImg = ctx.createImageData(CANONICAL_W, CANONICAL_H);
  const dst = outImg.data;
  const src = srcImageData.data;
  const srcW = srcImageData.width;
  const srcH = srcImageData.height;

  const h0 = H[0],
    h1 = H[1],
    h2 = H[2];
  const h3 = H[3],
    h4 = H[4],
    h5 = H[5];
  const h6 = H[6],
    h7 = H[7];

  for (let v = 0; v < CANONICAL_H; v++) {
    const rowBaseX = h1 * v + h2;
    const rowBaseY = h4 * v + h5;
    const rowBaseW = h7 * v + 1;
    const dstRowOff = v * CANONICAL_W * 4;

    for (let u = 0; u < CANONICAL_W; u++) {
      const denom = h6 * u + rowBaseW;
      const sx = (h0 * u + rowBaseX) / denom;
      const sy = (h3 * u + rowBaseY) / denom;

      const dIdx = dstRowOff + u * 4;

      if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
        dst[dIdx] = 255;
        dst[dIdx + 1] = 255;
        dst[dIdx + 2] = 255;
        dst[dIdx + 3] = 255;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const oneMinusFx = 1 - fx;
      const oneMinusFy = 1 - fy;

      const w00 = oneMinusFx * oneMinusFy;
      const w10 = fx * oneMinusFy;
      const w01 = oneMinusFx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + srcW * 4;
      const i11 = i01 + 4;

      dst[dIdx] = (src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11) | 0;
      dst[dIdx + 1] =
        (src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11) | 0;
      dst[dIdx + 2] =
        (src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11) | 0;
      dst[dIdx + 3] = 255;
    }
  }

  ctx.putImageData(outImg, 0, 0);
  return { canvas, imageData: outImg };
}

function canonicalBubbleToPixels(
  b: CanonicalBubbleSpec,
  dx = 0,
  dy = 0
): { cx: number; cy: number; r: number } {
  return {
    cx: CANONICAL_PAD_X + b.nx * CANONICAL_FID_W + dx,
    cy: CANONICAL_PAD_Y + b.ny * CANONICAL_FID_H + dy,
    r: b.radiusNx * CANONICAL_FID_W,
  };
}

/**
 * Evaluates how sharply a candidate (dx, dy) grid offset aligns our canonical bubble
 * rings onto actual printed dark bubble borders surrounded by clean paper whitespace.
 */
function evaluateBubbleRingAlignment(
  gray: Uint8Array,
  w: number,
  h: number,
  sampleBubbles: CanonicalBubbleSpec[],
  dx: number,
  dy: number
): number {
  const numAngles = 12;
  let totalRingContrast = 0;
  let count = 0;

  for (const b of sampleBubbles) {
    const { cx, cy, r } = canonicalBubbleToPixels(b, dx, dy);
    let ringSum = 0;
    let outerSum = 0;

    for (let a = 0; a < numAngles; a++) {
      const theta = (a * Math.PI * 2) / numAngles;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const rx = Math.round(cx + cosT * r);
      const ry = Math.round(cy + sinT * r);
      const ox = Math.round(cx + cosT * (r * 1.38));
      const oy = Math.round(cy + sinT * (r * 1.38));

      if (rx >= 0 && rx < w && ry >= 0 && ry < h && ox >= 0 && ox < w && oy >= 0 && oy < h) {
        ringSum += gray[ry * w + rx];
        outerSum += gray[oy * w + ox];
      }
    }

    totalRingContrast += (outerSum - ringSum) / numAngles;
    count++;
  }

  return count > 0 ? totalRingContrast / count : 0;
}

/**
 * Coarse-to-fine 2D micro-alignment search on the deskewed sheet to cancel out any minor
 * printer margin shifts (±1–10px) and estimate how confidently the canonical grid matches
 * the physical sheet layout.
 */
function calibrateBubbleGridOffset(
  gray: Uint8Array,
  w: number,
  h: number,
  layout: CanonicalOmrLayout
): { dx: number; dy: number; gridLockConfidence: number } {
  // Sample up to 48 evenly distributed bubbles across all columns
  const step = Math.max(1, Math.floor(layout.bubbles.length / 48));
  const sampleBubbles: CanonicalBubbleSpec[] = [];
  for (let i = 0; i < layout.bubbles.length; i += step) {
    sampleBubbles.push(layout.bubbles[i]);
  }

  // Coarse search: dx ∈ [-12..12] step 3, dy ∈ [-15..15] step 3
  let bestDx = 0;
  let bestDy = 0;
  let bestScore = evaluateBubbleRingAlignment(gray, w, h, sampleBubbles, 0, 0);

  for (let dy = -15; dy <= 15; dy += 3) {
    for (let dx = -12; dx <= 12; dx += 3) {
      const sc = evaluateBubbleRingAlignment(gray, w, h, sampleBubbles, dx, dy);
      if (sc > bestScore + 0.5) {
        bestScore = sc;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Fine search: ±2px around coarse optimum
  const cDx = bestDx;
  const cDy = bestDy;
  for (let dy = cDy - 2; dy <= cDy + 2; dy++) {
    for (let dx = cDx - 2; dx <= cDx + 2; dx++) {
      const sc = evaluateBubbleRingAlignment(gray, w, h, sampleBubbles, dx, dy);
      if (sc > bestScore) {
        bestScore = sc;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Compare peak ring contrast vs shifted off-bubble baseline (half-pitch shift)
  const offScore = evaluateBubbleRingAlignment(gray, w, h, sampleBubbles, bestDx + 18, bestDy + 18);
  const contrastLift = Math.max(0, bestScore - Math.max(0, offScore));

  // Typical printed bubble outline yields ring contrast 35..110+
  const rawConf = Math.min(100, Math.round((bestScore / 58) * 65 + (contrastLift / 38) * 35));
  const gridLockConfidence = Math.max(0, Math.min(99, rawConf));

  return { dx: bestDx, dy: bestDy, gridLockConfidence };
}

/**
 * Measures interior optical fill density for each bubble on the deskewed canonical sheet
 * using local surrounding paper-white normalization so shadows/warm lighting don't affect scoring.
 */
function readBubblesOnDeskewedSheet(
  gray: Uint8Array,
  w: number,
  h: number,
  layout: CanonicalOmrLayout,
  dx: number,
  dy: number,
  adaptiveMono?: Uint8Array
): BubbleReading[] {
  const readings: BubbleReading[] = [];

  for (let q = 1; q <= layout.totalQuestions; q++) {
    const qBubbles = layout.bubblesByQuestion.get(q) || [];
    const fillScores: Record<OmrOptionLetter, number> = { A: 0, B: 0, C: 0, D: 0 };

    for (const b of qBubbles) {
      const { cx, cy, r } = canonicalBubbleToPixels(b, dx, dy);

      // 1) Sample local paper white in an outer ring [1.30r .. 1.85r] around this bubble
      const outerSamples: number[] = [];
      const outerMin = Math.round(r * 1.32);
      const outerMax = Math.round(r * 1.82);
      const minOX = Math.max(0, Math.floor(cx - outerMax));
      const maxOX = Math.min(w - 1, Math.ceil(cx + outerMax));
      const minOY = Math.max(0, Math.floor(cy - outerMax));
      const maxOY = Math.min(h - 1, Math.ceil(cy + outerMax));

      for (let py = minOY; py <= maxOY; py += 2) {
        const dy2 = (py - cy) * (py - cy);
        for (let px = minOX; px <= maxOX; px += 2) {
          const d2 = (px - cx) * (px - cx) + dy2;
          if (d2 >= outerMin * outerMin && d2 <= outerMax * outerMax) {
            outerSamples.push(gray[py * w + px]);
          }
        }
      }

      let localWhite = 235;
      if (outerSamples.length > 0) {
        outerSamples.sort((a, bVal) => a - bVal);
        // 80th percentile captures true clean paper background even near neighboring lines
        localWhite = Math.max(
          135,
          outerSamples[Math.min(outerSamples.length - 1, Math.floor(outerSamples.length * 0.8))]
        );
      }

      // 2) Measure darkness strictly inside the inner core (radius = 0.66 * r)
      //    combining local white-normalized grayscale AND adaptive-thresholded monochrome mask
      //    so printed outlines at 1.0 * r and uneven paper shadows are eliminated!
      const innerR = Math.max(3, r * 0.66);
      const innerR2 = innerR * innerR;
      const minIX = Math.max(0, Math.floor(cx - innerR));
      const maxIX = Math.min(w - 1, Math.ceil(cx + innerR));
      const minIY = Math.max(0, Math.floor(cy - innerR));
      const maxIY = Math.min(h - 1, Math.ceil(cy + innerR));

      let sumLuma = 0;
      let darkPixels = 0;
      let adaptiveInkPixels = 0;
      let totalPixels = 0;
      const darkThreshold = Math.max(45, localWhite - 50);

      for (let py = minIY; py <= maxIY; py++) {
        const dy2 = (py - cy) * (py - cy);
        const rowOff = py * w;
        for (let px = minIX; px <= maxIX; px++) {
          const d2 = (px - cx) * (px - cx) + dy2;
          if (d2 <= innerR2) {
            const val = gray[rowOff + px];
            sumLuma += val;
            if (val < darkThreshold) darkPixels++;
            if (adaptiveMono && adaptiveMono[rowOff + px] === 0) adaptiveInkPixels++;
            totalPixels++;
          }
        }
      }

      if (totalPixels > 0) {
        const meanInner = sumLuma / totalPixels;
        const normalizedDarkness = Math.max(
          0,
          Math.min(1, (localWhite - meanInner) / Math.max(60, localWhite - 28))
        );
        const darkFraction = darkPixels / totalPixels;
        const adaptiveFraction = adaptiveMono ? adaptiveInkPixels / totalPixels : darkFraction;
        const combined = Number(
          (0.5 * normalizedDarkness + 0.25 * darkFraction + 0.25 * adaptiveFraction).toFixed(3)
        );
        fillScores[b.option] = combined;
      }
    }

    // 3) Strict Boolean Per-Row Classification + Strict 98% Certainty Calibration:
    //    - 0 darkened bubbles => strictly 'BLANK' (zero impact on score)
    //    - 1 darkened bubble  => valid single choice ('A' | 'B' | 'C' | 'D')
    //    - 2+ darkened bubbles => strictly 'MULTIPLE' (flagged invalid/wrong & < 98% for mandatory review)
    const ranked = (['A', 'B', 'C', 'D'] as OmrOptionLetter[])
      .map((opt) => ({ opt, score: fillScores[opt] }))
      .sort((a, b) => b.score - a.score);

    const s0 = ranked[0].score;
    const s1 = ranked[1].score;
    const rawLightBaseline = (ranked[2].score + ranked[3].score) / 2;
    const emptyBaseline = Math.min(0.24, rawLightBaseline);

    const markedList = ranked.filter(
      (item) => item.score >= 0.34 && item.score - emptyBaseline >= 0.14
    );

    let markedOption: OmrOptionLetter | 'BLANK' | 'MULTIPLE' = 'BLANK';
    let confidence = 90;

    if (markedList.length === 0) {
      markedOption = 'BLANK';
      const smudgeMargin = Math.max(0, s0 - emptyBaseline);
      // Clean blank row has very low residual ink -> >= 98.5% certainty; faint smudge drops below 98%
      if (s0 <= 0.17 && smudgeMargin <= 0.08) {
        confidence = Number((98.5 + Math.max(0, 0.17 - s0) * 8).toFixed(1));
      } else {
        confidence = Number(Math.max(68, Math.min(96.5, 96.5 - (s0 - 0.15) * 95)).toFixed(1));
      }
    } else if (markedList.length === 1) {
      markedOption = markedList[0].opt;
      const gap = s0 - s1;
      // Strong, cleanly separated dark bubble reaches 98.0–99.8% certainty; partial/light fill drops below 98%
      if (s0 >= 0.46 && gap >= 0.28 && s1 <= 0.24) {
        confidence = Number(
          Math.min(99.8, 98.1 + Math.min(1, (gap - 0.28) / 0.35) * 1.7).toFixed(1)
        );
      } else {
        confidence = Number(
          Math.max(65, Math.min(97.2, 76 + Math.min(1, gap / 0.32) * 16 + Math.min(1, s0 / 0.5) * 5)).toFixed(1)
        );
      }
    } else {
      // Strict Boolean Policy: ANY question with 2+ darkened bubbles is strictly MULTIPLE and always < 98%
      // so the mandatory review screen lets the teacher visually inspect smudges vs double fills
      markedOption = 'MULTIPLE';
      confidence = Number(Math.max(60, Math.min(93.5, 78 + Math.min(1, (s1 - emptyBaseline) / 0.35) * 14)).toFixed(1));
    }

    readings.push({
      questionNumber: q,
      markedOption,
      fillScores,
      confidence,
    });
  }

  return readings;
}

function canonicalRollBubbleToPixels(
  b: CanonicalRollBubbleSpec,
  dx = 0,
  dy = 0
): { cx: number; cy: number; r: number } {
  return {
    cx: CANONICAL_PAD_X + b.nx * CANONICAL_FID_W + dx,
    cy: CANONICAL_PAD_Y + b.ny * CANONICAL_FID_H + dy,
    r: b.radiusNx * CANONICAL_FID_W,
  };
}

/**
 * Optically decodes the 2–5 digit Roll Number Bubbling Grid on the perspective-deskewed sheet.
 * Each digit column scans bubbles 0..9 using local surrounding paper-white normalization.
 */
function readRollNumberOnDeskewedSheet(
  gray: Uint8Array,
  w: number,
  h: number,
  layout: CanonicalOmrLayout,
  dx: number,
  dy: number
): {
  detectedRollNumber: string | null;
  rollColumnReadings: RollDigitColumnReading[];
  rollConfidence: number;
} {
  const rollColumnReadings: RollDigitColumnReading[] = [];

  for (let col = 0; col < layout.rollGrid.digitCount; col++) {
    const colBubbles = layout.rollGrid.bubblesByColumn.get(col) || [];
    const scores: Array<{ digit: number; score: number }> = [];

    for (const b of colBubbles) {
      const { cx, cy, r } = canonicalRollBubbleToPixels(b, dx, dy);

      // Local white halo around bubble [1.30r .. 1.85r]
      const outerSamples: number[] = [];
      const outerMin = Math.max(2, Math.round(r * 1.28));
      const outerMax = Math.max(4, Math.round(r * 1.78));
      const minOX = Math.max(0, Math.floor(cx - outerMax));
      const maxOX = Math.min(w - 1, Math.ceil(cx + outerMax));
      const minOY = Math.max(0, Math.floor(cy - outerMax));
      const maxOY = Math.min(h - 1, Math.ceil(cy + outerMax));

      for (let py = minOY; py <= maxOY; py += 2) {
        const dy2 = (py - cy) * (py - cy);
        for (let px = minOX; px <= maxOX; px += 2) {
          const d2 = (px - cx) * (px - cx) + dy2;
          if (d2 >= outerMin * outerMin && d2 <= outerMax * outerMax) {
            outerSamples.push(gray[py * w + px]);
          }
        }
      }

      let localWhite = 235;
      if (outerSamples.length > 0) {
        outerSamples.sort((a, bVal) => a - bVal);
        localWhite = Math.max(
          135,
          outerSamples[Math.min(outerSamples.length - 1, Math.floor(outerSamples.length * 0.8))]
        );
      }

      const innerR = Math.max(2.5, r * 0.65);
      const innerR2 = innerR * innerR;
      const minIX = Math.max(0, Math.floor(cx - innerR));
      const maxIX = Math.min(w - 1, Math.ceil(cx + innerR));
      const minIY = Math.max(0, Math.floor(cy - innerR));
      const maxIY = Math.min(h - 1, Math.ceil(cy + innerR));

      let sumLuma = 0;
      let darkPixels = 0;
      let totalPixels = 0;
      const darkThreshold = Math.max(45, localWhite - 48);

      for (let py = minIY; py <= maxIY; py++) {
        const dy2 = (py - cy) * (py - cy);
        const rowOff = py * w;
        for (let px = minIX; px <= maxIX; px++) {
          const d2 = (px - cx) * (px - cx) + dy2;
          if (d2 <= innerR2) {
            const val = gray[rowOff + px];
            sumLuma += val;
            if (val < darkThreshold) darkPixels++;
            totalPixels++;
          }
        }
      }

      let combined = 0;
      if (totalPixels > 0) {
        const meanInner = sumLuma / totalPixels;
        const normalizedDarkness = Math.max(
          0,
          Math.min(1, (localWhite - meanInner) / Math.max(58, localWhite - 28))
        );
        const darkFraction = darkPixels / totalPixels;
        combined = Number((0.62 * normalizedDarkness + 0.38 * darkFraction).toFixed(3));
      }

      scores.push({ digit: b.digit, score: combined });
    }

    scores.sort((a, b) => b.score - a.score);
    const s0 = scores[0]?.score ?? 0;
    const s1 = scores[1]?.score ?? 0;
    const lightSlice = scores.slice(4);
    const rawLightBaseline =
      lightSlice.length > 0
        ? lightSlice.reduce((acc, item) => acc + item.score, 0) / lightSlice.length
        : 0.08;
    const emptyBaseline = Math.min(0.24, rawLightBaseline);

    const marked = scores.filter(
      (item) => item.score >= 0.34 && item.score - emptyBaseline >= 0.14
    );

    if (marked.length === 0) {
      rollColumnReadings.push({ colIndex: col, digit: '', confidence: 0 });
    } else if (marked.length === 1 || s0 - s1 >= 0.18) {
      const conf = Math.min(99, Math.round(74 + Math.min(1, (s0 - s1) / 0.35) * 25));
      rollColumnReadings.push({ colIndex: col, digit: String(marked[0].digit), confidence: conf });
    } else {
      rollColumnReadings.push({ colIndex: col, digit: '?', confidence: 40 });
    }
  }

  const hasInvalid = rollColumnReadings.some((c) => c.digit === '?');
  const filledCols = rollColumnReadings.filter((c) => /^[0-9]$/.test(c.digit));

  if (hasInvalid || filledCols.length === 0) {
    return {
      detectedRollNumber: null,
      rollColumnReadings,
      rollConfidence: 0,
    };
  }

  const detectedRollNumber = filledCols.map((c) => c.digit).join('');
  const rollConfidence = Math.round(
    filledCols.reduce((acc, c) => acc + c.confidence, 0) / filledCols.length
  );

  return {
    detectedRollNumber,
    rollColumnReadings,
    rollConfidence,
  };
}

function canonicalSetCodeBubbleToPixels(
  b: CanonicalSetCodeBubbleSpec,
  dx = 0,
  dy = 0
): { cx: number; cy: number; r: number } {
  return {
    cx: CANONICAL_PAD_X + b.nx * CANONICAL_FID_W + dx,
    cy: CANONICAL_PAD_Y + b.ny * CANONICAL_FID_H + dy,
    r: b.radiusNx * CANONICAL_FID_W,
  };
}

/**
 * Reads the fiducial-locked Question Set Code bubble row (A, B, C, D) on the
 * deskewed sheet using local paper-background contrast + adaptive monochrome density.
 * Automatically identifies which Set Master Key should grade the student's answers.
 */
function readSetCodeOnDeskewedSheet(
  gray: Uint8Array,
  w: number,
  h: number,
  layout: CanonicalOmrLayout,
  dx: number,
  dy: number,
  adaptiveMono?: Uint8Array
): {
  detectedSetCode: OmrSetCode | null;
  setCodeConfidence: number;
} {
  const bubbles = layout.setCodeGrid?.bubbles;
  if (!bubbles || bubbles.length === 0) {
    return { detectedSetCode: null, setCodeConfidence: 0 };
  }

  const scores: Array<{ setCode: OmrSetCode; score: number }> = [];

  for (const b of bubbles) {
    const { cx, cy, r } = canonicalSetCodeBubbleToPixels(b, dx, dy);

    const outerMinR = r * 1.18;
    const outerMaxR = r * 1.62;
    const outerMinR2 = outerMinR * outerMinR;
    const outerMaxR2 = outerMaxR * outerMaxR;
    const minOX = Math.max(0, Math.floor(cx - outerMaxR));
    const maxOX = Math.min(w - 1, Math.ceil(cx + outerMaxR));
    const minOY = Math.max(0, Math.floor(cy - outerMaxR));
    const maxOY = Math.min(h - 1, Math.ceil(cy + outerMaxR));

    const outerSamples: number[] = [];
    for (let py = minOY; py <= maxOY; py += 2) {
      const dy2 = (py - cy) * (py - cy);
      const rowOff = py * w;
      for (let px = minOX; px <= maxOX; px += 2) {
        const d2 = (px - cx) * (px - cx) + dy2;
        if (d2 >= outerMinR2 && d2 <= outerMaxR2) {
          outerSamples.push(gray[rowOff + px]);
        }
      }
    }

    let localWhite = 235;
    if (outerSamples.length > 0) {
      outerSamples.sort((a, bVal) => a - bVal);
      localWhite = Math.max(
        135,
        outerSamples[Math.min(outerSamples.length - 1, Math.floor(outerSamples.length * 0.8))]
      );
    }

    const innerR = Math.max(3, r * 0.68);
    const innerR2 = innerR * innerR;
    const minIX = Math.max(0, Math.floor(cx - innerR));
    const maxIX = Math.min(w - 1, Math.ceil(cx + innerR));
    const minIY = Math.max(0, Math.floor(cy - innerR));
    const maxIY = Math.min(h - 1, Math.ceil(cy + innerR));

    let sumLuma = 0;
    let darkPixels = 0;
    let adaptiveInkPixels = 0;
    let totalPixels = 0;
    const darkThreshold = Math.max(45, localWhite - 46);

    for (let py = minIY; py <= maxIY; py++) {
      const dy2 = (py - cy) * (py - cy);
      const rowOff = py * w;
      for (let px = minIX; px <= maxIX; px++) {
        const d2 = (px - cx) * (px - cx) + dy2;
        if (d2 <= innerR2) {
          const val = gray[rowOff + px];
          sumLuma += val;
          if (val < darkThreshold) darkPixels++;
          if (adaptiveMono && adaptiveMono[rowOff + px] === 0) adaptiveInkPixels++;
          totalPixels++;
        }
      }
    }

    let combined = 0;
    if (totalPixels > 0) {
      const meanInner = sumLuma / totalPixels;
      const normalizedDarkness = Math.max(
        0,
        Math.min(1, (localWhite - meanInner) / Math.max(58, localWhite - 28))
      );
      const darkFraction = darkPixels / totalPixels;
      const adaptiveFraction = adaptiveMono ? adaptiveInkPixels / totalPixels : darkFraction;
      combined = Number(
        (0.5 * normalizedDarkness + 0.25 * darkFraction + 0.25 * adaptiveFraction).toFixed(3)
      );
    }

    scores.push({ setCode: b.code, score: combined });
  }

  scores.sort((a, b) => b.score - a.score);
  const s0 = scores[0]?.score ?? 0;
  const s1 = scores[1]?.score ?? 0;
  const restBaseline =
    scores.length >= 3
      ? (scores[scores.length - 1].score + scores[scores.length - 2].score) / 2
      : 0.08;
  const emptyBaseline = Math.min(0.24, restBaseline);

  if (s0 >= 0.34 && s0 - emptyBaseline >= 0.14 && s0 - s1 >= 0.12) {
    const conf = Math.min(99, Math.round(78 + Math.min(1, (s0 - s1) / 0.32) * 21));
    return {
      detectedSetCode: scores[0].setCode,
      setCodeConfidence: conf,
    };
  }

  return {
    detectedSetCode: null,
    setCodeConfidence: 0,
  };
}

/**
 * Crops the top header & Roll Number strip from a sheet canvas so Gemini Vision
 * can also read printed Class/Section and Roll Number metadata if AI fallback runs.
 */
function cropHeaderStripDataUrl(sourceCanvas: HTMLCanvasElement, topFraction = 0.33): string | null {
  try {
    const srcW = sourceCanvas.width;
    const srcH = Math.max(1, Math.round(sourceCanvas.height * topFraction));
    const maxW = 760;
    const scale = srcW > maxW ? maxW / srcW : 1;
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));
    const c = document.createElement('canvas');
    c.width = dstW;
    c.height = dstH;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(sourceCanvas, 0, 0, srcW, srcH, 0, 0, dstW, dstH);
    return c.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}

/**
 * Renders the source image with emerald registration-mark target crosshairs & quadrilateral border
 * so teachers can verify the 4 corner squares were locked accurately.
 */
function renderSourceCornersOverlay(
  srcCanvas: HTMLCanvasElement,
  pixelCorners: CornerQuad,
  pixelPerimeterPoints?: Partial<Record<PerimeterSlot, Point2D>>,
  pixel16Points?: Record<string, Point2D>
): string {
  const maxW = 540;
  const scale = srcCanvas.width > maxW ? maxW / srcCanvas.width : 1;
  const outW = Math.round(srcCanvas.width * scale);
  const outH = Math.round(srcCanvas.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(srcCanvas, 0, 0, outW, outH);

  const quadPts = [pixelCorners.tl, pixelCorners.tr, pixelCorners.br, pixelCorners.bl];

  // Clean 16-point perimeter frame lines
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(quadPts[0].x * scale, quadPts[0].y * scale);
  for (let i = 1; i < quadPts.length; i++) {
    ctx.lineTo(quadPts[i].x * scale, quadPts[i].y * scale);
  }
  ctx.closePath();
  ctx.stroke();

  // Draw all 16 locked perimeter registration markers when available
  if (pixel16Points && Object.keys(pixel16Points).length > 0) {
    for (const spec of OMR_16_POINT_FIDUCIALS) {
      const p = pixel16Points[spec.id];
      if (!p) continue;
      const x = p.x * scale;
      const y = p.y * scale;
      const r = spec.kind === 'corner' ? 7 : spec.kind === 'midpoint' ? 5.5 : 4;

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = spec.kind === 'quarter' ? 1.8 : 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, spec.kind === 'quarter' ? 1.8 : 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    }
  } else {
    for (const slot of PERIMETER_SLOTS) {
      const p =
        pixelPerimeterPoints?.[slot] ??
        (slot === 'tl' || slot === 'tr' || slot === 'bl' || slot === 'br'
          ? pixelCorners[slot]
          : undefined);
      if (!p) continue;
      const x = p.x * scale;
      const y = p.y * scale;
      const isCorner = slot === 'tl' || slot === 'tr' || slot === 'bl' || slot === 'br';
      const r = isCorner ? 7 : 5.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  return canvas.toDataURL('image/jpeg', 0.82);
}

/**
 * Renders the perfectly deskewed sheet with color-coded mapped bubble rings:
 * - Emerald solid circle: Correct student answer (or Master Key detected bubble)
 * - Red solid circle: Incorrect or Multiple marked bubble
 * - Amber dashed circle: Missed/correct option when student got it wrong or left blank
 * - Subtle cyan/slate outline: Unmarked mapped bubble (proving grid lock across every row)
 */
export function renderMappedGridOverlay(
  deskewedCanvas: HTMLCanvasElement,
  layout: CanonicalOmrLayout,
  dx: number,
  dy: number,
  readings: BubbleReading[],
  answerKeyMap?: Map<number, string>,
  rollColumnReadings?: RollDigitColumnReading[],
  detectedSetCode?: OmrSetCode | null
): string {
  const maxW = 540;
  const scale = deskewedCanvas.width > maxW ? maxW / deskewedCanvas.width : 1;
  const outW = Math.round(deskewedCanvas.width * scale);
  const outH = Math.round(deskewedCanvas.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(deskewedCanvas, 0, 0, outW, outH);

  // Highlight canonical locked corner marks
  const canonicalPts = [
    DST_FIDUCIAL_CORNERS.tl,
    DST_FIDUCIAL_CORNERS.tr,
    DST_FIDUCIAL_CORNERS.bl,
    DST_FIDUCIAL_CORNERS.br,
  ];
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  for (const pt of canonicalPts) {
    const x = pt.x * scale;
    const y = pt.y * scale;
    ctx.strokeRect(x - 10, y - 10, 20, 20);
  }

  const readingByQ = new Map(readings.map((r) => [r.questionNumber, r]));

  for (const b of layout.bubbles) {
    const { cx, cy, r } = canonicalBubbleToPixels(b, dx, dy);
    const sx = cx * scale;
    const sy = cy * scale;
    const sr = Math.max(3, r * scale);

    const reading = readingByQ.get(b.questionNumber);
    const marked = reading?.markedOption ?? 'BLANK';
    const expected = answerKeyMap?.get(b.questionNumber);

    const isMarkedThis = marked === b.option;
    const isExpectedThis = expected === b.option;

    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, sr + 1.5, 0, Math.PI * 2);

    if (isMarkedThis) {
      if (!answerKeyMap || expected === b.option) {
        ctx.strokeStyle = '#059669'; // Emerald green (correct or master key)
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#dc2626'; // Red (incorrect)
        ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();
      }
    } else if (marked === 'MULTIPLE' && (reading?.fillScores[b.option] ?? 0) >= 0.34) {
      ctx.strokeStyle = '#dc2626';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.lineWidth = 2.2;
      ctx.fill();
      ctx.stroke();
    } else if (answerKeyMap && isExpectedThis && marked !== expected) {
      // Expected correct bubble when student missed or left blank
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#d97706'; // Amber dashed target
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      // Subtle grid-lock indicator ring on unmarked mapped bubbles
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.32)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Highlight Roll Number bubbling grid rings
  if (layout.rollGrid.bubbles.length > 0) {
    const rollByCol = new Map((rollColumnReadings || []).map((r) => [r.colIndex, r.digit]));
    for (const rb of layout.rollGrid.bubbles) {
      const { cx, cy, r } = canonicalRollBubbleToPixels(rb, dx, dy);
      const sx = cx * scale;
      const sy = cy * scale;
      const sr = Math.max(2.5, r * scale);
      const detectedDigit = rollByCol.get(rb.colIndex) ?? '';
      const isSelected = detectedDigit === String(rb.digit);

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, sr + 1.2, 0, Math.PI * 2);
      if (isSelected) {
        ctx.strokeStyle = '#0284c7';
        ctx.fillStyle = 'rgba(14, 165, 233, 0.34)';
        ctx.lineWidth = 2.2;
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.25)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Highlight Question Set Code (A-D) bubble rings
  if (layout.setCodeGrid?.bubbles.length > 0) {
    for (const sb of layout.setCodeGrid.bubbles) {
      const { cx, cy, r } = canonicalSetCodeBubbleToPixels(sb, dx, dy);
      const sx = cx * scale;
      const sy = cy * scale;
      const sr = Math.max(3, r * scale);
      const isSelected = detectedSetCode === sb.code;

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, sr + 1.4, 0, Math.PI * 2);
      if (isSelected) {
        ctx.strokeStyle = '#7c3aed';
        ctx.fillStyle = 'rgba(124, 58, 237, 0.28)';
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(124, 58, 237, 0.26)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  return canvas.toDataURL('image/jpeg', 0.84);
}

/**
 * End-to-end Registration Mark Detection, Projective Deskewing, and Optical Bubble-Grid
 * Mapping Pipeline. Runs 100% locally in the browser in ~80–220ms.
 *
 * Optionally accepts `manualNormalizedCorners` if the user tweaked corner pins manually.
 */
export async function processOmrSheetWithRegistrationMarks(
  dataUrl: string,
  options: {
    questionCount: number;
    rollDigits?: RollDigitCount;
    answerKeyMap?: Map<number, string>;
    manualNormalizedCorners?: CornerQuad | null;
  }
): Promise<OmrOpticalPipelineResult> {
  const startedAt = performance.now();
  const rollDigits = normalizeRollDigitCount(options.rollDigits ?? 3);
  const layout = getCanonicalOmrLayout(options.questionCount, rollDigits);
  const img = await loadImageElement(dataUrl);

  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);

  // Full-resolution source canvas (capped at 2000px max dim for fast bilinear warping)
  const fullScale = Math.max(natW, natH) > 2000 ? 2000 / Math.max(natW, natH) : 1;
  const fullW = Math.max(1, Math.round(natW * fullScale));
  const fullH = Math.max(1, Math.round(natH * fullScale));

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = fullW;
  fullCanvas.height = fullH;
  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });
  if (!fullCtx) {
    throw new Error('Canvas 2D context unavailable for OMR processing.');
  }
  fullCtx.fillStyle = '#ffffff';
  fullCtx.fillRect(0, 0, fullW, fullH);
  fullCtx.drawImage(img, 0, 0, fullW, fullH);

  let registration: RegistrationDetectionResult;

  // Strictly run full 16-point optical fiducial detection on the canvas — zero manual corner bypass or AI fallback
  const workScale = Math.max(fullW, fullH) > 960 ? 960 / Math.max(fullW, fullH) : 1;
  const workW = Math.max(1, Math.round(fullW * workScale));
  const workH = Math.max(1, Math.round(fullH * workScale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    throw new Error('Canvas 2D context unavailable for registration detection.');
  }
  workCtx.drawImage(fullCanvas, 0, 0, workW, workH);
  const workImgData = workCtx.getImageData(0, 0, workW, workH);

  const detected = detectRegistrationMarksOnWorkCanvas(workImgData.data, workW, workH);

  if (!detected.found || !detected.cornersWork || !detected.all16PointsLocked) {
    return {
      registration: {
        found: false,
        detectedMarksCount: detected.detectedMarksCount,
        perimeterDotCount: detected.perimeterDotCount ?? detected.detectedMarksCount,
        detected16PointCount: detected.detected16PointCount,
        all16PointsLocked: false,
        alignmentError: `16-point alignment required. Keep all 4 corner squares and 12 edge markers clearly visible (${detected.detected16PointCount}/16 detected).`,
        normalizedCorners: null,
        pixelCorners: null,
        skewAngleDeg: 0,
        perspectiveSkewPercent: 0,
        markConfidence: 0,
      },
      deskewedSheetDataUrl: null,
      sourceOverlayDataUrl: null,
      mappedGridOverlayDataUrl: null,
      visionPreprocessedGrid: null,
      headerStripDataUrl: null,
      gridOffsetPx: { dx: 0, dy: 0 },
      gridLockConfidence: 0,
      overallCertaintyPercent: 0,
      requiresMandatoryReview: true,
      flaggedQuestions: [],
      preprocessingStages: {
        autoCroppedToFiducials: false,
        perspectiveCorrected: false,
        adaptiveThresholdApplied: false,
        otsuThreshold: 0,
      },
      readings: [],
      detectedRollNumber: null,
      rollColumnReadings: [],
      rollConfidence: 0,
      detectedSetCode: null,
      setCodeConfidence: 0,
      processingMs: Math.round(performance.now() - startedAt),
    };
  }

  const cw = detected.cornersWork;
  const normalizedCorners: CornerQuad = {
    tl: { x: cw.tl.x / workW, y: cw.tl.y / workH },
    tr: { x: cw.tr.x / workW, y: cw.tr.y / workH },
    bl: { x: cw.bl.x / workW, y: cw.bl.y / workH },
    br: { x: cw.br.x / workW, y: cw.br.y / workH },
  };
  const pixelCorners: CornerQuad = {
    tl: { x: normalizedCorners.tl.x * fullW, y: normalizedCorners.tl.y * fullH },
    tr: { x: normalizedCorners.tr.x * fullW, y: normalizedCorners.tr.y * fullH },
    bl: { x: normalizedCorners.bl.x * fullW, y: normalizedCorners.bl.y * fullH },
    br: { x: normalizedCorners.br.x * fullW, y: normalizedCorners.br.y * fullH },
  };

  const normalizedPerimeterPoints: Partial<Record<PerimeterSlot, Point2D>> = {};
  const pixelPerimeterPoints: Partial<Record<PerimeterSlot, Point2D>> = {};
  if (detected.perimeterWork) {
    for (const slot of PERIMETER_SLOTS) {
      const pt = detected.perimeterWork[slot];
      if (pt) {
        const nx = pt.x / workW;
        const ny = pt.y / workH;
        normalizedPerimeterPoints[slot] = { x: nx, y: ny };
        pixelPerimeterPoints[slot] = { x: nx * fullW, y: ny * fullH };
      }
    }
  }

  const normalized16Points: Record<string, Point2D> = {};
  const pixel16Points: Record<string, Point2D> = {};
  if (detected.perimeter16Work) {
    for (const spec of OMR_16_POINT_FIDUCIALS) {
      const pt = detected.perimeter16Work[spec.id];
      if (pt) {
        const nx = pt.x / workW;
        const ny = pt.y / workH;
        normalized16Points[spec.id] = { x: nx, y: ny };
        pixel16Points[spec.id] = { x: nx * fullW, y: ny * fullH };
      }
    }
  }

  registration = {
    found: true,
    detectedMarksCount: detected.detectedMarksCount,
    perimeterDotCount: detected.perimeterDotCount ?? detected.detectedMarksCount,
    detected16PointCount: detected.detected16PointCount,
    all16PointsLocked: true,
    normalizedPerimeterPoints,
    pixelPerimeterPoints,
    normalized16Points,
    pixel16Points,
    dotToLineErrorPx: detected.dotToLineErrorPx ?? 0,
    normalizedCorners,
    pixelCorners,
    skewAngleDeg: detected.skewAngleDeg,
    perspectiveSkewPercent: detected.perspectiveSkewPercent,
    markConfidence: detected.markConfidence,
  };

  // Stage 2: Exact 16-point validated projective homography perspective deskew
  const fullImgData = fullCtx.getImageData(0, 0, fullW, fullH);
  const warped = warpPerspectiveToCanonical(
    fullImgData,
    registration.pixelCorners!,
    registration.pixelPerimeterPoints,
    registration.pixel16Points
  );
  if (!warped) {
    return {
      registration: {
        ...registration,
        found: false,
        all16PointsLocked: false,
        alignmentError: 'Could not lock perspective onto the 16-point sheet grid. Re-align and rescan.',
      },
      deskewedSheetDataUrl: null,
      sourceOverlayDataUrl: null,
      mappedGridOverlayDataUrl: null,
      visionPreprocessedGrid: null,
      headerStripDataUrl: null,
      gridOffsetPx: { dx: 0, dy: 0 },
      gridLockConfidence: 0,
      overallCertaintyPercent: 0,
      requiresMandatoryReview: true,
      flaggedQuestions: [],
      preprocessingStages: {
        autoCroppedToFiducials: false,
        perspectiveCorrected: false,
        adaptiveThresholdApplied: false,
        otsuThreshold: 0,
      },
      readings: [],
      detectedRollNumber: null,
      rollColumnReadings: [],
      rollConfidence: 0,
      detectedSetCode: null,
      setCodeConfidence: 0,
      processingMs: Math.round(performance.now() - startedAt),
    };
  }

  // Stage 3: Grayscale + Shadow-Invariant Adaptive Thresholding (Bradley-Roth + Otsu)
  //          followed by 2D micro-alignment calibration & bubble/roll scoring
  const { gray: deskewedGray, integral: deskewedIntegral } = buildGrayscaleAndIntegral(
    warped.imageData.data,
    CANONICAL_W,
    CANONICAL_H
  );

  const deskewedOtsu = computeOtsuThreshold(deskewedGray);
  const adaptiveWinR = 32;
  const globalInkCeiling = Math.min(205, deskewedOtsu + 16);
  const solidInkFloor = Math.min(92, Math.round(deskewedOtsu * 0.62));
  const adaptiveMono = new Uint8Array(CANONICAL_W * CANONICAL_H);
  for (let y = 0; y < CANONICAL_H; y++) {
    const rowOff = y * CANONICAL_W;
    const y0 = y - adaptiveWinR;
    const y1 = y + adaptiveWinR;
    for (let x = 0; x < CANONICAL_W; x++) {
      const g = deskewedGray[rowOff + x];
      if (g <= solidInkFloor) {
        adaptiveMono[rowOff + x] = 0;
      } else if (g > globalInkCeiling) {
        adaptiveMono[rowOff + x] = 255;
      } else {
        const localMean = boxMeanFromIntegral(
          deskewedIntegral,
          CANONICAL_W,
          CANONICAL_H,
          x - adaptiveWinR,
          y0,
          x + adaptiveWinR,
          y1
        );
        adaptiveMono[rowOff + x] = g < localMean * 0.84 ? 0 : 255;
      }
    }
  }

  const { dx, dy, gridLockConfidence } = calibrateBubbleGridOffset(
    deskewedGray,
    CANONICAL_W,
    CANONICAL_H,
    layout
  );

  const readings = readBubblesOnDeskewedSheet(
    deskewedGray,
    CANONICAL_W,
    CANONICAL_H,
    layout,
    dx,
    dy,
    adaptiveMono
  );

  const { detectedRollNumber, rollColumnReadings, rollConfidence } = readRollNumberOnDeskewedSheet(
    deskewedGray,
    CANONICAL_W,
    CANONICAL_H,
    layout,
    dx,
    dy
  );

  const { detectedSetCode, setCodeConfidence } = readSetCodeOnDeskewedSheet(
    deskewedGray,
    CANONICAL_W,
    CANONICAL_H,
    layout,
    dx,
    dy,
    adaptiveMono
  );

  // Stage 4: Clip tightly to detected canonical bubble grid, apply high-contrast monochrome thresholding,
  // and resize to Gemini Vision's optimal resolution for fast, low-error AI verification.
  const canonicalGridBbox = computeCanonicalGridBoundingBox(layout, dx, dy);
  const visionPreprocessedGrid = preprocessCanvasForGeminiVision(warped.canvas, {
    questionCount: options.questionCount,
    explicitBoundingBox: canonicalGridBbox,
    originalPayloadBytes: Math.round(dataUrl.length * 0.75),
  });

  // Stage 5: Visual verification overlays & compact deskewed JPEG
  const sourceOverlayDataUrl = renderSourceCornersOverlay(
    fullCanvas,
    registration.pixelCorners!,
    registration.pixelPerimeterPoints,
    registration.pixel16Points
  );
  const mappedGridOverlayDataUrl = renderMappedGridOverlay(
    warped.canvas,
    layout,
    dx,
    dy,
    readings,
    options.answerKeyMap,
    rollColumnReadings,
    detectedSetCode
  );
  const deskewedSheetDataUrl = warped.canvas.toDataURL('image/jpeg', 0.85);
  const headerStripDataUrl = cropHeaderStripDataUrl(warped.canvas, 0.31);

  // Stage 6: Strict 98% Certainty Audit (triggers mandatory teacher review if ANY uncertainty remains)
  const flaggedQuestions = readings
    .filter((r) => r.confidence < STRICT_CERTAINTY_THRESHOLD || r.markedOption === 'MULTIPLE')
    .map((r) => r.questionNumber)
    .sort((a, b) => a - b);

  const avgBubbleCertainty =
    readings.length > 0
      ? readings.reduce((acc, r) => acc + r.confidence, 0) / readings.length
      : 0;
  const minBubbleCertainty =
    readings.length > 0 ? Math.min(...readings.map((r) => r.confidence)) : 0;

  let overallCertainty = avgBubbleCertainty;
  // Penalize missing fiducials, weak grid lock, or any individual uncertain/multiple question
  if (registration.detectedMarksCount < 4) {
    overallCertainty = Math.min(overallCertainty, 91.5);
  }
  if (gridLockConfidence < 78) {
    overallCertainty = Math.min(overallCertainty, Math.max(68, gridLockConfidence + 14));
  }
  if (flaggedQuestions.length > 0) {
    // Guarantee overall certainty drops strictly below 98% whenever any bubble fails the 98% gate
    const blended = 0.65 * avgBubbleCertainty + 0.35 * minBubbleCertainty;
    overallCertainty = Math.min(97.4, blended);
  }
  const overallCertaintyPercent = Number(Math.max(0, Math.min(99.9, overallCertainty)).toFixed(1));
  const requiresMandatoryReview =
    overallCertaintyPercent < STRICT_CERTAINTY_THRESHOLD || flaggedQuestions.length > 0;

  return {
    registration,
    deskewedSheetDataUrl,
    sourceOverlayDataUrl,
    mappedGridOverlayDataUrl,
    visionPreprocessedGrid,
    headerStripDataUrl,
    gridOffsetPx: { dx, dy },
    gridLockConfidence,
    overallCertaintyPercent,
    requiresMandatoryReview,
    flaggedQuestions,
    preprocessingStages: {
      autoCroppedToFiducials: registration.found && registration.detectedMarksCount >= 3,
      perspectiveCorrected: true,
      adaptiveThresholdApplied: true,
      otsuThreshold: deskewedOtsu,
    },
    readings,
    detectedRollNumber,
    rollColumnReadings,
    rollConfidence,
    detectedSetCode,
    setCodeConfidence,
    processingMs: Math.round(performance.now() - startedAt),
  };
}

/* -------------------------------------------------------------------------- */
/* CLIENT-SIDE CANVAS PRE-PROCESSING FOR GEMINI VISION                        */
/* (Bubble Grid Clipping -> High-Contrast Monochrome Thresholding -> Resize)  */
/* -------------------------------------------------------------------------- */

/**
 * Computes the exact pixel bounding box of the active OMR bubble grid on the
 * canonical deskewed canvas (including column headers, question numbers, and calibrated dx/dy).
 */
export function computeCanonicalGridBoundingBox(
  layout: CanonicalOmrLayout,
  dx = 0,
  dy = 0
): GridBoundingBox {
  if (layout.columns.length === 0) {
    return {
      x: Math.round(CANONICAL_PAD_X + 0.025 * CANONICAL_FID_W),
      y: Math.round(CANONICAL_PAD_Y + 0.22 * CANONICAL_FID_H),
      width: Math.round(0.95 * CANONICAL_FID_W),
      height: Math.round(0.74 * CANONICAL_FID_H),
      source: 'CANONICAL_LOCKED',
    };
  }

  let minLeftN = 1;
  let maxRightN = 0;
  let minTopN = 1;
  let maxBottomN = 0;

  for (const col of layout.columns) {
    if (col.leftN < minLeftN) minLeftN = col.leftN;
    if (col.leftN + col.widthN > maxRightN) maxRightN = col.leftN + col.widthN;
    if (col.topN < minTopN) minTopN = col.topN;
    if (col.topN + col.heightN > maxBottomN) maxBottomN = col.topN + col.heightN;
  }

  // Tight breathing margin (12px) around column outlines so Q# digits & borders never clip
  const padPx = 12;
  const x0 = Math.max(0, Math.floor(CANONICAL_PAD_X + minLeftN * CANONICAL_FID_W + dx - padPx));
  const y0 = Math.max(0, Math.floor(CANONICAL_PAD_Y + minTopN * CANONICAL_FID_H + dy - padPx));
  const x1 = Math.min(
    CANONICAL_W,
    Math.ceil(CANONICAL_PAD_X + maxRightN * CANONICAL_FID_W + dx + padPx)
  );
  const y1 = Math.min(
    CANONICAL_H,
    Math.ceil(CANONICAL_PAD_Y + maxBottomN * CANONICAL_FID_H + dy + padPx)
  );

  return {
    x: x0,
    y: y0,
    width: Math.max(1, x1 - x0),
    height: Math.max(1, y1 - y0),
    source: 'CANONICAL_LOCKED',
  };
}

/**
 * Computes Otsu's optimal global binary threshold separating dark ink from paper background.
 */
function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Int32Array(256);
  const total = gray.length;
  for (let i = 0; i < total; i++) {
    hist[gray[i]]++;
  }

  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestThreshold = 148;

  for (let t = 40; t <= 220; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const diff = mB - mF;
    const betweenVar = wB * wF * diff * diff;
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestThreshold = t;
    }
  }

  return bestThreshold;
}

/**
 * Automatically detects the bounding box of the bubble grid on arbitrary / unregistered
 * OMR sheet photos using adaptive ink binarization, dark desk-border rejection, and
 * connected-component cluster bounds.
 */
function detectBubbleGridBoundingBoxFromCanvas(srcCanvas: HTMLCanvasElement): GridBoundingBox {
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;

  const workMax = 560;
  const scale = Math.max(srcW, srcH) > workMax ? workMax / Math.max(srcW, srcH) : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { x: 0, y: 0, width: srcW, height: srcH, source: 'FULL_FALLBACK' };
  }

  ctx.drawImage(srcCanvas, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const { gray, integral } = buildGrayscaleAndIntegral(imgData.data, w, h);
  const otsu = computeOtsuThreshold(gray);

  // Exclude outer 3% border band to avoid dark tabletop shadows touching frame edges
  const marginX = Math.max(4, Math.round(w * 0.03));
  const marginY = Math.max(4, Math.round(h * 0.03));
  const winR = Math.max(14, Math.round(Math.min(w, h) * 0.05));

  const rowInk = new Int32Array(h);
  const colInk = new Int32Array(w);
  let totalInk = 0;

  for (let y = marginY; y < h - marginY; y++) {
    const rowOff = y * w;
    for (let x = marginX; x < w - marginX; x++) {
      const g = gray[rowOff + x];
      if (g > 185) continue;
      const localMean = boxMeanFromIntegral(integral, w, h, x - winR, y - winR, x + winR, y + winR);
      // Detect crisp printed/filled marks against bright paper background
      if (localMean > 115 && (g < localMean * 0.80 || g < Math.min(125, otsu - 12))) {
        rowInk[y]++;
        colInk[x]++;
        totalInk++;
      }
    }
  }

  if (totalInk < 80) {
    return { x: 0, y: 0, width: srcW, height: srcH, source: 'FULL_FALLBACK' };
  }

  // Smooth horizontal & vertical ink projection profiles to ignore isolated stray smudges
  const smoothProfile = (arr: Int32Array, radius: number): Float32Array => {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      let sum = 0;
      let cnt = 0;
      const s = Math.max(0, i - radius);
      const e = Math.min(arr.length - 1, i + radius);
      for (let j = s; j <= e; j++) {
        sum += arr[j];
        cnt++;
      }
      out[i] = sum / cnt;
    }
    return out;
  };

  const smoothRow = smoothProfile(rowInk, 3);
  const smoothCol = smoothProfile(colInk, 3);

  let maxRow = 0;
  for (let y = 0; y < h; y++) if (smoothRow[y] > maxRow) maxRow = smoothRow[y];
  let maxCol = 0;
  for (let x = 0; x < w; x++) if (smoothCol[x] > maxCol) maxCol = smoothCol[x];

  const rowThresh = Math.max(3, maxRow * 0.09);
  const colThresh = Math.max(3, maxCol * 0.09);

  let top = marginY;
  while (top < h - marginY && smoothRow[top] < rowThresh) top++;
  let bottom = h - marginY - 1;
  while (bottom > top && smoothRow[bottom] < rowThresh) bottom--;

  let left = marginX;
  while (left < w - marginX && smoothCol[left] < colThresh) left++;
  let right = w - marginX - 1;
  while (right > left && smoothCol[right] < colThresh) right--;

  // Add safe 3.5% padding so question labels and boundary bubbles are never clipped
  const padX = Math.round(w * 0.035);
  const padY = Math.round(h * 0.035);
  const bx0 = Math.max(0, Math.floor((left - padX) / scale));
  const by0 = Math.max(0, Math.floor((top - padY) / scale));
  const bx1 = Math.min(srcW, Math.ceil((right + padX) / scale));
  const by1 = Math.min(srcH, Math.ceil((bottom + padY) / scale));

  const bw = bx1 - bx0;
  const bh = by1 - by0;

  // Guard against degenerate over-cropping on low-contrast or unusual photos
  if (bw < srcW * 0.32 || bh < srcH * 0.25) {
    return { x: 0, y: 0, width: srcW, height: srcH, source: 'FULL_FALLBACK' };
  }

  return {
    x: bx0,
    y: by0,
    width: bw,
    height: bh,
    source: 'INK_PROJECTION_DETECTED',
  };
}

/**
 * Optimal maximum edge dimension for Gemini Vision OMR processing:
 * - ≤40 questions (2 columns): 768px fits inside a single Gemini Vision 768×768 tile
 *   for minimum token overhead and sub-2s latency.
 * - 41–100 questions (3–4 columns): 1024px preserves crisp Q# digits & narrow bubble gaps.
 */
export function getOptimalGeminiVisionMaxDim(questionCount: number): number {
  if (questionCount <= 40) return 896;
  if (questionCount <= 80) return 1152;
  return 1280;
}

/**
 * Synchronous canvas pre-processor that:
 * 1. Clips strictly to the detected bubble grid bounding box
 * 2. Resizes with high-quality smoothing to Gemini Vision's optimal resolution
 * 3. Converts the cropped grid to crisp high-contrast monochrome (adaptive Bradley-Roth + Otsu thresholding)
 *    with 1px isolated-speckle denoising so bubbles & digits pop cleanly with zero paper shadows
 * 4. Encodes in the most compact lossless/artifact-free format (PNG vs JPEG) to cut API latency
 */
function preprocessCanvasForGeminiVision(
  sourceCanvas: HTMLCanvasElement,
  options: {
    questionCount: number;
    explicitBoundingBox?: GridBoundingBox | null;
    maxDimension?: number;
    originalPayloadBytes?: number;
  }
): PreprocessedVisionGridResult {
  const startedAt = performance.now();
  const origW = Math.max(1, sourceCanvas.width);
  const origH = Math.max(1, sourceCanvas.height);

  // Step 1: Resolve detected bubble grid bounding box
  const bbox = options.explicitBoundingBox ?? detectBubbleGridBoundingBoxFromCanvas(sourceCanvas);

  // Step 2: Compute optimal Gemini Vision target resolution
  const maxDim = options.maxDimension ?? getOptimalGeminiVisionMaxDim(options.questionCount);
  const longestSide = Math.max(bbox.width, bbox.height);
  const resizeScale = longestSide > maxDim ? maxDim / longestSide : 1;
  const targetW = Math.max(1, Math.round(bbox.width * resizeScale));
  const targetH = Math.max(1, Math.round(bbox.height * resizeScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    const fallbackUrl = sourceCanvas.toDataURL('image/jpeg', 0.72);
    const kb = Math.max(1, Math.round((fallbackUrl.length * 0.75) / 1024));
    return {
      dataUrl: fallbackUrl,
      mimeType: 'image/jpeg',
      width: origW,
      height: origH,
      originalWidth: origW,
      originalHeight: origH,
      payloadKb: kb,
      originalPayloadKb: kb,
      sizeReductionPercent: 0,
      boundingBox: bbox,
      otsuThreshold: 148,
      processingMs: Math.round(performance.now() - startedAt),
    };
  }

  // Draw tightly clipped & resized bubble grid onto pure white backing
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    sourceCanvas,
    bbox.x,
    bbox.y,
    bbox.width,
    bbox.height,
    0,
    0,
    targetW,
    targetH
  );

  // Step 3: Adaptive High-Contrast Monochrome Thresholding (Shadow-Invariant Binarization)
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const { gray, integral } = buildGrayscaleAndIntegral(imgData.data, targetW, targetH);
  const otsuThreshold = computeOtsuThreshold(gray);

  // Use a wide local illumination window (~6.5% of width, min 24px) so solidly filled
  // bubbles never hollow out in their centers while uneven desk shadows are completely normalized.
  const winR = Math.max(24, Math.round(Math.min(targetW, targetH) * 0.065));
  const globalInkCeiling = Math.min(205, otsuThreshold + 16);
  const solidInkFloor = Math.min(92, Math.round(otsuThreshold * 0.62));

  const mono = new Uint8Array(targetW * targetH);
  for (let y = 0; y < targetH; y++) {
    const rowOff = y * targetW;
    const y0 = y - winR;
    const y1 = y + winR;
    for (let x = 0; x < targetW; x++) {
      const g = gray[rowOff + x];
      if (g <= solidInkFloor) {
        mono[rowOff + x] = 0;
        continue;
      }
      if (g > globalInkCeiling) {
        mono[rowOff + x] = 255;
        continue;
      }
      const localMean = boxMeanFromIntegral(integral, targetW, targetH, x - winR, y0, x + winR, y1);
      // Adaptive threshold keeps both dark filled bubbles and crisp printed rings/Q# numerals sharp
      const adaptiveCutoff = localMean * 0.84;
      mono[rowOff + x] = g < adaptiveCutoff ? 0 : 255;
    }
  }

  // Light 1px isolated-speckle removal (removes single-pixel salt-and-pepper grain without eroding digits)
  const pixels = imgData.data;
  for (let y = 0; y < targetH; y++) {
    const rowOff = y * targetW;
    for (let x = 0; x < targetW; x++) {
      let val = mono[rowOff + x];
      if (val === 0 && x > 0 && x < targetW - 1 && y > 0 && y < targetH - 1) {
        // If all 4 orthogonal neighbors are white, it's isolated noise dust -> clean to white
        if (
          mono[rowOff + x - 1] === 255 &&
          mono[rowOff + x + 1] === 255 &&
          mono[rowOff - targetW + x] === 255 &&
          mono[rowOff + targetW + x] === 255
        ) {
          val = 255;
        }
      }
      const pIdx = (rowOff + x) * 4;
      pixels[pIdx] = val;
      pixels[pIdx + 1] = val;
      pixels[pIdx + 2] = val;
      pixels[pIdx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Step 4: Choose optimal encoding — lossless monochrome PNG avoids JPEG ringing artifacts around
  // crisp bubbles/numbers and is typically smaller on 1-bit B&W; fall back to JPEG only if PNG is larger.
  const pngUrl = outCanvas.toDataURL('image/png');
  const jpegUrl = outCanvas.toDataURL('image/jpeg', 0.72);
  const usePng = pngUrl.length <= jpegUrl.length * 1.15;
  const finalUrl = usePng ? pngUrl : jpegUrl;
  const mimeType: 'image/png' | 'image/jpeg' = usePng ? 'image/png' : 'image/jpeg';

  const payloadBytes = Math.round(finalUrl.length * 0.75);
  const payloadKb = Math.max(1, Math.round(payloadBytes / 1024));
  const origBytes =
    options.originalPayloadBytes && options.originalPayloadBytes > 0
      ? options.originalPayloadBytes
      : Math.round(sourceCanvas.toDataURL('image/jpeg', 0.85).length * 0.75);
  const originalPayloadKb = Math.max(payloadKb, Math.round(origBytes / 1024));
  const sizeReductionPercent = Math.max(
    0,
    Math.min(99, Math.round(((originalPayloadKb - payloadKb) / Math.max(1, originalPayloadKb)) * 100))
  );

  return {
    dataUrl: finalUrl,
    mimeType,
    width: targetW,
    height: targetH,
    originalWidth: origW,
    originalHeight: origH,
    payloadKb,
    originalPayloadKb,
    sizeReductionPercent,
    boundingBox: bbox,
    otsuThreshold,
    processingMs: Math.round(performance.now() - startedAt),
  };
}

/**
 * Standalone client-side canvas pre-processing entry point for any OMR sheet data URL.
 * Clips the image to the detected bubble grid bounding box, converts it to high-contrast
 * monochrome (adaptive Bradley-Roth + Otsu thresholding), and resizes it to the optimal
 * Gemini Vision resolution (768px for ≤40Q, 960px for 41–80Q) to reduce API latency and error rates.
 */
export async function preprocessOmrGridForGeminiVision(
  dataUrl: string,
  options: {
    questionCount: number;
    explicitBoundingBox?: GridBoundingBox | null;
    maxDimension?: number;
  }
): Promise<PreprocessedVisionGridResult> {
  const img = await loadImageElement(dataUrl);
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);

  const canvas = document.createElement('canvas');
  canvas.width = natW;
  canvas.height = natH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for OMR Gemini Vision pre-processing.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, natW, natH);
  ctx.drawImage(img, 0, 0, natW, natH);

  return preprocessCanvasForGeminiVision(canvas, {
    questionCount: options.questionCount,
    explicitBoundingBox: options.explicitBoundingBox,
    maxDimension: options.maxDimension,
    originalPayloadBytes: Math.round(dataUrl.length * 0.75),
  });
}
