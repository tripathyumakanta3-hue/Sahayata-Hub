import type {
  AttendanceStatus,
  Language,
  OmrClassSection,
  OmrRosterStudent,
} from '../types';
import { formatClassSectionLabel, formatRollDigits } from './omrRosterStore';
import { shiftIsoDate } from './attendanceStore';

export type RegisterTemplateDays = 7 | 30;

export interface MultiDayScannedStudentRow {
  studentId: string; // Strictly matched Master Roster student.id (zero duplicates)
  rollNumber: string;
  studentName: string;
  dayStatuses: Record<string, AttendanceStatus>; // ISO date -> AttendanceStatus
  presentDays: number;
  absentDays: number;
  lateDays: number;
  confidence: number;
  matchedFromMasterRoster: boolean;
}

export interface UnmatchedScannedRow {
  rawRoll: string;
  rawName: string;
  reason: string;
}

export interface MultiDayRegisterScanResult {
  scanId: string;
  scannedAt: string;
  templateDays: RegisterTemplateDays;
  startDate: string; // YYYY-MM-DD
  dates: string[]; // Ordered list of 7 or 30 ISO dates
  classId: string;
  classLabel: string;
  mode: 'OPTICAL_TEMPLATE_OFFLINE' | 'AI_OCR_ONLINE';
  detectionSource: string;
  rows: MultiDayScannedStudentRow[];
  unmatchedRows: UnmatchedScannedRow[];
  duplicateRowsPrevented: number;
  overlayPreviewDataUrl: string | null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeRollNum(val: string): string {
  const digits = val.replace(/\D/g, '');
  return digits ? String(Number(digits)) : val.trim().toLowerCase();
}

function normalizeName(val: string): string {
  return val.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function buildTemplateDates(startDate: string, templateDays: RegisterTemplateDays): string[] {
  const dates: string[] = [];
  for (let i = 0; i < templateDays; i++) {
    dates.push(shiftIsoDate(startDate, i));
  }
  return dates;
}

/**
 * Deduplicates and maps raw scanned/OCR rows strictly onto the Master Class List.
 * Guarantees ZERO duplicate student profiles are ever created.
 */
export function mapScannedRowsToMasterRoster(params: {
  roster: OmrClassSection;
  dates: string[];
  rawRows: Array<{
    rollNumber?: string;
    studentName?: string;
    statuses: Array<AttendanceStatus | string>;
    confidence?: number;
  }>;
}): {
  rows: MultiDayScannedStudentRow[];
  unmatchedRows: UnmatchedScannedRow[];
  duplicateRowsPrevented: number;
} {
  const { roster, dates, rawRows } = params;
  const sortedStudents = [...roster.students].sort((a, b) =>
    a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
  );

  // Deduplicate Master Roster references by studentId
  const byId = new Map<string, OmrRosterStudent>();
  const byRoll = new Map<string, OmrRosterStudent>();
  const byName = new Map<string, OmrRosterStudent>();
  for (const st of sortedStudents) {
    if (!byId.has(st.id)) byId.set(st.id, st);
    const rk = normalizeRollNum(st.rollNumber);
    if (rk && !byRoll.has(rk)) byRoll.set(rk, st);
    const nk = normalizeName(st.name);
    if (nk && !byName.has(nk)) byName.set(nk, st);
  }

  const mergedByStudentId = new Map<
    string,
    { dayStatuses: Record<string, AttendanceStatus>; confidence: number }
  >();
  const unmatchedRows: UnmatchedScannedRow[] = [];
  let duplicateRowsPrevented = 0;

  for (const raw of rawRows) {
    const rk = normalizeRollNum(String(raw.rollNumber || ''));
    const nk = normalizeName(String(raw.studentName || ''));
    const matched = (rk ? byRoll.get(rk) : undefined) || (nk ? byName.get(nk) : undefined);

    if (!matched) {
      if (raw.rollNumber || raw.studentName) {
        unmatchedRows.push({
          rawRoll: String(raw.rollNumber || '--'),
          rawName: String(raw.studentName || 'Unknown'),
          reason: 'Not in Master Class List (skipped to prevent duplicate profile)',
        });
      }
      continue;
    }

    if (mergedByStudentId.has(matched.id)) {
      duplicateRowsPrevented += 1;
    }

    const existingStatuses = mergedByStudentId.get(matched.id)?.dayStatuses || {};
    dates.forEach((isoDate, idx) => {
      const token = String(raw.statuses[idx] || '').trim().toUpperCase();
      let status: AttendanceStatus = existingStatuses[isoDate] || 'PRESENT';
      if (token === 'A' || token === 'ABSENT') status = 'ABSENT';
      else if (token === 'L' || token === 'LATE') status = 'LATE';
      else if (token === 'E' || token === 'EXCUSED') status = 'EXCUSED';
      else if (token === 'P' || token === 'PRESENT') status = 'PRESENT';
      existingStatuses[isoDate] = status;
    });

    mergedByStudentId.set(matched.id, {
      dayStatuses: existingStatuses,
      confidence: Math.max(
        mergedByStudentId.get(matched.id)?.confidence || 0,
        raw.confidence ?? 90
      ),
    });
  }

  const rows: MultiDayScannedStudentRow[] = sortedStudents.map((st) => {
    const hit = mergedByStudentId.get(st.id);
    const dayStatuses: Record<string, AttendanceStatus> = {};
    let presentDays = 0;
    let absentDays = 0;
    let lateDays = 0;

    for (const d of dates) {
      const stVal = hit?.dayStatuses[d] || 'PRESENT';
      dayStatuses[d] = stVal;
      if (stVal === 'ABSENT') absentDays++;
      else if (stVal === 'LATE') lateDays++;
      else presentDays++;
    }

    return {
      studentId: st.id,
      rollNumber: formatRollDigits(st.rollNumber, roster.rollDigits || 2),
      studentName: st.name,
      dayStatuses,
      presentDays,
      absentDays,
      lateDays,
      confidence: hit ? hit.confidence : 75,
      matchedFromMasterRoster: true,
    };
  });

  return { rows, unmatchedRows, duplicateRowsPrevented };
}

/* ============================================================================
 * 100% OFFLINE MULTI-DAY OPTICAL TEMPLATE GEOMETRY (7-DAY & 30-DAY LANDSCAPE)
 * - 4 Corner Fiducials around frame
 * - 12-bit Optical Barcode Strip at y = 0.085 across x = 0.10 .. 0.90:
 *   - Bits 0..1: Magic preamble [1, 1]
 *   - Bit 2: Template flag (0 => 7-Day Weekly, 1 => 30-Day Monthly)
 *   - Bits 3..6: classIndex (0..15)
 *   - Bits 7..11: studentCountCode (0..31)
 * - Grid Area: x = 0.24 .. 0.97, y = 0.18 .. 0.94
 *   - Each cell (row, dayCol) encodes:
 *     - Dark fill / heavy mark => ABSENT (high darkness > 0.44)
 *     - Mid-dark / slash mark => LATE (0.28..0.44)
 *     - Clean / light tick => PRESENT (< 0.28)
 * ========================================================================== */

function encodeMultiDayBits(classIdx: number, templateDays: RegisterTemplateDays, rowCount: number): number[] {
  const safeClass = Math.max(0, Math.min(15, classIdx));
  const tplBit = templateDays === 30 ? 1 : 0;
  const safeRows = Math.max(0, Math.min(31, rowCount));
  return [
    1,
    1,
    tplBit,
    (safeClass >> 3) & 1,
    (safeClass >> 2) & 1,
    (safeClass >> 1) & 1,
    safeClass & 1,
    (safeRows >> 4) & 1,
    (safeRows >> 3) & 1,
    (safeRows >> 2) & 1,
    (safeRows >> 1) & 1,
    safeRows & 1,
  ];
}

function decodeMultiDayBits(bits: number[]): {
  valid: boolean;
  templateDays: RegisterTemplateDays;
  classIndex: number;
} {
  if (bits.length !== 12 || bits[0] !== 1 || bits[1] !== 1) {
    return { valid: false, templateDays: 7, classIndex: 0 };
  }
  const templateDays: RegisterTemplateDays = bits[2] === 1 ? 30 : 7;
  const classIndex = (bits[3] << 3) | (bits[4] << 2) | (bits[5] << 1) | bits[6];
  return { valid: true, templateDays, classIndex };
}

function sampleCellDarkness(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): number {
  const sx0 = Math.max(0, Math.floor(x0));
  const sx1 = Math.min(w - 1, Math.ceil(x1));
  const sy0 = Math.max(0, Math.floor(y0));
  const sy1 = Math.min(h - 1, Math.ceil(y1));
  let dark = 0;
  let total = 0;
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      const idx = (y * w + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < 140) dark++;
      total++;
    }
  }
  return total > 0 ? dark / total : 0;
}

