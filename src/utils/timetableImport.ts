import * as XLSX from 'xlsx-js-style';
import {
  ALL_DAYS,
  COLLECTIVE_ACTIVITY_TEACHER_ID,
  DEFAULT_CORE_SUBJECT_KEYWORDS,
  DEFAULT_DAY_PROFILE_MAP,
  DEFAULT_SCHEDULING_RULES,
  buildDefaultScheduleProfiles,
  formatMinutesToHHMM,
  getActivePeriodCountForDay,
  parseTimeToMinutes,
  renumberProfilePeriods,
  saveTimetableConfig,
  saveTimetableResult,
  syncPeriodsPerDayFromProfiles,
  validateTimetableConstraints,
  type BellScheduleEvent,
  type ClassSubjectAllocation,
  type DayId,
  type DayScheduleProfile,
  type GeneratedTimetable,
  type TeacherInput,
  type TimetableAudit,
  type TimetableConfig,
  type TimetableConflict,
  type TimetableSlot,
} from './timetableEngine';

export interface ImportedBellEventDraft {
  type: 'prayer' | 'period' | 'break';
  label: string;
  startTime: string;
  endTime: string;
}

export interface ImportedSlotDraft {
  day: DayId;
  periodNumber: number; // 1-based
  className: string;
  subject: string;
  teacherName: string;
  isCollectiveActivity?: boolean;
}

export interface ImportedTimetableDraft {
  schoolName: string;
  days: DayId[];
  classes: string[];
  teachers: Array<{
    name: string;
    subject: string;
    designation?: string;
  }>;
  classTeachers?: Record<string, string>;
  weekdayEvents: ImportedBellEventDraft[];
  saturdayEvents?: ImportedBellEventDraft[];
  entries: ImportedSlotDraft[];
  notes?: string;
}

export interface TimetableSourceInfo {
  kind: 'generated' | 'uploaded_file' | 'linked_url';
  label: string;
  url?: string;
  importedAt: string;
  syncedBellTimings: boolean;
  summary: {
    classesCount: number;
    teachersCount: number;
    periodsPerDay: number;
    filledSlots: number;
    bellEventsCount: number;
  };
}

