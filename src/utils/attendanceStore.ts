import * as XLSX from 'xlsx-js-style';
import type {
  AttendanceDailyRecord,
  AttendanceFollowUpNotification,
  AttendanceNotificationChannel,
  AttendanceStatus,
  AttendanceStudentEntry,
  Language,
  OmrClassSection,
  StudentAttendanceSummary,
} from '../types';
import {
  broadcastEcosystemSync,
  syncTodayManualAttendanceToMdm,
} from './schoolMasterSync';

const STORAGE_KEY_ATTENDANCE_RECORDS = 'sahayata_hub_attendance_records_v1';
const STORAGE_KEY_ATTENDANCE_NOTIFICATIONS = 'sahayata_hub_attendance_notifications_v1';

export const LOW_ATTENDANCE_THRESHOLD = 75;

export function formatIsoDateLocal(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayIsoDate(): string {
  return formatIsoDateLocal(new Date());
}

export function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const dt = parseIsoDateLocal(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return formatIsoDateLocal(dt);
}

export function formatShortDateLabel(iso: string, lang: Language = 'en'): string {
  const dt = parseIsoDateLocal(iso);
  return dt.toLocaleDateString(lang === 'or' ? 'or-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatLongDateLabel(iso: string, lang: Language = 'en'): string {
  const dt = parseIsoDateLocal(iso);
  return dt.toLocaleDateString(lang === 'or' ? 'or-IN' : 'en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Returns the latest `schoolDayCount` non-Sunday dates ending on or before `endDateIso`,
 * ordered chronologically (oldest -> newest).
 */
export function getRecentSchoolDates(endDateIso: string, schoolDayCount: number): string[] {
  const dates: string[] = [];
  let cursor = parseIsoDateLocal(endDateIso);
  let safety = 0;
  while (dates.length < schoolDayCount && safety < schoolDayCount * 3) {
    if (cursor.getDay() !== 0) {
      dates.push(formatIsoDateLocal(cursor));
    }
    cursor.setDate(cursor.getDate() - 1);
    safety++;
  }
  return dates.reverse();
}

export function makeAttendanceRecordId(classId: string, date: string): string {
  const safeClass = classId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100) || 'cls';
  return `${safeClass}_${date}`;
}

export function makeAutoNotificationId(studentId: string, classId: string): string {
  const safeClass = classId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'cls';
  const safeStu = studentId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60) || 'stu';
  return `auto_${safeClass}_${safeStu}`;
}

export function computeRecordTotals(entries: AttendanceStudentEntry[]): {
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  totalStudents: number;
  attendanceRate: number;
} {
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;

  for (const e of entries) {
    if (e.status === 'PRESENT') presentCount++;
    else if (e.status === 'LATE') lateCount++;
    else if (e.status === 'EXCUSED') excusedCount++;
    else absentCount++;
  }

  const totalStudents = entries.length;
  const attended = presentCount + lateCount;
  const attendanceRate =
    totalStudents > 0 ? Math.round((attended / totalStudents) * 1000) / 10 : 0;

  return {
    presentCount,
    absentCount,
    lateCount,
    excusedCount,
    totalStudents,
    attendanceRate,
  };
}

export function buildDailyRecordFromEntries(
  cls: Pick<OmrClassSection, 'id' | 'className' | 'section'>,
  date: string,
  entries: AttendanceStudentEntry[]
): AttendanceDailyRecord {
  const totals = computeRecordTotals(entries);
  return {
    id: makeAttendanceRecordId(cls.id, date),
    classId: cls.id,
    grade: cls.className.trim(),
    section: cls.section.trim() || 'A',
    date,
    entries,
    ...totals,
    updatedAt: new Date().toISOString(),
  };
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * Generates a realistic 14-school-day attendance history tied to the teacher's saved class rosters,
 * including a small realistic set of chronically absent students (< 75%) so D3 trend charts and
 * automatic follow-up notifications are immediately actionable on first load.
 */
export function buildStarterAttendanceRecords(
  rosters: OmrClassSection[],
  endDateIso: string = getTodayIsoDate()
): AttendanceDailyRecord[] {
  const dates = getRecentSchoolDates(endDateIso, 14);
  const records: AttendanceDailyRecord[] = [];

  for (const cls of rosters) {
    dates.forEach((date, dayIdx) => {
      // Simulate realistic weekday fluctuations (e.g., slight Monday/Saturday dips)
      const dayOfWeek = parseIsoDateLocal(date).getDay();
      const dayDip = dayOfWeek === 6 ? 0.05 : dayOfWeek === 1 ? 0.03 : 0;
      const weatherDip = dayIdx === 4 || dayIdx === 9 ? 0.06 : 0;

      const entries: AttendanceStudentEntry[] = cls.students.map((stu, stuIdx) => {
        // Assign realistic baseline reliability; ~20% of students are genuinely at-risk (< 75%)
        const isAtRiskProfile =
          (cls.id === 'cls-10-a' && (stuIdx === 3 || stuIdx === 7)) ||
          (cls.id === 'cls-10-b' && stuIdx === 2) ||
          (cls.id === 'cls-9-a' && stuIdx === 3) ||
          (!['cls-10-a', 'cls-10-b', 'cls-9-a'].includes(cls.id) && stuIdx % 6 === 3);

        const isBorderlineProfile =
          (cls.id === 'cls-10-a' && stuIdx === 5) ||
          (cls.id === 'cls-10-b' && stuIdx === 4);

        const r = deterministicHash(`${cls.id}:${stu.id}:${date}`);
        let status: AttendanceStatus = 'PRESENT';

        if (isAtRiskProfile) {
          // Roughly 58–68% attendance -> reliably flagged < 75%
          if (r < 0.31 + dayDip) status = 'ABSENT';
          else if (r < 0.37 + dayDip) status = 'EXCUSED';
          else if (r < 0.45 + dayDip) status = 'LATE';
          else status = 'PRESENT';
        } else if (isBorderlineProfile) {
          // Roughly 76–82% attendance
          if (r < 0.16 + dayDip) status = 'ABSENT';
          else if (r < 0.21 + dayDip) status = 'EXCUSED';
          else if (r < 0.28 + dayDip) status = 'LATE';
          else status = 'PRESENT';
        } else {
          // Strong attendance: 88–100%
          if (r < 0.05 + dayDip + weatherDip) status = 'ABSENT';
          else if (r < 0.08 + dayDip + weatherDip) status = 'EXCUSED';
          else if (r < 0.13 + dayDip) status = 'LATE';
          else status = 'PRESENT';
        }

        return {
          studentId: stu.id,
          rollNumber: stu.rollNumber,
          studentName: stu.name,
          guardianName: stu.guardianName,
          status,
        };
      });

      records.push(buildDailyRecordFromEntries(cls, date, entries));
    });
  }

  return records;
}

export function buildFollowUpMessage(
  summary: Pick<
    StudentAttendanceSummary,
    'studentName' | 'guardianName' | 'grade' | 'section' | 'attendancePercent' | 'daysPresent' | 'totalDays'
  >,
  lang: Language
): string {
  const guardian = summary.guardianName?.trim();
  const pct = summary.attendancePercent.toFixed(1);
  if (lang === 'or') {
    const salutation = guardian ? `ପ୍ରିୟ ${guardian},` : 'ପ୍ରିୟ ଅଭିଭାବକ,';
    return `${salutation} ${summary.grade} (ସେକ୍ସନ୍ ${summary.section}) ର ଛାତ୍ର/ଛାତ୍ରୀ ${summary.studentName} ଙ୍କ ଉପସ୍ଥାନ ${pct}% (${summary.daysPresent}/${summary.totalDays} ଦିନ) ଅଛି, ଯାହା 75% ସର୍ବନିମ୍ନ ସୀମାରୁ କମ୍। ଦୟାକରି ନିୟମିତ ଉପସ୍ଥାନ ସୁନିଶ୍ଚିତ କରନ୍ତୁ ଏବଂ ଶ୍ରେଣୀ ଶିକ୍ଷକଙ୍କ ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ।`;
  }
  const salutation = guardian ? `Dear ${guardian},` : 'Dear Parent/Guardian,';
  return `${salutation} ${summary.studentName} (${summary.grade}, Sec ${summary.section}) currently has ${pct}% attendance (${summary.daysPresent}/${summary.totalDays} school days), below the 75% minimum requirement. Please ensure regular attendance and contact the class teacher for follow-up.`;
}

export function loadLocalAttendanceRecords(rosters: OmrClassSection[]): AttendanceDailyRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ATTENDANCE_RECORDS);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as AttendanceDailyRecord[];
      }
    }
  } catch {
    // Fallback to starter seed
  }
  const seeded = buildStarterAttendanceRecords(rosters);
  // Write silently so calling this loader inside useState() never triggers setState in sibling listeners during render
  saveLocalAttendanceRecords(seeded, { silent: true });
  return seeded;
}

