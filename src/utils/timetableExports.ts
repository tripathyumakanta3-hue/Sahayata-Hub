import XLSX from 'xlsx-js-style';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ALL_DAYS,
  formatCompactTimeRange,
  getActivePeriodCountForDay,
  getPeriodEventForDay,
  getPrimaryScheduleProfile,
  getProfileForDay,
  isTeacherAvailableAt,
  type DayId,
  type GeneratedTimetable,
  type TimetableConfig,
  type TimetableSlot,
} from './timetableEngine';

/* -------------------------------------------------------------------------- */
/* SCHEDULE COLUMN & BELL TIMING GENERATOR (PRAYER + PERIODS + RECESS/LUNCH)  */
/* -------------------------------------------------------------------------- */

export type ScheduleColumn =
  | {
      type: 'period';
      periodIndex: number;
      shortLabel: string;
      timeRange: string;
    }
  | {
      type: 'break';
      isPrayer?: boolean;
      label: string;
      shortLabel: string;
      timeRange: string;
    };

function formatClock(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getProfileSpanText(config: TimetableConfig, day: DayId): string {
  const profile = getProfileForDay(config, day);
  if (profile.events.length === 0) return '';
  const first = profile.events[0];
  const last = profile.events[profile.events.length - 1];
  return formatCompactTimeRange(first.startTime, last.endTime);
}

function isAlternateDayProfile(config: TimetableConfig, day: DayId): boolean {
  const primary = getPrimaryScheduleProfile(config);
  const profile = getProfileForDay(config, day);
  return profile.id !== primary.id;
}

function getDayRowLabel(config: TimetableConfig, day: DayId, full: boolean): string {
  const base = full ? getDayFullName(day) : getDayShortName(day);
  if (!isAlternateDayProfile(config, day)) return base;
  const profile = getProfileForDay(config, day);
  const span = getProfileSpanText(config, day);
  const tag = profile.kind === 'half' ? 'Half-Day' : profile.name;
  return span ? `${base}\n(${tag} ${span})` : `${base}\n(${tag})`;
}

/**
 * Generates school schedule columns (Morning Prayer/Assembly, Teaching Periods,
 * and Recess/Lunch breaks) directly from the primary configured Bell Schedule profile.
 * Falls back to a default 10:00 AM timetable if no config is supplied.
 */
export function buildScheduleColumns(
  periodsPerDay: number,
  config?: TimetableConfig
): ScheduleColumn[] {
  if (config) {
    const primary = getPrimaryScheduleProfile(config);
    if (primary.events.length > 0) {
      const cols: ScheduleColumn[] = [];
      let pIdx = 0;
      for (const ev of primary.events) {
        const range = formatCompactTimeRange(ev.startTime, ev.endTime);
        if (ev.type === 'period') {
          cols.push({
            type: 'period',
            periodIndex: pIdx,
            shortLabel: `P${pIdx + 1}`,
            timeRange: range,
          });
          pIdx += 1;
        } else if (ev.type === 'prayer') {
          cols.push({
            type: 'break',
            isPrayer: true,
            label: ev.label.toUpperCase(),
            shortLabel: 'PRAYER',
            timeRange: range,
          });
        } else {
          const upper = ev.label.toUpperCase();
          const short = upper.includes('LUNCH') || upper.includes('MDM') ? 'LUNCH' : 'RECESS';
          cols.push({
            type: 'break',
            isPrayer: false,
            label: upper,
            shortLabel: short,
            timeRange: range,
          });
        }
      }
      if (pIdx > 0) return cols;
    }
  }

  const cols: ScheduleColumn[] = [];
  const lunchAfterPeriod = Math.min(Math.max(2, Math.ceil(periodsPerDay / 2)), periodsPerDay - 1);
  const shortRecessAfter = periodsPerDay >= 8 ? 2 : -1;

  let cursorMin = 10 * 60; // 10:00 AM

  for (let p = 0; p < periodsPerDay; p++) {
    const duration = p < lunchAfterPeriod ? 45 : 40;
    const start = cursorMin;
    const end = cursorMin + duration;
    cols.push({
      type: 'period',
      periodIndex: p,
      shortLabel: `P${p + 1}`,
      timeRange: `${formatClock(start)}–${formatClock(end)}`,
    });
    cursorMin = end;

    if (p + 1 === shortRecessAfter && p + 1 !== lunchAfterPeriod) {
      const bStart = cursorMin;
      const bEnd = cursorMin + 15;
      cols.push({
        type: 'break',
        label: 'SHORT RECESS',
        shortLabel: 'RECESS',
        timeRange: `${formatClock(bStart)}–${formatClock(bEnd)}`,
      });
      cursorMin = bEnd;
    }

    if (p + 1 === lunchAfterPeriod) {
      const lStart = cursorMin;
      const lEnd = cursorMin + 40;
      cols.push({
        type: 'break',
        label: 'LUNCH / RECESS',
        shortLabel: 'LUNCH',
        timeRange: `${formatClock(lStart)}–${formatClock(lEnd)}`,
      });
      cursorMin = lEnd;
    }
  }

  return cols;
}

function getDayFullName(day: DayId): string {
  return ALL_DAYS.find((d) => d.id === day)?.fullEn ?? day.toUpperCase();
}

function getDayShortName(day: DayId): string {
  return ALL_DAYS.find((d) => d.id === day)?.shortEn ?? day.toUpperCase();
}

function sanitizeFileSlug(text: string): string {
  return (
    text
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42) || 'School'
  );
}