function detectLandscapeFrame(
  data: Uint8ClampedArray,
  w: number,
  h: number
): { left: number; top: number; width: number; height: number; fiducialsFound: boolean } {
  const findCorner = (rx0: number, ry0: number, rx1: number, ry1: number) => {
    const step = Math.max(3, Math.floor(Math.min(w, h) / 150));
    const r = Math.max(4, Math.floor(Math.min(w, h) * 0.014));
    let best: { x: number; y: number; d: number } | null = null;
    for (let y = Math.floor(ry0 * h); y < Math.floor(ry1 * h); y += step) {
      for (let x = Math.floor(rx0 * w); x < Math.floor(rx1 * w); x += step) {
        const d = sampleCellDarkness(data, w, h, x - r, y - r, x + r, y + r);
        if (!best || d > best.d) best = { x, y, d };
      }
    }
    return best && best.d > 0.62 ? best : null;
  };

  const tl = findCorner(0.01, 0.01, 0.14, 0.16);
  const tr = findCorner(0.86, 0.01, 0.99, 0.16);
  const bl = findCorner(0.01, 0.84, 0.14, 0.99);
  const br = findCorner(0.86, 0.84, 0.99, 0.99);

  if (tl && tr && bl && br) {
    const left = Math.min(tl.x, bl.x);
    const right = Math.max(tr.x, br.x);
    const top = Math.min(tl.y, tr.y);
    const bottom = Math.max(bl.y, br.y);
    if (right - left > w * 0.6 && bottom - top > h * 0.55) {
      return { left, top, width: right - left, height: bottom - top, fiducialsFound: true };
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

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode multi-day register image.'));
    img.src = src;
  });
}