const STORAGE_SOURCE_KEY = 'sahayata_hub_timetable_source_v1';
const VALID_DAY_IDS: DayId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function loadTimetableSource(): TimetableSourceInfo | null {
  try {
    const raw = localStorage.getItem(STORAGE_SOURCE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TimetableSourceInfo;
    if (!parsed || !parsed.kind || !parsed.label) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTimetableSource(info: TimetableSourceInfo): void {
  try {
    localStorage.setItem(STORAGE_SOURCE_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearTimetableSource(): void {
  try {
    localStorage.removeItem(STORAGE_SOURCE_KEY);
  } catch {
    // Ignore
  }
}

export function isSafeDisplayUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeDayId(raw: unknown): DayId | null {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('mon') || s.includes('ସୋମ')) return 'mon';
  if (s.startsWith('tue') || s.includes('ମଙ୍ଗଳ')) return 'tue';
  if (s.startsWith('wed') || s.includes('ବୁଧ')) return 'wed';
  if (s.startsWith('thu') || s.includes('ଗୁରୁ')) return 'thu';
  if (s.startsWith('fri') || s.includes('ଶୁକ୍ର')) return 'fri';
  if (s.startsWith('sat') || s.includes('ଶନି')) return 'sat';
  return null;
}

function normalizeHHMM(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw < 1) {
    // Excel fractional day time (e.g., 0.395833 -> 09:30)
    const totalMinutes = Math.round(raw * 24 * 60);
    return formatMinutesToHHMM(totalMinutes);
  }
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?(?:\s*(am|pm))?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3]?.toLowerCase();
  if (Number.isNaN(h) || Number.isNaN(min) || min < 0 || min > 59) return null;
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function normalizeHeaderKey(header: unknown): string {
  return String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Attempts fast, 100%-offline local parsing of structured Excel/CSV sheets
 * (matching our downloadable template or standard tabular columns).
 * Returns null if the spreadsheet uses a custom visual layout so AI extraction can parse it.
 */
function tryParseStructuredRows(
  timetableRows: Array<Record<string, unknown>>,
  bellRows: Array<Record<string, unknown>>,
  fallbackSchoolName: string
): ImportedTimetableDraft | null {
  const entries: ImportedSlotDraft[] = [];
  const weekdayEvents: ImportedBellEventDraft[] = [];
  const saturdayEvents: ImportedBellEventDraft[] = [];
  let detectedSchoolName = fallbackSchoolName;

  // 1. Parse optional Bell_Timings rows
  for (const row of bellRows) {
    const map = new Map<string, unknown>();
    for (const [k, v] of Object.entries(row)) {
      map.set(normalizeHeaderKey(k), v);
    }
    const scheduleType = String(
      map.get('schedule') ?? map.get('daytype') ?? map.get('profile') ?? 'weekday'
    )
      .trim()
      .toLowerCase();
    const rawType = String(map.get('type') ?? map.get('eventtype') ?? 'period')
      .trim()
      .toLowerCase();
    const label = String(map.get('label') ?? map.get('event') ?? map.get('name') ?? '').trim();
    const startTime = normalizeHHMM(
      map.get('starttime') ?? map.get('start') ?? map.get('from') ?? map.get('timefrom')
    );
    const endTime = normalizeHHMM(
      map.get('endtime') ?? map.get('end') ?? map.get('to') ?? map.get('timeto')
    );
    const schoolCell = String(map.get('schoolname') ?? map.get('school') ?? '').trim();
    if (schoolCell) detectedSchoolName = schoolCell;

    if (!startTime || !endTime) continue;

    const evType: 'prayer' | 'period' | 'break' =
      rawType.includes('pray') || rawType.includes('assem')
        ? 'prayer'
        : rawType.includes('break') ||
          rawType.includes('recess') ||
          rawType.includes('lunch') ||
          rawType.includes('tiffin') ||
          rawType.includes('mdm')
        ? 'break'
        : 'period';

    const eventItem: ImportedBellEventDraft = {
      type: evType,
      label:
        label ||
        (evType === 'prayer'
          ? 'Morning Prayer / Assembly'
          : evType === 'break'
          ? 'Recess / Lunch Break'
          : `Period ${weekdayEvents.filter((e) => e.type === 'period').length + 1}`),
      startTime,
      endTime,
    };

    if (scheduleType.includes('sat') || scheduleType.includes('half')) {
      saturdayEvents.push(eventItem);
    } else {
      weekdayEvents.push(eventItem);
    }
  }

  // 2. Parse structured Timetable rows (Day, Period, Class, Subject, Teacher)
  const inferredPeriodTimings = new Map<number, { startTime: string; endTime: string }>();

  for (const row of timetableRows) {
    const map = new Map<string, unknown>();
    for (const [k, v] of Object.entries(row)) {
      map.set(normalizeHeaderKey(k), v);
    }
    const schoolCell = String(map.get('schoolname') ?? map.get('school') ?? '').trim();
    if (schoolCell) detectedSchoolName = schoolCell;

    const day = normalizeDayId(map.get('day') ?? map.get('weekday') ?? map.get('dayid'));
    const rawPeriod = String(
      map.get('period') ?? map.get('periodnumber') ?? map.get('periodno') ?? map.get('slot') ?? ''
    ).trim();
    const periodMatch = rawPeriod.match(/(\d+)/);
    const periodNumber = periodMatch ? Number(periodMatch[1]) : NaN;
    const className = String(
      map.get('class') ?? map.get('classname') ?? map.get('grade') ?? map.get('section') ?? ''
    ).trim();
    const subject = String(map.get('subject') ?? map.get('course') ?? map.get('activity') ?? '').trim();
    const teacherName = String(
      map.get('teacher') ?? map.get('teachername') ?? map.get('faculty') ?? map.get('staff') ?? ''
    ).trim();

    // Capture inline start/end time columns if present in single-sheet CSV
    const rowStart = normalizeHHMM(map.get('starttime') ?? map.get('start'));
    const rowEnd = normalizeHHMM(map.get('endtime') ?? map.get('end'));
    if (Number.isInteger(periodNumber) && periodNumber >= 1 && periodNumber <= 9 && rowStart && rowEnd) {
      if (!inferredPeriodTimings.has(periodNumber)) {
        inferredPeriodTimings.set(periodNumber, { startTime: rowStart, endTime: rowEnd });
      }
    }

    if (!day || !Number.isInteger(periodNumber) || periodNumber < 1 || periodNumber > 9) continue;
    if (!className || (!subject && !teacherName)) continue;

    entries.push({
      day,
      periodNumber,
      className,
      subject: subject || 'General',
      teacherName: teacherName || 'Assigned Teacher',
    });
  }

  if (weekdayEvents.length === 0 && inferredPeriodTimings.size > 0) {
    const sortedPeriods = Array.from(inferredPeriodTimings.entries()).sort((a, b) => a[0] - b[0]);
    for (const [pNum, t] of sortedPeriods) {
      weekdayEvents.push({
        type: 'period',
        label: `Period ${pNum}`,
        startTime: t.startTime,
        endTime: t.endTime,
      });
    }
  }

  if (entries.length === 0 && weekdayEvents.length === 0) {
    return null;
  }

  const classSet = new Set<string>();
  const daySet = new Set<DayId>();
  const teacherMap = new Map<string, { name: string; subject: string }>();

  for (const e of entries) {
    classSet.add(e.className);
    daySet.add(e.day);
    const key = e.teacherName.toLowerCase();
    if (!teacherMap.has(key)) {
      teacherMap.set(key, { name: e.teacherName, subject: e.subject });
    }
  }

  const days = VALID_DAY_IDS.filter((d) => daySet.has(d));

  return {
    schoolName: detectedSchoolName,
    days: days.length > 0 ? days : [...VALID_DAY_IDS],
    classes: Array.from(classSet),
    teachers: Array.from(teacherMap.values()),
    weekdayEvents,
    saturdayEvents: saturdayEvents.length > 0 ? saturdayEvents : undefined,
    entries,
  };
}

export interface LocalFileParseResult {
  draft: ImportedTimetableDraft | null;
  fallbackText?: string;
  binaryDataUrl?: string;
  detectedFormat: 'json' | 'spreadsheet_local' | 'spreadsheet_ai_needed' | 'document_ai_needed';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function parseUploadedTimetableFile(
  file: File,
  fallbackSchoolName: string
): Promise<LocalFileParseResult> {
  const lowerName = file.name.toLowerCase();

  // 1. JSON file
  if (lowerName.endsWith('.json') || file.type === 'application/json') {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text) as Partial<ImportedTimetableDraft>;
      if (parsed && (Array.isArray(parsed.entries) || Array.isArray(parsed.weekdayEvents))) {
        return {
          draft: {
            schoolName: parsed.schoolName?.trim() || fallbackSchoolName,
            days:
              Array.isArray(parsed.days) && parsed.days.length > 0
                ? (parsed.days.map(normalizeDayId).filter(Boolean) as DayId[])
                : [...VALID_DAY_IDS],
            classes: Array.isArray(parsed.classes) ? parsed.classes : [],
            teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
            classTeachers: parsed.classTeachers,
            weekdayEvents: Array.isArray(parsed.weekdayEvents) ? parsed.weekdayEvents : [],
            saturdayEvents: Array.isArray(parsed.saturdayEvents) ? parsed.saturdayEvents : undefined,
            entries: Array.isArray(parsed.entries) ? parsed.entries : [],
          },
          detectedFormat: 'json',
        };
      }
    } catch {
      // Fall through to text AI extraction
    }
    return {
      draft: null,
      fallbackText: text,
      detectedFormat: 'spreadsheet_ai_needed',
    };
  }

  // 2. Excel (.xlsx, .xls) or CSV/TSV
  if (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.tsv') ||
    file.type.includes('spreadsheet') ||
    file.type.includes('csv') ||
    file.type.includes('excel')
  ) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });

    const bellRows: Array<Record<string, unknown>> = [];
    const timetableRows: Array<Record<string, unknown>> = [];
    const combinedSheetCsvBlocks: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      const csvText = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
      if (csvText.trim()) {
        combinedSheetCsvBlocks.push(`=== SHEET: ${sheetName} ===\n${csvText.trim()}`);
      }

      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      const lowerSheet = sheetName.toLowerCase();
      if (lowerSheet.includes('bell') || lowerSheet.includes('timing')) {
        bellRows.push(...rows);
      } else {
        // Also detect bell rows if sheet headers are Type + Start Time + End Time without Class
        const firstKeys = rows[0] ? Object.keys(rows[0]).map(normalizeHeaderKey) : [];
        const looksLikeBellSheet =
          firstKeys.includes('starttime') &&
          firstKeys.includes('endtime') &&
          !firstKeys.includes('class') &&
          !firstKeys.includes('classname');
        if (looksLikeBellSheet) {
          bellRows.push(...rows);
        } else {
          timetableRows.push(...rows);
        }
      }
    }

    const schoolHint = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || fallbackSchoolName;
    const localDraft = tryParseStructuredRows(timetableRows, bellRows, schoolHint);
    if (localDraft) {
      return {
        draft: localDraft,
        detectedFormat: 'spreadsheet_local',
      };
    }

    return {
      draft: null,
      fallbackText: combinedSheetCsvBlocks.join('\n\n'),
      detectedFormat: 'spreadsheet_ai_needed',
    };
  }

  // 3. Plain text timetable
  if (lowerName.endsWith('.txt') || file.type === 'text/plain') {
    const text = await file.text();
    return {
      draft: null,
      fallbackText: text,
      detectedFormat: 'spreadsheet_ai_needed',
    };
  }

  // 4. Image or PDF -> send to Gemini multimodal extractor
  const dataUrl = await readFileAsDataUrl(file);
  return {
    draft: null,
    binaryDataUrl: dataUrl,
    detectedFormat: 'document_ai_needed',
  };
}

