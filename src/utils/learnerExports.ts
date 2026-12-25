import * as XLSX from 'xlsx-js-style';
import { jsPDF } from 'jspdf';
import type {
  Language,
  OmrBatchRecord,
  OmrPdfLayoutMode,
  OmrPrintMode,
  OmrRosterStudent,
  OmrSetCode,
  RollDigitCount,
  StudyKitResult,
} from '../types';
import {
  getCanonicalOmrLayout,
  normalizeRollDigitCount,
  OMR_16_POINT_FIDUCIALS,
  OMR_ROLL_DIGITS,
  OMR_SHEET_SPEC,
  type CanonicalOmrLayout,
} from './omrLayout';
import { formatRollDigits } from './omrRosterStore';

export interface OmrPrintableSheetOptions {
  questionCount: number;
  rollDigits: RollDigitCount;
  mode: OmrPrintMode;
  layoutMode?: OmrPdfLayoutMode;
  examTitle?: string;
  examDate?: string;
  questionSetCode?: OmrSetCode | 'BLANK';
  /** Selected set codes to render on the printed sheet. When empty/omitted, the set code block renders completely blank. */
  enabledSetCodes?: OmrSetCode[];
  classSectionLabel?: string;
  students?: OmrRosterStudent[];
  lang: Language;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function normalizeSheetOptions(
  arg1: number | OmrPrintableSheetOptions,
  arg2?: Language
): OmrPrintableSheetOptions {
  if (typeof arg1 === 'number') {
    return {
      questionCount: arg1,
      rollDigits: 3,
      mode: 'blank',
      layoutMode: '1-up-portrait',
      questionSetCode: 'BLANK',
      lang: arg2 || 'en',
    };
  }
  return arg1;
}

/**
 * Draws a single millimeter-locked 8-dot canonical OMR sheet onto a jsPDF page
 * at origin `(ox, oy)` with uniform scale `s` (`s = 1` for 1-up A4 Portrait,
 * `s = 0.725` for 2-up A4 Landscape side-by-side).
 * Uniform X/Y scaling preserves the exact 172:252 fiducial aspect ratio so
 * cut 2-up sheets scan identically with the 8-point alignment camera.
 */
function drawOmrSheetOnPdf(
  pdf: jsPDF,
  layout: CanonicalOmrLayout,
  opts: {
    clampedCount: number;
    rollDigits: RollDigitCount;
    examTitle: string;
    examDate: string;
    classLabel: string;
    questionSetCode: OmrSetCode | 'BLANK';
    enabledSetCodes: OmrSetCode[];
    isTwoUp: boolean;
  },
  ox: number,
  oy: number,
  s: number,
  student: OmrRosterStudent | undefined,
  sheetNum: number,
  totalSheets: number
): void {
  const sx = (mm: number) => ox + mm * s;
  const sy = (mm: number) => oy + mm * s;
  const sw = (mm: number) => mm * s;
  const pt = (sizePt: number) => Math.max(3.6, sizePt * s);
  const lw = (widthMm: number) => Math.max(0.14, widthMm * s);

  const isPersonalized = Boolean(student);
  const formattedRoll = student ? formatRollDigits(student.rollNumber, opts.rollDigits) : '';

  // 1. Silent 16-Point Perimeter Registration Grid (4 corner squares + 12 edge alignment dots)
  pdf.setFillColor(0, 0, 0);
  const mSize = OMR_SHEET_SPEC.markSizeMm;
  const mOff = OMR_SHEET_SPEC.markOffsetMm;
  pdf.rect(sx(mOff), sy(mOff), sw(mSize), sw(mSize), 'F'); // TL
  pdf.rect(sx(OMR_SHEET_SPEC.sheetWidthMm - mOff - mSize), sy(mOff), sw(mSize), sw(mSize), 'F'); // TR
  pdf.rect(sx(mOff), sy(OMR_SHEET_SPEC.sheetHeightMm - mOff - mSize), sw(mSize), sw(mSize), 'F'); // BL
  pdf.rect(
    sx(OMR_SHEET_SPEC.sheetWidthMm - mOff - mSize),
    sy(OMR_SHEET_SPEC.sheetHeightMm - mOff - mSize),
    sw(mSize),
    sw(mSize),
    'F'
  ); // BR
  for (const dot of OMR_16_POINT_FIDUCIALS) {
    if (dot.kind === 'corner') continue;
    pdf.circle(sx(dot.xMm), sy(dot.yMm), sw(dot.radiusMm), 'F');
  }

  // 2. Left Header & Student Identification Card (x: 16..111mm, y: 16.5..62mm)
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(pt(13.2));
  pdf.text(opts.examTitle.slice(0, 38), sx(16), sy(21.8));

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(pt(7.8));
  pdf.setTextColor(71, 85, 105);
  const modeTag = isPersonalized ? 'PRE-FILLED OMR' : 'BLANK OMR';
  const dateSegment = opts.examDate ? `  |  ${opts.examDate}` : '';
  pdf.text(
    `SAHAYATA SMART SCHOOL  |  ${opts.clampedCount}Q  |  ${opts.rollDigits}-DIGIT ROLL${dateSegment}  |  ${modeTag}`,
    sx(16),
    sy(26.8)
  );

  // Info Card Box
  pdf.setDrawColor(71, 85, 105);
  pdf.setLineWidth(lw(0.35));
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(sx(16), sy(29.8), sw(95), sw(31.2), sw(1.5), sw(1.5), 'FD');

  // Name row
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(pt(8.2));
  pdf.setTextColor(51, 65, 85);
  pdf.text('STUDENT NAME:', sx(19), sy(37.2));
  if (isPersonalized && student) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(pt(10.2));
    pdf.setTextColor(15, 23, 42);
    pdf.text(student.name.slice(0, 30), sx(46), sy(37.2));
  } else {
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(lw(0.25));
    pdf.line(sx(46), sy(38.2), sx(107), sy(38.2));
  }