/**
 * 100% OFFLINE Multi-Day (7-Day or 30-Day) Optical Attendance Register Scanner.
 */
export async function scanMultiDayRegisterOffline(params: {
  imageDataUrl: string;
  rosters: OmrClassSection[];
  selectedClassId: string;
  templateDays: RegisterTemplateDays;
  startDate: string;
}): Promise<MultiDayRegisterScanResult> {
  const { imageDataUrl, rosters, selectedClassId, templateDays, startDate } = params;
  const img = await loadImg(imageDataUrl);

  const targetW = Math.min(1440, Math.max(960, img.naturalWidth || 1280));
  const scale = targetW / Math.max(1, img.naturalWidth || 1280);
  const targetH = Math.max(680, Math.round((img.naturalHeight || 900) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const frame = detectLandscapeFrame(imgData.data, targetW, targetH);

  // Decode 12-bit header barcode
  const bits: number[] = [];
  const bitW = (0.8 * frame.width) / 12;
  const bitY = frame.top + frame.height * 0.085;
  const bitR = Math.max(3, Math.min(bitW * 0.2, frame.height * 0.012));
  for (let i = 0; i < 12; i++) {
    const cx = frame.left + frame.width * 0.1 + bitW * (i + 0.5);
    const d = sampleCellDarkness(imgData.data, targetW, targetH, cx - bitR, bitY - bitR, cx + bitR, bitY + bitR);
    bits.push(d > 0.5 ? 1 : 0);
  }

  const decoded = decodeMultiDayBits(bits);
  const barcodeMatched = frame.fiducialsFound && decoded.valid;

  const activeDays: RegisterTemplateDays = barcodeMatched ? decoded.templateDays : templateDays;
  const matchedRoster =
    (barcodeMatched && rosters[decoded.classIndex]) ||
    rosters.find((r) => r.id === selectedClassId) ||
    rosters[0];

  const dates = buildTemplateDates(startDate, activeDays);
  const sortedStudents = matchedRoster
    ? [...matchedRoster.students].sort((a, b) =>
        a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
      )
    : [];

  const gridLeft = frame.left + frame.width * 0.24;
  const gridRight = frame.left + frame.width * 0.97;
  const gridTop = frame.top + frame.height * 0.18;
  const gridBottom = frame.top + frame.height * 0.94;
  const colW = (gridRight - gridLeft) / activeDays;
  const rowH = (gridBottom - gridTop) / Math.max(1, sortedStudents.length);

  // Verification Overlay Canvas
  const overlay = document.createElement('canvas');
  overlay.width = targetW;
  overlay.height = targetH;
  const octx = overlay.getContext('2d');
  if (octx) {
    octx.drawImage(canvas, 0, 0);
    octx.strokeStyle = barcodeMatched ? '#059669' : '#D97706';
    octx.lineWidth = 3;
    octx.strokeRect(frame.left, frame.top, frame.width, frame.height);
  }

  const rawRows = sortedStudents.map((st, rIdx) => {
    const statuses: AttendanceStatus[] = [];
    for (let cIdx = 0; cIdx < activeDays; cIdx++) {
      const cx0 = gridLeft + cIdx * colW + colW * 0.22;
      const cx1 = gridLeft + (cIdx + 1) * colW - colW * 0.22;
      const cy0 = gridTop + rIdx * rowH + rowH * 0.22;
      const cy1 = gridTop + (rIdx + 1) * rowH - rowH * 0.22;
      const darkness = sampleCellDarkness(imgData.data, targetW, targetH, cx0, cy0, cx1, cy1);
      let status: AttendanceStatus = 'PRESENT';
      if (darkness >= 0.42) status = 'ABSENT';
      else if (darkness >= 0.22) status = 'LATE';
      statuses.push(status);

      if (octx && status !== 'PRESENT') {
        octx.strokeStyle = status === 'ABSENT' ? '#DC2626' : '#D97706';
        octx.lineWidth = 2;
        octx.strokeRect(cx0, cy0, Math.max(2, cx1 - cx0), Math.max(2, cy1 - cy0));
      }
    }
    return {
      rollNumber: st.rollNumber,
      studentName: st.name,
      statuses,
      confidence: barcodeMatched ? 97 : 80,
    };
  });

  const mapped = matchedRoster
    ? mapScannedRowsToMasterRoster({ roster: matchedRoster, dates, rawRows })
    : { rows: [], unmatchedRows: [], duplicateRowsPrevented: 0 };

  return {
    scanId: `multiscan_${activeDays}d_${Date.now().toString(36)}`,
    scannedAt: new Date().toISOString(),
    templateDays: activeDays,
    startDate,
    dates,
    classId: matchedRoster?.id || '',
    classLabel: matchedRoster ? formatClassSectionLabel(matchedRoster) : 'Class 10 - A',
    mode: 'OPTICAL_TEMPLATE_OFFLINE',
    detectionSource: barcodeMatched
      ? `Offline ${activeDays}-Day Optical Barcode + Master Class List`
      : `Offline ${activeDays}-Day Grid Scanner + Selected Master Class List`,
    rows: mapped.rows,
    unmatchedRows: mapped.unmatchedRows,
    duplicateRowsPrevented: mapped.duplicateRowsPrevented,
    overlayPreviewDataUrl: overlay.toDataURL('image/jpeg', 0.85),
  };
}

/**
 * Renders a realistic filled 7-Day or 30-Day optical register sheet for 1-tap offline scanner verification.
 */
export function renderSyntheticMultiDayRegisterDataUrl(params: {
  rosters: OmrClassSection[];
  classId: string;
  templateDays: RegisterTemplateDays;
  startDate: string;
}): string {
  const { rosters, classId, templateDays, startDate } = params;
  const classIndex = Math.max(
    0,
    rosters.findIndex((r) => r.id === classId)
  );
  const roster = rosters[classIndex] || rosters[0];
  const students = roster
    ? [...roster.students].sort((a, b) =>
        a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
      )
    : [];
  const dates = buildTemplateDates(startDate, templateDays);

  const W = 1360;
  const H = 920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const fLeft = 44;
  const fTop = 40;
  const fW = W - 88;
  const fH = H - 80;

  // 4 Black Fiducials
  const fid = 24;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(fLeft - fid / 2, fTop - fid / 2, fid, fid);
  ctx.fillRect(fLeft + fW - fid / 2, fTop - fid / 2, fid, fid);
  ctx.fillRect(fLeft - fid / 2, fTop + fH - fid / 2, fid, fid);
  ctx.fillRect(fLeft + fW - fid / 2, fTop + fH - fid / 2, fid, fid);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fLeft, fTop, fW, fH);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(
    `SAHAYATA HUB · ${templateDays}-DAY MASTER ATTENDANCE REGISTER (${
      roster ? formatClassSectionLabel(roster) : 'Class'
    })`,
    fLeft + 24,
    fTop + 30
  );
  ctx.fillStyle = '#475569';
  ctx.font = '600 13px sans-serif';
  ctx.fillText(
    `Period: ${dates[0]} to ${dates[dates.length - 1]}   |   Blank = Present   |   Slash = Late   |   Solid Box = Absent`,
    fLeft + 24,
    fTop + 50
  );

  // 12-bit Barcode Strip at y = 0.085
  const bits = encodeMultiDayBits(classIndex, templateDays, students.length);
  const bitW = (0.8 * fW) / 12;
  const bitY = fTop + fH * 0.085;
  for (let i = 0; i < 12; i++) {
    const bx = fLeft + fW * 0.1 + i * bitW;
    ctx.strokeStyle = '#94a3b8';
    ctx.strokeRect(bx + 3, bitY - 10, bitW - 6, 20);
    if (bits[i] === 1) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bx + 5, bitY - 8, bitW - 10, 16);
    }
  }

  const gridLeft = fLeft + fW * 0.24;
  const gridRight = fLeft + fW * 0.97;
  const gridTop = fTop + fH * 0.18;
  const gridBottom = fTop + fH * 0.94;
  const colW = (gridRight - gridLeft) / templateDays;
  const rowH = (gridBottom - gridTop) / Math.max(1, students.length);

  // Column headers
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(fLeft + 10, gridTop - 28, fW - 20, 26);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('ROLL & STUDENT NAME', fLeft + 18, gridTop - 11);
  for (let c = 0; c < templateDays; c++) {
    const label = templateDays === 7 ? dates[c].slice(5) : String(c + 1);
    ctx.font = templateDays === 30 ? 'bold 9px monospace' : 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, gridLeft + colW * (c + 0.5), gridTop - 11);
  }
  ctx.textAlign = 'left';

  // Grid rows + realistic attendance pattern
  students.forEach((st, rIdx) => {
    const ry = gridTop + rIdx * rowH;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fLeft + 10, ry + rowH);
    ctx.lineTo(gridRight, ry + rowH);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(formatRollDigits(st.rollNumber, roster?.rollDigits || 2), fLeft + 18, ry + rowH * 0.62);
    ctx.font = '600 11px sans-serif';
    ctx.fillText(st.name.slice(0, 22), fLeft + 52, ry + rowH * 0.62);

    for (let c = 0; c < templateDays; c++) {
      const cx = gridLeft + c * colW;
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(cx + 1, ry + 1, colW - 2, rowH - 2);

      // Deterministic realistic absences (higher for students with rIdx % 4 === 1)
      const seed = (rIdx * 19 + c * 7 + classIndex * 5) % 17;
      const isAtRiskStudent = rIdx % 4 === 1;
      const isAbsent = isAtRiskStudent ? seed < 6 : seed === 2;
      const isLate = !isAbsent && (isAtRiskStudent ? seed === 7 : seed === 11);

      if (isAbsent) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx + colW * 0.16, ry + rowH * 0.18, colW * 0.68, rowH * 0.64);
      } else if (isLate) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(3, Math.min(6, colW * 0.16));
        ctx.beginPath();
        ctx.moveTo(cx + colW * 0.2, ry + rowH * 0.8);
        ctx.lineTo(cx + colW * 0.8, ry + rowH * 0.2);
        ctx.stroke();
      }
    }
  });

  return canvas.toDataURL('image/png');
}