function buildScheduleProfilesFromDraft(
  draft: ImportedTimetableDraft,
  currentConfig: TimetableConfig,
  syncBellTimings: boolean
): {
  scheduleProfiles: DayScheduleProfile[];
  dayProfileMap: Record<DayId, string>;
  bellEventsCount: number;
} {
  if (!syncBellTimings || draft.weekdayEvents.length === 0) {
    const existingProfiles =
      currentConfig.scheduleProfiles?.length > 0
        ? currentConfig.scheduleProfiles
        : buildDefaultScheduleProfiles();
    const totalEvents = existingProfiles.reduce((sum, p) => sum + p.events.length, 0);
    return {
      scheduleProfiles: existingProfiles,
      dayProfileMap: { ...currentConfig.dayProfileMap },
      bellEventsCount: totalEvents,
    };
  }

  const toBellEvents = (items: ImportedBellEventDraft[], prefix: string): BellScheduleEvent[] =>
    renumberProfilePeriods(
      items.map((ev, idx) => ({
        id: `${prefix}-${idx}-${Date.now().toString(36)}`,
        type: ev.type,
        label: ev.label,
        shortLabel:
          ev.type === 'prayer'
            ? 'PRAYER'
            : ev.type === 'break'
            ? /lunch|mdm|meal/i.test(ev.label)
              ? 'LUNCH'
              : 'RECESS'
            : undefined,
        startTime: ev.startTime,
        endTime: ev.endTime,
      }))
    );

  const weekdayProfile: DayScheduleProfile = {
    id: 'profile-weekday',
    name: 'Imported Weekday Schedule',
    kind: 'full',
    events: toBellEvents(draft.weekdayEvents, 'ev-imp-wd'),
  };

  const profiles: DayScheduleProfile[] = [weekdayProfile];
  const dayProfileMap: Record<DayId, string> = {
    ...DEFAULT_DAY_PROFILE_MAP,
    mon: 'profile-weekday',
    tue: 'profile-weekday',
    wed: 'profile-weekday',
    thu: 'profile-weekday',
    fri: 'profile-weekday',
    sat: 'profile-weekday',
  };

  if (draft.saturdayEvents && draft.saturdayEvents.length > 0) {
    const satProfile: DayScheduleProfile = {
      id: 'profile-halfday',
      name: 'Imported Saturday Schedule',
      kind: 'half',
      events: toBellEvents(draft.saturdayEvents, 'ev-imp-sat'),
    };
    profiles.push(satProfile);
    dayProfileMap.sat = 'profile-halfday';
  }

  return {
    scheduleProfiles: profiles,
    dayProfileMap,
    bellEventsCount: profiles.reduce((sum, p) => sum + p.events.length, 0),
  };
}