  // Class / Section row
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(pt(8.2));
  pdf.setTextColor(51, 65, 85);
  pdf.text('CLASS / SEC:', sx(19), sy(46.6));
  if (opts.classLabel) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(pt(9.2));
    pdf.setTextColor(15, 23, 42);
    pdf.text(opts.classLabel.slice(0, 28), sx(46), sy(46.6));
  } else {
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(lw(0.25));
    pdf.line(sx(46), sy(47.6), sx(107), sy(47.6));
  }

  // Roll No & Date row
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(pt(8.2));
  pdf.setTextColor(51, 65, 85);
  pdf.text('ROLL NUMBER:', sx(19), sy(56));
  if (isPersonalized && formattedRoll) {
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(pt(10.6));
    pdf.setTextColor(15, 23, 42);
    pdf.text(formattedRoll, sx(46), sy(56));
  } else {
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(lw(0.25));
    pdf.line(sx(46), sy(57), sx(72), sy(57));
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(pt(8.2));
  pdf.setTextColor(51, 65, 85);
  pdf.text('DATE:', sx(74.5), sy(56));
  if (opts.examDate) {
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(pt(8.5));
    pdf.setTextColor(15, 23, 42);
    pdf.text(opts.examDate, sx(85.5), sy(56));
  } else {
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(lw(0.25));
    pdf.line(sx(85.5), sy(57), sx(107), sy(57));
  }

  // 2B. Question Set Code Bubble Row — conditional rendering:
  // When no set code option (A–D) is selected, leave the block completely blank.
  // When specific set codes are selected, render only the corresponding codes.
  if (opts.enabledSetCodes.length > 0) {
    const sc = layout.setCodeGrid;
    const filteredBubbles = sc.bubbles.filter((sb) => opts.enabledSetCodes.includes(sb.code));
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(30, 41, 59);
    pdf.setLineWidth(lw(0.4));
    pdf.rect(sx(sc.leftMm), sy(sc.topMm), sw(sc.widthMm), sw(sc.heightMm), 'FD');

    pdf.setFillColor(15, 23, 42);
    pdf.rect(sx(sc.leftMm), sy(sc.topMm), sw(sc.labelWidthMm), sw(sc.heightMm), 'F');

    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(pt(7.2));
    pdf.text('QUESTION SET', sx(sc.leftMm + sc.labelWidthMm / 2), sy(sc.topMm + 4.7), {
      align: 'center',
    });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(pt(5.8));
    pdf.setTextColor(203, 213, 225);
    pdf.text(
      opts.questionSetCode !== 'BLANK' && opts.enabledSetCodes.includes(opts.questionSetCode)
        ? `SET ${opts.questionSetCode} LOCKED`
        : filteredBubbles.length === 1
        ? `SET ${filteredBubbles[0].code}`
        : 'DARKEN SET CODE',
      sx(sc.leftMm + sc.labelWidthMm / 2),
      sy(sc.topMm + 8.9),
      { align: 'center' }
    );

    for (const sb of filteredBubbles) {
      const cx = sx(sb.xMm);
      const cy = sy(sb.yMm);
      const r = sw(sb.radiusMm);
      const isPreFilledSet = opts.questionSetCode === sb.code;

      if (isPreFilledSet) {
        pdf.setFillColor(0, 0, 0);
        pdf.setDrawColor(0, 0, 0);
        pdf.setLineWidth(lw(0.38));
        pdf.circle(cx, cy, r, 'FD');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(pt(7.8));
        pdf.setTextColor(255, 255, 255);
        pdf.text(sb.code, cx, cy + r * 0.34, { align: 'center' });
      } else {
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(15, 23, 42);
        pdf.setLineWidth(lw(0.4));
        pdf.circle(cx, cy, r, 'FD');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(pt(8.2));
        pdf.setTextColor(51, 65, 85);
        pdf.text(sb.code, cx, cy + r * 0.34, { align: 'center' });
      }
    }
  }

  // 3. Fiducial-Locked Roll Number Bubbling Grid (Top-Right)
  const rg = layout.rollGrid;
  pdf.setDrawColor(30, 41, 59);
  pdf.setLineWidth(lw(0.4));
  pdf.setFillColor(255, 255, 255);
  pdf.rect(sx(rg.leftMm), sy(rg.topMm), sw(rg.widthMm), sw(rg.heightMm), 'FD');

  // Title bar
  pdf.setFillColor(15, 23, 42);
  pdf.rect(sx(rg.leftMm), sy(rg.topMm), sw(rg.widthMm), sw(rg.titleHeightMm), 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(pt(7.4));
  pdf.text(
    `ROLL NUMBER (${opts.rollDigits} DIGITS)`,
    sx(rg.leftMm + rg.widthMm / 2),
    sy(rg.topMm + rg.titleHeightMm * 0.72),
    { align: 'center' }
  );

  // Digit box header band
  pdf.setFillColor(248, 250, 252);
  pdf.rect(
    sx(rg.leftMm + 0.2),
    sy(rg.topMm + rg.titleHeightMm),
    sw(rg.widthMm - 0.4),
    sw(rg.digitBoxRowHeightMm),
    'F'
  );
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(lw(0.25));
  pdf.line(
    sx(rg.leftMm),
    sy(rg.topMm + rg.titleHeightMm + rg.digitBoxRowHeightMm),
    sx(rg.leftMm + rg.widthMm),
    sy(rg.topMm + rg.titleHeightMm + rg.digitBoxRowHeightMm)
  );

  // Individual digit boxes
  for (const col of rg.columns) {
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(30, 41, 59);
    pdf.setLineWidth(lw(0.3));
    pdf.rect(
      sx(col.boxLeftMm),
      sy(col.boxTopMm),
      sw(col.boxWidthMm),
      sw(col.boxHeightMm),
      'FD'
    );

    if (isPersonalized && formattedRoll[col.colIndex]) {
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(pt(10.2));
      pdf.setTextColor(15, 23, 42);
      pdf.text(
        formattedRoll[col.colIndex],
        sx(col.centerXMm),
        sy(col.boxTopMm + col.boxHeightMm * 0.76),
        { align: 'center' }
      );
    }
  }

  // Left digit label rail (0..9)
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(lw(0.2));
  pdf.line(
    sx(rg.leftMm + rg.labelRailWidthMm),
    sy(rg.bubblesTopMm - 0.4),
    sx(rg.leftMm + rg.labelRailWidthMm),
    sy(rg.topMm + rg.heightMm)
  );

  for (const d of OMR_ROLL_DIGITS) {
    const rowY = sy(rg.bubblesTopMm + (d + 0.5) * rg.rowHeightMm);
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(pt(7.0));
    pdf.setTextColor(71, 85, 105);
    pdf.text(String(d), sx(rg.leftMm + rg.labelRailWidthMm / 2), rowY + sw(0.9), {
      align: 'center',
    });
  }

  // Roll bubbles (0..9 × rollDigits)
  for (const rb of rg.bubbles) {
    const cx = sx(rb.xMm);
    const cy = sy(rb.yMm);
    const r = sw(rb.radiusMm);
    const isPreDarkened =
      isPersonalized &&
      formattedRoll.length === opts.rollDigits &&
      Number(formattedRoll[rb.colIndex]) === rb.digit;

    if (isPreDarkened) {
      pdf.setFillColor(0, 0, 0);
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(lw(0.35));
      pdf.circle(cx, cy, r, 'FD');
    } else {
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(30, 41, 59);
      pdf.setLineWidth(lw(0.32));
      pdf.circle(cx, cy, r, 'FD');
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(pt(6.0));
      pdf.setTextColor(100, 116, 139);
      pdf.text(String(rb.digit), cx, cy + sw(0.8), { align: 'center' });
    }
  }

  // 4. Canonical Answer Columns & Bubbles (Supports 20 to 100 Questions)
  for (const col of layout.columns) {
    const colX = sx(col.leftMm);
    const colY = sy(col.topMm);

    // Column outer border
    pdf.setDrawColor(51, 65, 85);
    pdf.setLineWidth(lw(0.38));
    pdf.setFillColor(255, 255, 255);
    pdf.rect(colX, colY, sw(col.widthMm), sw(col.heightMm), 'FD');

    // Column header bar
    pdf.setFillColor(226, 232, 240);
    pdf.rect(colX + sw(0.2), colY + sw(0.2), sw(col.widthMm - 0.4), sw(col.headerHeightMm), 'F');
    pdf.setDrawColor(51, 65, 85);
    pdf.setLineWidth(lw(0.3));
    pdf.line(colX, colY + sw(col.headerHeightMm), colX + sw(col.widthMm), colY + sw(col.headerHeightMm));

    pdf.setFont('courier', 'bold');
    pdf.setFontSize(pt(layout.numCols >= 4 ? 7.8 : 8.8));
    pdf.setTextColor(15, 23, 42);
    pdf.text('Q#', colX + sw(col.qNumColWidthMm / 2), colY + sw(col.headerHeightMm * 0.72), {
      align: 'center',
    });

    const firstBubbles = layout.bubblesByQuestion.get(col.startQ) || [];
    for (const b of firstBubbles) {
      pdf.text(b.option, sx(b.xMm), colY + sw(col.headerHeightMm * 0.72), { align: 'center' });
    }

    // Question rows
    for (let q = col.startQ; q <= col.endQ; q++) {
      const qBubbles = layout.bubblesByQuestion.get(q) || [];
      if (qBubbles.length === 0) continue;
      const rIdx = q - col.startQ;
      const cy = sy(qBubbles[0].yMm);
      const rowTop = cy - sw(col.rowHeightMm / 2);

      if (rIdx % 2 === 1) {
        pdf.setFillColor(248, 250, 252);
        pdf.rect(colX + sw(0.25), rowTop, sw(col.widthMm - 0.5), sw(col.rowHeightMm), 'F');
      }

      // Row bottom subtle divider
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(lw(0.18));
      pdf.line(colX, rowTop + sw(col.rowHeightMm), colX + sw(col.widthMm), rowTop + sw(col.rowHeightMm));

      // Question number separator
      pdf.setDrawColor(148, 163, 184);
      pdf.setLineWidth(lw(0.22));
      pdf.line(
        colX + sw(col.qNumColWidthMm),
        rowTop,
        colX + sw(col.qNumColWidthMm),
        rowTop + sw(col.rowHeightMm)
      );

      pdf.setFont('courier', 'bold');
      pdf.setFontSize(pt(layout.numCols >= 4 ? 7.4 : 8.6));
      pdf.setTextColor(15, 23, 42);
      pdf.text(String(q).padStart(2, '0'), colX + sw(col.qNumColWidthMm / 2), cy + sw(1.0), {
        align: 'center',
      });

      for (const b of qBubbles) {
        const cx = sx(b.xMm);
        const r = sw(b.radiusMm);
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(15, 23, 42);
        pdf.setLineWidth(lw(0.36));
        pdf.circle(cx, cy, r, 'FD');

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(pt(Math.max(5.2, b.radiusMm * 2.25)));
        pdf.setTextColor(100, 116, 139);
        pdf.text(b.option, cx, cy + r * 0.34, { align: 'center' });
      }
    }
  }

  // 5. Footer
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(pt(7.2));
  pdf.setTextColor(71, 85, 105);
  const pageTag = totalSheets > 1 ? `Sheet ${sheetNum} of ${totalSheets}  |  ` : '';
  const printHint = opts.isTwoUp
    ? 'Cut along dashed center line. Keep all 8 perimeter dots clear when scanning.'
    : 'Print at 100% Actual Size on A4 Portrait. Keep all 8 perimeter dots clear when scanning.';
  pdf.text(
    `${pageTag}${printHint}`,
    sx(OMR_SHEET_SPEC.sheetWidthMm / 2),
    sy(OMR_SHEET_SPEC.sheetHeightMm - 5.2),
    { align: 'center' }
  );
}

/**
 * Generates a precision millimeter-locked A4 Vector PDF using jsPDF.
 * Supports:
 * - Dual Paper Layouts:
 *   - '1-up-portrait': Full A4 Portrait (210×297mm), 1 sheet per page (ideal for 60–100 questions)
 *   - '2-up-landscape': A4 Landscape (297×210mm), 2 uniformly scaled sheets side-by-side with a
 *     dashed vertical cut line in between (saves 50% paper, ideal for 20–50 questions)
 * - Dual Printing Modes:
 *   - 'personalized': Pre-fills Student Name, Class/Section, Exam Date, Roll Digits & Roll Bubbles
 *   - 'blank': Blank write-in sheets (generates 2 blank sheets side-by-side on 1 page in 2-up mode)
 */
export function downloadOmrSheetsPdf(options: OmrPrintableSheetOptions): void {
  const clampedCount = Math.min(100, Math.max(1, Math.round(options.questionCount)));
  const rollDigits = normalizeRollDigitCount(options.rollDigits);
  const layoutMode: OmrPdfLayoutMode = options.layoutMode || '1-up-portrait';
  const isTwoUp = layoutMode === '2-up-landscape';
  const layout = getCanonicalOmrLayout(clampedCount, rollDigits);
  const examTitle = (options.examTitle || 'School Sahayak OMR Examination').trim();
  const examDate = (options.examDate || '').trim();
  const classLabel = (options.classSectionLabel || '').trim();
  const questionSetCode: OmrSetCode | 'BLANK' = options.questionSetCode || 'BLANK';
  const enabledSetCodes: OmrSetCode[] = Array.isArray(options.enabledSetCodes)
    ? options.enabledSetCodes
    : questionSetCode !== 'BLANK'
    ? [questionSetCode]
    : [];

  const sheetItems: Array<{ student?: OmrRosterStudent }> =
    options.mode === 'personalized' && options.students && options.students.length > 0
      ? options.students.map((student) => ({ student }))
      : isTwoUp
      ? [{ student: undefined }, { student: undefined }]
      : [{ student: undefined }];

  const pdf = new jsPDF({
    orientation: isTwoUp ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const drawOpts = {
    clampedCount,
    rollDigits,
    examTitle,
    examDate,
    classLabel,
    questionSetCode,
    enabledSetCodes,
    isTwoUp,
  };

  if (!isTwoUp) {
    // 1 Sheet per A4 Portrait Page (210mm × 297mm)
    const ox = 10;
    const oy = 13.5;
    sheetItems.forEach((entry, idx) => {
      if (idx > 0) pdf.addPage('a4', 'portrait');
      drawOmrSheetOnPdf(pdf, layout, drawOpts, ox, oy, 1, entry.student, idx + 1, sheetItems.length);
    });
  } else {
    // 2 Sheets per A4 Landscape Page (297mm × 210mm) with uniform scale 0.725
    // Scaled sheet = 137.75mm × 195.75mm -> centered inside Left [0..148.5] and Right [148.5..297]
    const scale = 0.725;
    const oxLeft = 6.6;
    const oxRight = 152.65;
    const oy = 7.125;

    for (let i = 0; i < sheetItems.length; i += 2) {
      if (i > 0) pdf.addPage('a4', 'landscape');

      drawOmrSheetOnPdf(
        pdf,
        layout,
        drawOpts,
        oxLeft,
        oy,
        scale,
        sheetItems[i].student,
        i + 1,
        sheetItems.length
      );

      // Vertical dashed cut line down exact center of A4 Landscape (x = 148.5mm)
      pdf.setDrawColor(100, 116, 139);
      pdf.setLineWidth(0.32);
      pdf.setLineDashPattern([2.4, 2.2], 0);
      pdf.line(148.5, 4, 148.5, 206);
      pdf.setLineDashPattern([], 0);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.8);
      pdf.setTextColor(100, 116, 139);
      pdf.text('CUT', 148.5, 3.2, { align: 'center' });
      pdf.text('CUT', 148.5, 208.5, { align: 'center' });

      if (i + 1 < sheetItems.length) {
        drawOmrSheetOnPdf(
          pdf,
          layout,
          drawOpts,
          oxRight,
          oy,
          scale,
          sheetItems[i + 1].student,
          i + 2,
          sheetItems.length
        );
      }
    }
  }

  const safeSlug =
    (classLabel || examTitle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'omr';
  const modeSuffix =
    options.mode === 'personalized' && options.students && options.students.length > 0
      ? `personalized-${sheetItems.length}sheets`
      : 'blank';
  const layoutSuffix = isTwoUp ? '2up-A4L' : '1up-A4P';
  pdf.save(`OMR_${safeSlug}_${clampedCount}Q_${rollDigits}D_${layoutSuffix}_${modeSuffix}.pdf`);
}

/**
 * Dynamically generates a precision-aligned print-ready A4 OMR Bubble Sheet (.html)
 * supporting 20 to 100 questions, Question Set Code (A-D), 2–5 digit Roll Number Grids,
 * 1-up Portrait & 2-up Landscape paper-saving layouts, and Personalized/Blank printing.
 */
function buildPrintableOmrSheetPayload(
  questionCountOrOptions: number | OmrPrintableSheetOptions,
  langArg?: Language
): { html: string; filename: string } {
  const opts = normalizeSheetOptions(questionCountOrOptions, langArg);
  const clampedCount = Math.min(100, Math.max(1, Math.round(opts.questionCount)));
  const rollDigits = normalizeRollDigitCount(opts.rollDigits);
  const layoutMode: OmrPdfLayoutMode = opts.layoutMode || '1-up-portrait';
  const isTwoUp = layoutMode === '2-up-landscape';
  const layout = getCanonicalOmrLayout(clampedCount, rollDigits);
  const isOr = opts.lang === 'or';
  const examTitle =
    opts.examTitle?.trim() ||
    (isOr ? 'ସ୍କୁଲ୍ ସହାୟକ — OMR ଉତ୍ତର ପତ୍ର' : 'School Sahayak — Printable OMR Answer Sheet');
  const examDate = (opts.examDate || '').trim();
  const classLabel = (opts.classSectionLabel || '').trim();
  const questionSetCode: OmrSetCode | 'BLANK' = opts.questionSetCode || 'BLANK';
  const enabledSetCodes: OmrSetCode[] = Array.isArray(opts.enabledSetCodes)
    ? opts.enabledSetCodes
    : questionSetCode !== 'BLANK'
    ? [questionSetCode]
    : [];

  const sheetItems: Array<{ student?: OmrRosterStudent }> =
    opts.mode === 'personalized' && opts.students && opts.students.length > 0
      ? opts.students.map((student) => ({ student }))
      : isTwoUp
      ? [{ student: undefined }, { student: undefined }]
      : [{ student: undefined }];

  const numCols = layout.numCols;
  const rg = layout.rollGrid;
  const sc = layout.setCodeGrid;

  const renderColumnsHtml = () =>
    layout.columns
      .map((col) => {
        const firstRowBubbles = layout.bubblesByQuestion.get(col.startQ) || [];
        const headerOptionsHtml = firstRowBubbles
          .map(
            (b) => `
          <span class="col-opt-hdr" style="left:${(b.xMm - col.leftMm).toFixed(2)}mm; top:0; height:${col.headerHeightMm.toFixed(2)}mm;">${b.option}</span>`
          )
          .join('');

        const rowsHtml: string[] = [];
        for (let q = col.startQ; q <= col.endQ; q++) {
          const qBubbles = layout.bubblesByQuestion.get(q) || [];
          if (qBubbles.length === 0) continue;
          const rIdx = q - col.startQ;
          const rowCenterRelY = qBubbles[0].yMm - col.topMm;
          const rowTopRelY = rowCenterRelY - col.rowHeightMm / 2;

          const bubblesHtml = qBubbles
            .map((b) => {
              const relX = b.xMm - col.leftMm - b.radiusMm;
              const relY = b.yMm - col.topMm - b.radiusMm;
              const diam = b.radiusMm * 2;
              const fontMm = Math.max(1.8, b.radiusMm * 0.84);
              return `<div class="bubble" style="left:${relX.toFixed(2)}mm; top:${relY.toFixed(2)}mm; width:${diam.toFixed(2)}mm; height:${diam.toFixed(2)}mm; font-size:${fontMm.toFixed(2)}mm;">${b.option}</div>`;
            })
            .join('');

          rowsHtml.push(`
            <div class="row-band ${rIdx % 2 === 1 ? 'alt' : ''}" style="top:${rowTopRelY.toFixed(2)}mm; height:${col.rowHeightMm.toFixed(2)}mm;"></div>
            <div class="q-num" style="top:${rowTopRelY.toFixed(2)}mm; height:${col.rowHeightMm.toFixed(2)}mm; width:${col.qNumColWidthMm.toFixed(2)}mm;">${String(q).padStart(2, '0')}</div>
            ${bubblesHtml}
          `);
        }

        return `
        <div class="omr-col" style="left:${col.leftMm.toFixed(2)}mm; top:${col.topMm.toFixed(2)}mm; width:${col.widthMm.toFixed(2)}mm; height:${col.heightMm.toFixed(2)}mm;">
          <div class="col-header" style="height:${col.headerHeightMm.toFixed(2)}mm;">
            <span class="col-q-hdr" style="width:${col.qNumColWidthMm.toFixed(2)}mm; height:${col.headerHeightMm.toFixed(2)}mm;">Q#</span>
            ${headerOptionsHtml}
          </div>
          ${rowsHtml.join('')}
        </div>`;
      })
      .join('\n');

  const columnsAbsHtml = renderColumnsHtml();

  const filteredSetBubbles = sc.bubbles.filter((sb) => enabledSetCodes.includes(sb.code));
  const setCodeBubblesHtml = filteredSetBubbles
    .map((sb) => {
      const relX = sb.xMm - sc.leftMm - sb.radiusMm;
      const relY = sb.yMm - sc.topMm - sb.radiusMm;
      const diam = sb.radiusMm * 2;
      const isFilled = questionSetCode === sb.code;
      return `<div class="set-bubble ${isFilled ? 'filled' : ''}" style="left:${relX.toFixed(2)}mm; top:${relY.toFixed(2)}mm; width:${diam.toFixed(2)}mm; height:${diam.toFixed(2)}mm;">${sb.code}</div>`;
    })
    .join('');

  // Conditional Set Code Rendering: completely blank when no set code option (A–D) is selected
  const setCodeBoxHtml =
    enabledSetCodes.length === 0
      ? ''
      : `
    <div class="set-code-box" style="left:${sc.leftMm.toFixed(2)}mm; top:${sc.topMm.toFixed(2)}mm; width:${sc.widthMm.toFixed(2)}mm; height:${sc.heightMm.toFixed(2)}mm;">
      <div class="set-code-label" style="width:${sc.labelWidthMm.toFixed(2)}mm;">
        <div class="set-code-title">QUESTION SET</div>
        <div class="set-code-sub">${
          questionSetCode !== 'BLANK' && enabledSetCodes.includes(questionSetCode)
            ? `SET ${questionSetCode} LOCKED`
            : filteredSetBubbles.length === 1
            ? `SET ${filteredSetBubbles[0].code}`
            : 'DARKEN SET CODE'
        }</div>
      </div>
      ${setCodeBubblesHtml}
    </div>`;

  const renderRollGridHtml = (formattedRoll: string, isPersonalized: boolean) => {
    const digitBoxesHtml = rg.columns
      .map((col) => {
        const ch = isPersonalized ? formattedRoll[col.colIndex] || '' : '';
        return `<div class="roll-box" style="left:${(col.boxLeftMm - rg.leftMm).toFixed(2)}mm; top:${(col.boxTopMm - rg.topMm).toFixed(2)}mm; width:${col.boxWidthMm.toFixed(2)}mm; height:${col.boxHeightMm.toFixed(2)}mm;">${escapeHtml(ch)}</div>`;
      })
      .join('');

    const railDigitsHtml = OMR_ROLL_DIGITS.map((d) => {
      const topRel = rg.bubblesTopMm - rg.topMm + d * rg.rowHeightMm;
      return `<div class="roll-rail-digit" style="top:${topRel.toFixed(2)}mm; height:${rg.rowHeightMm.toFixed(2)}mm; width:${rg.labelRailWidthMm.toFixed(2)}mm;">${d}</div>`;
    }).join('');

    const bubblesHtml = rg.bubbles
      .map((rb) => {
        const relX = rb.xMm - rg.leftMm - rb.radiusMm;
        const relY = rb.yMm - rg.topMm - rb.radiusMm;
        const diam = rb.radiusMm * 2;
        const darkened =
          isPersonalized &&
          formattedRoll.length === rollDigits &&
          Number(formattedRoll[rb.colIndex]) === rb.digit;
        return `<div class="roll-bubble ${darkened ? 'filled' : ''}" style="left:${relX.toFixed(2)}mm; top:${relY.toFixed(2)}mm; width:${diam.toFixed(2)}mm; height:${diam.toFixed(2)}mm;">${darkened ? '' : rb.digit}</div>`;
      })
      .join('');

    return `
      <div class="roll-grid" style="left:${rg.leftMm.toFixed(2)}mm; top:${rg.topMm.toFixed(2)}mm; width:${rg.widthMm.toFixed(2)}mm; height:${rg.heightMm.toFixed(2)}mm;">
        <div class="roll-grid-title" style="height:${rg.titleHeightMm.toFixed(2)}mm;">ROLL NUMBER (${rollDigits} DIGITS)</div>
        <div class="roll-digit-band" style="top:${rg.titleHeightMm.toFixed(2)}mm; height:${rg.digitBoxRowHeightMm.toFixed(2)}mm;"></div>
        ${digitBoxesHtml}
        <div class="roll-rail-line" style="left:${rg.labelRailWidthMm.toFixed(2)}mm; top:${(rg.titleHeightMm + rg.digitBoxRowHeightMm).toFixed(2)}mm;"></div>
        ${railDigitsHtml}
        ${bubblesHtml}
      </div>`;
  };

  const renderSingleSheetHtml = (entry: { student?: OmrRosterStudent }, idx: number, addBreak: boolean) => {
    const student = entry.student;
    const isPersonalized = Boolean(student);
    const formattedRoll = student ? formatRollDigits(student.rollNumber, rollDigits) : '';

    return `
      <main class="sheet ${addBreak ? 'page-break' : ''}">
        <div class="marker tl" aria-hidden="true"></div>
        <div class="marker tr" aria-hidden="true"></div>
        <div class="marker bl" aria-hidden="true"></div>
        <div class="marker br" aria-hidden="true"></div>
        <div class="marker-dot tm" aria-hidden="true"></div>
        <div class="marker-dot rm" aria-hidden="true"></div>
        <div class="marker-dot bm" aria-hidden="true"></div>
        <div class="marker-dot lm" aria-hidden="true"></div>
        ${OMR_16_POINT_FIDUCIALS.filter((d) => d.kind === 'quarter')
          .map(
            (d) =>
              `<div aria-hidden="true" style="position:absolute; left:${(d.xMm - d.radiusMm).toFixed(2)}mm; top:${(d.yMm - d.radiusMm).toFixed(2)}mm; width:${(d.radiusMm * 2).toFixed(2)}mm; height:${(d.radiusMm * 2).toFixed(2)}mm; border-radius:9999px; background:#000;"></div>`
          )
          .join('')}

        <div class="left-header">
          <div class="exam-title">${escapeHtml(examTitle)}</div>
          <div class="exam-sub">SAHAYATA SMART SCHOOL · ${clampedCount}Q OMR · ${rollDigits}-DIGIT ROLL${
      examDate ? ` · ${escapeHtml(examDate)}` : ''
    }</div>

          <div class="info-card">
            <div class="info-row">
              <span class="info-lbl">${isOr ? 'ନାମ:' : 'NAME:'}</span>
              <span class="info-val ${isPersonalized ? 'prefilled' : ''}">${
      isPersonalized && student ? escapeHtml(student.name) : ''
    }</span>
            </div>
            <div class="info-row two-col">
              <div>
                <span class="info-lbl">${isOr ? 'ଶ୍ରେଣୀ / ବିଭାଗ:' : 'CLASS / SEC:'}</span>
                <span class="info-val ${classLabel ? 'prefilled' : ''}">${escapeHtml(classLabel)}</span>
              </div>
              <div>
                <span class="info-lbl">${isOr ? 'ୟୁଜର ID:' : 'USER ID:'}</span>
                <span class="info-val mono ${isPersonalized && student && (student.userId || student.admissionNo) ? 'prefilled' : ''}">${
      isPersonalized && student ? escapeHtml(student.userId || student.admissionNo || '') : ''
    }</span>
              </div>
            </div>
            <div class="info-row two-col">
              <div>
                <span class="info-lbl">${isOr ? 'ରୋଲ୍ ନଂ:' : 'ROLL NO:'}</span>
                <span class="info-val mono ${isPersonalized ? 'prefilled' : ''}">${escapeHtml(
      formattedRoll
    )}</span>
              </div>
              <div>
                <span class="info-lbl">${isOr ? 'ତାରିଖ:' : 'DATE:'}</span>
                <span class="info-val mono ${examDate ? 'prefilled' : ''}">${escapeHtml(
      examDate
    )}</span>
              </div>
            </div>
          </div>
        </div>

        ${setCodeBoxHtml}
        ${renderRollGridHtml(formattedRoll, isPersonalized)}
        ${columnsAbsHtml}

        <p class="footer-note">
          ${sheetItems.length > 1 ? `Sheet ${idx + 1} / ${sheetItems.length} · ` : ''}${
      isTwoUp
        ? 'Cut along dashed center line. Keep all 8 perimeter registration dots clear when scanning.'
        : isOr
        ? 'ପ୍ରିଣ୍ଟ କରିବା ସମୟରେ Scale: 100% (Actual Size) ରଖନ୍ତୁ ଏବଂ ୮ଟି କଳା ଚିହ୍ନ ସଫା ରଖନ୍ତୁ।'
        : 'Print at 100% scale (Actual Size). Ensure all 8 perimeter registration dots remain clear when scanning.'
    }
        </p>
      </main>`;
  };

  let bodySheetsHtml = '';
  if (!isTwoUp) {
    bodySheetsHtml = sheetItems
      .map((entry, idx) => renderSingleSheetHtml(entry, idx, idx < sheetItems.length - 1))
      .join('\n');
  } else {
    const pages2Up: string[] = [];
    for (let i = 0; i < sheetItems.length; i += 2) {
      const hasNextPage = i + 2 < sheetItems.length;
      const leftHtml = renderSingleSheetHtml(sheetItems[i], i, false);
      const rightHtml =
        i + 1 < sheetItems.length ? renderSingleSheetHtml(sheetItems[i + 1], i + 1, false) : '';
      pages2Up.push(`
        <section class="page-2up ${hasNextPage ? 'page-break' : ''}">
          <div class="slot-2up">${leftHtml}</div>
          <div class="cut-divider" aria-hidden="true"><span>CUT</span></div>
          <div class="slot-2up">${rightHtml}</div>
        </section>
      `);
    }
    bodySheetsHtml = pages2Up.join('\n');
  }

  const totalPrintedPages = isTwoUp ? Math.ceil(sheetItems.length / 2) : sheetItems.length;

  const html = `<!DOCTYPE html>
<html lang="${isOr ? 'or' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(examTitle)} (${clampedCount}Q · ${isTwoUp ? '2-Up A4 Landscape' : '1-Up A4 Portrait'})</title>
  <style>
    @page {
      size: ${isTwoUp ? 'A4 landscape' : 'A4 portrait'};
      margin: ${isTwoUp ? '4mm' : '10mm'};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      background: #e2e8f0;
      color: #0f172a;
      font-family: "Plus Jakarta Sans", "Noto Sans Oriya", system-ui, -apple-system, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: ${isTwoUp ? '289mm' : `${OMR_SHEET_SPEC.sheetWidthMm}mm`};
      margin: 0 auto 14px auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #0f172a;
      color: #ffffff;
      padding: 12px 18px;
      border-radius: 10px;
    }
    .toolbar button {
      background: #15803d;
      color: #ffffff;
      border: none;
      padding: 10px 18px;
      font-size: 14px;
      font-weight: 700;
      border-radius: 8px;
      cursor: pointer;
    }
    .page-2up {
      width: 289mm;
      height: 201mm;
      margin: 0 auto 16px auto;
      background: #ffffff;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.14);
      display: grid;
      grid-template-columns: 1fr 4mm 1fr;
      align-items: center;
      justify-items: center;
      overflow: hidden;
    }
    .slot-2up {
      width: 137.75mm;
      height: 195.75mm;
      position: relative;
      overflow: hidden;
    }
    .slot-2up > .sheet {
      margin: 0;
      box-shadow: none;
      transform: scale(0.725);
      transform-origin: top left;
    }
    .cut-divider {
      width: 100%;
      height: 196mm;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }
    .cut-divider::before {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      border-left: 0.35mm dashed #64748b;
    }
    .cut-divider span {
      position: relative;
      background: #ffffff;
      padding: 2mm 0.5mm;
      font-size: 6pt;
      font-weight: 800;
      letter-spacing: 0.1em;
      color: #64748b;
      writing-mode: vertical-rl;
    }
    .sheet {
      position: relative;
      width: ${OMR_SHEET_SPEC.sheetWidthMm}mm;
      height: ${OMR_SHEET_SPEC.sheetHeightMm}mm;
      margin: 0 auto 16px auto;
      background: #ffffff;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.14);
      overflow: hidden;
    }
    .page-break {
      page-break-after: always;
      break-after: page;
    }
    .marker {
      position: absolute;
      width: ${OMR_SHEET_SPEC.markSizeMm}mm;
      height: ${OMR_SHEET_SPEC.markSizeMm}mm;
      background: #000000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .marker.tl { top: ${OMR_SHEET_SPEC.markOffsetMm}mm; left: ${OMR_SHEET_SPEC.markOffsetMm}mm; }
    .marker.tr { top: ${OMR_SHEET_SPEC.markOffsetMm}mm; right: ${OMR_SHEET_SPEC.markOffsetMm}mm; }
    .marker.bl { bottom: ${OMR_SHEET_SPEC.markOffsetMm}mm; left: ${OMR_SHEET_SPEC.markOffsetMm}mm; }
    .marker.br { bottom: ${OMR_SHEET_SPEC.markOffsetMm}mm; right: ${OMR_SHEET_SPEC.markOffsetMm}mm; }
    .marker-dot {
      position: absolute;
      width: ${OMR_SHEET_SPEC.perimeterDotRadiusMm * 2}mm;
      height: ${OMR_SHEET_SPEC.perimeterDotRadiusMm * 2}mm;
      border-radius: 50%;
      background: #000000;
      transform: translate(-50%, -50%);
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .marker-dot.tm { top: ${OMR_SHEET_SPEC.markCenterYTopMm}mm; left: ${OMR_SHEET_SPEC.markCenterXMidMm}mm; }
    .marker-dot.rm { top: ${OMR_SHEET_SPEC.markCenterYMidMm}mm; left: ${OMR_SHEET_SPEC.markCenterXRightMm}mm; }
    .marker-dot.bm { top: ${OMR_SHEET_SPEC.markCenterYBottomMm}mm; left: ${OMR_SHEET_SPEC.markCenterXMidMm}mm; }
    .marker-dot.lm { top: ${OMR_SHEET_SPEC.markCenterYMidMm}mm; left: ${OMR_SHEET_SPEC.markCenterXLeftMm}mm; }

    .left-header {
      position: absolute;
      left: 16mm;
      top: 16.5mm;
      width: 95mm;
      height: 45.5mm;
      overflow: hidden;
    }
    .exam-title {
      font-size: 13pt;
      font-weight: 800;
      line-height: 1.15;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .exam-sub {
      margin-top: 1mm;
      font-size: 7.4pt;
      font-weight: 700;
      color: #475569;
      letter-spacing: 0.03em;
    }
    .info-card {
      margin-top: 2.5mm;
      border: 0.35mm solid #475569;
      background: #f8fafc;
      border-radius: 1.5mm;
      padding: 2.4mm 3mm;
      display: flex;
      flex-direction: column;
      gap: 2.5mm;
    }
    .info-row {
      display: flex;
      align-items: baseline;
      gap: 2mm;
      font-size: 8.3pt;
    }
    .info-row.two-col {
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 2.5mm;
    }
    .info-row.two-col > div {
      display: flex;
      align-items: baseline;
      gap: 1.4mm;
    }
    .info-lbl {
      font-weight: 800;
      color: #334155;
      white-space: nowrap;
    }
    .info-val {
      flex: 1;
      border-bottom: 0.3mm solid #94a3b8;
      min-height: 4.1mm;
      font-weight: 700;
      color: #0f172a;
      padding-left: 1mm;
    }
    .info-val.prefilled {
      border-bottom-color: #cbd5e1;
      font-size: 9pt;
    }
    .info-val.mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      letter-spacing: 0.06em;
    }

    /* Fiducial-locked Question Set Code Row */
    .set-code-box {
      position: absolute;
      border: 0.4mm solid #0f172a;
      background: #ffffff;
    }
    .set-code-label {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      background: #0f172a;
      color: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.6mm;
    }
    .set-code-title {
      font-size: 7pt;
      font-weight: 800;
      letter-spacing: 0.04em;
    }
    .set-code-sub {
      font-size: 5.5pt;
      font-weight: 600;
      color: #cbd5e1;
    }
    .set-bubble {
      position: absolute;
      border: 0.42mm solid #0f172a;
      border-radius: 50%;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 8pt;
      font-weight: 800;
      color: #334155;
      line-height: 1;
    }
    .set-bubble.filled {
      background: #000000;
      border-color: #000000;
      color: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* Fiducial-locked Roll Number Grid */
    .roll-grid {
      position: absolute;
      border: 0.4mm solid #0f172a;
      background: #ffffff;
    }
    .roll-grid-title {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      background: #0f172a;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 7pt;
      font-weight: 800;
      letter-spacing: 0.04em;
    }
    .roll-digit-band {
      position: absolute;
      left: 0;
      right: 0;
      background: #f8fafc;
      border-bottom: 0.25mm solid #94a3b8;
    }
    .roll-box {
      position: absolute;
      border: 0.3mm solid #1e293b;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10pt;
      font-weight: 800;
      color: #0f172a;
    }
    .roll-rail-line {
      position: absolute;
      bottom: 0;
      width: 0.2mm;
      background: #cbd5e1;
    }
    .roll-rail-digit {
      position: absolute;
      left: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 7pt;
      font-weight: 800;
      color: #475569;
    }
    .roll-bubble {
      position: absolute;
      border: 0.32mm solid #1e293b;
      border-radius: 50%;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 5.8pt;
      font-weight: 700;
      color: #64748b;
      line-height: 1;
    }
    .roll-bubble.filled {
      background: #000000;
      border-color: #000000;
      color: transparent;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* Fiducial-locked OMR answer columns */
    .omr-col {
      position: absolute;
      border: 0.4mm solid #334155;
      background: #ffffff;
    }
    .col-header {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      background: #e2e8f0;
      border-bottom: 0.35mm solid #334155;
    }
    .col-q-hdr {
      position: absolute;
      left: 0;
      top: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: ${numCols >= 4 ? '8pt' : '9pt'};
      font-weight: 800;
      color: #0f172a;
    }
    .col-opt-hdr {
      position: absolute;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: ${numCols >= 4 ? '8pt' : '9pt'};
      font-weight: 800;
      color: #0f172a;
    }
    .row-band {
      position: absolute;
      left: 0;
      right: 0;
      border-bottom: 0.2mm solid #e2e8f0;
    }
    .row-band.alt {
      background: #f8fafc;
    }
    .q-num {
      position: absolute;
      left: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: ${numCols >= 4 ? '7.5pt' : '9pt'};
      font-weight: 800;
      color: #0f172a;
      border-right: 0.3mm solid #94a3b8;
    }
    .bubble {
      position: absolute;
      border: 0.4mm solid #0f172a;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      color: #64748b;
      background: #ffffff;
      line-height: 1;
    }
    .footer-note {
      position: absolute;
      left: 22mm;
      right: 22mm;
      bottom: 5.2mm;
      text-align: center;
      font-size: 7.2pt;
      color: #475569;
      margin: 0;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet, .page-2up {
        box-shadow: none;
        margin: 0 auto;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${escapeHtml(examTitle)}</strong> — ${clampedCount}Q · ${
    isTwoUp ? '2 Sheets/Page (A4 Landscape)' : '1 Sheet/Page (A4 Portrait)'
  } · ${sheetItems.length} ${sheetItems.length === 1 ? 'Sheet' : 'Sheets'} (${totalPrintedPages} A4 ${
    totalPrintedPages === 1 ? 'Page' : 'Pages'
  })</span>
    <button onclick="window.print()">${isOr ? 'ପ୍ରିଣ୍ଟ / PDF ସେଭ୍ କରନ୍ତୁ' : 'Print / Save as PDF'}</button>
  </div>
  ${bodySheetsHtml}
</body>
</html>`;

  const modeSlug = opts.mode === 'personalized' ? `personalized-${sheetItems.length}` : 'blank';
  const layoutSlug = isTwoUp ? '2up-a4l' : '1up-a4p';
  return {
    html,
    filename: `sahayata-hub-omr-${clampedCount}q-${rollDigits}d-${layoutSlug}-${modeSlug}.html`,
  };
}

export function downloadPrintableOmrSheet(
  questionCountOrOptions: number | OmrPrintableSheetOptions,
  langArg?: Language
) {
  const { html, filename } = buildPrintableOmrSheetPayload(questionCountOrOptions, langArg);
  triggerFileDownload(html, filename, 'text/html;charset=utf-8');
}

/**
 * Prints the millimeter-locked OMR sheet(s) directly using a hidden iframe
 * to avoid popup blockers and window.open inside embedded frames.
 */
export function printOmrSheetsDirect(
  questionCountOrOptions: number | OmrPrintableSheetOptions,
  langArg?: Language
): void {
  const { html } = buildPrintableOmrSheetPayload(questionCountOrOptions, langArg);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  };
  iframe.srcdoc = html;
}

/**
 * Official BSE Odisha percentage grading scale.
 * A1 (90–100), A2 (80–89), B1 (70–79), B2 (60–69), C (50–59), D (40–49), E (33–39), F (<33).
 */
export function getBseOdishaGrade(pct: number): string {
  if (pct >= 90) return 'A1';
  if (pct >= 80) return 'A2';
  if (pct >= 70) return 'B1';
  if (pct >= 60) return 'B2';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  if (pct >= 33) return 'E';
  return 'F';
}

function getGradeLabel(pct: number): string {
  return getBseOdishaGrade(pct);
}

export interface RankedOmrRecord {
  record: OmrBatchRecord;
  rank: number;
  totalMarks: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  correctWithGrace: number;
  wrongWithInvalid: number;
  unattempted: number;
}

export function computeRankedOmrRecords(
  records: OmrBatchRecord[],
  marksPerQuestion = 1,
  negativeMarks = 0
): RankedOmrRecord[] {
  const safeMarks = Number.isFinite(marksPerQuestion) && marksPerQuestion > 0 ? marksPerQuestion : 1;
  const safeNeg = Number.isFinite(negativeMarks) && negativeMarks >= 0 ? negativeMarks : 0;

  const enriched = records.map((record) => {
    const correctWithGrace = record.result.correctCount + (record.result.graceCount ?? 0);
    const wrongWithInvalid =
      record.result.incorrectCount + (record.result.invalidMultipleCount ?? 0);
    const unattempted = record.result.unattemptedCount;
    const rawTotal = correctWithGrace * safeMarks - wrongWithInvalid * safeNeg;
    const totalMarks = Math.round(rawTotal * 100) / 100;
    const maxMarks = Math.round(record.result.totalQuestions * safeMarks * 100) / 100;
    const percentage =
      maxMarks > 0
        ? Math.round(Math.max(0, (totalMarks / maxMarks) * 100) * 10) / 10
        : 0;
    const grade = getBseOdishaGrade(percentage);
    return {
      record,
      rank: 1,
      totalMarks,
      maxMarks,
      percentage,
      grade,
      correctWithGrace,
      wrongWithInvalid,
      unattempted,
    };
  });

  enriched.sort((a, b) => {
    if (b.totalMarks !== a.totalMarks) return b.totalMarks - a.totalMarks;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.record.rollNumber.localeCompare(b.record.rollNumber, undefined, { numeric: true });
  });

  // Standard competition ranking (1, 1, 3)
  let currentRank = 1;
  for (let i = 0; i < enriched.length; i++) {
    if (i > 0 && enriched[i].totalMarks < enriched[i - 1].totalMarks) {
      currentRank = i + 1;
    }
    enriched[i].rank = currentRank;
  }

  return enriched;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Downloads a UTF-8 CSV (with Excel BOM for Odia/Unicode compatibility) containing
 * Rank, Roll Number, Student Name, Total Marks, Max Marks, Percentage, and BSE Odisha Grade.
 */
export function exportOmrResultsToCsv(
  records: OmrBatchRecord[],
  options: {
    examTitle: string;
    subject?: string;
    section?: string;
    examDate?: string;
    marksPerQuestion?: number;
    negativeMarks?: number;
    includeSetCode?: boolean;
  }
): void {
  if (records.length === 0) return;

  const ranked = computeRankedOmrRecords(
    records,
    options.marksPerQuestion ?? 1,
    options.negativeMarks ?? 0
  );

  const headers = [
    'Rank',
    'Roll Number',
    'Student Name',
    ...(options.includeSetCode ? ['Set Code'] : []),
    'Total Marks',
    'Max Marks',
    'Percentage (%)',
    'BSE Odisha Grade',
    'Correct',
    'Grace',
    'Incorrect',
    'Unattempted',
    'Exam Name',
    'Subject',
    'Section',
    'Exam Date',
  ];

  const rows = ranked.map((entry) => {
    const rec = entry.record;
    return [
      entry.rank,
      rec.rollNumber || rec.detectedRollNumber || '',
      rec.studentName || '',
      ...(options.includeSetCode ? [rec.questionSetCode || ''] : []),
      entry.totalMarks,
      entry.maxMarks,
      entry.percentage,
      entry.grade,
      rec.result.correctCount,
      rec.result.graceCount ?? 0,
      entry.wrongWithInvalid,
      entry.unattempted,
      rec.examTitle || options.examTitle || '',
      options.subject || '',
      options.section || '',
      rec.examDate || options.examDate || '',
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\r\n');

  const safeSlug = (options.examTitle || 'omr-results')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  triggerFileDownload(
    csvContent,
    `${safeSlug || 'omr-results'}-${options.examDate || new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8'
  );
}

/**
 * Compiles all scanned OMR student results into a formatted multi-sheet Excel (.xlsx) workbook:
 * - Sheet 1 (Class_Results): Ranked student scores, Set Code, Exam metadata, accuracy, and grades.
 * - Sheet 2 (Question_Matrix): Question-by-question responses alongside the Master Answer Key(s).
 * - Sheet 3 (Master_Answer_Key): Digitized answer keys across Set A / Set B / Set C / Set D.
 */
export function exportOmrBatchToExcel(
  records: OmrBatchRecord[],
  examTitle: string,
  answerKeyMap: Map<number, string>,
  exportOptions?: {
    examDate?: string;
    answerKeysBySet?: Partial<Record<OmrSetCode, Map<number, string>>>;
  }
): void {
  if (records.length === 0) return;

  const wb = XLSX.utils.book_new();
  const sortedByScore = [...records].sort(
    (a, b) => b.result.score - a.result.score || b.result.accuracyPercent - a.result.accuracyPercent
  );
  const resolvedExamDate = exportOptions?.examDate || records[0]?.examDate || '';

  // Sheet 1: Ranked Class Results Summary (with Exam Name, Date, Set Code, Attempted, Unattempted & Final Score X/N)
  const summaryRows = sortedByScore.map((rec, idx) => {
    const totalQ = rec.result.totalQuestions;
    const attemptedQ =
      rec.result.attemptedCount ?? Math.max(0, totalQ - rec.result.unattemptedCount);
    return {
      Rank: idx + 1,
      'Exam Name': rec.examTitle || examTitle,
      'Exam Date': rec.examDate || resolvedExamDate || '—',
      'Class / Section': rec.classSectionLabel || '—',
      'Roll Number': rec.rollNumber || rec.detectedRollNumber || '—',
      'Student Name': rec.studentName || `Student ${idx + 1}`,
      'Set Code': rec.questionSetCode ? `Set ${rec.questionSetCode}` : 'Set A',
      'Roster Match':
        rec.rosterMatchStatus === 'MATCHED'
          ? 'Auto-Matched'
          : rec.rosterMatchStatus === 'MANUAL'
          ? 'Manual Entry'
          : 'Unmapped',
      'Total Questions': totalQ,
      Attempted: attemptedQ,
      Correct: rec.result.correctCount,
      'Grace Marks': rec.result.graceCount ?? 0,
      Incorrect: rec.result.incorrectCount,
      'Invalid (Multiple)': rec.result.invalidMultipleCount ?? 0,
      Unattempted: rec.result.unattemptedCount,
      'Marks Obtained': rec.result.score,
      'Final Score': `${rec.result.score} / ${totalQ}`,
      'Accuracy (%)': rec.result.accuracyPercent,
      Grade: getGradeLabel(rec.result.accuracyPercent),
      'Scan Time (s)': Number((rec.scanDurationMs / 1000).toFixed(2)),
      'Scanned At': new Date(rec.scannedAt).toLocaleString(),
    };
  });

  const avgScore =
    records.reduce((acc, r) => acc + r.result.score, 0) / Math.max(1, records.length);
  const avgAccuracy =
    records.reduce((acc, r) => acc + r.result.accuracyPercent, 0) / Math.max(1, records.length);
  const highestScore = sortedByScore[0]?.result.score ?? 0;
  const summaryTotalQ = sortedByScore[0]?.result.totalQuestions ?? 0;

  summaryRows.push({
    Rank: 0,
    'Exam Name': examTitle,
    'Exam Date': resolvedExamDate || '',
    'Class / Section': '',
    'Roll Number': '',
    'Student Name': 'CLASS AVERAGE / SUMMARY',
    'Set Code': '',
    'Roster Match': '',
    'Total Questions': summaryTotalQ,
    Attempted: Number(
      (
        records.reduce(
          (acc, r) =>
            acc + (r.result.attemptedCount ?? Math.max(0, r.result.totalQuestions - r.result.unattemptedCount)),
          0
        ) / Math.max(1, records.length)
      ).toFixed(1)
    ),
    Correct: Number(
      (
        records.reduce((acc, r) => acc + r.result.correctCount, 0) / Math.max(1, records.length)
      ).toFixed(1)
    ),
    'Grace Marks': Number(
      (
        records.reduce((acc, r) => acc + (r.result.graceCount ?? 0), 0) /
        Math.max(1, records.length)
      ).toFixed(1)
    ),
    Incorrect: Number(
      (
        records.reduce((acc, r) => acc + r.result.incorrectCount, 0) / Math.max(1, records.length)
      ).toFixed(1)
    ),
    'Invalid (Multiple)': Number(
      (
        records.reduce((acc, r) => acc + (r.result.invalidMultipleCount ?? 0), 0) /
        Math.max(1, records.length)
      ).toFixed(1)
    ),
    Unattempted: Number(
      (
        records.reduce((acc, r) => acc + r.result.unattemptedCount, 0) /
        Math.max(1, records.length)
      ).toFixed(1)
    ),
    'Marks Obtained': Number(avgScore.toFixed(2)),
    'Final Score': `${Number(avgScore.toFixed(1))} / ${summaryTotalQ}`,
    'Accuracy (%)': Number(avgAccuracy.toFixed(1)),
    Grade: `High: ${highestScore}`,
    'Scan Time (s)': Number(
      (
        records.reduce((acc, r) => acc + r.scanDurationMs, 0) /
        Math.max(1, records.length) /
        1000
      ).toFixed(2)
    ),
    'Scanned At': `Total Students: ${records.length}`,
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 7 },
    { wch: 22 },
    { wch: 13 },
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    { wch: 10 },
    { wch: 14 },
    { wch: 15 },
    { wch: 11 },
    { wch: 10 },
    { wch: 12 },
    { wch: 11 },
    { wch: 17 },
    { wch: 13 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 18 },
    { wch: 13 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Class_Results');

  // Sheet 2: Question-by-Question Matrix
  const setCodesList: OmrSetCode[] = ['A', 'B', 'C', 'D'];
  const allKeyQNums: number[] = [...Array.from(answerKeyMap.keys())];
  if (exportOptions?.answerKeysBySet) {
    for (const scCode of setCodesList) {
      const m = exportOptions.answerKeysBySet[scCode];
      if (m) allKeyQNums.push(...Array.from(m.keys()));
    }
  }
  const allQuestionNums = Array.from(
    new Set([
      ...allKeyQNums,
      ...records.flatMap((r) => r.result.breakdown.map((b) => b.questionNumber)),
    ])
  ).sort((a, b) => a - b);

  const matrixRows: Array<Record<string, string | number>> = [];

  const configuredSets = exportOptions?.answerKeysBySet
    ? setCodesList.filter((c) => (exportOptions.answerKeysBySet?.[c]?.size ?? 0) > 0)
    : [];

  if (configuredSets.length > 0) {
    for (const scCode of configuredSets) {
      const setMap = exportOptions!.answerKeysBySet![scCode]!;
      const keyRow: Record<string, string | number> = {
        'Class / Section': 'MASTER',
        'Roll Number': `KEY-${scCode}`,
        'Student Name': `OFFICIAL ANSWER KEY (SET ${scCode})`,
        'Set Code': `Set ${scCode}`,
        Score: setMap.size,
      };
      for (const q of allQuestionNums) {
        keyRow[`Q${q}`] = setMap.get(q) || '-';
      }
      matrixRows.push(keyRow);
    }
  } else {
    const keyRow: Record<string, string | number> = {
      'Class / Section': 'MASTER',
      'Roll Number': 'KEY',
      'Student Name': 'OFFICIAL ANSWER KEY',
      'Set Code': 'Set A',
      Score: allQuestionNums.length,
    };
    for (const q of allQuestionNums) {
      keyRow[`Q${q}`] = answerKeyMap.get(q) || '-';
    }
    matrixRows.push(keyRow);
  }

  for (const rec of sortedByScore) {
    const row: Record<string, string | number> = {
      'Class / Section': rec.classSectionLabel || '—',
      'Roll Number': rec.rollNumber || rec.detectedRollNumber || '—',
      'Student Name': rec.studentName || 'Unnamed Student',
      'Set Code': rec.questionSetCode ? `Set ${rec.questionSetCode}` : 'Set A',
      Score: `${rec.result.score} / ${rec.result.totalQuestions}`,
    };
    const bMap = new Map(rec.result.breakdown.map((b) => [b.questionNumber, b.markedOption]));
    for (const q of allQuestionNums) {
      row[`Q${q}`] = bMap.get(q) || '-';
    }
    matrixRows.push(row);
  }

  const wsMatrix = XLSX.utils.json_to_sheet(matrixRows);
  wsMatrix['!cols'] = [
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 },
    ...allQuestionNums.map(() => ({ wch: 5 })),
  ];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Question_Matrix');

  // Sheet 3: Master Answer Key (Multi-Set A/B/C/D if available)
  const keyTableRows = allQuestionNums.map((q) => {
    if (configuredSets.length > 0 && exportOptions?.answerKeysBySet) {
      const row: Record<string, string | number> = { 'Question No.': q };
      for (const scCode of configuredSets) {
        row[`Set ${scCode}`] = exportOptions.answerKeysBySet[scCode]?.get(q) || '';
      }
      return row;
    }
    return {
      'Question No.': q,
      'Correct Option': answerKeyMap.get(q) || '',
    };
  });
  const wsKey = XLSX.utils.json_to_sheet(keyTableRows);
  wsKey['!cols'] = [
    { wch: 14 },
    ...(configuredSets.length > 0 ? configuredSets.map(() => ({ wch: 12 })) : [{ wch: 16 }]),
  ];
  XLSX.utils.book_append_sheet(wb, wsKey, 'Master_Answer_Key');

  const safeSlug =
    examTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'omr-results';
  const dateStamp = resolvedExamDate || new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${safeSlug}_${dateStamp}.xlsx`);
}

/**
 * Generates a clean multi-page A4 PDF OMR Results Report covering all scanned students
 * and every question from Q1 to Q{totalQuestions}, displaying Total Questions, Attempted,
 * Correct, Incorrect, Unattempted, and Final Score (X / N).
 */
export function exportOmrResultsPdf(
  records: OmrBatchRecord[],
  examTitle: string,
  examDate?: string
): void {
  if (records.length === 0) return;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const sortedByScore = [...records].sort(
    (a, b) => b.result.score - a.result.score || b.result.accuracyPercent - a.result.accuracyPercent
  );
  const resolvedExamDate = examDate || sortedByScore[0]?.examDate || new Date().toISOString().slice(0, 10);

  const drawPageHeader = (pageTitle: string) => {
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, 210, 22, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text((examTitle || 'OMR Evaluation Report').slice(0, 56), 14, 10);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(203, 213, 225);
    pdf.text(
      `SAHAYATA SMART SCHOOL OMR REPORT  |  Date: ${resolvedExamDate}  |  ${pageTitle}`,
      14,
      16.5
    );
  };

  // Page 1+: Class Results Summary Table
  drawPageHeader(`Class Summary (${sortedByScore.length} Students)`);
  let y = 30;

  const cols = [
    { label: '#', x: 14 },
    { label: 'Roll', x: 24 },
    { label: 'Student Name', x: 42 },
    { label: 'Total Q', x: 102 },
    { label: 'Attempted', x: 118 },
    { label: 'Correct', x: 138 },
    { label: 'Wrong', x: 154 },
    { label: 'Unatt.', x: 168 },
    { label: 'Final Score', x: 183 },
  ];

  const drawSummaryTableHeader = (yPos: number) => {
    pdf.setFillColor(241, 245, 249);
    pdf.rect(12, yPos - 5, 186, 7.5, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    for (const c of cols) {
      pdf.text(c.label, c.x, yPos);
    }
  };

  drawSummaryTableHeader(y);
  y += 7;

  sortedByScore.forEach((rec, idx) => {
    if (y > 275) {
      pdf.addPage('a4', 'portrait');
      drawPageHeader(`Class Summary (cont.)`);
      y = 30;
      drawSummaryTableHeader(y);
      y += 7;
    }

    const totalQ = rec.result.totalQuestions;
    const attempted = rec.result.attemptedCount ?? Math.max(0, totalQ - rec.result.unattemptedCount);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.2);
    pdf.setTextColor(30, 41, 59);
    pdf.text(String(idx + 1), cols[0].x, y);
    pdf.text(String(rec.rollNumber || rec.detectedRollNumber || '—').slice(0, 10), cols[1].x, y);
    pdf.text(String(rec.studentName || `Student ${idx + 1}`).slice(0, 30), cols[2].x, y);
    pdf.text(String(totalQ), cols[3].x, y);
    pdf.text(String(attempted), cols[4].x, y);
    pdf.text(String(rec.result.correctCount), cols[5].x, y);
    pdf.text(String(rec.result.incorrectCount), cols[6].x, y);
    pdf.text(String(rec.result.unattemptedCount), cols[7].x, y);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${rec.result.score} / ${totalQ}`, cols[8].x, y);

    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.2);
    pdf.line(12, y + 2, 198, y + 2);
    y += 6.8;
  });

  // Individual Student Full Question-by-Question Breakdown Pages
  for (const rec of sortedByScore) {
    pdf.addPage('a4', 'portrait');
    const totalQ = rec.result.totalQuestions;
    const attempted = rec.result.attemptedCount ?? Math.max(0, totalQ - rec.result.unattemptedCount);
    const displayName = rec.studentName || 'Student';
    const rollText = rec.rollNumber || rec.detectedRollNumber || '—';

    drawPageHeader(`Student Sheet: ${displayName} (Roll ${rollText})`);
    let curY = 30;

    // Student Banner
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`${displayName}   |   Roll: ${rollText}   |   Set: ${rec.questionSetCode || 'A'}`, 14, curY);
    curY += 6;

    // 6 Required Score Metric Boxes
    const metricBoxes = [
      { label: 'Total Questions', val: String(totalQ) },
      { label: 'Attempted', val: String(attempted) },
      { label: 'Correct', val: String(rec.result.correctCount) },
      { label: 'Incorrect', val: String(rec.result.incorrectCount) },
      { label: 'Unattempted', val: String(rec.result.unattemptedCount) },
      { label: 'Final Score', val: `${rec.result.score} / ${totalQ}` },
    ];
    const boxW = 29.5;
    metricBoxes.forEach((mb, i) => {
      const bx = 14 + i * (boxW + 1.8);
      pdf.setFillColor(i === 5 ? 15 : 248, i === 5 ? 23 : 250, i === 5 ? 42 : 252);
      pdf.setDrawColor(203, 213, 225);
      pdf.rect(bx, curY, boxW, 13, 'FD');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.6);
      pdf.setTextColor(i === 5 ? 203 : 71, i === 5 ? 213 : 85, i === 5 ? 225 : 105);
      pdf.text(mb.label, bx + 2, curY + 4.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(i === 5 ? 255 : 15, i === 5 ? 255 : 23, i === 5 ? 255 : 42);
      pdf.text(mb.val, bx + 2, curY + 10.5);
    });
    curY += 18;

    if (rec.result.incompleteScanWarning) {
      pdf.setFillColor(254, 242, 242);
      pdf.setDrawColor(252, 165, 165);
      pdf.rect(14, curY, 182, 10, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      pdf.setTextColor(153, 27, 27);
      pdf.text(`WARNING: ${rec.result.incompleteScanWarning.slice(0, 105)}`, 16, curY + 6.2);
      curY += 14;
    }

    // 4-Column Question Breakdown Grid covering Q1 .. Q{totalQ}
    const sortedRows = [...rec.result.breakdown].sort((a, b) => a.questionNumber - b.questionNumber);
    const colCount = 4;
    const rowsPerCol = Math.min(35, Math.ceil(sortedRows.length / colCount));
    const colWidth = 44;
    const colGap = 2.6;
    const rowH = 5.4;

    const drawGridHeaders = (startY: number) => {
      for (let c = 0; c < colCount; c++) {
        const cx = 14 + c * (colWidth + colGap);
        pdf.setFillColor(226, 232, 240);
        pdf.rect(cx, startY, colWidth, 6, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        pdf.setTextColor(15, 23, 42);
        pdf.text('Q#', cx + 2, startY + 4.2);
        pdf.text('Ans', cx + 11, startY + 4.2);
        pdf.text('Key', cx + 23, startY + 4.2);
        pdf.text('Res', cx + 33, startY + 4.2);
      }
    };

    drawGridHeaders(curY);
    curY += 7;

    let offset = 0;
    while (offset < sortedRows.length) {
      if (offset > 0) {
        pdf.addPage('a4', 'portrait');
        drawPageHeader(`Student Sheet: ${displayName} (cont.)`);
        curY = 30;
        drawGridHeaders(curY);
        curY += 7;
      }

      const pageSlice = sortedRows.slice(offset, offset + rowsPerCol * colCount);
      const localRowsPerCol = Math.ceil(pageSlice.length / colCount);

      for (let idx = 0; idx < pageSlice.length; idx++) {
        const row = pageSlice[idx];
        const c = Math.floor(idx / Math.max(1, localRowsPerCol));
        const r = idx % Math.max(1, localRowsPerCol);
        const cx = 14 + c * (colWidth + colGap);
        const ry = curY + r * rowH;

        if (r % 2 === 1) {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(cx, ry - 3.6, colWidth, rowH, 'F');
        }

        const markedLabel =
          row.markedOption === 'MULTIPLE'
            ? 'INV'
            : row.markedOption === 'BLANK' || !row.markedOption
            ? '-'
            : row.markedOption;
        const statusTag =
          row.status === 'CORRECT'
            ? 'OK'
            : row.status === 'GRACE'
            ? '+1G'
            : row.status === 'INVALID_MULTIPLE'
            ? 'INV'
            : row.status === 'UNATTEMPTED'
            ? '--'
            : 'X';

        pdf.setFont('courier', 'bold');
        pdf.setFontSize(7.5);
        pdf.setTextColor(15, 23, 42);
        pdf.text(String(row.questionNumber).padStart(2, '0'), cx + 2, ry);
        pdf.setFont('courier', 'normal');
        pdf.text(markedLabel, cx + 11, ry);
        pdf.text(row.correctOption || '-', cx + 23, ry);

        if (row.status === 'CORRECT' || row.status === 'GRACE') {
          pdf.setTextColor(5, 150, 105);
        } else if (row.status === 'UNATTEMPTED') {
          pdf.setTextColor(100, 116, 139);
        } else {
          pdf.setTextColor(220, 38, 38);
        }
        pdf.setFont('courier', 'bold');
        pdf.text(statusTag, cx + 33, ry);
      }

      offset += pageSlice.length;
    }
  }

  const safeSlug =
    (examTitle || 'omr-report')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'omr-report';
  pdf.save(`${safeSlug}_results_${resolvedExamDate}.pdf`);
}

/**
 * Packages generated Source-to-Study Kit slides into a standalone, full-screen
 * playable browser slideshow (.html) with keyboard controls and speaker notes.
 */
export function downloadPlayablePresentation(kit: StudyKitResult, lang: Language) {
  const isOr = lang === 'or';
  const slidesData = [
    {
      isCover: true,
      slideNumber: 0,
      title: kit.kitTitle,
      bullets: [kit.summary],
      speakerNotes: isOr
        ? 'ସ୍ୱାଗତ। ଏହି ଉପସ୍ଥାପନାଟି ସ୍କୁଲ୍ ସହାୟକ ଦ୍ୱାରା ପ୍ରସ୍ତୁତ କରାଯାଇଛି।'
        : 'Welcome. Use Left/Right arrow keys or on-screen buttons to navigate slides, press F for full screen, and N to toggle speaker notes.',
    },
    ...kit.slides.map((s) => ({
      isCover: false,
      slideNumber: s.slideNumber,
      title: s.title,
      bullets: s.bullets,
      speakerNotes: s.speakerNotes,
    })),
  ];

  const slidesHtml = slidesData
    .map(
      (slide, idx) => `
    <section class="slide ${idx === 0 ? 'active' : ''} ${slide.isCover ? 'cover-slide' : ''}" data-index="${idx}">
      ${
        slide.isCover
          ? `
        <div class="cover-kicker">${isOr ? 'ସ୍କୁଲ୍ ସହାୟକ · ଅଧ୍ୟୟନ ଉପସ୍ଥାପନା' : 'School Sahayak · Study Presentation'}</div>
        <h1 class="cover-title">${escapeHtml(slide.title)}</h1>
        <p class="cover-summary">${escapeHtml(slide.bullets[0] || '')}</p>
      `
          : `
        <div class="slide-header">
          <span class="slide-num">${isOr ? 'ସ୍ଲାଇଡ୍' : 'Slide'} ${slide.slideNumber}</span>
          <span class="deck-name">${escapeHtml(kit.kitTitle)}</span>
        </div>
        <h2 class="slide-title">${escapeHtml(slide.title)}</h2>
        <ul class="bullet-list">
          ${slide.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
        </ul>
      `
      }
      <div class="notes-panel" hidden>
        <strong>${isOr ? 'ଶିକ୍ଷକଙ୍କ ନୋଟ୍:' : 'Speaker Notes:'}</strong> ${escapeHtml(slide.speakerNotes)}
      </div>
    </section>`
    )
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="${isOr ? 'or' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(kit.kitTitle)} — Slideshow</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #0f172a;
      color: #0f172a;
      font-family: "Plus Jakarta Sans", "Noto Sans Oriya", system-ui, -apple-system, sans-serif;
      overflow: hidden;
    }
    .app-shell {
      display: flex;
      flex-direction: column;
      height: 100vh;
      width: 100vw;
    }
    .stage {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      min-height: 0;
    }
    .slide {
      display: none;
      width: 100%;
      max-width: 1120px;
      aspect-ratio: 16 / 9;
      max-height: 100%;
      background: #ffffff;
      border-radius: 18px;
      padding: 48px 56px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
      flex-direction: column;
      justify-content: flex-start;
      overflow-y: auto;
    }
    .slide.active {
      display: flex;
    }
    .slide.cover-slide {
      background: linear-gradient(135deg, #064e3b 0%, #0f172a 100%);
      color: #ffffff;
      justify-content: center;
    }
    .cover-kicker {
      font-size: 15px;
      font-weight: 700;
      color: #6ee7b7;
      margin-bottom: 16px;
    }
    .cover-title {
      font-size: clamp(2rem, 4vw, 3.4rem);
      line-height: 1.15;
      margin: 0 0 20px 0;
      font-weight: 800;
    }
    .cover-summary {
      font-size: clamp(1.05rem, 1.8vw, 1.4rem);
      line-height: 1.6;
      color: #e2e8f0;
      max-width: 820px;
      margin: 0;
    }
    .slide-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 14px;
      margin-bottom: 28px;
      font-size: 14px;
      font-weight: 700;
      color: #15803d;
    }
    .deck-name {
      color: #64748b;
      font-weight: 600;
    }
    .slide-title {
      font-size: clamp(1.6rem, 3vw, 2.5rem);
      font-weight: 800;
      margin: 0 0 26px 0;
      color: #0f172a;
      line-height: 1.2;
    }
    .bullet-list {
      margin: 0;
      padding-left: 26px;
      display: flex;
      flex-direction: column;
      gap: 18px;
      font-size: clamp(1.05rem, 1.8vw, 1.45rem);
      line-height: 1.55;
      color: #1e293b;
    }
    .bullet-list li::marker {
      color: #15803d;
      font-weight: 800;
    }
    .notes-panel {
      margin-top: auto;
      padding-top: 20px;
      border-top: 1px dashed #cbd5e1;
      font-size: 15px;
      line-height: 1.5;
      color: #334155;
    }
    .cover-slide .notes-panel {
      color: #cbd5e1;
      border-top-color: rgba(255,255,255,0.25);
    }
    .controls {
      background: #1e293b;
      border-top: 1px solid #334155;
      padding: 12px 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      color: #f8fafc;
    }
    .btn-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .controls button {
      background: #334155;
      color: #ffffff;
      border: 1px solid #475569;
      padding: 10px 16px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .controls button:hover:not(:disabled) {
      background: #475569;
    }
    .controls button.primary {
      background: #15803d;
      border-color: #166534;
    }
    .controls button.primary:hover:not(:disabled) {
      background: #166534;
    }
    .controls button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .counter {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 700;
      color: #cbd5e1;
    }
    .progress-track {
      height: 4px;
      width: 100%;
      background: #334155;
    }
    .progress-fill {
      height: 100%;
      background: #22c55e;
      transition: width 0.2s ease;
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <div class="progress-track"><div class="progress-fill" id="progressBar"></div></div>
    <main class="stage">
      ${slidesHtml}
    </main>
    <footer class="controls">
      <div class="btn-group">
        <button id="prevBtn">${isOr ? '← ପୂର୍ବବର୍ତ୍ତୀ' : '← Previous'}</button>
        <span class="counter" id="slideCounter">1 / ${slidesData.length}</span>
        <button class="primary" id="nextBtn">${isOr ? 'ପରବର୍ତ୍ତୀ →' : 'Next →'}</button>
      </div>
      <div class="btn-group">
        <button id="notesBtn">${isOr ? 'ନୋଟ୍ ଦେଖନ୍ତୁ (N)' : 'Speaker Notes (N)'}</button>
        <button id="fsBtn">${isOr ? 'ପୂର୍ଣ୍ଣ ସ୍କ୍ରିନ୍ (F)' : 'Fullscreen (F)'}</button>
      </div>
    </footer>
  </div>

  <script>
    (function() {
      var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
      var current = 0;
      var showNotes = false;
      var prevBtn = document.getElementById('prevBtn');
      var nextBtn = document.getElementById('nextBtn');
      var notesBtn = document.getElementById('notesBtn');
      var fsBtn = document.getElementById('fsBtn');
      var counter = document.getElementById('slideCounter');
      var progressBar = document.getElementById('progressBar');

      function render() {
        slides.forEach(function(el, i) {
          el.classList.toggle('active', i === current);
          var noteEl = el.querySelector('.notes-panel');
          if (noteEl) noteEl.hidden = !showNotes;
        });
        counter.textContent = (current + 1) + ' / ' + slides.length;
        prevBtn.disabled = current === 0;
        nextBtn.disabled = current === slides.length - 1;
        progressBar.style.width = (((current + 1) / slides.length) * 100) + '%';
      }

      function next() { if (current < slides.length - 1) { current++; render(); } }
      function prev() { if (current > 0) { current--; render(); } }
      function toggleNotes() { showNotes = !showNotes; render(); }
      function toggleFs() {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        } else {
          document.exitFullscreen && document.exitFullscreen();
        }
      }

      prevBtn.addEventListener('click', prev);
      nextBtn.addEventListener('click', next);
      notesBtn.addEventListener('click', toggleNotes);
      fsBtn.addEventListener('click', toggleFs);

      document.addEventListener('keydown', function(e) {
        if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
        else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
        else if (e.key === 'n' || e.key === 'N') { toggleNotes(); }
        else if (e.key === 'f' || e.key === 'F') { toggleFs(); }
      });

      render();
    })();
  </script>
</body>
</html>`;

  const slug =
    kit.kitTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'study-presentation';

  triggerFileDownload(html, `${slug}-slideshow.html`, 'text/html;charset=utf-8');
}
