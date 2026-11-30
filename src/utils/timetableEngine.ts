import type { Language } from '../types';

export type DayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export const ALL_DAYS: Array<{
  id: DayId;
  shortEn: string;
  fullEn: string;
  shortOr: string;
  fullOr: string;
}> = [
  { id: 'mon', shortEn: 'Mon', fullEn: 'Monday', shortOr: 'ସୋମ', fullOr: 'ସୋମବାର' },
  { id: 'tue', shortEn: 'Tue', fullEn: 'Tuesday', shortOr: 'ମଙ୍ଗଳ', fullOr: 'ମଙ୍ଗଳବାର' },
  { id: 'wed', shortEn: 'Wed', fullEn: 'Wednesday', shortOr: 'ବୁଧ', fullOr: 'ବୁଧବାର' },
  { id: 'thu', shortEn: 'Thu', fullEn: 'Thursday', shortOr: 'ଗୁରୁ', fullOr: 'ଗୁରୁବାର' },
  { id: 'fri', shortEn: 'Fri', fullEn: 'Friday', shortOr: 'ଶୁକ୍ର', fullOr: 'ଶୁକ୍ରବାର' },
  { id: 'sat', shortEn: 'Sat', fullEn: 'Saturday', shortOr: 'ଶନି', fullOr: 'ଶନିବାର' },
];

export type PinPosition = 'first' | 'last';

export type PeriodLockSlotPreset = 'first' | 'first_two' | 'last' | 'last_two' | 'custom';

export interface PeriodLockRule {
  id: string;
  /** Subject or activity name (e.g., "Mass Drill", "Club Activities", "Yoga") */
  subject: string;
  /** Display label for supervisor/staff when running as a collective all-class activity */
  supervisorLabel?: string;
  /** Optional specific teacherId; leave undefined for simultaneous school-wide activities */
  teacherId?: string;
  /** Designated working days where this lock applies (e.g., ['sat']) */
  days: DayId[];
  /** Slot preset so First / Last / Last Two automatically track periodsPerDay changes */
  slotPreset: PeriodLockSlotPreset;
  /** Explicit 0-based period indices (used when slotPreset === 'custom') */
  periodIndices: number[];
  /** Empty array applies across ALL classes; otherwise applies only to selected classes */
  classes: string[];
  /** When matching an existing class subject allocation, count locked slots toward its weekly quota */
  deductFromSubjectQuota?: boolean;
}

export interface TeacherInput {
  id: string;
  name: string;
  subject: string;
  classes: string[];
  periodsPerClassPerWeek: number;
  /** Working days this teacher is available to teach */
  availableDays: DayId[];
  /** 0-based period indices when this teacher is NOT available (e.g. [0] = P1 blocked) */
  unavailablePeriods: number[];
  /** Maximum total periods this teacher can teach per week */
  maxWeeklyPeriods: number;
}

export interface ClassSubjectAllocation {
  id: string;
  className: string;
  subject: string;
  teacherId: string;
  weeklyLimit: number;
}

export interface PinnedSubjectRule {
  id: string;
  subject: string;
  position: PinPosition; // 'first' (Period 1) | 'last' (Final Period)
  /** Empty array applies to all classes; otherwise applies only to selected classes */
  classes: string[];
}

export type BellEventType = 'prayer' | 'period' | 'break';

export interface BellScheduleEvent {
  id: string;
  type: BellEventType;
  label: string;
  shortLabel?: string;
  /** 1-based period number (1..9) when type === 'period' */
  periodNumber?: number;
  /** 24-hour HH:MM string for native time inputs */
  startTime: string;
  /** 24-hour HH:MM string for native time inputs */
  endTime: string;
}

export interface DayScheduleProfile {
  id: string;
  name: string;
  kind: 'full' | 'half' | 'custom';
  events: BellScheduleEvent[];
}

export interface TimetableConfig {
  schoolName: string;
  classes: string[];
  days: DayId[];
  periodsPerDay: number;
  teachers: TeacherInput[];
  /** Class-wise subject list with assigned teacher and weekly period limits */
  classSubjects: ClassSubjectAllocation[];
  /** Mapping of className -> teacherId designated as Class Teacher */
  classTeachers: Record<string, string>;
  /** Enforce that each class's Class Teacher takes Period 1 on every working day */
  enforceClassTeacherFirstPeriod: boolean;
  /** Rule-locking pins forcing specific subjects strictly to Period 1 or Final Period */
  pinnedRules: PinnedSubjectRule[];
  /** Period Locking Engine: exact day + period slot locks across all or selected classes */
  periodLocks: PeriodLockRule[];
  /** Master Timing & Bell Schedule Profiles (Full-Day Weekday, Half-Day Saturday, Custom) */
  scheduleProfiles: DayScheduleProfile[];
  /** Day-Specific Schedule Rules mapping each day ('mon'..'sat') -> DayScheduleProfile.id */
  dayProfileMap: Record<DayId, string>;
}

export type SlotLockType = 'period_lock' | 'class_teacher_p1' | 'pinned_first' | 'pinned_last' | null;

export interface TimetableSlot {
  teacherId: string;
  teacherName: string;
  subject: string;
  className: string;
  lockedBy?: SlotLockType;
  lockRuleId?: string;
  isCollectiveActivity?: boolean;
}

export interface ConstraintIssue {
  code: string;
  severity: 'error' | 'warning';
  messageEn: string;
  messageOr: string;
}

export interface ConstraintValidationReport {
  isValid: boolean;
  errors: ConstraintIssue[];
  warnings: ConstraintIssue[];
}

export interface TimetableAudit {
  clashCount: number;
  availabilityViolations: number;
  classTeacherP1Violations: number;
  pinViolations: number;
  periodLockViolations: number;
  lockedSlotsCount: number;
  subjectLimitViolations: number;
  allConstraintsMet: boolean;
}

export interface GeneratedTimetable {
  generatedAt: string;
  classes: string[];
  days: DayId[];
  periodsPerDay: number;
  // classGrid[className][dayId][periodIndex]
  classGrid: Record<string, Record<DayId, Array<TimetableSlot | null>>>;
  // teacherGrid[teacherId][dayId][periodIndex]
  teacherGrid: Record<string, Record<DayId, Array<TimetableSlot | null>>>;
  clashCount: number;
  totalFilledSlots: number;
  totalAvailableSlots: number;
  unplacedCount: number;
  validation: ConstraintValidationReport;
  audit: TimetableAudit;
}

export interface SubstituteCandidate {
  teacherId: string;
  teacherName: string;
  subject: string;
  teachesSameClass: boolean;
  sameSubject: boolean;
  periodsOnDay: number;
  weeklyLoad: number;
}

export interface AdjustmentEntry {
  slotKey: string;
  day: DayId;
  periodIndex: number; // 0-based
  className: string;
  absentTeacherId: string;
  absentTeacherName: string;
  subject: string;
  assignedSubstituteId: string | null;
  candidates: SubstituteCandidate[];
}