/**
 * Converts an ImportedTimetableDraft into a fully validated TimetableConfig and exact slot-for-slot
 * GeneratedTimetable so both Daily Adjustment and Smart Bell operate seamlessly on the school's real schedule.
 */
export function buildSyncedTimetableFromDraft(
  draft: ImportedTimetableDraft,
  currentConfig: TimetableConfig,
  options: {
    schoolNameOverride?: string;
    syncBellTimings?: boolean;
  } = {}
): {
  config: TimetableConfig;
  timetable: GeneratedTimetable;
  bellEventsCount: number;
} {
  const syncBellTimings = options.syncBellTimings !== false;
  const schoolName = (options.schoolNameOverride || draft.schoolName || currentConfig.schoolName).trim();

  const { scheduleProfiles, dayProfileMap, bellEventsCount } = buildScheduleProfilesFromDraft(
    draft,
    currentConfig,
    syncBellTimings
  );

  // If the imported file ONLY had bell timings (no class/teacher grid), preserve existing classes/teachers
  const hasEntries = draft.entries.length > 0;
  if (!hasEntries) {
    const nextConfig = syncPeriodsPerDayFromProfiles({
      ...currentConfig,
      schoolName,
      scheduleProfiles,
      dayProfileMap,
    });
    // Preserve existing generated grid if still compatible, updating period/day metadata
    const emptyAudit: TimetableAudit = {
      clashCount: 0,
      availabilityViolations: 0,
      classTeacherP1Violations: 0,
      pinViolations: 0,
      periodLockViolations: 0,
      lockedSlotsCount: 0,
      subjectLimitViolations: 0,
      duplicateSubjectViolations: 0,
      backToBackViolations: 0,
      teacherBackToBackCount: 0,
      coreAfterBreakViolations: 0,
      teacherZeroDayViolations: 0,
      totalConflicts: 0,
      allConstraintsMet: true,
    };
    const validation = validateTimetableConstraints(nextConfig);
    const blankGrid = buildExactGridFromEntries(nextConfig, [], validation, emptyAudit);
    return {
      config: nextConfig,
      timetable: blankGrid,
      bellEventsCount,
    };
  }

  const classes = Array.from(
    new Set([...draft.classes, ...draft.entries.map((e) => e.className)].filter(Boolean))
  );
  const days = VALID_DAY_IDS.filter(
    (d) => draft.days.includes(d) || draft.entries.some((e) => e.day === d)
  );
  const activeDays: DayId[] = days.length > 0 ? days : [...VALID_DAY_IDS];

  const maxPeriodInEntries = draft.entries.reduce((m, e) => Math.max(m, e.periodNumber), 4);
  const maxPeriodInBell = scheduleProfiles.reduce(
    (m, p) => Math.max(m, p.events.filter((ev) => ev.type === 'period').length),
    0
  );
  const periodsPerDay = Math.min(9, Math.max(4, maxPeriodInEntries, maxPeriodInBell));

  // Build teacher list from draft.teachers + draft.entries
  const teacherIdByLowerName = new Map<string, string>();
  const teachers: TeacherInput[] = [];
  const teacherClassesMap = new Map<string, Set<string>>();
  const teacherDaysMap = new Map<string, Set<DayId>>();
  const teacherWeeklyCount = new Map<string, number>();

  const ensureTeacher = (name: string, subject: string, designation?: string): string => {
    const cleanName = name.trim();
    const key = cleanName.toLowerCase();
    const existing = teacherIdByLowerName.get(key);
    if (existing) return existing;
    const id = `imp-t-${teachers.length + 1}`;
    teacherIdByLowerName.set(key, id);
    teachers.push({
      id,
      name: cleanName,
      designation: designation?.trim() || undefined,
      subject: subject.trim() || 'General',
      classes: [],
      periodsPerClassPerWeek: 5,
      availableDays: [...activeDays],
      unavailablePeriods: [],
      maxWeeklyPeriods: 36,
    });
    teacherClassesMap.set(id, new Set());
    teacherDaysMap.set(id, new Set());
    teacherWeeklyCount.set(id, 0);
    return id;
  };

  for (const t of draft.teachers) {
    if (t.name.trim()) {
      ensureTeacher(t.name, t.subject, t.designation);
    }
  }

  // Tally classSubjects & teacher classes from real imported entries
  const allocCountMap = new Map<
    string,
    { className: string; subject: string; teacherId: string; count: number }
  >();
  const p1TeacherCounts = new Map<string, Map<string, number>>();

  const resolvedEntries: Array<ImportedSlotDraft & { teacherId: string }> = [];

  for (const entry of draft.entries) {
    if (!activeDays.includes(entry.day)) continue;
    if (entry.periodNumber < 1 || entry.periodNumber > periodsPerDay) continue;

    const teacherId = entry.isCollectiveActivity
      ? COLLECTIVE_ACTIVITY_TEACHER_ID
      : ensureTeacher(entry.teacherName, entry.subject);

    resolvedEntries.push({ ...entry, teacherId });

    if (teacherId !== COLLECTIVE_ACTIVITY_TEACHER_ID) {
      teacherClassesMap.get(teacherId)?.add(entry.className);
      teacherDaysMap.get(teacherId)?.add(entry.day);
      teacherWeeklyCount.set(teacherId, (teacherWeeklyCount.get(teacherId) ?? 0) + 1);

      const allocKey = `${entry.className}::${entry.subject.toLowerCase()}::${teacherId}`;
      const existingAlloc = allocCountMap.get(allocKey);
      if (existingAlloc) {
        existingAlloc.count += 1;
      } else {
        allocCountMap.set(allocKey, {
          className: entry.className,
          subject: entry.subject,
          teacherId,
          count: 1,
        });
      }

      if (entry.periodNumber === 1) {
        const clsMap = p1TeacherCounts.get(entry.className) ?? new Map<string, number>();
        clsMap.set(teacherId, (clsMap.get(teacherId) ?? 0) + 1);
        p1TeacherCounts.set(entry.className, clsMap);
      }
    }
  }

  // Finalize teacher metadata
  const finalizedTeachers: TeacherInput[] = teachers.map((t) => {
    const tClasses = Array.from(teacherClassesMap.get(t.id) ?? []);
    const weekly = teacherWeeklyCount.get(t.id) ?? 0;
    return {
      ...t,
      classes: tClasses,
      availableDays: [...activeDays],
      maxWeeklyPeriods: Math.max(30, weekly + 6),
    };
  });

  const classSubjects: ClassSubjectAllocation[] = Array.from(allocCountMap.values()).map(
    (item, idx) => ({
      id: `imp-cs-${idx + 1}`,
      className: item.className,
      subject: item.subject,
      teacherId: item.teacherId,
      weeklyLimit: item.count,
    })
  );

  // Determine classTeachers from explicit draft.classTeachers or majority P1 teacher
  const classTeachers: Record<string, string> = {};
  for (const cls of classes) {
    const explicitName = draft.classTeachers?.[cls];
    if (explicitName) {
      const tid = teacherIdByLowerName.get(explicitName.trim().toLowerCase());
      if (tid) {
        classTeachers[cls] = tid;
        continue;
      }
    }
    const p1Map = p1TeacherCounts.get(cls);
    if (p1Map && p1Map.size > 0) {
      let bestTid = '';
      let bestCnt = 0;
      for (const [tid, cnt] of p1Map.entries()) {
        if (cnt > bestCnt) {
          bestTid = tid;
          bestCnt = cnt;
        }
      }
      if (bestTid) classTeachers[cls] = bestTid;
    }
  }

  // Ensure weekday schedule profile has at least `periodsPerDay` periods so every imported slot has a column & bell time
  const paddedProfiles = scheduleProfiles.map((prof, pIdx) => {
    if (pIdx !== 0) return prof;
    const events = [...prof.events];
    let periodCount = events.filter((e) => e.type === 'period').length;
    while (periodCount < periodsPerDay) {
      const last = events[events.length - 1];
      const startMin = last ? parseTimeToMinutes(last.endTime) : 9 * 60 + 45;
      const endMin = Math.min(22 * 60, startMin + 40);
      periodCount += 1;
      events.push({
        id: `ev-pad-p${periodCount}-${Date.now().toString(36)}`,
        type: 'period',
        label: `Period ${periodCount}`,
        periodNumber: periodCount,
        startTime: formatMinutesToHHMM(startMin),
        endTime: formatMinutesToHHMM(endMin),
      });
    }
    return {
      ...prof,
      events: renumberProfilePeriods(events),
    };
  });

  const nextConfig: TimetableConfig = syncPeriodsPerDayFromProfiles({
    schoolName,
    classes,
    days: activeDays,
    periodsPerDay,
    teachers: finalizedTeachers,
    classSubjects,
    classTeachers,
    enforceClassTeacherFirstPeriod: false,
    pinnedRules: [],
    periodLocks: [],
    schedulingRules: {
      ...DEFAULT_SCHEDULING_RULES,
      enforceMinDailyTeacherLoad: false,
      enforceCoreFirstHalf: false,
      coreSubjectKeywords: [...DEFAULT_CORE_SUBJECT_KEYWORDS],
    },
    scheduleProfiles: paddedProfiles,
    dayProfileMap,
  });

  const validation = validateTimetableConstraints(nextConfig);
  const timetable = buildExactGridFromEntries(nextConfig, resolvedEntries, validation);

  return {
    config: nextConfig,
    timetable,
    bellEventsCount: paddedProfiles.reduce((sum, p) => sum + p.events.length, 0),
  };
}