export function saveLocalAttendanceRecords(
  records: AttendanceDailyRecord[],
  options?: { silent?: boolean }
): void {
  try {
    localStorage.setItem(STORAGE_KEY_ATTENDANCE_RECORDS, JSON.stringify(records));
    if (!options?.silent) {
      syncTodayManualAttendanceToMdm(records);
      broadcastEcosystemSync('attendance', { source: 'manual-roll-call' });
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalAttendanceNotifications(): AttendanceFollowUpNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ATTENDANCE_NOTIFICATIONS);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed as AttendanceFollowUpNotification[];
      }
    }
  } catch {
    // Ignore parse errors
  }
  return [];
}

export function saveLocalAttendanceNotifications(
  notifications: AttendanceFollowUpNotification[]
): void {
  try {
    localStorage.setItem(STORAGE_KEY_ATTENDANCE_NOTIFICATIONS, JSON.stringify(notifications));
  } catch {
    // Ignore quota errors
  }
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  attendanceRate: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  totalStudents: number;
}

export interface SectionBreakdownPoint {
  classId: string;
  grade: string;
  section: string;
  label: string;
  attendanceRate: number;
  attendedTotal: number;
  studentDayTotal: number;
  lowAttendanceCount: number;
}

export function filterAttendanceRecords(params: {
  records: AttendanceDailyRecord[];
  endDate: string;
  windowDays: number;
  gradeFilter: string;
  sectionFilter: string;
}): AttendanceDailyRecord[] {
  const startDate = shiftIsoDate(params.endDate, -(params.windowDays - 1));
  return params.records.filter((rec) => {
    if (rec.date < startDate || rec.date > params.endDate) return false;
    if (params.gradeFilter !== 'ALL' && rec.grade !== params.gradeFilter) return false;
    if (params.sectionFilter !== 'ALL' && rec.section !== params.sectionFilter) return false;
    return true;
  });
}