const ALL_DAY_IDS: DayId[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function buildDefaultClassSubjects(teachers: TeacherInput[]): ClassSubjectAllocation[] {
  const allocations: ClassSubjectAllocation[] = [];
  let idx = 1;
  for (const teacher of teachers) {
    for (const cls of teacher.classes) {
      // Give Class X English 6 periods so Class Teacher Prakash Sahoo covers all 6 P1 slots
      const weeklyLimit =
        teacher.id === 't3' && cls === 'Class X' ? 6 : teacher.periodsPerClassPerWeek;
      allocations.push({
        id: `cs-${idx++}`,
        className: cls,
        subject: teacher.subject,
        teacherId: teacher.id,
        weeklyLimit,
      });
    }
  }
  return allocations;
}

const DEFAULT_TEACHERS: TeacherInput[] = [
  {
    id: 't1',
    name: 'Rajesh Mohanty',
    subject: 'Mathematics',
    classes: ['Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 6,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 30,
  },
  {
    id: 't2',
    name: 'Sunita Dash',
    subject: 'Science',
    classes: ['Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 6,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 30,
  },
  {
    id: 't3',
    name: 'Prakash Sahoo',
    subject: 'English',
    classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 5,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 32,
  },
  {
    id: 't4',
    name: 'Meenakshi Panda',
    subject: 'Odia',
    classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 5,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 30,
  },
  {
    id: 't5',
    name: 'Bikram Nayak',
    subject: 'Social Science',
    classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 5,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 30,
  },
  {
    id: 't6',
    name: 'Ananya Tripathy',
    subject: 'Mathematics',
    classes: ['Class VI', 'Class VII'],
    periodsPerClassPerWeek: 6,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 28,
  },
  {
    id: 't7',
    name: 'Subhashree Behera',
    subject: 'Science',
    classes: ['Class VI', 'Class VII'],
    periodsPerClassPerWeek: 6,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 28,
  },
  {
    id: 't8',
    name: 'Debasis Pradhan',
    subject: 'Sanskrit / Hindi',
    classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 4,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 28,
  },
  {
    id: 't9',
    name: 'Manoj Mishra',
    subject: 'Elective / Computer Lab',
    classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 1,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 18,
  },
  {
    id: 't10',
    name: 'Kabita Mohapatra',
    subject: 'PET & Sports',
    classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
    periodsPerClassPerWeek: 1,
    availableDays: [...ALL_DAY_IDS],
    unavailablePeriods: [],
    maxWeeklyPeriods: 18,
  },
];

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return 0;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatCompactTimeRange(startTime: string, endTime: string): string {
  const fmt = (t: string) => {
    const mins = parseTimeToMinutes(t);
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };
  return `${fmt(startTime)}–${fmt(endTime)}`;
}

export function getEventDurationMinutes(ev: Pick<BellScheduleEvent, 'startTime' | 'endTime'>): number {
  return parseTimeToMinutes(ev.endTime) - parseTimeToMinutes(ev.startTime);
}

export function renumberProfilePeriods(events: BellScheduleEvent[]): BellScheduleEvent[] {
  let pNum = 1;
  return events.map((ev) => {
    if (ev.type === 'period') {
      const nextNum = pNum++;
      const isGenericLabel = /^Period\s+\d+$/i.test(ev.label.trim()) || !ev.label.trim();
      return {
        ...ev,
        periodNumber: nextNum,
        shortLabel: `P${nextNum}`,
        label: isGenericLabel ? `Period ${nextNum}` : ev.label,
      };
    }
    return {
      ...ev,
      periodNumber: undefined,
      shortLabel:
        ev.shortLabel ||
        (ev.type === 'prayer' ? 'PRAYER' : ev.label.toLowerCase().includes('lunch') ? 'LUNCH' : 'RECESS'),
    };
  });
}

export function cascadeProfileEvents(
  events: BellScheduleEvent[],
  fromIndex: number
): BellScheduleEvent[] {
  const next = events.map((ev) => ({ ...ev }));
  for (let i = Math.max(0, fromIndex) + 1; i < next.length; i++) {
    const prevEnd = parseTimeToMinutes(next[i - 1].endTime);
    const prevDur = Math.max(5, getEventDurationMinutes(events[i]) || 35);
    next[i].startTime = formatMinutesToHHMM(prevEnd);
    next[i].endTime = formatMinutesToHHMM(prevEnd + prevDur);
  }
  return next;
}

export function buildDefaultScheduleProfiles(): DayScheduleProfile[] {
  return [
    {
      id: 'profile-weekday',
      name: 'Full-Day Weekday Schedule',
      kind: 'full',
      events: renumberProfilePeriods([
        {
          id: 'ev-wd-prayer',
          type: 'prayer',
          label: 'Morning Prayer / Assembly',
          shortLabel: 'PRAYER',
          startTime: '09:30',
          endTime: '09:45',
        },
        { id: 'ev-wd-p1', type: 'period', label: 'Period 1', startTime: '09:45', endTime: '10:25' },
        { id: 'ev-wd-p2', type: 'period', label: 'Period 2', startTime: '10:25', endTime: '11:05' },
        {
          id: 'ev-wd-recess',
          type: 'break',
          label: 'Short Recess',
          shortLabel: 'RECESS',
          startTime: '11:05',
          endTime: '11:20',
        },
        { id: 'ev-wd-p3', type: 'period', label: 'Period 3', startTime: '11:20', endTime: '12:00' },
        { id: 'ev-wd-p4', type: 'period', label: 'Period 4', startTime: '12:00', endTime: '12:40' },
        {
          id: 'ev-wd-lunch',
          type: 'break',
          label: 'Lunch / MDM Break',
          shortLabel: 'LUNCH',
          startTime: '12:40',
          endTime: '13:20',
        },
        { id: 'ev-wd-p5', type: 'period', label: 'Period 5', startTime: '13:20', endTime: '14:00' },
        { id: 'ev-wd-p6', type: 'period', label: 'Period 6', startTime: '14:00', endTime: '14:40' },
        { id: 'ev-wd-p7', type: 'period', label: 'Period 7', startTime: '14:40', endTime: '15:15' },
        { id: 'ev-wd-p8', type: 'period', label: 'Period 8', startTime: '15:15', endTime: '15:50' },
      ]),
    },
    {
      id: 'profile-halfday',
      name: 'Saturday Half-Day (Condensed)',
      kind: 'half',
      events: renumberProfilePeriods([
        {
          id: 'ev-hd-prayer',
          type: 'prayer',
          label: 'Morning Prayer / Assembly',
          shortLabel: 'PRAYER',
          startTime: '07:00',
          endTime: '07:15',
        },
        { id: 'ev-hd-p1', type: 'period', label: 'Period 1', startTime: '07:15', endTime: '07:50' },
        { id: 'ev-hd-p2', type: 'period', label: 'Period 2', startTime: '07:50', endTime: '08:25' },
        { id: 'ev-hd-p3', type: 'period', label: 'Period 3', startTime: '08:25', endTime: '09:00' },
        {
          id: 'ev-hd-recess',
          type: 'break',
          label: 'Tiffin / Recess Break',
          shortLabel: 'RECESS',
          startTime: '09:00',
          endTime: '09:20',
        },
        { id: 'ev-hd-p4', type: 'period', label: 'Period 4', startTime: '09:20', endTime: '09:55' },
        { id: 'ev-hd-p5', type: 'period', label: 'Period 5', startTime: '09:55', endTime: '10:30' },
      ]),
    },
  ];
}

export const DEFAULT_DAY_PROFILE_MAP: Record<DayId, string> = {
  mon: 'profile-weekday',
  tue: 'profile-weekday',
  wed: 'profile-weekday',
  thu: 'profile-weekday',
  fri: 'profile-weekday',
  sat: 'profile-halfday',
};

export function getProfileForDay(config: TimetableConfig, day: DayId): DayScheduleProfile {
  const profiles =
    config.scheduleProfiles && config.scheduleProfiles.length > 0
      ? config.scheduleProfiles
      : buildDefaultScheduleProfiles();
  const mappedId = config.dayProfileMap?.[day];
  return profiles.find((p) => p.id === mappedId) ?? profiles[0];
}

export function getPeriodEventsForProfile(profile: DayScheduleProfile): BellScheduleEvent[] {
  return profile.events.filter((ev) => ev.type === 'period');
}

export function getActivePeriodCountForDay(config: TimetableConfig, day: DayId): number {
  const profile = getProfileForDay(config, day);
  const count = getPeriodEventsForProfile(profile).length;
  if (count <= 0) return config.periodsPerDay;
  return Math.min(config.periodsPerDay, count);
}

export function getPeriodEventForDay(
  config: TimetableConfig,
  day: DayId,
  periodIndex: number
): BellScheduleEvent | null {
  const profile = getProfileForDay(config, day);
  const periods = getPeriodEventsForProfile(profile);
  return periods[periodIndex] ?? null;
}

export function getPrimaryScheduleProfile(config: TimetableConfig): DayScheduleProfile {
  const profiles =
    config.scheduleProfiles && config.scheduleProfiles.length > 0
      ? config.scheduleProfiles
      : buildDefaultScheduleProfiles();
  const counts = new Map<string, number>();
  for (const day of config.days) {
    const pid = getProfileForDay(config, day).id;
    counts.set(pid, (counts.get(pid) ?? 0) + 1);
  }
  let best = profiles[0];
  let bestScore = -1;
  for (const p of profiles) {
    const c = counts.get(p.id) ?? 0;
    const pCount = getPeriodEventsForProfile(p).length;
    const score = c * 100 + pCount;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function syncPeriodsPerDayFromProfiles(config: TimetableConfig): TimetableConfig {
  const maxPeriods = config.days.reduce((max, day) => {
    const cnt = getPeriodEventsForProfile(getProfileForDay(config, day)).length;
    return Math.max(max, cnt);
  }, 4);
  const clamped = Math.min(9, Math.max(4, maxPeriods));
  return {
    ...config,
    periodsPerDay: clamped,
  };
}

export const DEFAULT_TIMETABLE_CONFIG: TimetableConfig = {
  schoolName: 'Govt. Nodal High School, Sambalpur',
  classes: ['Class VI', 'Class VII', 'Class VIII', 'Class IX', 'Class X'],
  days: [...ALL_DAY_IDS],
  periodsPerDay: 8,
  teachers: DEFAULT_TEACHERS,
  classSubjects: buildDefaultClassSubjects(DEFAULT_TEACHERS),
  classTeachers: {
    'Class VI': 't6',
    'Class VII': 't7',
    'Class VIII': 't1',
    'Class IX': 't2',
    'Class X': 't3',
  },
  enforceClassTeacherFirstPeriod: true,
  pinnedRules: [
    {
      id: 'pin-elective-last',
      subject: 'Elective / Computer Lab',
      position: 'last',
      classes: [],
    },
    {
      id: 'pin-pet-last',
      subject: 'PET & Sports',
      position: 'last',
      classes: [],
    },
  ],
  periodLocks: [
    {
      id: 'lock-mass-drill-sat-p1',
      subject: 'Mass Drill & Assembly',
      supervisorLabel: 'PET & All Staff',
      days: ['sat'],
      slotPreset: 'first',
      periodIndices: [0],
      classes: [],
      deductFromSubjectQuota: true,
    },
    {
      id: 'lock-club-sat-last2',
      subject: 'Club & Co-Curricular Activities',
      supervisorLabel: 'Club Mentors / All Staff',
      days: ['sat'],
      slotPreset: 'last_two',
      periodIndices: [3, 4],
      classes: [],
      deductFromSubjectQuota: true,
    },
  ],
  scheduleProfiles: buildDefaultScheduleProfiles(),
  dayProfileMap: { ...DEFAULT_DAY_PROFILE_MAP },
};

const STORAGE_CONFIG_KEY = 'sahayata_hub_timetable_config_v3';
const STORAGE_RESULT_KEY = 'sahayata_hub_timetable_result_v3';

function normalizeConfig(raw: Partial<TimetableConfig>): TimetableConfig {
  const days =
    Array.isArray(raw.days) && raw.days.length > 0 ? raw.days : [...DEFAULT_TIMETABLE_CONFIG.days];
  const classes =
    Array.isArray(raw.classes) && raw.classes.length > 0
      ? raw.classes
      : [...DEFAULT_TIMETABLE_CONFIG.classes];
  const periodsPerDay =
    typeof raw.periodsPerDay === 'number'
      ? Math.min(9, Math.max(4, raw.periodsPerDay))
      : DEFAULT_TIMETABLE_CONFIG.periodsPerDay;

  const teachers: TeacherInput[] =
    Array.isArray(raw.teachers) && raw.teachers.length > 0
      ? raw.teachers.map((t) => ({
          id: t.id,
          name: t.name,
          subject: t.subject,
          classes: Array.isArray(t.classes) ? t.classes : [],
          periodsPerClassPerWeek: Math.max(1, Number(t.periodsPerClassPerWeek) || 4),
          availableDays:
            Array.isArray(t.availableDays) && t.availableDays.length > 0
              ? t.availableDays
              : [...ALL_DAY_IDS],
          unavailablePeriods: Array.isArray(t.unavailablePeriods) ? t.unavailablePeriods : [],
          maxWeeklyPeriods: Math.max(1, Number(t.maxWeeklyPeriods) || 30),
        }))
      : DEFAULT_TIMETABLE_CONFIG.teachers;

  const classSubjects: ClassSubjectAllocation[] =
    Array.isArray(raw.classSubjects) && raw.classSubjects.length > 0
      ? raw.classSubjects.filter(
          (cs) => classes.includes(cs.className) && teachers.some((t) => t.id === cs.teacherId)
        )
      : buildDefaultClassSubjects(teachers).filter((cs) => classes.includes(cs.className));

  const classTeachers: Record<string, string> = {};
  if (raw.classTeachers && typeof raw.classTeachers === 'object') {
    for (const cls of classes) {
      const tid = raw.classTeachers[cls];
      if (tid && teachers.some((t) => t.id === tid)) {
        classTeachers[cls] = tid;
      }
    }
  }

  const pinnedRules: PinnedSubjectRule[] = Array.isArray(raw.pinnedRules)
    ? raw.pinnedRules.filter((r) => r && r.subject && (r.position === 'first' || r.position === 'last'))
    : [];

  const validPresets: PeriodLockSlotPreset[] = ['first', 'first_two', 'last', 'last_two', 'custom'];
  const periodLocks: PeriodLockRule[] = Array.isArray(raw.periodLocks)
    ? raw.periodLocks
        .filter((r) => r && typeof r.subject === 'string' && r.subject.trim().length > 0)
        .map((r) => {
          const preset: PeriodLockSlotPreset = validPresets.includes(r.slotPreset)
            ? r.slotPreset
            : 'custom';
          const cleanDays = Array.isArray(r.days)
            ? r.days.filter((d): d is DayId => ALL_DAY_IDS.includes(d))
            : [];
          const cleanPeriods = Array.isArray(r.periodIndices)
            ? Array.from(
                new Set(
                  r.periodIndices
                    .map((p) => Number(p))
                    .filter((p) => Number.isInteger(p) && p >= 0 && p < periodsPerDay)
                )
              ).sort((a, b) => a - b)
            : [];
          const cleanClasses = Array.isArray(r.classes)
            ? r.classes.filter((c) => classes.includes(c))
            : [];
          return {
            id: r.id || `lock-${Math.random().toString(36).slice(2, 8)}`,
            subject: r.subject.trim(),
            supervisorLabel: r.supervisorLabel?.trim() || undefined,
            teacherId:
              r.teacherId && teachers.some((t) => t.id === r.teacherId) ? r.teacherId : undefined,
            days: cleanDays.length > 0 ? cleanDays : [days[days.length - 1] ?? 'sat'],
            slotPreset: preset,
            periodIndices: cleanPeriods,
            classes: cleanClasses,
            deductFromSubjectQuota: r.deductFromSubjectQuota !== false,
          };
        })
    : [];

  const defaultProfiles = buildDefaultScheduleProfiles();
  const scheduleProfiles: DayScheduleProfile[] =
    Array.isArray(raw.scheduleProfiles) && raw.scheduleProfiles.length > 0
      ? raw.scheduleProfiles
          .filter((p) => p && p.id && Array.isArray(p.events) && p.events.length > 0)
          .map((p) => ({
            id: p.id,
            name: p.name?.trim() || 'Custom Schedule',
            kind: p.kind === 'full' || p.kind === 'half' || p.kind === 'custom' ? p.kind : 'custom',
            events: renumberProfilePeriods(
              p.events.map((ev, idx) => ({
                id: ev.id || `ev-${p.id}-${idx}`,
                type:
                  ev.type === 'prayer' || ev.type === 'period' || ev.type === 'break'
                    ? ev.type
                    : 'period',
                label: ev.label?.trim() || 'Event',
                shortLabel: ev.shortLabel,
                periodNumber: ev.periodNumber,
                startTime: ev.startTime || '09:30',
                endTime: ev.endTime || '10:10',
              }))
            ),
          }))
      : defaultProfiles;

  const validProfileIds = new Set(scheduleProfiles.map((p) => p.id));
  const fallbackProfileId = scheduleProfiles[0]?.id ?? defaultProfiles[0].id;
  const dayProfileMap: Record<DayId, string> = { ...DEFAULT_DAY_PROFILE_MAP };
  for (const d of ALL_DAY_IDS) {
    const candidate = raw.dayProfileMap?.[d] ?? DEFAULT_DAY_PROFILE_MAP[d];
    dayProfileMap[d] = validProfileIds.has(candidate) ? candidate : fallbackProfileId;
  }

  return syncPeriodsPerDayFromProfiles({
    schoolName: raw.schoolName || DEFAULT_TIMETABLE_CONFIG.schoolName,
    classes,
    days,
    periodsPerDay,
    teachers,
    classSubjects,
    classTeachers,
    enforceClassTeacherFirstPeriod:
      typeof raw.enforceClassTeacherFirstPeriod === 'boolean'
        ? raw.enforceClassTeacherFirstPeriod
        : true,
    pinnedRules,
    periodLocks,
    scheduleProfiles,
    dayProfileMap,
  });
}

export function loadSavedTimetableConfig(): TimetableConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return DEFAULT_TIMETABLE_CONFIG;
    return normalizeConfig(JSON.parse(raw) as Partial<TimetableConfig>);
  } catch {
    return DEFAULT_TIMETABLE_CONFIG;
  }
}

export function saveTimetableConfig(config: TimetableConfig): void {
  try {
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedTimetableResult(): GeneratedTimetable | null {
  try {
    const raw = localStorage.getItem(STORAGE_RESULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GeneratedTimetable;
    if (
      !parsed ||
      !parsed.audit ||
      !parsed.validation ||
      typeof parsed.audit.periodLockViolations !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveTimetableResult(result: GeneratedTimetable): void {
  try {
    localStorage.setItem(STORAGE_RESULT_KEY, JSON.stringify(result));
  } catch {
    // Ignore storage quota errors
  }
}

function createEmptyGrid<T>(
  rowKeys: string[],
  days: DayId[],
  periodsPerDay: number
): Record<string, Record<DayId, Array<T | null>>> {
  const grid: Record<string, Record<DayId, Array<T | null>>> = {};
  for (const key of rowKeys) {
    grid[key] = {} as Record<DayId, Array<T | null>>;
    for (const day of days) {
      grid[key][day] = Array.from({ length: periodsPerDay }, () => null);
    }
  }
  return grid;
}

function subjectMatchesRule(subject: string, ruleSubject: string): boolean {
  return subject.trim().toLowerCase() === ruleSubject.trim().toLowerCase();
}

export function getPinPositionForAllocation(
  allocation: ClassSubjectAllocation,
  pinnedRules: PinnedSubjectRule[]
): PinPosition | null {
  for (const rule of pinnedRules) {
    if (!subjectMatchesRule(allocation.subject, rule.subject)) continue;
    if (rule.classes.length === 0 || rule.classes.includes(allocation.className)) {
      return rule.position;
    }
  }
  return null;
}

export function isTeacherAvailableAt(
  teacher: TeacherInput,
  day: DayId,
  periodIndex: number
): boolean {
  if (!teacher.availableDays.includes(day)) return false;
  if (teacher.unavailablePeriods.includes(periodIndex)) return false;
  return true;
}

/**
 * Resolves exact 0-based period indices for a PeriodLockRule given the school's `periodsPerDay`.
 * Presets ('first', 'first_two', 'last', 'last_two') dynamically track schedule length changes.
 */
export function resolvePeriodIndicesForLock(
  rule: Pick<PeriodLockRule, 'slotPreset' | 'periodIndices'>,
  periodsPerDay: number
): number[] {
  const maxP = Math.max(1, periodsPerDay);
  switch (rule.slotPreset) {
    case 'first':
      return [0];
    case 'first_two':
      return maxP >= 2 ? [0, 1] : [0];
    case 'last':
      return [maxP - 1];
    case 'last_two':
      return maxP >= 2 ? [maxP - 2, maxP - 1] : [maxP - 1];
    case 'custom':
    default:
      return Array.from(
        new Set(
          rule.periodIndices.filter((p) => Number.isInteger(p) && p >= 0 && p < maxP)
        )
      ).sort((a, b) => a - b);
  }
}

export interface ResolvedPeriodLockCell {
  rule: PeriodLockRule;
  className: string;
  day: DayId;
  periodIndex: number;
}

/**
 * Expands all PeriodLockRules into concrete `(className, day, periodIndex)` locked cells
 * filtered to the currently active `classes`, `days`, and `periodsPerDay`.
 */
export function expandPeriodLockCells(config: TimetableConfig): ResolvedPeriodLockCell[] {
  const cells: ResolvedPeriodLockCell[] = [];
  const rules = config.periodLocks ?? [];

  for (const rule of rules) {
    const targetClasses =
      rule.classes.length === 0
        ? config.classes
        : rule.classes.filter((c) => config.classes.includes(c));
    const targetDays = rule.days.filter((d) => config.days.includes(d));

    for (const cls of targetClasses) {
      for (const day of targetDays) {
        const dayPeriodCount = getActivePeriodCountForDay(config, day);
        const targetPeriods = resolvePeriodIndicesForLock(rule, dayPeriodCount);
        for (const p of targetPeriods) {
          cells.push({ rule, className: cls, day, periodIndex: p });
        }
      }
    }
  }

  return cells;
}

export const COLLECTIVE_ACTIVITY_TEACHER_ID = '__school_activity__';

/**
 * Verifies all teacher availability, weekly subject/teacher limits, Class Teacher P1 rules,
 * and First/Last Period pinned subject rules before generating the timetable grid.
 */
export function validateTimetableConstraints(config: TimetableConfig): ConstraintValidationReport {
  const errors: ConstraintIssue[] = [];
  const warnings: ConstraintIssue[] = [];

  const {
    classes,
    days,
    periodsPerDay,
    teachers,
    classSubjects,
    classTeachers,
    enforceClassTeacherFirstPeriod,
    pinnedRules,
    periodLocks = [],
  } = config;

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const totalSlotsPerClass = days.reduce(
    (sum, d) => sum + getActivePeriodCountForDay(config, d),
    0
  );
  const getLastPeriodForDay = (d: DayId) => Math.max(0, getActivePeriodCountForDay(config, d) - 1);

  // 0. Period Locking Engine: expand exact locked cells & check overlaps/teacher conflicts
  const expandedLocks = expandPeriodLockCells(config);
  const lockedCellMap = new Map<string, PeriodLockRule>();
  const lockedCountByClass = new Map<string, number>();
  const lockedTeacherSlotMap = new Map<string, { rule: PeriodLockRule; classes: string[] }>();
  const deductedQuotaByAlloc = new Map<string, number>();

  for (const cell of expandedLocks) {
    const cellKey = `${cell.className}::${cell.day}::${cell.periodIndex}`;
    const existing = lockedCellMap.get(cellKey);
    if (existing && existing.id !== cell.rule.id) {
      const dayMeta = ALL_DAYS.find((d) => d.id === cell.day);
      errors.push({
        code: 'PERIOD_LOCK_OVERLAP',
        severity: 'error',
        messageEn: `Period lock conflict in ${cell.className} on ${dayMeta?.fullEn ?? cell.day} P${cell.periodIndex + 1}: both "${existing.subject}" and "${cell.rule.subject}" are locked to the same slot.`,
        messageOr: `${cell.className} ରେ ${dayMeta?.fullOr ?? cell.day} P${cell.periodIndex + 1} ରେ "${existing.subject}" ଓ "${cell.rule.subject}" ଉଭୟ ଲକ୍ ହୋଇଛି।`,
      });
      continue;
    }

    lockedCellMap.set(cellKey, cell.rule);
    lockedCountByClass.set(cell.className, (lockedCountByClass.get(cell.className) ?? 0) + 1);

    // Track quota deduction if this locked activity matches an existing class subject
    if (cell.rule.deductFromSubjectQuota !== false) {
      const matchingAlloc = classSubjects.find(
        (a) =>
          a.className === cell.className &&
          subjectMatchesRule(a.subject, cell.rule.subject) &&
          (!cell.rule.teacherId || a.teacherId === cell.rule.teacherId) &&
          (deductedQuotaByAlloc.get(a.id) ?? 0) < a.weeklyLimit
      );
      if (matchingAlloc) {
        deductedQuotaByAlloc.set(
          matchingAlloc.id,
          (deductedQuotaByAlloc.get(matchingAlloc.id) ?? 0) + 1
        );
      }
    }

    // If lock is tied to a single specific teacher, verify availability and no multi-class clash
    if (cell.rule.teacherId) {
      const t = teacherMap.get(cell.rule.teacherId);
      if (t && !isTeacherAvailableAt(t, cell.day, cell.periodIndex)) {
        const dayMeta = ALL_DAYS.find((d) => d.id === cell.day);
        errors.push({
          code: 'PERIOD_LOCK_TEACHER_UNAVAILABLE',
          severity: 'error',
          messageEn: `Locked slot "${cell.rule.subject}" (${dayMeta?.shortEn ?? cell.day} P${cell.periodIndex + 1}) assigns ${t.name}, who is marked unavailable then.`,
          messageOr: `ଲକ୍ ହୋଇଥିବା "${cell.rule.subject}" (${dayMeta?.shortOr ?? cell.day} P${cell.periodIndex + 1}) ପାଇଁ ${t.name} ଅନୁପଲବ୍ଧ ଅଛନ୍ତି।`,
        });
      }
      const tSlotKey = `${cell.rule.teacherId}::${cell.day}::${cell.periodIndex}`;
      const entry = lockedTeacherSlotMap.get(tSlotKey) ?? { rule: cell.rule, classes: [] };
      if (!entry.classes.includes(cell.className)) {
        entry.classes.push(cell.className);
      }
      lockedTeacherSlotMap.set(tSlotKey, entry);
    }
  }

  for (const [tSlotKey, entry] of lockedTeacherSlotMap.entries()) {
    if (entry.classes.length > 1) {
      const [tid, dayId, pStr] = tSlotKey.split('::');
      const tName = teacherMap.get(tid)?.name ?? tid;
      const dayMeta = ALL_DAYS.find((d) => d.id === dayId);
      errors.push({
        code: 'PERIOD_LOCK_TEACHER_CLASH',
        severity: 'error',
        messageEn: `${tName} cannot be locked to "${entry.rule.subject}" across multiple classes (${entry.classes.join(', ')}) simultaneously on ${dayMeta?.shortEn ?? dayId} P${Number(pStr) + 1}. Switch the lock to "All Staff / Collective Activity".`,
        messageOr: `${tName} ଏକା ସମୟରେ ଏକାଧିକ ଶ୍ରେଣୀ (${entry.classes.join(', ')}) ପାଇଁ ${dayMeta?.shortOr ?? dayId} P${Number(pStr) + 1} ରେ ଲକ୍ ହୋଇପାରିବେ ନାହିଁ। ଏହାକୁ "ସମସ୍ତ ଶିକ୍ଷକ / ସାମୂହିକ କାର୍ଯ୍ୟକ୍ରମ" କରନ୍ତୁ।`,
      });
    }
  }

  // Warn if a periodLock has no active periods resolved
  for (const rule of periodLocks) {
    const resolved = resolvePeriodIndicesForLock(rule, periodsPerDay);
    const activeDays = rule.days.filter((d) => days.includes(d));
    if (resolved.length === 0 || activeDays.length === 0) {
      warnings.push({
        code: 'PERIOD_LOCK_INACTIVE',
        severity: 'warning',
        messageEn: `Period lock "${rule.subject}" has no active days or periods in the current schedule.`,
        messageOr: `ପିରିୟଡ୍ ଲକ୍ "${rule.subject}" ବର୍ତ୍ତମାନର କାର୍ଯ୍ୟ ଦିବସ କିମ୍ବା ପିରିୟଡ୍ ସୀମାରେ ସକ୍ରିୟ ନାହିଁ।`,
      });
    }
  }

  const isCellLocked = (cls: string, day: DayId, periodIdx: number) =>
    lockedCellMap.has(`${cls}::${day}::${periodIdx}`);

  // 1. Check duplicate conflicting pins on the same (class, subject)
  for (const alloc of classSubjects) {
    const matchingRules = pinnedRules.filter(
      (r) =>
        subjectMatchesRule(alloc.subject, r.subject) &&
        (r.classes.length === 0 || r.classes.includes(alloc.className))
    );
    const positions = new Set(matchingRules.map((r) => r.position));
    if (positions.size > 1) {
      errors.push({
        code: 'CONFLICTING_PIN_POSITION',
        severity: 'error',
        messageEn: `"${alloc.subject}" in ${alloc.className} is pinned to both First and Last period.`,
        messageOr: `${alloc.className} ରେ "${alloc.subject}" ପ୍ରଥମ ଓ ଶେଷ ଉଭୟ ପିରିୟଡରେ ଲକ୍ ହୋଇଛି।`,
      });
    }
  }

  // 2. Class-wise total weekly period limit check (accounting for Period Locks)
  for (const cls of classes) {
    const clsAllocs = classSubjects.filter((a) => a.className === cls);
    const remainingRegularPeriods = clsAllocs.reduce(
      (sum, a) => sum + Math.max(0, a.weeklyLimit - (deductedQuotaByAlloc.get(a.id) ?? 0)),
      0
    );
    const lockedCount = lockedCountByClass.get(cls) ?? 0;
    const totalClassPeriods = remainingRegularPeriods + lockedCount;
    if (totalClassPeriods > totalSlotsPerClass) {
      errors.push({
        code: 'CLASS_OVERBOOKED',
        severity: 'error',
        messageEn: `${cls} needs ${totalClassPeriods} weekly slots (${lockedCount} locked + ${remainingRegularPeriods} academic), exceeding ${totalSlotsPerClass} available slots (${days.length} days × ${periodsPerDay} periods).`,
        messageOr: `${cls} ପାଇଁ ${totalClassPeriods} ସ୍ଲଟ୍ (${lockedCount} ଲକ୍ + ${remainingRegularPeriods} ବିଷୟ) ଦରକାର, ଯାହା ମୋଟ ${totalSlotsPerClass} ସ୍ଲଟ୍ ଠାରୁ ଅଧିକ।`,
      });
    }
    if (totalClassPeriods === 0) {
      warnings.push({
        code: 'CLASS_NO_SUBJECTS',
        severity: 'warning',
        messageEn: `${cls} has no subjects assigned yet.`,
        messageOr: `${cls} ପାଇଁ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ବିଷୟ ଯୋଡ଼ାଯାଇନାହିଁ।`,
      });
    }
  }

  // 3. Teacher weekly limit & actual availability capacity check
  const teacherDemandMap = new Map<string, number>();
  for (const alloc of classSubjects) {
    if (!classes.includes(alloc.className)) continue;
    const deducted = deductedQuotaByAlloc.get(alloc.id) ?? 0;
    teacherDemandMap.set(
      alloc.teacherId,
      (teacherDemandMap.get(alloc.teacherId) ?? 0) + Math.max(0, alloc.weeklyLimit - deducted)
    );
  }
  for (const cell of expandedLocks) {
    if (cell.rule.teacherId && teacherMap.has(cell.rule.teacherId)) {
      teacherDemandMap.set(
        cell.rule.teacherId,
        (teacherDemandMap.get(cell.rule.teacherId) ?? 0) + 1
      );
    }
  }

  for (const teacher of teachers) {
    const demand = teacherDemandMap.get(teacher.id) ?? 0;
    const activeDays = days.filter((d) => teacher.availableDays.includes(d));
    const physicalCapacity = activeDays.reduce((sum, d) => {
      const dayPeriods = getActivePeriodCountForDay(config, d);
      const openToday = Array.from({ length: dayPeriods }, (_, idx) => idx).filter(
        (p) => !teacher.unavailablePeriods.includes(p)
      ).length;
      return sum + openToday;
    }, 0);

    if (demand > teacher.maxWeeklyPeriods) {
      errors.push({
        code: 'TEACHER_MAX_LIMIT_EXCEEDED',
        severity: 'error',
        messageEn: `${teacher.name} is assigned ${demand} weekly periods, exceeding their max limit of ${teacher.maxWeeklyPeriods}.`,
        messageOr: `${teacher.name} ଙ୍କୁ ${demand} ପିରିୟଡ୍ ଦିଆଯାଇଛି, ଯାହା ତାଙ୍କର ସର୍ବାଧିକ ସୀମା (${teacher.maxWeeklyPeriods}) ଠାରୁ ଅଧିକ।`,
      });
    }

    if (demand > physicalCapacity) {
      errors.push({
        code: 'TEACHER_AVAILABILITY_EXCEEDED',
        severity: 'error',
        messageEn: `${teacher.name} needs ${demand} periods, but is only available for ${physicalCapacity} active slots across ${activeDays.length} working day(s).`,
        messageOr: `${teacher.name} ଙ୍କୁ ${demand} ପିରିୟଡ୍ ଦରକାର, କିନ୍ତୁ ସେ କେବଳ ${physicalCapacity} ସ୍ଲଟରେ ଉପଲବ୍ଧ ଅଛନ୍ତି।`,
      });
    }
  }

  // 4. Class Teacher Period 1 enforcement validation (respecting explicit Period Locks on P1)
  if (enforceClassTeacherFirstPeriod) {
    const ctUsage = new Map<string, string[]>();
    for (const cls of classes) {
      const ctId = classTeachers[cls];
      if (!ctId) {
        warnings.push({
          code: 'MISSING_CLASS_TEACHER',
          severity: 'warning',
          messageEn: `No Class Teacher selected for ${cls}. Period 1 will be filled by any available subject.`,
          messageOr: `${cls} ପାଇଁ କୌଣସି ଶ୍ରେଣୀ ଶିକ୍ଷକ ବଛାଯାଇନାହିଁ। ପ୍ରଥମ ପିରିୟଡ୍ ଅନ୍ୟ ବିଷୟରେ ପୂରଣ ହେବ।`,
        });
        continue;
      }

      const list = ctUsage.get(ctId) ?? [];
      list.push(cls);
      ctUsage.set(ctId, list);

      const ctTeacher = teacherMap.get(ctId);
      if (!ctTeacher) continue;

      // Only require Class Teacher on working days where P1 is NOT explicitly locked by a Period Lock
      const requiredP1Days = days.filter((d) => !isCellLocked(cls, d, 0));

      const missingDays = requiredP1Days.filter((d) => !isTeacherAvailableAt(ctTeacher, d, 0));
      if (missingDays.length > 0) {
        errors.push({
          code: 'CLASS_TEACHER_P1_UNAVAILABLE',
          severity: 'error',
          messageEn: `Class Teacher ${ctTeacher.name} (${cls}) is unavailable for Period 1 on ${missingDays.length} non-locked working day(s).`,
          messageOr: `${cls} ର ଶ୍ରେଣୀ ଶିକ୍ଷକ ${ctTeacher.name} ${missingDays.length}ଟି କାର୍ଯ୍ୟ ଦିବସରେ ପ୍ରଥମ ପିରିୟଡ୍ ପାଇଁ ଉପଲବ୍ଧ ନାହାନ୍ତି।`,
        });
      }

      const ctClassAllocs = classSubjects.filter(
        (a) => a.className === cls && a.teacherId === ctId
      );
      const ctClassPeriods = ctClassAllocs.reduce(
        (sum, a) => sum + Math.max(0, a.weeklyLimit - (deductedQuotaByAlloc.get(a.id) ?? 0)),
        0
      );
      if (ctClassPeriods < requiredP1Days.length) {
        errors.push({
          code: 'CLASS_TEACHER_INSUFFICIENT_PERIODS',
          severity: 'error',
          messageEn: `Class Teacher ${ctTeacher.name} has only ${ctClassPeriods} weekly periods in ${cls}, but needs at least ${requiredP1Days.length} to cover Period 1 on all non-locked days.`,
          messageOr: `${cls} ରେ ଶ୍ରେଣୀ ଶିକ୍ଷକ ${ctTeacher.name} ଙ୍କର କେବଳ ${ctClassPeriods} ପିରିୟଡ୍ ଅଛି; ପ୍ରଥମ ପିରିୟଡ୍ ପାଇଁ ଅତିକମରେ ${requiredP1Days.length} ପିରିୟଡ୍ ଦରକାର।`,
        });
      }

      const conflictingP1Allocs = classSubjects.filter(
        (a) =>
          a.className === cls &&
          a.teacherId !== ctId &&
          getPinPositionForAllocation(a, pinnedRules) === 'first' &&
          Math.max(0, a.weeklyLimit - (deductedQuotaByAlloc.get(a.id) ?? 0)) > 0
      );
      if (conflictingP1Allocs.length > 0 && requiredP1Days.length > 0) {
        errors.push({
          code: 'CLASS_TEACHER_P1_PIN_CONFLICT',
          severity: 'error',
          messageEn: `${cls} locks Period 1 to Class Teacher ${ctTeacher.name}, which conflicts with pinned First-Period subject "${conflictingP1Allocs[0].subject}".`,
          messageOr: `${cls} ରେ ପ୍ରଥମ ପିରିୟଡ୍ ଶ୍ରେଣୀ ଶିକ୍ଷକ ${ctTeacher.name} ଙ୍କ ପାଇଁ ଲକ୍ ଅଛି, ଯାହା "${conflictingP1Allocs[0].subject}" ପିନ୍ ନିୟମ ସହ ଦ୍ୱନ୍ଦ୍ୱ କରୁଛି।`,
        });
      }
    }

    for (const [ctId, assignedClasses] of ctUsage.entries()) {
      if (assignedClasses.length > 1) {
        const tName = teacherMap.get(ctId)?.name ?? ctId;
        errors.push({
          code: 'DUPLICATE_CLASS_TEACHER_P1',
          severity: 'error',
          messageEn: `${tName} is assigned as Class Teacher for multiple classes (${assignedClasses.join(', ')}), causing a Period 1 clash.`,
          messageOr: `${tName} ଏକାଧିକ ଶ୍ରେଣୀ (${assignedClasses.join(', ')}) ପାଇଁ ଶ୍ରେଣୀ ଶିକ୍ଷକ ଭାବେ ବଛାଯାଇଛନ୍ତି, ଯାହା ପ୍ରଥମ ପିରିୟଡରେ ଦ୍ୱନ୍ଦ୍ୱ କରିବ।`,
        });
      }
    }
  }

  // 5. Pinned Subject Rules (First / Last Period) capacity & availability check (accounting for Period Locks & Day Profiles)
  for (const pos of ['first', 'last'] as PinPosition[]) {
    const targetPeriodForDay = (d: DayId) => (pos === 'first' ? 0 : getLastPeriodForDay(d));
    const posLabelEn = pos === 'first' ? 'First Period (P1)' : 'Last Period';
    const posLabelOr = pos === 'first' ? 'ପ୍ରଥମ ପିରିୟଡ୍ (P1)' : 'ଶେଷ ପିରିୟଡ୍';

    // Per-class pinned slot count cannot exceed non-locked working days at targetPeriod
    for (const cls of classes) {
      const pinnedInClass = classSubjects.filter(
        (a) => a.className === cls && getPinPositionForAllocation(a, pinnedRules) === pos
      );
      const totalPinned = pinnedInClass.reduce(
        (sum, a) => sum + Math.max(0, a.weeklyLimit - (deductedQuotaByAlloc.get(a.id) ?? 0)),
        0
      );
      const openDaysAtTarget = days.filter(
        (d) => !isCellLocked(cls, d, targetPeriodForDay(d))
      ).length;
      if (totalPinned > openDaysAtTarget) {
        errors.push({
          code: 'CLASS_PIN_OVERFLOW',
          severity: 'error',
          messageEn: `${cls} has ${totalPinned} period(s) pinned to ${posLabelEn}, but only ${openDaysAtTarget} non-locked working day(s) are open at that slot.`,
          messageOr: `${cls} ରେ ${posLabelOr} ପାଇଁ ${totalPinned} ପିରିୟଡ୍ ପିନ୍ ହୋଇଛି, କିନ୍ତୁ କେବଳ ${openDaysAtTarget} ଖୋଲା ଦିନ ଉପଲବ୍ଧ ଅଛି।`,
        });
      }
    }

    // Per-teacher pinned slot count cannot exceed days where teacher is free & at least one target class is unlocked
    const teacherPinnedAllocs = new Map<string, { count: number; classes: Set<string> }>();
    for (const alloc of classSubjects) {
      if (!classes.includes(alloc.className)) continue;
      if (getPinPositionForAllocation(alloc, pinnedRules) !== pos) continue;
      const rem = Math.max(0, alloc.weeklyLimit - (deductedQuotaByAlloc.get(alloc.id) ?? 0));
      if (rem <= 0) continue;
      const entry = teacherPinnedAllocs.get(alloc.teacherId) ?? { count: 0, classes: new Set() };
      entry.count += rem;
      entry.classes.add(alloc.className);
      teacherPinnedAllocs.set(alloc.teacherId, entry);
    }

    for (const [tid, entry] of teacherPinnedAllocs.entries()) {
      const teacher = teacherMap.get(tid);
      if (!teacher) continue;
      const availDaysAtTarget = days.filter((d) => {
        const tp = targetPeriodForDay(d);
        return (
          isTeacherAvailableAt(teacher, d, tp) &&
          Array.from(entry.classes).some((cls) => !isCellLocked(cls, d, tp))
        );
      }).length;
      if (entry.count > availDaysAtTarget) {
        errors.push({
          code: 'TEACHER_PIN_CAPACITY_EXCEEDED',
          severity: 'error',
          messageEn: `${teacher.name} has ${entry.count} periods pinned to ${posLabelEn}, but only ${availDaysAtTarget} unlocked day(s) are available at that slot.`,
          messageOr: `${teacher.name} ଙ୍କର ${posLabelOr} ରେ ${entry.count} ପିରିୟଡ୍ ପିନ୍ ହୋଇଛି, କିନ୍ତୁ କେବଳ ${availDaysAtTarget} ଖୋଲା ଦିନ ଉପଲବ୍ଧ ଅଛି।`,
        });
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Generates a constraint-verified, clash-free weekly class & teacher timetable using
 * rule-locked CSP scheduling (Class Teacher P1 lock + First/Last Period pins + Teacher
 * availability + Weekly subject/teacher limits + constraint-preserving swap repair).
 */
export function generateClashFreeTimetable(
  config: TimetableConfig,
  seedOffset = 0
): GeneratedTimetable {
  const validation = validateTimetableConstraints(config);
  const {
    classes,
    days,
    periodsPerDay,
    teachers,
    classSubjects,
    classTeachers,
    enforceClassTeacherFirstPeriod,
    pinnedRules,
  } = config;

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const dayActivePeriodsMap = new Map<DayId, number>(
    days.map((d) => [d, getActivePeriodCountForDay(config, d)])
  );
  const getDayPeriods = (d: DayId) => dayActivePeriodsMap.get(d) ?? periodsPerDay;
  const getDayLastPeriod = (d: DayId) => Math.max(0, getDayPeriods(d) - 1);
  const totalAvailableSlots =
    classes.length * days.reduce((sum, d) => sum + getDayPeriods(d), 0);

  const runSingleAttempt = (attemptSeed: number): GeneratedTimetable => {
    const classGrid = createEmptyGrid<TimetableSlot>(classes, days, periodsPerDay);
    const teacherGrid = createEmptyGrid<TimetableSlot>(
      teachers.map((t) => t.id),
      days,
      periodsPerDay
    );
    const teacherAssignedCount = new Map<string, number>(teachers.map((t) => [t.id, 0]));

    const hashUnit = (str: string) => {
      let h = 2166136261 ^ attemptSeed;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0) % 1000;
    };

    const placeSlot = (
      className: string,
      day: DayId,
      period: number,
      teacher: TeacherInput,
      subject: string,
      lockedBy: SlotLockType
    ) => {
      const slot: TimetableSlot = {
        teacherId: teacher.id,
        teacherName: teacher.name,
        subject,
        className,
        lockedBy,
      };
      classGrid[className][day][period] = slot;
      teacherGrid[teacher.id][day][period] = slot;
      teacherAssignedCount.set(teacher.id, (teacherAssignedCount.get(teacher.id) ?? 0) + 1);
    };

    // Track remaining weekly periods to schedule per allocation id
    const remainingByAlloc = new Map<string, number>();
    for (const alloc of classSubjects) {
      if (classes.includes(alloc.className) && teacherMap.has(alloc.teacherId)) {
        remainingByAlloc.set(alloc.id, Math.max(0, alloc.weeklyLimit));
      }
    }

    let unplacedCount = 0;

    // PHASE 0 (HIGHEST PRIORITY): Period Locking Engine — pin exact (day, period) slots strictly
    const expandedLocks = expandPeriodLockCells(config);
    const lockedCellSet = new Set<string>();
    const lockedDeductionsByAlloc = new Map<string, number>();

    for (const cell of expandedLocks) {
      const { rule, className, day, periodIndex } = cell;
      if (classGrid[className][day][periodIndex] !== null) continue;

      const boundTeacher = rule.teacherId ? teacherMap.get(rule.teacherId) : undefined;
      if (boundTeacher) {
        if (teacherGrid[boundTeacher.id][day][periodIndex] !== null) continue;
        const slot: TimetableSlot = {
          teacherId: boundTeacher.id,
          teacherName: boundTeacher.name,
          subject: rule.subject,
          className,
          lockedBy: 'period_lock',
          lockRuleId: rule.id,
          isCollectiveActivity: false,
        };
        classGrid[className][day][periodIndex] = slot;
        teacherGrid[boundTeacher.id][day][periodIndex] = slot;
        teacherAssignedCount.set(
          boundTeacher.id,
          (teacherAssignedCount.get(boundTeacher.id) ?? 0) + 1
        );
      } else {
        const slot: TimetableSlot = {
          teacherId: COLLECTIVE_ACTIVITY_TEACHER_ID,
          teacherName: rule.supervisorLabel?.trim() || 'All Staff / Activity',
          subject: rule.subject,
          className,
          lockedBy: 'period_lock',
          lockRuleId: rule.id,
          isCollectiveActivity: true,
        };
        classGrid[className][day][periodIndex] = slot;
      }

      lockedCellSet.add(`${className}::${day}::${periodIndex}`);

      // If this locked subject matches an allocation in classSubjects, count it toward that weekly quota
      if (rule.deductFromSubjectQuota !== false) {
        const matchingAlloc = classSubjects.find(
          (a) =>
            a.className === className &&
            subjectMatchesRule(a.subject, rule.subject) &&
            (!rule.teacherId || a.teacherId === rule.teacherId) &&
            (remainingByAlloc.get(a.id) ?? 0) > 0
        );
        if (matchingAlloc) {
          remainingByAlloc.set(
            matchingAlloc.id,
            Math.max(0, (remainingByAlloc.get(matchingAlloc.id) ?? 0) - 1)
          );
          lockedDeductionsByAlloc.set(
            matchingAlloc.id,
            (lockedDeductionsByAlloc.get(matchingAlloc.id) ?? 0) + 1
          );
        }
      }
    }

    // PHASE 1: Lock Class Teachers into Period 1 (index 0) across all non-locked working days
    if (enforceClassTeacherFirstPeriod) {
      for (const cls of classes) {
        const ctId = classTeachers[cls];
        if (!ctId) continue;
        const ctTeacher = teacherMap.get(ctId);
        if (!ctTeacher) continue;

        // Gather allocations of this Class Teacher in this class (preferring any P1-pinned subject first)
        const ctAllocs = classSubjects
          .filter((a) => a.className === cls && a.teacherId === ctId)
          .sort((a, b) => {
            const aPin = getPinPositionForAllocation(a, pinnedRules) === 'first' ? 0 : 1;
            const bPin = getPinPositionForAllocation(b, pinnedRules) === 'first' ? 0 : 1;
            return aPin - bPin;
          });

        for (const day of days) {
          if (classGrid[cls][day][0] !== null) continue;
          if (teacherGrid[ctId][day][0] !== null) continue;
          if (!isTeacherAvailableAt(ctTeacher, day, 0)) continue;
          if ((teacherAssignedCount.get(ctId) ?? 0) >= ctTeacher.maxWeeklyPeriods) continue;

          // Pick an allocation with remaining weekly quota
          const chosenAlloc = ctAllocs.find((a) => (remainingByAlloc.get(a.id) ?? 0) > 0);
          if (!chosenAlloc) continue;

          placeSlot(cls, day, 0, ctTeacher, chosenAlloc.subject, 'class_teacher_p1');
          remainingByAlloc.set(chosenAlloc.id, (remainingByAlloc.get(chosenAlloc.id) ?? 1) - 1);
        }
      }
    }

    // PHASE 2: Place Pinned Subjects strictly into First (0) or Day-Specific Last Period
    interface PendingUnit {
      alloc: ClassSubjectAllocation;
      teacher: TeacherInput;
      pinPosition: PinPosition | null;
    }

    const getAllowedPeriodsForDay = (pinPosition: PinPosition | null, d: DayId): number[] => {
      const dayCount = getDayPeriods(d);
      if (pinPosition === 'first') return [0];
      if (pinPosition === 'last') return [Math.max(0, dayCount - 1)];
      return Array.from({ length: dayCount }, (_, idx) => idx);
    };

    const pinnedUnits: PendingUnit[] = [];
    const generalUnits: PendingUnit[] = [];

    for (const alloc of classSubjects) {
      const rem = remainingByAlloc.get(alloc.id) ?? 0;
      if (rem <= 0) continue;
      const teacher = teacherMap.get(alloc.teacherId);
      if (!teacher) continue;

      const pinPos = getPinPositionForAllocation(alloc, pinnedRules);
      const targetBucket = pinPos ? pinnedUnits : generalUnits;
      for (let i = 0; i < rem; i++) {
        targetBucket.push({
          alloc,
          teacher,
          pinPosition: pinPos,
        });
      }
    }

    const countFeasibleSlots = (unit: PendingUnit): number => {
      let count = 0;
      for (const day of days) {
        if (!unit.teacher.availableDays.includes(day)) continue;
        const allowedToday = getAllowedPeriodsForDay(unit.pinPosition, day);
        for (const p of allowedToday) {
          if (unit.teacher.unavailablePeriods.includes(p)) continue;
          if (
            classGrid[unit.alloc.className][day][p] === null &&
            teacherGrid[unit.teacher.id][day][p] === null
          ) {
            count++;
          }
        }
      }
      return count;
    };

    const placeUnitWithRepair = (unit: PendingUnit): boolean => {
      const { alloc, teacher, pinPosition } = unit;
      const className = alloc.className;

      if ((teacherAssignedCount.get(teacher.id) ?? 0) >= teacher.maxWeeklyPeriods) {
        return false;
      }

      let bestCandidate: { day: DayId; period: number; score: number } | null = null;

      for (const day of days) {
        if (!teacher.availableDays.includes(day)) continue;
        const dayCount = getDayPeriods(day);
        const allowedToday = getAllowedPeriodsForDay(pinPosition, day);
        const classDayRow = classGrid[className][day];
        const teacherDayRow = teacherGrid[teacher.id][day];

        const sameSubjectToday = classDayRow.filter(
          (s) => s && s.subject === alloc.subject && s.teacherId === teacher.id
        ).length;
        const teacherLoadToday = teacherDayRow.filter(Boolean).length;
        const classLoadToday = classDayRow.filter(Boolean).length;

        for (const p of allowedToday) {
          if (teacher.unavailablePeriods.includes(p)) continue;
          if (classDayRow[p] !== null) continue;
          if (teacherDayRow[p] !== null) continue;

          let score = 0;
          score += sameSubjectToday * 55;
          const prevSlot = p > 0 ? classDayRow[p - 1] : null;
          const nextSlot = p < dayCount - 1 ? classDayRow[p + 1] : null;
          if (prevSlot?.teacherId === teacher.id || nextSlot?.teacherId === teacher.id) {
            score += 24;
          }
          score += teacherLoadToday * 6 + classLoadToday * 4;
          if (!pinPosition) {
            score += p * 0.5;
          }
          score += (hashUnit(`${teacher.id}-${className}-${alloc.subject}-${day}-${p}`) % 7) * 0.2;

          if (!bestCandidate || score < bestCandidate.score) {
            bestCandidate = { day, period: p, score };
          }
        }
      }

      const lockType: SlotLockType =
        pinPosition === 'first'
          ? 'pinned_first'
          : pinPosition === 'last'
          ? 'pinned_last'
          : null;

      if (bestCandidate) {
        placeSlot(className, bestCandidate.day, bestCandidate.period, teacher, alloc.subject, lockType);
        return true;
      }

      // Constraint-preserving 1-step swap repair
      for (const day of days) {
        if (!teacher.availableDays.includes(day)) continue;
        const allowedToday = getAllowedPeriodsForDay(pinPosition, day);
        for (const p of allowedToday) {
          if (teacher.unavailablePeriods.includes(p)) continue;
          if (classGrid[className][day][p] !== null) continue;

          const blocking = teacherGrid[teacher.id][day][p];
          if (!blocking) continue;
          if (blocking.lockedBy === 'period_lock' || blocking.lockedBy === 'class_teacher_p1') continue;

          const otherClass = blocking.className;
          const blockingPin: PinPosition | null =
            blocking.lockedBy === 'pinned_first'
              ? 'first'
              : blocking.lockedBy === 'pinned_last'
              ? 'last'
              : null;

          for (const altDay of days) {
            if (!teacher.availableDays.includes(altDay)) continue;
            const blockingAllowedToday = getAllowedPeriodsForDay(blockingPin, altDay);
            for (const altP of blockingAllowedToday) {
              if (altDay === day && altP === p) continue;
              if (teacher.unavailablePeriods.includes(altP)) continue;
              if (
                classGrid[otherClass][altDay][altP] === null &&
                teacherGrid[teacher.id][altDay][altP] === null
              ) {
                classGrid[otherClass][day][p] = null;
                classGrid[otherClass][altDay][altP] = blocking;
                teacherGrid[teacher.id][altDay][altP] = blocking;

                const slot: TimetableSlot = {
                  teacherId: teacher.id,
                  teacherName: teacher.name,
                  subject: alloc.subject,
                  className,
                  lockedBy: lockType,
                };
                classGrid[className][day][p] = slot;
                teacherGrid[teacher.id][day][p] = slot;
                teacherAssignedCount.set(
                  teacher.id,
                  (teacherAssignedCount.get(teacher.id) ?? 0) + 1
                );
                return true;
              }
            }
          }
        }
      }

      return false;
    };

    // Place pinned units first (sorted dynamically by MRV)
    const remainingPinned = [...pinnedUnits];
    while (remainingPinned.length > 0) {
      remainingPinned.sort((a, b) => {
        const diff = countFeasibleSlots(a) - countFeasibleSlots(b);
        if (diff !== 0) return diff;
        return (
          hashUnit(`${a.alloc.id}-${a.alloc.className}`) -
          hashUnit(`${b.alloc.id}-${b.alloc.className}`)
        );
      });
      const nextUnit = remainingPinned.shift()!;
      if (!placeUnitWithRepair(nextUnit)) {
        unplacedCount++;
      }
    }

    // Place general units sorted by MRV (fewest feasible slots first, then heaviest teacher)
    const remainingGeneral = [...generalUnits];
    while (remainingGeneral.length > 0) {
      remainingGeneral.sort((a, b) => {
        const diff = countFeasibleSlots(a) - countFeasibleSlots(b);
        if (diff !== 0) return diff;
        return (
          hashUnit(`${a.alloc.id}-${a.alloc.className}`) -
          hashUnit(`${b.alloc.id}-${b.alloc.className}`)
        );
      });
      const nextUnit = remainingGeneral.shift()!;
      if (!placeUnitWithRepair(nextUnit)) {
        unplacedCount++;
      }
    }

    // PHASE 3: Authoritative Post-Generation Constraint Audit
    let clashCount = 0;
    let availabilityViolations = 0;
    let classTeacherP1Violations = 0;
    let pinViolations = 0;
    let periodLockViolations = 0;
    let lockedSlotsCount = 0;
    let totalFilledSlots = 0;

    const scheduledCounts = new Map<string, number>();

    for (const day of days) {
      for (let p = 0; p < periodsPerDay; p++) {
        const seenTeachers = new Set<string>();
        for (const cls of classes) {
          const slot = classGrid[cls][day][p];
          if (!slot) continue;
          totalFilledSlots++;

          if (slot.lockedBy === 'period_lock') {
            lockedSlotsCount++;
          }

          if (!slot.isCollectiveActivity && slot.teacherId !== COLLECTIVE_ACTIVITY_TEACHER_ID) {
            if (seenTeachers.has(slot.teacherId)) {
              clashCount++;
            }
            seenTeachers.add(slot.teacherId);

            const teacher = teacherMap.get(slot.teacherId);
            if (teacher && !isTeacherAvailableAt(teacher, day, p)) {
              availabilityViolations++;
            }
          }

          // Check pinned rule adherence (skip collective period locks)
          if (slot.lockedBy !== 'period_lock') {
            const matchingAlloc = classSubjects.find(
              (a) =>
                a.className === cls &&
                a.teacherId === slot.teacherId &&
                subjectMatchesRule(a.subject, slot.subject)
            );
            if (matchingAlloc) {
              const pinPos = getPinPositionForAllocation(matchingAlloc, pinnedRules);
              if (pinPos === 'first' && p !== 0) pinViolations++;
              if (pinPos === 'last' && p !== getDayLastPeriod(day)) pinViolations++;
              scheduledCounts.set(
                matchingAlloc.id,
                (scheduledCounts.get(matchingAlloc.id) ?? 0) + 1
              );
            }
          }
        }
      }
    }

    // Verify 100% strict adherence to every Period Locking Engine cell
    for (const cell of expandedLocks) {
      const slot = classGrid[cell.className]?.[cell.day]?.[cell.periodIndex];
      if (
        !slot ||
        slot.lockedBy !== 'period_lock' ||
        !subjectMatchesRule(slot.subject, cell.rule.subject)
      ) {
        periodLockViolations++;
      }
    }

    // Check Class Teacher P1 adherence on all working days where P1 is NOT locked by Period Locking Engine
    if (enforceClassTeacherFirstPeriod) {
      for (const cls of classes) {
        const ctId = classTeachers[cls];
        if (!ctId) continue;
        for (const day of days) {
          if (lockedCellSet.has(`${cls}::${day}::0`)) continue;
          const p1 = classGrid[cls][day][0];
          if (!p1 || p1.teacherId !== ctId) {
            classTeacherP1Violations++;
          }
        }
      }
    }

    // Check teacher maxWeeklyPeriods & exact subject limits (including deducted locked quotas)
    let subjectLimitViolations = 0;
    for (const teacher of teachers) {
      const assigned = teacherAssignedCount.get(teacher.id) ?? 0;
      if (assigned > teacher.maxWeeklyPeriods) {
        availabilityViolations++;
      }
    }
    for (const alloc of classSubjects) {
      if (!classes.includes(alloc.className)) continue;
      const actual =
        (scheduledCounts.get(alloc.id) ?? 0) + (lockedDeductionsByAlloc.get(alloc.id) ?? 0);
      if (actual !== alloc.weeklyLimit) {
        subjectLimitViolations++;
      }
    }

    const audit: TimetableAudit = {
      clashCount,
      availabilityViolations,
      classTeacherP1Violations,
      pinViolations,
      periodLockViolations,
      lockedSlotsCount,
      subjectLimitViolations,
      allConstraintsMet:
        validation.isValid &&
        clashCount === 0 &&
        availabilityViolations === 0 &&
        classTeacherP1Violations === 0 &&
        pinViolations === 0 &&
        periodLockViolations === 0 &&
        unplacedCount === 0,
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
      unplacedCount,
      validation,
      audit,
    };
  };

  // Try up to 6 deterministic seeds to find a 100% constraint-clean solution
  let bestResult = runSingleAttempt(seedOffset);
  if (bestResult.audit.allConstraintsMet) return bestResult;

  for (let retry = 1; retry <= 5; retry++) {
    const candidate = runSingleAttempt(seedOffset + retry * 97);
    const candPenalty =
      candidate.clashCount * 100 +
      candidate.audit.periodLockViolations * 100 +
      candidate.audit.classTeacherP1Violations * 50 +
      candidate.audit.pinViolations * 50 +
      candidate.audit.availabilityViolations * 50 +
      candidate.unplacedCount * 10;
    const bestPenalty =
      bestResult.clashCount * 100 +
      bestResult.audit.periodLockViolations * 100 +
      bestResult.audit.classTeacherP1Violations * 50 +
      bestResult.audit.pinViolations * 50 +
      bestResult.audit.availabilityViolations * 50 +
      bestResult.unplacedCount * 10;

    if (candPenalty < bestPenalty) {
      bestResult = candidate;
    }
    if (bestResult.audit.allConstraintsMet) break;
  }

  return bestResult;
}

/**
 * Scans the generated timetable for a chosen day and absent teachers, automatically
 * suggesting & assigning free present teachers (respecting teacher availability) prioritizing:
 * 1) Teachers who already teach the same class
 * 2) Teachers with the fewest periods that day (dynamically accounting for assigned substitutions)
 */
export function computeDailyAdjustments(
  timetable: GeneratedTimetable,
  teachers: TeacherInput[],
  day: DayId,
  absentTeacherIds: string[],
  manualOverrides: Record<string, string | null> = {}
): AdjustmentEntry[] {
  if (absentTeacherIds.length === 0 || !timetable.days.includes(day)) {
    return [];
  }

  const absentSet = new Set(absentTeacherIds);
  const presentTeachers = teachers.filter((t) => !absentSet.has(t.id));

  const dailyLoadMap = new Map<string, number>();
  const weeklyLoadMap = new Map<string, number>();

  for (const t of presentTeachers) {
    const dayRow = timetable.teacherGrid[t.id]?.[day] ?? [];
    dailyLoadMap.set(t.id, dayRow.filter(Boolean).length);

    let weekCount = 0;
    for (const d of timetable.days) {
      weekCount += (timetable.teacherGrid[t.id]?.[d] ?? []).filter(Boolean).length;
    }
    weeklyLoadMap.set(t.id, weekCount);
  }

  const subBusyInPeriod = new Map<number, Set<string>>();
  for (let p = 0; p < timetable.periodsPerDay; p++) {
    subBusyInPeriod.set(p, new Set());
  }

  const vacantSlots: Array<{
    slotKey: string;
    periodIndex: number;
    className: string;
    slot: TimetableSlot;
  }> = [];

  for (let p = 0; p < timetable.periodsPerDay; p++) {
    for (const className of timetable.classes) {
      const slot = timetable.classGrid[className]?.[day]?.[p];
      if (slot && absentSet.has(slot.teacherId)) {
        vacantSlots.push({
          slotKey: `${day}-${p}-${className}`,
          periodIndex: p,
          className,
          slot,
        });
      }
    }
  }

  const results: AdjustmentEntry[] = [];

  for (const item of vacantSlots) {
    const { slotKey, periodIndex, className, slot } = item;
    const busySet = subBusyInPeriod.get(periodIndex)!;

    const candidates: SubstituteCandidate[] = presentTeachers
      .filter((t) => {
        if (!isTeacherAvailableAt(t, day, periodIndex)) return false;
        const regularSlot = timetable.teacherGrid[t.id]?.[day]?.[periodIndex] ?? null;
        return regularSlot === null && !busySet.has(t.id);
      })
      .map((t) => ({
        teacherId: t.id,
        teacherName: t.name,
        subject: t.subject,
        teachesSameClass: t.classes.includes(className),
        sameSubject: t.subject.trim().toLowerCase() === slot.subject.trim().toLowerCase(),
        periodsOnDay: dailyLoadMap.get(t.id) ?? 0,
        weeklyLoad: weeklyLoadMap.get(t.id) ?? 0,
      }))
      .sort((a, b) => {
        if (a.teachesSameClass !== b.teachesSameClass) {
          return a.teachesSameClass ? -1 : 1;
        }
        if (a.periodsOnDay !== b.periodsOnDay) {
          return a.periodsOnDay - b.periodsOnDay;
        }
        if (a.sameSubject !== b.sameSubject) {
          return a.sameSubject ? -1 : 1;
        }
        return a.weeklyLoad - b.weeklyLoad;
      });

    let chosenId: string | null = candidates[0]?.teacherId ?? null;
    if (Object.prototype.hasOwnProperty.call(manualOverrides, slotKey)) {
      const overrideId = manualOverrides[slotKey];
      if (overrideId === null) {
        chosenId = null;
      } else if (candidates.some((c) => c.teacherId === overrideId)) {
        chosenId = overrideId;
      }
    }

    if (chosenId) {
      busySet.add(chosenId);
      dailyLoadMap.set(chosenId, (dailyLoadMap.get(chosenId) ?? 0) + 1);
    }

    results.push({
      slotKey,
      day,
      periodIndex,
      className,
      absentTeacherId: slot.teacherId,
      absentTeacherName: slot.teacherName,
      subject: slot.subject,
      assignedSubstituteId: chosenId,
      candidates,
    });
  }

  return results;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportAdjustmentSlipHtml(params: {
  schoolName: string;
  day: DayId;
  absentTeachers: TeacherInput[];
  adjustments: AdjustmentEntry[];
  teachers: TeacherInput[];
  lang: Language;
}) {
  const { schoolName, day, absentTeachers, adjustments, teachers, lang } = params;
  const isOr = lang === 'or';
  const dayMeta = ALL_DAYS.find((d) => d.id === day) ?? ALL_DAYS[0];
  const dayLabel = isOr ? dayMeta.fullOr : dayMeta.fullEn;
  const todayStr = new Date().toLocaleDateString(isOr ? 'or-IN' : 'en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const rowsHtml = adjustments
    .map((adj) => {
      const sub = adj.assignedSubstituteId ? teacherMap.get(adj.assignedSubstituteId) : null;
      const cand = adj.candidates.find((c) => c.teacherId === adj.assignedSubstituteId);
      const reason = !sub
        ? isOr
          ? 'କୌଣସି ଖାଲି ଶିକ୍ଷକ ଉପଲବ୍ଧ ନାହାନ୍ତି (ଯୁଗ୍ମ ଶ୍ରେଣୀ)'
          : 'No free teacher available (Combine / Library)'
        : [
            cand?.teachesSameClass
              ? isOr
                ? 'ସମାନ ଶ୍ରେଣୀ ଶିକ୍ଷକ'
                : 'Teaches same class'
              : isOr
              ? 'ଖାଲି ପିରିୟଡ୍ ଉପଲବ୍ଧ'
              : 'Available free period',
            cand
              ? isOr
                ? `${cand.periodsOnDay} ପିରିୟଡ୍`
                : `${cand.periodsOnDay} periods today`
              : '',
          ]
            .filter(Boolean)
            .join(' · ');

      return `
      <tr>
        <td class="mono center">${isOr ? `ପିରିୟଡ୍ ${adj.periodIndex + 1}` : `Period ${adj.periodIndex + 1}`}</td>
        <td class="bold">${escapeHtml(adj.className)}</td>
        <td><strong>${escapeHtml(adj.absentTeacherName)}</strong><br/><span class="muted">${escapeHtml(adj.subject)}</span></td>
        <td>${
          sub
            ? `<strong>${escapeHtml(sub.name)}</strong><br/><span class="muted">${escapeHtml(sub.subject)}</span>`
            : `<span class="warn">${isOr ? 'ଖାଲି ଶିକ୍ଷକ ନାହାନ୍ତି' : 'Unassigned'}</span>`
        }</td>
        <td>${escapeHtml(reason)}</td>
        <td class="sig-col"></td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="${isOr ? 'or' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(isOr ? 'ଦୈନିକ ଶିକ୍ଷକ ବ୍ୟବସ୍ଥା (Adjustment Slip)' : 'Daily Teacher Adjustment Slip')}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      background: #e2e8f0;
      color: #0f172a;
      font-family: "Plus Jakarta Sans", "Noto Sans Oriya", system-ui, sans-serif;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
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
      border-radius: 8px;
      font-weight: 700;
      cursor: pointer;
    }
    .sheet {
      max-width: 200mm;
      margin: 0 auto;
      background: #ffffff;
      border: 1.5px solid #0f172a;
      padding: 16mm;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
    }
    header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    header h1 { margin: 0; font-size: 20px; }
    header p { margin: 4px 0 0 0; font-size: 13px; color: #334155; font-weight: 600; }
    .meta {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 13px;
      margin-bottom: 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 10px 14px;
      border-radius: 6px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      text-align: left;
      padding: 9px 10px;
      font-weight: 700;
    }
    td {
      border: 1px solid #cbd5e1;
      padding: 9px 10px;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    .mono { font-family: ui-monospace, Menlo, monospace; font-weight: 700; }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .muted { font-size: 11px; color: #475569; }
    .warn { color: #b91c1c; font-weight: 700; }
    .sig-col { width: 110px; }
    .sign-row {
      margin-top: 32px;
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 600;
    }
    .sign-line {
      border-top: 1px solid #0f172a;
      padding-top: 6px;
      min-width: 180px;
      text-align: center;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border: none; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${escapeHtml(schoolName)}</strong> — ${escapeHtml(dayLabel)}</span>
    <button onclick="window.print()">${isOr ? 'ପ୍ରିଣ୍ଟ / PDF ସେଭ୍ କରନ୍ତୁ' : 'Print / Save as PDF'}</button>
  </div>
  <main class="sheet">
    <header>
      <h1>${escapeHtml(schoolName)}</h1>
      <p>${escapeHtml(isOr ? 'ଦୈନିକ ଶିକ୍ଷକ ବ୍ୟବସ୍ଥା / ବିକଳ୍ପ ତାଲିକା (Daily Adjustment Slip)' : 'Daily Teacher Substitution & Adjustment Slip')}</p>
    </header>
    <section class="meta">
      <div><strong>${isOr ? 'ଦିନ:' : 'Day:'}</strong> ${escapeHtml(dayLabel)}</div>
      <div><strong>${isOr ? 'ତାରିଖ:' : 'Date:'}</strong> ${escapeHtml(todayStr)}</div>
      <div><strong>${isOr ? 'ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ:' : 'Absent Teachers:'}</strong> ${escapeHtml(
        absentTeachers.map((t) => `${t.name} (${t.subject})`).join(', ')
      )}</div>
    </section>
    <table>
      <thead>
        <tr>
          <th>${isOr ? 'ପିରିୟଡ୍' : 'Period'}</th>
          <th>${isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</th>
          <th>${isOr ? 'ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ' : 'Absent Teacher'}</th>
          <th>${isOr ? 'ବିକଳ୍ପ ଶିକ୍ଷକ' : 'Substitute Teacher'}</th>
          <th>${isOr ? 'କାରଣ / ଭାର' : 'Selection Basis'}</th>
          <th>${isOr ? 'ସ୍ୱାକ୍ଷର' : 'Signature'}</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <div class="sign-row">
      <div class="sign-line">${isOr ? 'ସମୟସାରଣୀ ଦାୟିତ୍ୱ' : 'Timetable In-Charge'}</div>
      <div class="sign-line">${isOr ? 'ପ୍ରଧାନ ଶିକ୍ଷକଙ୍କ ସ୍ୱାକ୍ଷର' : 'Headmaster / Principal Signature'}</div>
    </div>
  </main>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `adjustment-slip-${day}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