function buildExactGridFromEntries(
  config: TimetableConfig,
  entries: Array<ImportedSlotDraft & { teacherId: string }>,
  validation: ReturnType<typeof validateTimetableConstraints>,
  overrideAudit?: TimetableAudit
): GeneratedTimetable {
  const { classes, days, periodsPerDay, teachers } = config;
  const classGrid: Record<string, Record<DayId, Array<TimetableSlot | null>>> = {};
  const teacherGrid: Record<string, Record<DayId, Array<TimetableSlot | null>>> = {};

  for (const cls of classes) {
    classGrid[cls] = {} as Record<DayId, Array<TimetableSlot | null>>;
    for (const day of days) {
      classGrid[cls][day] = Array.from({ length: periodsPerDay }, () => null);
    }
  }
  for (const t of teachers) {
    teacherGrid[t.id] = {} as Record<DayId, Array<TimetableSlot | null>>;
    for (const day of days) {
      teacherGrid[t.id][day] = Array.from({ length: periodsPerDay }, () => null);
    }
  }

  const conflicts: TimetableConflict[] = [];
  let clashCount = 0;
  let totalFilledSlots = 0;

  for (const entry of entries) {
    const pIdx = entry.periodNumber - 1;
    if (!classGrid[entry.className]?.[entry.day] || pIdx < 0 || pIdx >= periodsPerDay) continue;

    const slot: TimetableSlot = {
      teacherId: entry.teacherId,
      teacherName: entry.teacherName,
      subject: entry.subject,
      className: entry.className,
      isCollectiveActivity: entry.isCollectiveActivity || entry.teacherId === COLLECTIVE_ACTIVITY_TEACHER_ID,
    };

    if (!classGrid[entry.className][entry.day][pIdx]) {
      totalFilledSlots += 1;
    }
    classGrid[entry.className][entry.day][pIdx] = slot;

    if (!slot.isCollectiveActivity && teacherGrid[entry.teacherId]?.[entry.day]) {
      const existingTeacherSlot = teacherGrid[entry.teacherId][entry.day][pIdx];
      if (existingTeacherSlot && existingTeacherSlot.className !== entry.className) {
        clashCount += 1;
        const dayMeta = ALL_DAYS.find((d) => d.id === entry.day);
        conflicts.push({
          id: `imp-clash-${entry.teacherId}-${entry.day}-${pIdx}-${clashCount}`,
          type: 'TEACHER_CLASH',
          severity: 'error',
          className: entry.className,
          teacherId: entry.teacherId,
          teacherName: entry.teacherName,
          day: entry.day,
          periodIndex: pIdx,
          subject: entry.subject,
          messageEn: `${entry.teacherName} is assigned to both ${existingTeacherSlot.className} and ${entry.className} on ${dayMeta?.shortEn ?? entry.day} P${entry.periodNumber}.`,
          messageOr: `${entry.teacherName} ${dayMeta?.shortOr ?? entry.day} P${entry.periodNumber} ରେ ${existingTeacherSlot.className} ଏବଂ ${entry.className} ଉଭୟ ଶ୍ରେଣୀରେ ଅଛନ୍ତି।`,
        });
      } else {
        teacherGrid[entry.teacherId][entry.day][pIdx] = slot;
      }
    }
  }

  const totalAvailableSlots =
    classes.length * days.reduce((sum, d) => sum + getActivePeriodCountForDay(config, d), 0);

  const audit: TimetableAudit = overrideAudit ?? {
    clashCount,
    availabilityViolations: 0,
    classTeacherP1Violations: 0,
    pinViolations: 0,
    periodLockViolations: 0,
    lockedSlotsCount: 0,
    subjectLimitViolations: 0,
    duplicateSubjectViolations: 0,
    backToBackViolations: 0,
    teacherBackToBackCount: 0,
    coreAfterBreakViolations: 0,
    teacherZeroDayViolations: 0,
    totalConflicts: clashCount,
    allConstraintsMet: clashCount === 0,
  };

  return {
    generatedAt: new Date().toISOString(),
    classes,
    days,
    periodsPerDay,
    classGrid,
    teacherGrid,
    clashCount,
    totalFilledSlots,
    totalAvailableSlots,
    unplacedCount: 0,
    validation,
    audit,
    conflicts,
  };
}