export function computeDailyTrendSeries(
  records: AttendanceDailyRecord[],
  lang: Language = 'en'
): DailyTrendPoint[] {
  const byDate = new Map<
    string,
    {
      presentCount: number;
      lateCount: number;
      excusedCount: number;
      absentCount: number;
      totalStudents: number;
    }
  >();

  for (const rec of records) {
    const prev = byDate.get(rec.date) || {
      presentCount: 0,
      lateCount: 0,
      excusedCount: 0,
      absentCount: 0,
      totalStudents: 0,
    };
    prev.presentCount += rec.presentCount;
    prev.lateCount += rec.lateCount;
    prev.excusedCount += rec.excusedCount;
    prev.absentCount += rec.absentCount;
    prev.totalStudents += rec.totalStudents;
    byDate.set(rec.date, prev);
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, agg]) => {
      const attended = agg.presentCount + agg.lateCount;
      const attendanceRate =
        agg.totalStudents > 0 ? Math.round((attended / agg.totalStudents) * 1000) / 10 : 0;
      return {
        date,
        label: formatShortDateLabel(date, lang),
        attendanceRate,
        ...agg,
      };
    });
}

export function computeStudentSummaries(params: {
  rosters: OmrClassSection[];
  records: AttendanceDailyRecord[];
  gradeFilter: string;
  sectionFilter: string;
  threshold?: number;
}): StudentAttendanceSummary[] {
  const threshold = params.threshold ?? LOW_ATTENDANCE_THRESHOLD;

  const rosterLookup = new Map<
    string,
    {
      classId: string;
      grade: string;
      section: string;
      rollNumber: string;
      studentName: string;
      guardianName?: string;
    }
  >();

  for (const cls of params.rosters) {
    if (params.gradeFilter !== 'ALL' && cls.className.trim() !== params.gradeFilter) continue;
    if (params.sectionFilter !== 'ALL' && (cls.section.trim() || 'A') !== params.sectionFilter) {
      continue;
    }
    for (const stu of cls.students) {
      rosterLookup.set(`${cls.id}::${stu.id}`, {
        classId: cls.id,
        grade: cls.className.trim(),
        section: cls.section.trim() || 'A',
        rollNumber: stu.rollNumber,
        studentName: stu.name,
        guardianName: stu.guardianName,
      });
    }
  }

  const aggMap = new Map<
    string,
    {
      studentId: string;
      classId: string;
      grade: string;
      section: string;
      rollNumber: string;
      studentName: string;
      guardianName?: string;
      daysPresent: number;
      daysLate: number;
      daysExcused: number;
      daysAbsent: number;
      recentStatuses: Array<{ date: string; status: AttendanceStatus }>;
    }
  >();

  // Initialize from filtered rosters so students with 0 records still appear if needed
  for (const [key, meta] of rosterLookup.entries()) {
    const [, studentId] = key.split('::');
    aggMap.set(key, {
      studentId,
      ...meta,
      daysPresent: 0,
      daysLate: 0,
      daysExcused: 0,
      daysAbsent: 0,
      recentStatuses: [],
    });
  }

  const sortedRecords = [...params.records].sort((a, b) => a.date.localeCompare(b.date));

  for (const rec of sortedRecords) {
    for (const entry of rec.entries) {
      const key = `${rec.classId}::${entry.studentId}`;
      let agg = aggMap.get(key);
      if (!agg) {
        agg = {
          studentId: entry.studentId,
          classId: rec.classId,
          grade: rec.grade,
          section: rec.section,
          rollNumber: entry.rollNumber,
          studentName: entry.studentName,
          guardianName: entry.guardianName,
          daysPresent: 0,
          daysLate: 0,
          daysExcused: 0,
          daysAbsent: 0,
          recentStatuses: [],
        };
        aggMap.set(key, agg);
      } else if (!agg.guardianName && entry.guardianName) {
        agg.guardianName = entry.guardianName;
      }

      if (entry.status === 'PRESENT') agg.daysPresent++;
      else if (entry.status === 'LATE') agg.daysLate++;
      else if (entry.status === 'EXCUSED') agg.daysExcused++;
      else agg.daysAbsent++;

      agg.recentStatuses.push({ date: rec.date, status: entry.status });
    }
  }

  return Array.from(aggMap.values())
    .map((agg) => {
      const totalDays = agg.daysPresent + agg.daysLate + agg.daysExcused + agg.daysAbsent;
      const attended = agg.daysPresent + agg.daysLate;
      const attendancePercent =
        totalDays > 0 ? Math.round((attended / totalDays) * 1000) / 10 : 100;
      return {
        studentId: agg.studentId,
        rollNumber: agg.rollNumber,
        studentName: agg.studentName,
        guardianName: agg.guardianName,
        classId: agg.classId,
        grade: agg.grade,
        section: agg.section,
        daysPresent: attended,
        daysLate: agg.daysLate,
        daysExcused: agg.daysExcused,
        daysAbsent: agg.daysAbsent,
        totalDays,
        attendancePercent,
        isLowAttendance: totalDays > 0 && attendancePercent < threshold,
        recentStatuses: agg.recentStatuses.slice(-7),
      };
    })
    .sort((a, b) => {
      if (a.attendancePercent !== b.attendancePercent) {
        return a.attendancePercent - b.attendancePercent;
      }
      return a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true });
    });
}