function makeUniqueSheetName(raw: string, used: Set<string>): string {
  // Excel sheet names: <= 31 chars, cannot contain : \ / ? * [ ]
  const cleaned = raw.replace(/[:\\/?*[\]]/g, '').trim() || 'Sheet';
  let candidate = cleaned.slice(0, 31);
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${counter++})`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/* -------------------------------------------------------------------------- */
/* EXCEL CELL STYLES (xlsx-js-style)                                          */
/* -------------------------------------------------------------------------- */

const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

const EXCEL_STYLES = {
  titleBanner: {
    font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '0F172A' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  },
  subBanner: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1E293B' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  sectionHeading: {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E2E8F0' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: THIN_BORDER,
  },
  tableHeader: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '1E293B' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: {
      top: { style: 'thin', color: { rgb: '334155' } },
      bottom: { style: 'medium', color: { rgb: '0F172A' } },
      left: { style: 'thin', color: { rgb: '334155' } },
      right: { style: 'thin', color: { rgb: '334155' } },
    },
  },
  breakHeader: {
    font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '713F12' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FEF08A' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  dayCell: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: THIN_BORDER,
  },
  regularSlot: {
    font: { name: 'Calibri', sz: 9.5, color: { rgb: '0F172A' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  periodLockSlot: {
    font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '1E1B4B' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E0E7FF' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: {
      top: { style: 'thin', color: { rgb: '818CF8' } },
      bottom: { style: 'thin', color: { rgb: '818CF8' } },
      left: { style: 'thin', color: { rgb: '818CF8' } },
      right: { style: 'thin', color: { rgb: '818CF8' } },
    },
  },
  classTeacherSlot: {
    font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '064E3B' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'D1FAE5' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  pinnedSlot: {
    font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '78350F' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FEF3C7' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  breakCell: {
    font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '854D0E' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FEF9C3' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  prayerCell: {
    font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '0369A1' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E0F2FE' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  freeSlot: {
    font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '64748B' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
  },
  unavailableSlot: {
    font: { name: 'Calibri', sz: 8.5, italic: true, color: { rgb: '475569' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E2E8F0' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
  },
  halfDayOffSlot: {
    font: { name: 'Calibri', sz: 8.5, italic: true, color: { rgb: '94A3B8' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  totalRow: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'E2E8F0' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  legendCellLeft: {
    font: { name: 'Calibri', sz: 9.5, color: { rgb: '0F172A' } },
    alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
    border: THIN_BORDER,
  },
  legendCellCenter: {
    font: { name: 'Calibri', sz: 9.5, color: { rgb: '0F172A' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
  },
};

function styleForTimetableSlot(slot: TimetableSlot | null): Record<string, unknown> {
  if (!slot) return EXCEL_STYLES.freeSlot;
  if (slot.lockedBy === 'period_lock') return EXCEL_STYLES.periodLockSlot;
  if (slot.lockedBy === 'class_teacher_p1') return EXCEL_STYLES.classTeacherSlot;
  if (slot.lockedBy === 'pinned_first' || slot.lockedBy === 'pinned_last') {
    return EXCEL_STYLES.pinnedSlot;
  }
  return EXCEL_STYLES.regularSlot;
}

function getClassLegend(
  config: TimetableConfig,
  timetable: GeneratedTimetable,
  cls: string
): Array<{ subject: string; teacherName: string; periods: number; isLocked: boolean }> {
  const map = new Map<
    string,
    { subject: string; teacherName: string; periods: number; isLocked: boolean }
  >();
  for (const day of timetable.days) {
    const row = timetable.classGrid[cls]?.[day] ?? [];
    for (const slot of row) {
      if (!slot) continue;
      const key = `${slot.subject}::${slot.teacherName}`;
      const existing = map.get(key);
      if (existing) {
        existing.periods += 1;
        if (slot.lockedBy === 'period_lock') existing.isLocked = true;
      } else {
        map.set(key, {
          subject: slot.subject,
          teacherName: slot.teacherName,
          periods: 1,
          isLocked: slot.lockedBy === 'period_lock',
        });
      }
    }
  }
  // Ensure any assigned class teacher is clear
  const list = Array.from(map.values()).sort((a, b) => {
    if (a.isLocked !== b.isLocked) return a.isLocked ? 1 : -1;
    return b.periods - a.periods || a.subject.localeCompare(b.subject);
  });
  void config;
  return list;
}

/* -------------------------------------------------------------------------- */
/* 1A. CLASS-WISE EXCEL EXPORT (MULTI-SHEET: MASTER OVERVIEW + 1/CLASS)       */
/* -------------------------------------------------------------------------- */

export function exportClassWiseExcel(
  config: TimetableConfig,
  timetable: GeneratedTimetable
): string {
  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();
  const cols = buildScheduleColumns(timetable.periodsPerDay, config);
  const teacherMap = new Map(config.teachers.map((t) => [t.id, t]));
  const totalCols = 1 + cols.length;
  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // 1. MASTER OVERVIEW SHEET
  const masterRows: Array<Array<{ v: string | number; s: Record<string, unknown> }>> = [];
  const masterMerges: XLSX.Range[] = [];

  masterRows.push([
    { v: `${config.schoolName.toUpperCase()} — MASTER CLASS TIMETABLE OVERVIEW`, s: EXCEL_STYLES.titleBanner },
    ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.titleBanner })),
  ]);
  masterMerges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } });

  masterRows.push([
    {
      v: `Classes: ${timetable.classes.length}  |  Working Days: ${timetable.days.length}  |  Max Periods/Day: ${timetable.periodsPerDay}  |  Locked Activity Rules: ${config.periodLocks.length}  |  Generated: ${generatedDate}`,
      s: EXCEL_STYLES.subBanner,
    },
    ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.subBanner })),
  ]);
  masterMerges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } });

  masterRows.push([]); // Blank spacer

  // Summary Table of All Classes
  masterRows.push([
    { v: 'Class', s: EXCEL_STYLES.tableHeader },
    { v: 'Class Teacher', s: EXCEL_STYLES.tableHeader },
    { v: 'Filled Periods', s: EXCEL_STYLES.tableHeader },
    { v: 'Locked Slots', s: EXCEL_STYLES.tableHeader },
    { v: 'Free / Library', s: EXCEL_STYLES.tableHeader },
    { v: 'Total Weekly Slots', s: EXCEL_STYLES.tableHeader },
    ...Array.from({ length: Math.max(0, totalCols - 6) }, () => ({
      v: '',
      s: EXCEL_STYLES.tableHeader,
    })),
  ]);

  const slotsPerClass = timetable.days.reduce(
    (sum, day) => sum + getActivePeriodCountForDay(config, day),
    0
  );
  for (const cls of timetable.classes) {
    let filled = 0;
    let locked = 0;
    for (const day of timetable.days) {
      const activeCount = getActivePeriodCountForDay(config, day);
      const row = timetable.classGrid[cls]?.[day] ?? [];
      for (let p = 0; p < activeCount; p++) {
        const cell = row[p];
        if (cell) {
          filled += 1;
          if (cell.lockedBy === 'period_lock') locked += 1;
        }
      }
    }
    const ctId = config.classTeachers[cls];
    const ctName = ctId ? teacherMap.get(ctId)?.name ?? '—' : 'Not Assigned';

    masterRows.push([
      { v: cls, s: EXCEL_STYLES.dayCell },
      { v: ctName, s: EXCEL_STYLES.legendCellLeft },
      { v: filled, s: EXCEL_STYLES.legendCellCenter },
      { v: locked, s: locked > 0 ? EXCEL_STYLES.periodLockSlot : EXCEL_STYLES.legendCellCenter },
      { v: Math.max(0, slotsPerClass - filled), s: EXCEL_STYLES.legendCellCenter },
      { v: slotsPerClass, s: EXCEL_STYLES.legendCellCenter },
    ]);
  }

  masterRows.push([]); // Blank spacer

  // Compact Master All-Classes Grid (Day × Class Matrix)
  for (const cls of timetable.classes) {
    const ctId = config.classTeachers[cls];
    const ctName = ctId ? teacherMap.get(ctId)?.name ?? '—' : '—';
    const headingRowIdx = masterRows.length;
    masterRows.push([
      { v: `${cls}  (Class Teacher: ${ctName})`, s: EXCEL_STYLES.sectionHeading },
      ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.sectionHeading })),
    ]);
    masterMerges.push({ s: { r: headingRowIdx, c: 0 }, e: { r: headingRowIdx, c: totalCols - 1 } });

    masterRows.push([
      { v: 'Day', s: EXCEL_STYLES.tableHeader },
      ...cols.map((col) =>
        col.type === 'break'
          ? {
              v: `${col.shortLabel}\n${col.timeRange}`,
              s: col.isPrayer ? EXCEL_STYLES.prayerCell : EXCEL_STYLES.breakHeader,
            }
          : { v: `${col.shortLabel}\n${col.timeRange}`, s: EXCEL_STYLES.tableHeader }
      ),
    ]);

    for (const day of timetable.days) {
      const daySlots = timetable.classGrid[cls]?.[day] ?? [];
      const activeCount = getActivePeriodCountForDay(config, day);
      const isAlt = isAlternateDayProfile(config, day);
      masterRows.push([
        { v: getDayRowLabel(config, day, false), s: EXCEL_STYLES.dayCell },
        ...cols.map((col) => {
          if (col.type === 'break') {
            return {
              v: col.shortLabel,
              s: col.isPrayer ? EXCEL_STYLES.prayerCell : EXCEL_STYLES.breakCell,
            };
          }
          if (col.periodIndex >= activeCount) {
            return { v: 'HALF-DAY OFF', s: EXCEL_STYLES.halfDayOffSlot };
          }
          const cell = daySlots[col.periodIndex] ?? null;
          const dayEv = isAlt ? getPeriodEventForDay(config, day, col.periodIndex) : null;
          const timeNote = dayEv ? `\n(${formatCompactTimeRange(dayEv.startTime, dayEv.endTime)})` : '';
          if (!cell) return { v: `Free${timeNote}`, s: EXCEL_STYLES.freeSlot };
          const text =
            cell.lockedBy === 'period_lock'
              ? `${cell.subject}\n${cell.teacherName}\n[LOCKED]${timeNote}`
              : `${cell.subject}\n${cell.teacherName}${timeNote}`;
          return { v: text, s: styleForTimetableSlot(cell) };
        }),
      ]);
    }
    masterRows.push([]);
  }

  const wsMaster = XLSX.utils.aoa_to_sheet(masterRows);
  wsMaster['!merges'] = masterMerges;
  wsMaster['!cols'] = [
    { wch: 20 },
    ...cols.map((col) => ({ wch: col.type === 'break' ? 13 : 20 })),
  ];
  wsMaster['!rows'] = masterRows.map((_, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (idx === 1) return { hpt: 20 };
    return { hpt: 36 };
  });
  XLSX.utils.book_append_sheet(
    wb,
    wsMaster,
    makeUniqueSheetName('Master Overview', usedSheetNames)
  );

  // 2. ONE DEDICATED WORKSHEET PER CLASS
  for (const cls of timetable.classes) {
    const ctId = config.classTeachers[cls];
    const ctName = ctId ? teacherMap.get(ctId)?.name ?? 'Not Assigned' : 'Not Assigned';
    const sheetRows: Array<Array<{ v: string | number; s: Record<string, unknown> }>> = [];
    const merges: XLSX.Range[] = [];

    sheetRows.push([
      { v: `${config.schoolName.toUpperCase()}`, s: EXCEL_STYLES.titleBanner },
      ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.titleBanner })),
    ]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } });

    sheetRows.push([
      {
        v: `CLASS TIMETABLE: ${cls}   |   Class Teacher: ${ctName}   |   Generated: ${generatedDate}`,
        s: EXCEL_STYLES.subBanner,
      },
      ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.subBanner })),
    ]);
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } });

    sheetRows.push([]);

    // Header Row
    sheetRows.push([
      { v: 'Day', s: EXCEL_STYLES.tableHeader },
      ...cols.map((col) =>
        col.type === 'break'
          ? {
              v: `${col.label}\n${col.timeRange}`,
              s: col.isPrayer ? EXCEL_STYLES.prayerCell : EXCEL_STYLES.breakHeader,
            }
          : { v: `${col.shortLabel}\n${col.timeRange}`, s: EXCEL_STYLES.tableHeader }
      ),
    ]);

    // Days as Rows
    for (const day of timetable.days) {
      const daySlots = timetable.classGrid[cls]?.[day] ?? [];
      const activeCount = getActivePeriodCountForDay(config, day);
      const isAlt = isAlternateDayProfile(config, day);
      sheetRows.push([
        { v: getDayRowLabel(config, day, true), s: EXCEL_STYLES.dayCell },
        ...cols.map((col) => {
          if (col.type === 'break') {
            return {
              v: col.label,
              s: col.isPrayer ? EXCEL_STYLES.prayerCell : EXCEL_STYLES.breakCell,
            };
          }
          if (col.periodIndex >= activeCount) {
            return { v: 'HALF-DAY OFF', s: EXCEL_STYLES.halfDayOffSlot };
          }
          const cell = daySlots[col.periodIndex] ?? null;
          const dayEv = isAlt ? getPeriodEventForDay(config, day, col.periodIndex) : null;
          const timeNote = dayEv ? `\n(${formatCompactTimeRange(dayEv.startTime, dayEv.endTime)})` : '';
          if (!cell) return { v: `Free / Library${timeNote}`, s: EXCEL_STYLES.freeSlot };
          const tag =
            cell.lockedBy === 'period_lock'
              ? '\n[LOCKED]'
              : cell.lockedBy === 'class_teacher_p1'
              ? '\n(Class Teacher)'
              : '';
          return {
            v: `${cell.subject}\n${cell.teacherName}${tag}${timeNote}`,
            s: styleForTimetableSlot(cell),
          };
        }),
      ]);
    }

    sheetRows.push([]);

    // Color Key Row
    sheetRows.push([
      { v: 'Color Key:', s: EXCEL_STYLES.dayCell },
      { v: 'Locked Activity (Mass Drill / Club)', s: EXCEL_STYLES.periodLockSlot },
      { v: 'Class Teacher P1', s: EXCEL_STYLES.classTeacherSlot },
      { v: 'Pinned First / Last', s: EXCEL_STYLES.pinnedSlot },
      { v: 'Recess / Lunch Break', s: EXCEL_STYLES.breakCell },
    ]);

    sheetRows.push([]);

    // Teacher-Subject Legend
    const legendHeadingRow = sheetRows.length;
    sheetRows.push([
      { v: `TEACHER – SUBJECT LEGEND (${cls})`, s: EXCEL_STYLES.sectionHeading },
      { v: '', s: EXCEL_STYLES.sectionHeading },
      { v: '', s: EXCEL_STYLES.sectionHeading },
      { v: '', s: EXCEL_STYLES.sectionHeading },
    ]);
    merges.push({ s: { r: legendHeadingRow, c: 0 }, e: { r: legendHeadingRow, c: 3 } });

    sheetRows.push([
      { v: 'Subject / Activity', s: EXCEL_STYLES.tableHeader },
      { v: 'Assigned Teacher / Supervisor', s: EXCEL_STYLES.tableHeader },
      { v: 'Periods / Week', s: EXCEL_STYLES.tableHeader },
      { v: 'Slot Type', s: EXCEL_STYLES.tableHeader },
    ]);

    const legend = getClassLegend(config, timetable, cls);
    for (const item of legend) {
      sheetRows.push([
        { v: item.subject, s: EXCEL_STYLES.legendCellLeft },
        { v: item.teacherName, s: EXCEL_STYLES.legendCellLeft },
        { v: item.periods, s: EXCEL_STYLES.legendCellCenter },
        {
          v: item.isLocked ? 'Locked Activity' : 'Regular Curriculum',
          s: item.isLocked ? EXCEL_STYLES.periodLockSlot : EXCEL_STYLES.legendCellCenter,
        },
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws['!merges'] = merges;
    ws['!cols'] = [
      { wch: 22 },
      ...cols.map((col) => ({ wch: col.type === 'break' ? 15 : 22 })),
    ];
    ws['!rows'] = sheetRows.map((_, idx) => {
      if (idx === 0) return { hpt: 28 };
      if (idx === 1) return { hpt: 22 };
      if (idx === 3) return { hpt: 30 };
      if (idx >= 4 && idx < 4 + timetable.days.length) return { hpt: 44 };
      return { hpt: 22 };
    });

    XLSX.utils.book_append_sheet(wb, ws, makeUniqueSheetName(cls, usedSheetNames));
  }

  const filename = `${sanitizeFileSlug(config.schoolName)}_ClassWise_Timetable.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