/**
 * Persists the imported timetable, bell schedule config, and source metadata atomically so
 * Adjustment Class and Smart Bell Timer sync immediately across the entire app.
 */
export function commitImportedTimetable(params: {
  config: TimetableConfig;
  timetable: GeneratedTimetable;
  source: TimetableSourceInfo;
  hasGridEntries: boolean;
}): void {
  if (params.hasGridEntries) {
    saveTimetableResult(params.timetable);
  }
  saveTimetableSource(params.source);
  // Save config last so the 'sahayata-timetable-updated' event fires after both grid & source are saved
  saveTimetableConfig(params.config);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sahayata-timetable-imported'));
  }
}

/**
 * Downloads a clean 2-sheet Excel template (Bell_Timings + Timetable_Grid) that any school can
 * fill in and upload locally (or host on Google Sheets and link by URL).
 */
export function downloadTimetableTemplateExcel(schoolName = 'Govt. Nodal High School'): string {
  const wb = XLSX.utils.book_new();

  const bellSheetData = [
    ['Schedule', 'Type', 'Label', 'Start Time', 'End Time'],
    ['Weekday', 'Prayer', 'Morning Prayer / Assembly', '09:30', '09:45'],
    ['Weekday', 'Period', 'Period 1', '09:45', '10:25'],
    ['Weekday', 'Period', 'Period 2', '10:25', '11:05'],
    ['Weekday', 'Break', 'Short Recess', '11:05', '11:20'],
    ['Weekday', 'Period', 'Period 3', '11:20', '12:00'],
    ['Weekday', 'Period', 'Period 4', '12:00', '12:40'],
    ['Weekday', 'Break', 'Lunch / MDM Break', '12:40', '13:20'],
    ['Weekday', 'Period', 'Period 5', '13:20', '14:00'],
    ['Weekday', 'Period', 'Period 6', '14:00', '14:40'],
    ['Weekday', 'Period', 'Period 7', '14:40', '15:15'],
    ['Weekday', 'Period', 'Period 8', '15:15', '15:50'],
    ['Saturday', 'Prayer', 'Morning Prayer / Assembly', '07:00', '07:15'],
    ['Saturday', 'Period', 'Period 1', '07:15', '07:50'],
    ['Saturday', 'Period', 'Period 2', '07:50', '08:25'],
    ['Saturday', 'Period', 'Period 3', '08:25', '09:00'],
    ['Saturday', 'Break', 'Tiffin Break', '09:00', '09:20'],
    ['Saturday', 'Period', 'Period 4', '09:20', '09:55'],
    ['Saturday', 'Period', 'Period 5', '09:55', '10:30'],
  ];

  const gridSheetData = [
    ['School Name', 'Day', 'Period', 'Class', 'Subject', 'Teacher'],
    [schoolName, 'Mon', 1, 'Class VIII', 'Mathematics', 'Rajesh Mohanty'],
    [schoolName, 'Mon', 2, 'Class VIII', 'Science', 'Sunita Dash'],
    [schoolName, 'Mon', 3, 'Class VIII', 'English', 'Prakash Sahoo'],
    [schoolName, 'Mon', 4, 'Class VIII', 'Odia', 'Meenakshi Panda'],
    [schoolName, 'Mon', 1, 'Class IX', 'Science', 'Sunita Dash'],
    [schoolName, 'Mon', 2, 'Class IX', 'Mathematics', 'Rajesh Mohanty'],
    [schoolName, 'Mon', 3, 'Class IX', 'Social Science', 'Bikram Nayak'],
    [schoolName, 'Mon', 4, 'Class IX', 'English', 'Prakash Sahoo'],
    [schoolName, 'Tue', 1, 'Class VIII', 'Mathematics', 'Rajesh Mohanty'],
    [schoolName, 'Tue', 2, 'Class VIII', 'Odia', 'Meenakshi Panda'],
    [schoolName, 'Tue', 1, 'Class IX', 'Science', 'Sunita Dash'],
    [schoolName, 'Tue', 2, 'Class IX', 'English', 'Prakash Sahoo'],
  ];

  const wsBell = XLSX.utils.aoa_to_sheet(bellSheetData);
  const wsGrid = XLSX.utils.aoa_to_sheet(gridSheetData);
  wsBell['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 28 }, { wch: 12 }, { wch: 12 }];
  wsGrid['!cols'] = [
    { wch: 28 },
    { wch: 8 },
    { wch: 8 },
    { wch: 14 },
    { wch: 20 },
    { wch: 22 },
  ];

  XLSX.utils.book_append_sheet(wb, wsBell, 'Bell_Timings');
  XLSX.utils.book_append_sheet(wb, wsGrid, 'Timetable_Grid');

  const filename = 'school-timetable-template.xlsx';
  XLSX.writeFile(wb, filename);
  return filename;
}

export function downloadTimetableTemplateCsv(schoolName = 'Govt. Nodal High School'): string {
  const rows = [
    ['School Name', 'Day', 'Period', 'Start Time', 'End Time', 'Class', 'Subject', 'Teacher'],
    [schoolName, 'Mon', '1', '09:45', '10:25', 'Class VIII', 'Mathematics', 'Rajesh Mohanty'],
    [schoolName, 'Mon', '2', '10:25', '11:05', 'Class VIII', 'Science', 'Sunita Dash'],
    [schoolName, 'Mon', '3', '11:20', '12:00', 'Class VIII', 'English', 'Prakash Sahoo'],
    [schoolName, 'Mon', '4', '12:00', '12:40', 'Class VIII', 'Odia', 'Meenakshi Panda'],
    [schoolName, 'Mon', '1', '09:45', '10:25', 'Class IX', 'Science', 'Sunita Dash'],
    [schoolName, 'Mon', '2', '10:25', '11:05', 'Class IX', 'Mathematics', 'Rajesh Mohanty'],
    [schoolName, 'Tue', '1', '09:45', '10:25', 'Class VIII', 'Mathematics', 'Rajesh Mohanty'],
    [schoolName, 'Tue', '2', '10:25', '11:05', 'Class IX', 'English', 'Prakash Sahoo'],
  ];
  const csv = rows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'school-timetable-template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'school-timetable-template.csv';
}