export function computeSectionBreakdown(
  records: AttendanceDailyRecord[],
  studentSummaries: StudentAttendanceSummary[]
): SectionBreakdownPoint[] {
  const byClass = new Map<
    string,
    {
      classId: string;
      grade: string;
      section: string;
      attendedTotal: number;
      studentDayTotal: number;
    }
  >();

  for (const rec of records) {
    const prev = byClass.get(rec.classId) || {
      classId: rec.classId,
      grade: rec.grade,
      section: rec.section,
      attendedTotal: 0,
      studentDayTotal: 0,
    };
    prev.attendedTotal += rec.presentCount + rec.lateCount;
    prev.studentDayTotal += rec.totalStudents;
    byClass.set(rec.classId, prev);
  }

  const lowCountByClass = new Map<string, number>();
  for (const stu of studentSummaries) {
    if (stu.isLowAttendance) {
      lowCountByClass.set(stu.classId, (lowCountByClass.get(stu.classId) || 0) + 1);
    }
  }

  return Array.from(byClass.values())
    .map((agg) => ({
      classId: agg.classId,
      grade: agg.grade,
      section: agg.section,
      label: `${agg.grade} · Sec ${agg.section}`,
      attendanceRate:
        agg.studentDayTotal > 0
          ? Math.round((agg.attendedTotal / agg.studentDayTotal) * 1000) / 10
          : 0,
      attendedTotal: agg.attendedTotal,
      studentDayTotal: agg.studentDayTotal,
      lowAttendanceCount: lowCountByClass.get(agg.classId) || 0,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

export function createAutoNotificationRecord(
  summary: StudentAttendanceSummary,
  channel: AttendanceNotificationChannel,
  triggeredDate: string,
  lang: Language,
  triggerMode: 'AUTO' | 'MANUAL' = 'AUTO'
): AttendanceFollowUpNotification {
  const now = new Date().toISOString();
  return {
    id:
      triggerMode === 'AUTO'
        ? makeAutoNotificationId(summary.studentId, summary.classId)
        : `manual_${summary.classId.slice(0, 32)}_${summary.studentId.slice(0, 32)}_${Date.now()}`,
    studentId: summary.studentId,
    studentName: summary.studentName,
    rollNumber: summary.rollNumber,
    guardianName: summary.guardianName,
    classId: summary.classId,
    grade: summary.grade,
    section: summary.section,
    attendancePercent: summary.attendancePercent,
    daysPresent: summary.daysPresent,
    totalDays: Math.max(1, summary.totalDays),
    triggerMode,
    channel,
    status: 'QUEUED',
    message: buildFollowUpMessage(summary, lang),
    triggeredDate,
    createdAt: now,
    updatedAt: now,
  };
}

export function exportAttendanceExcel(params: {
  records: AttendanceDailyRecord[];
  studentSummaries: StudentAttendanceSummary[];
  notifications: AttendanceFollowUpNotification[];
  selectedDate: string;
  gradeFilter: string;
  sectionFilter: string;
}): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Student Cumulative Attendance Summary
  const summaryRows = params.studentSummaries.map((s) => ({
    'Roll No': s.rollNumber,
    'Student Name': s.studentName,
    'Grade': s.grade,
    'Section': s.section,
    'Guardian': s.guardianName || '-',
    'Days Attended': s.daysPresent,
    'Days Late': s.daysLate,
    'Days Excused': s.daysExcused,
    'Days Absent': s.daysAbsent,
    'Total Days': s.totalDays,
    'Attendance %': `${s.attendancePercent.toFixed(1)}%`,
    'Status': s.isLowAttendance ? 'FLAGGED (<75%)' : 'ON TRACK',
  }));
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 12 },
    { wch: 9 },
    { wch: 20 },
    { wch: 14 },
    { wch: 10 },
    { wch: 13 },
    { wch: 12 },
    { wch: 11 },
    { wch: 13 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Student_Summary');

  // Sheet 2: Daily Class Logs
  const dailyRows = [...params.records]
    .sort((a, b) => b.date.localeCompare(a.date) || a.grade.localeCompare(b.grade))
    .map((r) => ({
      Date: r.date,
      Grade: r.grade,
      Section: r.section,
      Present: r.presentCount,
      Late: r.lateCount,
      Excused: r.excusedCount,
      Absent: r.absentCount,
      'Total Students': r.totalStudents,
      'Attendance %': `${r.attendanceRate.toFixed(1)}%`,
    }));
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows);
  wsDaily['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 9 },
    { wch: 9 },
    { wch: 8 },
    { wch: 9 },
    { wch: 9 },
    { wch: 14 },
    { wch: 13 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDaily, 'Daily_Trend_Log');

  // Sheet 3: Low Attendance (<75%) Follow-Up Alerts
  const alertRows = params.notifications.map((n) => ({
    Date: n.triggeredDate,
    'Roll No': n.rollNumber,
    'Student Name': n.studentName,
    Class: `${n.grade} - Sec ${n.section}`,
    Guardian: n.guardianName || '-',
    'Attendance %': `${n.attendancePercent.toFixed(1)}%`,
    Trigger: n.triggerMode,
    Channel: n.channel,
    Status: n.status,
    Message: n.message,
  }));
  const wsAlerts = XLSX.utils.json_to_sheet(
    alertRows.length > 0
      ? alertRows
      : [{ Info: 'No low-attendance (<75%) notifications logged.' }]
  );
  wsAlerts['!cols'] = [
    { wch: 12 },
    { wch: 10 },
    { wch: 22 },
    { wch: 16 },
    { wch: 20 },
    { wch: 13 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 52 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAlerts, 'FollowUp_Alerts');

  const scopeSlug = [
    params.selectedDate,
    params.gradeFilter === 'ALL' ? 'all-grades' : params.gradeFilter,
    params.sectionFilter === 'ALL' ? 'all-sec' : `sec-${params.sectionFilter}`,
  ]
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');

  XLSX.writeFile(wb, `smart-attendance-${scopeSlug}.xlsx`);
}