/**
 * Prints a clean, HTML-escaped A4 Landscape 7-Day or 30-Day Optical Register Template.
 */
export function openPrintableMultiDayRegisterSheet(params: {
  rosters: OmrClassSection[];
  classId: string;
  templateDays: RegisterTemplateDays;
  startDate: string;
  lang: Language;
}): void {
  const { rosters, classId, templateDays, startDate } = params;
  const classIndex = Math.max(
    0,
    rosters.findIndex((r) => r.id === classId)
  );
  const roster = rosters[classIndex] || rosters[0];
  if (!roster) return;

  const dates = buildTemplateDates(startDate, templateDays);
  const students = [...roster.students].sort((a, b) =>
    a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
  );
  const bits = encodeMultiDayBits(classIndex, templateDays, students.length);

  const bitHtml = bits
    .map(
      (b) =>
        `<div style="flex:1;height:14px;border:1px solid #94a3b8;background:${
          b === 1 ? '#0f172a' : '#ffffff'
        };"></div>`
    )
    .join('');

  const dayHeaders = dates
    .map(
      (d, idx) =>
        `<th style="text-align:center;font-family:monospace;font-size:${
          templateDays === 30 ? '8px' : '10px'
        };padding:4px 2px;">${escapeHtml(templateDays === 7 ? d.slice(5) : String(idx + 1))}</th>`
    )
    .join('');

  const bodyRows = students
    .map((st) => {
      const cells = dates
        .map(() => `<td style="border:1px solid #cbd5e1;height:20px;"></td>`)
        .join('');
      return `<tr>
        <td style="font-family:monospace;font-weight:700;padding:3px 6px;border:1px solid #cbd5e1;white-space:nowrap;">${escapeHtml(
          formatRollDigits(st.rollNumber, roster.rollDigits || 2)
        )}</td>
        <td style="font-weight:600;padding:3px 6px;border:1px solid #cbd5e1;white-space:nowrap;">${escapeHtml(
          st.name
        )}</td>
        ${cells}
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${templateDays}-Day Attendance Register - ${escapeHtml(formatClassSectionLabel(roster))}</title>
  <style>
    @page { size: A4 landscape; margin: 9mm; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; }
    .frame { position: relative; border: 1.5px solid #cbd5e1; padding: 14px 16px; min-height: 185mm; box-sizing: border-box; }
    .fid { position: absolute; width: 14px; height: 14px; background: #0f172a; }
    .tl { top: -7px; left: -7px; } .tr { top: -7px; right: -7px; }
    .bl { bottom: -7px; left: -7px; } .br { bottom: -7px; right: -7px; }
    table { width: 100%; border-collapse: collapse; font-size: ${templateDays === 30 ? '9.5px' : '11px'}; margin-top: 8px; }
    th { background: #f1f5f9; border: 1px solid #94a3b8; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="padding:10px 14px;background:#0f172a;color:#fff;display:flex;justify-content:space-between;align-items:center;">
    <span>School Sahayak ${templateDays}-Day Master Attendance Sheet · Fill box dark for Absent, diagonal slash for Late, leave blank for Present</span>
    <button onclick="window.print()" style="background:#059669;color:#fff;border:none;padding:7px 14px;border-radius:8px;font-weight:700;cursor:pointer;">Print A4 Landscape</button>
  </div>
  <div class="frame">
    <div class="fid tl"></div><div class="fid tr"></div><div class="fid bl"></div><div class="fid br"></div>
    <h2 style="margin:0 0 3px 0;font-size:15px;">SAHAYATA SMART SCHOOL · ${templateDays}-DAY MASTER ATTENDANCE REGISTER (${escapeHtml(
      formatClassSectionLabel(roster)
    )})</h2>
    <p style="margin:0 0 8px 0;font-size:11px;color:#475569;">Period: ${escapeHtml(
      dates[0]
    )} to ${escapeHtml(dates[dates.length - 1])} | Leave Blank = Present | Diagonal Slash (/) = Late | Solid Dark Box = Absent</p>
    <div style="display:flex;gap:4px;margin:0 40px 8px 40px;">${bitHtml}</div>
    <table>
      <thead>
        <tr>
          <th style="text-align:left;padding:4px 6px;">Roll</th>
          <th style="text-align:left;padding:4px 6px;">Student Name</th>
          ${dayHeaders}
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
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