/* -------------------------------------------------------------------------- */
/* 1B. CLASS-WISE LANDSCAPE A4 PDF EXPORT (1 PAGE PER CLASS + LEGEND)         */
/* -------------------------------------------------------------------------- */

export function exportClassWisePdf(
  config: TimetableConfig,
  timetable: GeneratedTimetable
): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cols = buildScheduleColumns(timetable.periodsPerDay, config);
  const teacherMap = new Map(config.teachers.map((t) => [t.id, t]));
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  timetable.classes.forEach((cls, clsIdx) => {
    if (clsIdx > 0) doc.addPage('a4', 'landscape');

    const ctId = config.classTeachers[cls];
    const ctName = ctId ? teacherMap.get(ctId)?.name ?? 'Not Assigned' : 'Not Assigned';

    // Top Header Band
    doc.setFillColor(15, 23, 42);
    doc.rect(10, 10, pageWidth - 20, 16, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(config.schoolName.toUpperCase(), pageWidth / 2, 16.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `WEEKLY CLASS TIMETABLE  •  ${cls}  •  Class Teacher: ${ctName}`,
      pageWidth / 2,
      22.8,
      { align: 'center' }
    );

    // Table Headers
    const head = [
      [
        'Day',
        ...cols.map((c) => `${c.shortLabel}\n${c.timeRange}`),
      ],
    ];

    // Table Body + Cell Metadata for styling
    const cellMeta: Array<
      Array<'day' | 'break' | 'prayer' | 'period_lock' | 'ct' | 'pin' | 'regular' | 'free' | 'off'>
    > = [];
    const body = timetable.days.map((day) => {
      const daySlots = timetable.classGrid[cls]?.[day] ?? [];
      const activeCount = getActivePeriodCountForDay(config, day);
      const isAlt = isAlternateDayProfile(config, day);
      const rowMeta: Array<
        'day' | 'break' | 'prayer' | 'period_lock' | 'ct' | 'pin' | 'regular' | 'free' | 'off'
      > = ['day'];
      const rowText = [
        getDayRowLabel(config, day, true),
        ...cols.map((col) => {
          if (col.type === 'break') {
            rowMeta.push(col.isPrayer ? 'prayer' : 'break');
            return col.shortLabel;
          }
          if (col.periodIndex >= activeCount) {
            rowMeta.push('off');
            return 'HALF-DAY\nOFF';
          }
          const slot = daySlots[col.periodIndex] ?? null;
          const dayEv = isAlt ? getPeriodEventForDay(config, day, col.periodIndex) : null;
          const timeNote = dayEv ? `\n${formatCompactTimeRange(dayEv.startTime, dayEv.endTime)}` : '';
          if (!slot) {
            rowMeta.push('free');
            return `Free${timeNote}`;
          }
          if (slot.lockedBy === 'period_lock') {
            rowMeta.push('period_lock');
            return `${slot.subject}\n${slot.teacherName}\n[Locked]${timeNote}`;
          }
          if (slot.lockedBy === 'class_teacher_p1') {
            rowMeta.push('ct');
            return `${slot.subject}\n${slot.teacherName}${timeNote}`;
          }
          if (slot.lockedBy === 'pinned_first' || slot.lockedBy === 'pinned_last') {
            rowMeta.push('pin');
            return `${slot.subject}\n${slot.teacherName}${timeNote}`;
          }
          rowMeta.push('regular');
          return `${slot.subject}\n${slot.teacherName}${timeNote}`;
        }),
      ];
      cellMeta.push(rowMeta);
      return rowText;
    });

    autoTable(doc, {
      startY: 29,
      margin: { left: 10, right: 10 },
      head,
      body,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.4,
        cellPadding: 1.8,
        valign: 'middle',
        halign: 'center',
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      columnStyles: {
        0: { cellWidth: 27, halign: 'left', fontStyle: 'bold', fillColor: [248, 250, 252] },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index > 0) {
          const col = cols[data.column.index - 1];
          if (col?.type === 'break') {
            if (col.isPrayer) {
              data.cell.styles.fillColor = [224, 242, 254];
              data.cell.styles.textColor = [3, 105, 161];
            } else {
              data.cell.styles.fillColor = [254, 240, 138];
              data.cell.styles.textColor = [113, 63, 18];
            }
            data.cell.styles.cellWidth = 15;
          }
        }
        if (data.section === 'body') {
          const kind = cellMeta[data.row.index]?.[data.column.index];
          if (kind === 'prayer') {
            data.cell.styles.fillColor = [224, 242, 254];
            data.cell.styles.textColor = [3, 105, 161];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fontSize = 6.8;
          } else if (kind === 'break') {
            data.cell.styles.fillColor = [254, 249, 195];
            data.cell.styles.textColor = [133, 77, 14];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fontSize = 6.8;
          } else if (kind === 'off') {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.textColor = [148, 163, 184];
            data.cell.styles.fontStyle = 'italic';
            data.cell.styles.fontSize = 6.8;
          } else if (kind === 'period_lock') {
            data.cell.styles.fillColor = [224, 231, 255];
            data.cell.styles.textColor = [30, 27, 75];
            data.cell.styles.fontStyle = 'bold';
          } else if (kind === 'ct') {
            data.cell.styles.fillColor = [209, 250, 229];
            data.cell.styles.textColor = [6, 78, 59];
            data.cell.styles.fontStyle = 'bold';
          } else if (kind === 'pin') {
            data.cell.styles.fillColor = [254, 243, 199];
            data.cell.styles.textColor = [120, 53, 15];
            data.cell.styles.fontStyle = 'bold';
          } else if (kind === 'free') {
            data.cell.styles.fillColor = [248, 250, 252];
            data.cell.styles.textColor = [100, 116, 139];
          }
        }
      },
    });

    // Color Key + Teacher-Subject Legend below grid
    const afterTableY =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 130;

    let cursorY = afterTableY + 4;
    doc.setFontSize(7.6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(
      'Color Key:  [Sky] Morning Prayer   |   [Indigo] Locked Period   |   [Green] Class Teacher P1   |   [Amber] Pinned   |   [Yellow] Recess/Lunch   |   [Grey] Half-Day Off',
      10,
      cursorY
    );

    cursorY += 4;
    const legend = getClassLegend(config, timetable, cls);
    // Split legend into 2 side-by-side compact pairs so it fits comfortably on 1 landscape A4 page
    const half = Math.ceil(legend.length / 2);
    const legendRows: string[][] = [];
    for (let i = 0; i < half; i++) {
      const left = legend[i];
      const right = legend[i + half];
      legendRows.push([
        left ? left.subject : '',
        left ? left.teacherName : '',
        left ? String(left.periods) : '',
        right ? right.subject : '',
        right ? right.teacherName : '',
        right ? String(right.periods) : '',
      ]);
    }

    autoTable(doc, {
      startY: cursorY,
      margin: { left: 10, right: 10 },
      head: [
        [
          'Subject / Activity',
          'Teacher / Supervisor',
          'Pds/Wk',
          'Subject / Activity',
          'Teacher / Supervisor',
          'Pds/Wk',
        ],
      ],
      body: legendRows,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 1.5,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      columnStyles: {
        2: { halign: 'center', cellWidth: 16 },
        5: { halign: 'center', cellWidth: 16 },
      },
    });

    // Footer Signature & Metadata
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Generated: ${generatedDate}  •  Class ${clsIdx + 1} of ${timetable.classes.length}`, 10, pageHeight - 8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Signature of Head Master / Principal', pageWidth - 10, pageHeight - 8, {
      align: 'right',
    });
  });

  const filename = `${sanitizeFileSlug(config.schoolName)}_ClassWise_Timetable.pdf`;
  doc.save(filename);
  return filename;
}

/* -------------------------------------------------------------------------- */
/* 2A. TEACHER-WISE EXCEL EXPORT (WORKLOAD SUMMARY + 1 SHEET PER TEACHER)     */
/* -------------------------------------------------------------------------- */

function getTeacherStats(
  config: TimetableConfig,
  timetable: GeneratedTimetable,
  teacherId: string
) {
  const teacher = config.teachers.find((t) => t.id === teacherId);
  let assigned = 0;
  let free = 0;
  let unavailable = 0;
  const classesSet = new Set<string>();
  const dayCounts: Record<DayId, number> = {} as Record<DayId, number>;

  for (const day of timetable.days) {
    let dayAssigned = 0;
    const row = timetable.teacherGrid[teacherId]?.[day] ?? [];
    const activeCount = getActivePeriodCountForDay(config, day);
    for (let p = 0; p < activeCount; p++) {
      const slot = row[p] ?? null;
      if (slot) {
        assigned += 1;
        dayAssigned += 1;
        classesSet.add(slot.className);
      } else if (teacher && !isTeacherAvailableAt(teacher, day, p)) {
        unavailable += 1;
      } else {
        free += 1;
      }
    }
    dayCounts[day] = dayAssigned;
  }

  const homeroomClass =
    Object.entries(config.classTeachers).find(([, tid]) => tid === teacherId)?.[0] ?? '—';

  return {
    assigned,
    free,
    unavailable,
    homeroomClass,
    classesTaught: Array.from(classesSet),
    dayCounts,
  };
}

export function exportTeacherWiseExcel(
  config: TimetableConfig,
  timetable: GeneratedTimetable
): string {
  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();
  const cols = buildScheduleColumns(timetable.periodsPerDay, config);
  const totalCols = 1 + cols.length;
  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // 1. WORKLOAD SUMMARY SHEET
  const summaryRows: Array<Array<{ v: string | number; s: Record<string, unknown> }>> = [];
  const summaryColCount = 9;
  summaryRows.push([
    {
      v: `${config.schoolName.toUpperCase()} — TEACHER WORKLOAD SUMMARY`,
      s: EXCEL_STYLES.titleBanner,
    },
    ...Array.from({ length: summaryColCount - 1 }, () => ({ v: '', s: EXCEL_STYLES.titleBanner })),
  ]);
  summaryRows.push([
    {
      v: `Total Faculty: ${config.teachers.length}  |  Working Days: ${timetable.days.length}  |  Periods/Day: ${timetable.periodsPerDay}  |  Generated: ${generatedDate}`,
      s: EXCEL_STYLES.subBanner,
    },
    ...Array.from({ length: summaryColCount - 1 }, () => ({ v: '', s: EXCEL_STYLES.subBanner })),
  ]);
  summaryRows.push([]);
  summaryRows.push([
    { v: 'Sl.', s: EXCEL_STYLES.tableHeader },
    { v: 'Teacher Name', s: EXCEL_STYLES.tableHeader },
    { v: 'Primary Subject', s: EXCEL_STYLES.tableHeader },
    { v: 'Class Teacher Of', s: EXCEL_STYLES.tableHeader },
    { v: 'Assigned / Week', s: EXCEL_STYLES.tableHeader },
    { v: 'Max Weekly Limit', s: EXCEL_STYLES.tableHeader },
    { v: 'Free Periods', s: EXCEL_STYLES.tableHeader },
    { v: 'Unavailable', s: EXCEL_STYLES.tableHeader },
    { v: 'Classes Taught', s: EXCEL_STYLES.tableHeader },
  ]);

  let grandAssigned = 0;
  let grandLimit = 0;
  let grandFree = 0;
  let grandUnavail = 0;

  config.teachers.forEach((teacher, idx) => {
    const stats = getTeacherStats(config, timetable, teacher.id);
    grandAssigned += stats.assigned;
    grandLimit += teacher.maxWeeklyPeriods;
    grandFree += stats.free;
    grandUnavail += stats.unavailable;

    summaryRows.push([
      { v: idx + 1, s: EXCEL_STYLES.legendCellCenter },
      { v: teacher.name, s: EXCEL_STYLES.dayCell },
      { v: teacher.subject, s: EXCEL_STYLES.legendCellLeft },
      {
        v: stats.homeroomClass,
        s:
          stats.homeroomClass !== '—'
            ? EXCEL_STYLES.classTeacherSlot
            : EXCEL_STYLES.legendCellCenter,
      },
      { v: stats.assigned, s: EXCEL_STYLES.legendCellCenter },
      { v: teacher.maxWeeklyPeriods, s: EXCEL_STYLES.legendCellCenter },
      { v: stats.free, s: EXCEL_STYLES.freeSlot },
      { v: stats.unavailable, s: EXCEL_STYLES.legendCellCenter },
      { v: stats.classesTaught.join(', ') || '—', s: EXCEL_STYLES.legendCellLeft },
    ]);
  });

  summaryRows.push([
    { v: '', s: EXCEL_STYLES.totalRow },
    { v: 'TOTAL SCHOOL WORKLOAD', s: EXCEL_STYLES.totalRow },
    { v: `${config.teachers.length} Teachers`, s: EXCEL_STYLES.totalRow },
    { v: '—', s: EXCEL_STYLES.totalRow },
    { v: grandAssigned, s: EXCEL_STYLES.totalRow },
    { v: grandLimit, s: EXCEL_STYLES.totalRow },
    { v: grandFree, s: EXCEL_STYLES.totalRow },
    { v: grandUnavail, s: EXCEL_STYLES.totalRow },
    { v: `${timetable.classes.length} Classes`, s: EXCEL_STYLES.totalRow },
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: summaryColCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: summaryColCount - 1 } },
  ];
  wsSummary['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 20 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
    { wch: 14 },
    { wch: 13 },
    { wch: 30 },
  ];
  wsSummary['!rows'] = summaryRows.map((_, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (idx === 1) return { hpt: 20 };
    if (idx === 3) return { hpt: 26 };
    return { hpt: 22 };
  });
  XLSX.utils.book_append_sheet(
    wb,
    wsSummary,
    makeUniqueSheetName('Workload Summary', usedSheetNames)
  );

  // 2. INDIVIDUAL SHEET PER TEACHER
  for (const teacher of config.teachers) {
    const stats = getTeacherStats(config, timetable, teacher.id);
    const rows: Array<Array<{ v: string | number; s: Record<string, unknown> }>> = [];

    rows.push([
      { v: `${config.schoolName.toUpperCase()}`, s: EXCEL_STYLES.titleBanner },
      ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.titleBanner })),
    ]);
    rows.push([
      {
        v: `TEACHER SCHEDULE: ${teacher.name} (${teacher.subject})  |  Class Teacher: ${stats.homeroomClass}  |  Weekly Load: ${stats.assigned}/${teacher.maxWeeklyPeriods} Periods  |  Free: ${stats.free}`,
        s: EXCEL_STYLES.subBanner,
      },
      ...Array.from({ length: totalCols - 1 }, () => ({ v: '', s: EXCEL_STYLES.subBanner })),
    ]);
    rows.push([]);

    rows.push([
      { v: 'Day', s: EXCEL_STYLES.tableHeader },
      ...cols.map((col) =>
        col.type === 'break'
          ? {
              v: `${col.label}\n${col.timeRange}`,
              s: col.isPrayer ? EXCEL_STYLES.prayerCell : EXCEL_STYLES.breakHeader,
            }
          : { v: `${col.shortLabel}\n${col.timeRange}`, s: EXCEL_STYLES.tableHeader }
      ),
    ]);

    for (const day of timetable.days) {
      const daySlots = timetable.teacherGrid[teacher.id]?.[day] ?? [];
      const activeCount = getActivePeriodCountForDay(config, day);
      const isAlt = isAlternateDayProfile(config, day);
      rows.push([
        {
          v: `${getDayRowLabel(config, day, true)} [${stats.dayCounts[day] ?? 0}]`,
          s: EXCEL_STYLES.dayCell,
        },
        ...cols.map((col) => {
          if (col.type === 'break') {
            return {
              v: col.label,
              s: col.isPrayer ? EXCEL_STYLES.prayerCell : EXCEL_STYLES.breakCell,
            };
          }
          if (col.periodIndex >= activeCount) {
            return { v: 'HALF-DAY OFF', s: EXCEL_STYLES.halfDayOffSlot };
          }
          const slot = daySlots[col.periodIndex] ?? null;
          const dayEv = isAlt ? getPeriodEventForDay(config, day, col.periodIndex) : null;
          const timeNote = dayEv ? `\n(${formatCompactTimeRange(dayEv.startTime, dayEv.endTime)})` : '';
          if (slot) {
            return {
              v: `${slot.className}\n${slot.subject}${timeNote}`,
              s: styleForTimetableSlot(slot),
            };
          }
          if (!isTeacherAvailableAt(teacher, day, col.periodIndex)) {
            return { v: 'UNAVAILABLE', s: EXCEL_STYLES.unavailableSlot };
          }
          return { v: `FREE${timeNote}`, s: EXCEL_STYLES.freeSlot };
        }),
      ]);
    }

    rows.push([]);
    rows.push([
      { v: 'Weekly Summary:', s: EXCEL_STYLES.totalRow },
      { v: `Assigned: ${stats.assigned} Periods`, s: EXCEL_STYLES.classTeacherSlot },
      { v: `Free: ${stats.free} Periods`, s: EXCEL_STYLES.freeSlot },
      { v: `Max Limit: ${teacher.maxWeeklyPeriods}`, s: EXCEL_STYLES.legendCellCenter },
      { v: `Classes: ${stats.classesTaught.join(', ') || '—'}`, s: EXCEL_STYLES.legendCellLeft },
    ]);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } },
    ];
    ws['!cols'] = [
      { wch: 22 },
      ...cols.map((col) => ({ wch: col.type === 'break' ? 14 : 20 })),
    ];
    ws['!rows'] = rows.map((_, idx) => {
      if (idx === 0) return { hpt: 28 };
      if (idx === 1) return { hpt: 22 };
      if (idx === 3) return { hpt: 30 };
      if (idx >= 4 && idx < 4 + timetable.days.length) return { hpt: 42 };
      return { hpt: 24 };
    });

    XLSX.utils.book_append_sheet(wb, ws, makeUniqueSheetName(teacher.name, usedSheetNames));
  }

  const filename = `${sanitizeFileSlug(config.schoolName)}_TeacherWise_Timetable.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

/* -------------------------------------------------------------------------- */
/* 2B. TEACHER-WISE LANDSCAPE A4 PDF EXPORT (SUMMARY + 1 PAGE PER TEACHER)    */
/* -------------------------------------------------------------------------- */

export function exportTeacherWisePdf(
  config: TimetableConfig,
  timetable: GeneratedTimetable
): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cols = buildScheduleColumns(timetable.periodsPerDay, config);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // PAGE 1: MASTER FACULTY WORKLOAD SUMMARY
  doc.setFillColor(15, 23, 42);
  doc.rect(10, 10, pageWidth - 20, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(config.schoolName.toUpperCase(), pageWidth / 2, 16.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `FACULTY WEEKLY WORKLOAD SUMMARY  •  ${config.teachers.length} Teachers  •  Generated: ${generatedDate}`,
    pageWidth / 2,
    22.8,
    { align: 'center' }
  );

  const summaryBody = config.teachers.map((t, idx) => {
    const s = getTeacherStats(config, timetable, t.id);
    return [
      String(idx + 1),
      t.name,
      t.subject,
      s.homeroomClass,
      String(s.assigned),
      String(t.maxWeeklyPeriods),
      String(s.free),
      s.classesTaught.join(', ') || '—',
    ];
  });

  autoTable(doc, {
    startY: 30,
    margin: { left: 10, right: 10 },
    head: [
      [
        'Sl.',
        'Teacher Name',
        'Primary Subject',
        'Class Teacher',
        'Assigned',
        'Max Limit',
        'Free',
        'Classes Taught',
      ],
    ],
    body: summaryBody,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.2,
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      4: { halign: 'center', fontStyle: 'bold', cellWidth: 20 },
      5: { halign: 'center', cellWidth: 20 },
      6: { halign: 'center', cellWidth: 18 },
    },
  });

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Individual staff timetables follow on subsequent pages (1 teacher per page).', 10, pageHeight - 8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Signature of Head Master / Principal', pageWidth - 10, pageHeight - 8, {
    align: 'right',
  });

  // SUBSEQUENT PAGES: ONE DEDICATED LANDSCAPE A4 PAGE PER TEACHER
  config.teachers.forEach((teacher, tIdx) => {
    doc.addPage('a4', 'landscape');
    const stats = getTeacherStats(config, timetable, teacher.id);

    // Header Band
    doc.setFillColor(15, 23, 42);
    doc.rect(10, 10, pageWidth - 20, 17, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.text(config.schoolName.toUpperCase(), pageWidth / 2, 16, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `INDIVIDUAL STAFF TIMETABLE  •  ${teacher.name} (${teacher.subject})  •  Class Teacher: ${stats.homeroomClass}`,
      pageWidth / 2,
      22.5,
      { align: 'center' }
    );

    // Workload Metric Strip
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(10, 29, pageWidth - 20, 9, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Total Assigned: ${stats.assigned} / ${teacher.maxWeeklyPeriods} periods/week    |    Free Periods: ${stats.free}    |    Classes: ${stats.classesTaught.join(', ') || 'None'}`,
      pageWidth / 2,
      34.8,
      { align: 'center' }
    );

    const head = [
      [
        'Day',
        ...cols.map((c) =>
          c.type === 'break'
            ? `${c.shortLabel}\n${c.timeRange}`
            : `${c.shortLabel}\n${c.timeRange}`
        ),
        'Day\nTotal',
      ],
    ];

    const cellMeta: Array<
      Array<
        'day' | 'break' | 'prayer' | 'period_lock' | 'ct' | 'regular' | 'free' | 'unavail' | 'off' | 'total'
      >
    > = [];

    const body = timetable.days.map((day) => {
      const daySlots = timetable.teacherGrid[teacher.id]?.[day] ?? [];
      const activeCount = getActivePeriodCountForDay(config, day);
      const isAlt = isAlternateDayProfile(config, day);
      const rowMeta: Array<
        'day' | 'break' | 'prayer' | 'period_lock' | 'ct' | 'regular' | 'free' | 'unavail' | 'off' | 'total'
      > = ['day'];

      const row = [
        getDayRowLabel(config, day, true),
        ...cols.map((col) => {
          if (col.type === 'break') {
            rowMeta.push(col.isPrayer ? 'prayer' : 'break');
            return col.shortLabel;
          }
          if (col.periodIndex >= activeCount) {
            rowMeta.push('off');
            return 'HALF-DAY\nOFF';
          }
          const slot = daySlots[col.periodIndex] ?? null;
          const dayEv = isAlt ? getPeriodEventForDay(config, day, col.periodIndex) : null;
          const timeNote = dayEv ? `\n${formatCompactTimeRange(dayEv.startTime, dayEv.endTime)}` : '';
          if (slot) {
            if (slot.lockedBy === 'period_lock') rowMeta.push('period_lock');
            else if (slot.lockedBy === 'class_teacher_p1') rowMeta.push('ct');
            else rowMeta.push('regular');
            return `${slot.className}\n${slot.subject}${timeNote}`;
          }
          if (!isTeacherAvailableAt(teacher, day, col.periodIndex)) {
            rowMeta.push('unavail');
            return 'UNAVAIL';
          }
          rowMeta.push('free');
          return `FREE${timeNote}`;
        }),
        String(stats.dayCounts[day] ?? 0),
      ];
      rowMeta.push('total');
      cellMeta.push(rowMeta);
      return row;
    });

    autoTable(doc, {
      startY: 41,
      margin: { left: 10, right: 10 },
      head,
      body,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 2.1,
        valign: 'middle',
        halign: 'center',
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.6,
      },
      columnStyles: {
        0: { cellWidth: 27, halign: 'left', fontStyle: 'bold', fillColor: [248, 250, 252] },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index > 0 && data.column.index <= cols.length) {
          const col = cols[data.column.index - 1];
          if (col?.type === 'break') {
            if (col.isPrayer) {
              data.cell.styles.fillColor = [224, 242, 254];
              data.cell.styles.textColor = [3, 105, 161];
            } else {
              data.cell.styles.fillColor = [254, 240, 138];
              data.cell.styles.textColor = [113, 63, 18];
            }
            data.cell.styles.cellWidth = 15;
          }
        }
        if (data.section === 'body') {
          const kind = cellMeta[data.row.index]?.[data.column.index];
          if (kind === 'prayer') {
            data.cell.styles.fillColor = [224, 242, 254];
            data.cell.styles.textColor = [3, 105, 161];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fontSize = 6.8;
          } else if (kind === 'break') {
            data.cell.styles.fillColor = [254, 249, 195];
            data.cell.styles.textColor = [133, 77, 14];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fontSize = 6.8;
          } else if (kind === 'off') {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.textColor = [148, 163, 184];
            data.cell.styles.fontStyle = 'italic';
            data.cell.styles.fontSize = 6.8;
          } else if (kind === 'period_lock') {
            data.cell.styles.fillColor = [224, 231, 255];
            data.cell.styles.textColor = [30, 27, 75];
            data.cell.styles.fontStyle = 'bold';
          } else if (kind === 'ct') {
            data.cell.styles.fillColor = [209, 250, 229];
            data.cell.styles.textColor = [6, 78, 59];
            data.cell.styles.fontStyle = 'bold';
          } else if (kind === 'regular') {
            data.cell.styles.fillColor = [255, 255, 255];
            data.cell.styles.fontStyle = 'bold';
          } else if (kind === 'free') {
            data.cell.styles.fillColor = [248, 250, 252];
            data.cell.styles.textColor = [100, 116, 139];
          } else if (kind === 'unavail') {
            data.cell.styles.fillColor = [226, 232, 240];
            data.cell.styles.textColor = [71, 85, 105];
          } else if (kind === 'total') {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });

    // Staff Receipt & Head Master Signature Footer
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Staff Copy (${tIdx + 1} of ${config.teachers.length})  •  Generated: ${generatedDate}`,
      10,
      pageHeight - 16
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Signature of Teacher (${teacher.name})`, 10, pageHeight - 8);
    doc.text('Signature of Head Master / Principal', pageWidth - 10, pageHeight - 8, {
      align: 'right',
    });
  });

  const filename = `${sanitizeFileSlug(config.schoolName)}_TeacherWise_Timetable.pdf`;
  doc.save(filename);
  return filename;
}
