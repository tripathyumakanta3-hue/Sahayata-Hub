import type { Language } from '../types';
import { broadcastEcosystemSync } from './schoolMasterSync';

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
  /** Optional designation / qualification stacked under teacher name (e.g., "TGT (PCM), B.Sc, B.Ed") */
  designation?: string;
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

export interface SchedulingRulesConfig {
  /** Ensure no active teacher has zero classes on any working day */
  enforceMinDailyTeacherLoad: boolean;
  /** Prevent assigning the same subject more than once in a day for the same class (unless manually locked) */
  enforceNoDuplicateSubjectPerDay: boolean;
  /** Prioritize scheduling core/difficult subjects (MTH, SSC, SLE) in the first half (before Lunch/Recess) */
  enforceCoreFirstHalf: boolean;
  /** Subject codes or names treated as Core First-Half Priority subjects */
  coreSubjectKeywords: string[];
  /** Avoid consecutive (back-to-back) periods of the same subject/teacher in the same class */
  enforceNoBackToBackSameSubject: boolean;
  /** Soft constraint: minimize or avoid scheduling consecutive (back-to-back) periods for any teacher across same or different classes whenever possible */
  avoidTeacherBackToBack: boolean;
}

export const DEFAULT_CORE_SUBJECT_KEYWORDS: string[] = [
  'MTH',
  'Mathematics',
  'SSC',
  'Social Science',
  'SLE',
  'Second Language English',
  'English',
];

export const DEFAULT_SCHEDULING_RULES: SchedulingRulesConfig = {
  enforceMinDailyTeacherLoad: true,
  enforceNoDuplicateSubjectPerDay: true,
  enforceCoreFirstHalf: true,
  coreSubjectKeywords: [...DEFAULT_CORE_SUBJECT_KEYWORDS],
  enforceNoBackToBackSameSubject: true,
  avoidTeacherBackToBack: true,
};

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
  /** Advanced scheduling rules: min daily workload, no duplicate subjects, core first-half, no back-to-back */
  schedulingRules: SchedulingRulesConfig;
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

export type TimetableConflictType =
  | 'DUPLICATE_SUBJECT_DAY'
  | 'BACK_TO_BACK_SUBJECT'
  | 'TEACHER_BACK_TO_BACK'
  | 'CORE_AFTER_BREAK'
  | 'TEACHER_ZERO_DAY'
  | 'TEACHER_CLASH'
  | 'AVAILABILITY_VIOLATION'
  | 'UNPLACED_PERIOD';

export interface TimetableConflict {
  id: string;
  type: TimetableConflictType;
  severity: 'error' | 'warning';
  className?: string;
  teacherId?: string;
  teacherName?: string;
  day?: DayId;
  /** 0-based period index when tied to a specific cell */
  periodIndex?: number;
  subject?: string;
  messageEn: string;
  messageOr: string;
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
  duplicateSubjectViolations: number;
  backToBackViolations: number;
  /** Soft constraint count: number of un-broken consecutive period pairs assigned to the same teacher (across same or different classes) */
  teacherBackToBackCount: number;
  coreAfterBreakViolations: number;
  teacherZeroDayViolations: number;
  totalConflicts: number;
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
  conflicts: TimetableConflict[];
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
    designation: 'TGT (PCM), B.Sc, B.Ed',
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
    designation: 'TGT (CBZ), B.Sc, B.Ed',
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
    designation: 'TGT (Arts), M.A, B.Ed',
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
    designation: 'TGT (Odia), M.A, B.Ed',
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
    designation: 'TGT (Arts), M.A, B.Ed',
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
    designation: 'TGT (PCM), B.Sc, B.Ed',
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
    designation: 'TGT (CBZ), B.Sc, B.Ed',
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
    designation: 'Classical / Hindi Teacher',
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
    designation: 'ICT Instructor, MCA',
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
    designation: 'PET, B.P.Ed',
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

/**
 * Returns the number of first-half periods (before the Lunch/MDM or main Recess break) for a given day.
 * Periods with index 0 .. (firstHalfCount - 1) are considered First Half.
 */
export function getFirstHalfPeriodCount(config: TimetableConfig, day: DayId): number {
  const profile = getProfileForDay(config, day);
  const activeCount = getActivePeriodCountForDay(config, day);
  if (activeCount <= 1) return activeCount;

  let periodsSeen = 0;
  let lunchSplit: number | null = null;
  const breakSplits: number[] = [];

  for (const ev of profile.events) {
    if (ev.type === 'period') {
      periodsSeen++;
    } else if (ev.type === 'break') {
      if (periodsSeen > 0 && periodsSeen < activeCount) {
        breakSplits.push(periodsSeen);
        const text = `${ev.label} ${ev.shortLabel ?? ''}`.toLowerCase();
        if (/lunch|mdm|mid.?day|meal/.test(text)) {
          lunchSplit = periodsSeen;
        }
      }
    }
  }

  if (lunchSplit !== null) return lunchSplit;

  if (breakSplits.length > 0) {
    const mid = activeCount / 2;
    let best = breakSplits[0];
    let bestDist = Math.abs(best - mid);
    for (const s of breakSplits) {
      const dist = Math.abs(s - mid);
      if (dist < bestDist || (dist === bestDist && s > best)) {
        best = s;
        bestDist = dist;
      }
    }
    return best;
  }

  return Math.ceil(activeCount / 2);
}

/**
 * Returns the label of the break that divides First Half from Second Half for a given day.
 */
export function getFirstHalfBreakLabel(config: TimetableConfig, day: DayId): string {
  const profile = getProfileForDay(config, day);
  const cutoff = getFirstHalfPeriodCount(config, day);
  let periodsSeen = 0;
  for (const ev of profile.events) {
    if (ev.type === 'period') {
      periodsSeen++;
    } else if (ev.type === 'break' && periodsSeen === cutoff) {
      return ev.label;
    }
  }
  return 'Lunch / Recess';
}

/**
 * Returns true if a scheduled break (Short Recess, Lunch / MDM, Tiffin, etc.) separates
 * two adjacent 0-based periods on the given day (or if they are not numerically adjacent).
 */
export function hasBreakBetweenPeriods(
  config: TimetableConfig,
  day: DayId,
  periodA: number,
  periodB: number
): boolean {
  if (Math.abs(periodA - periodB) !== 1) return true;
  const lower = Math.min(periodA, periodB);
  const profile = getProfileForDay(config, day);
  let periodsSeen = 0;
  for (const ev of profile.events) {
    if (ev.type === 'period') {
      periodsSeen++;
    } else if (ev.type === 'break' && periodsSeen === lower + 1) {
      return true;
    }
  }
  return false;
}

export function getBreakLabelAfterPeriod(
  config: TimetableConfig,
  day: DayId,
  periodIndex: number
): string | null {
  const profile = getProfileForDay(config, day);
  let periodsSeen = 0;
  for (const ev of profile.events) {
    if (ev.type === 'period') {
      periodsSeen++;
    } else if (ev.type === 'break' && periodsSeen === periodIndex + 1) {
      return ev.label;
    }
  }
  return null;
}

export function getTeacherDesignation(
  teacher: Pick<TeacherInput, 'designation' | 'subject'>
): string {
  const explicit = teacher.designation?.trim();
  if (explicit) return explicit;
  return teacher.subject?.trim() || 'Assistant Teacher';
}

export function formatSubjectCode(subject: string): string {
  const raw = (subject || '').trim();
  if (!raw) return '';
  if (/^[A-Za-z0-9/&-]{2,4}$/.test(raw)) {
    return raw.toUpperCase();
  }
  const lower = raw.toLowerCase();
  if (/\bmth\b/.test(lower) || lower.includes('math')) return 'MTH';
  if (/\bsle\b/.test(lower) || lower.includes('english')) return 'SLE';
  if (/\bflo\b/.test(lower) || lower.includes('odia') || lower.includes('oriya') || /\bmil\b/.test(lower)) {
    return 'FLO';
  }
  if (
    /\bssc\b/.test(lower) ||
    lower.includes('social science') ||
    lower.includes('social studies') ||
    lower.includes('history') ||
    lower.includes('geography')
  ) {
    return 'SSC';
  }
  if (/\bscp\b/.test(lower) || lower.includes('physical science') || lower.includes('physics')) {
    return 'SCP';
  }
  if (/\bscl\b/.test(lower) || lower.includes('life science') || lower.includes('biology')) {
    return 'SCL';
  }
  if (lower.includes('chem')) return 'CHM';
  if (/\bgsc\b/.test(lower) || lower.includes('science')) return 'GSC';
  if (lower.includes('sanskrit') && lower.includes('hindi')) return 'TLH';
  if (/\btls\b/.test(lower) || lower.includes('sanskrit')) return 'TLS';
  if (/\btlh\b/.test(lower) || lower.includes('hindi')) return 'TLH';
  if (lower.includes('computer') || /\bict\b/.test(lower) || lower.includes('elective')) return 'ICT';
  if (lower.includes('mass drill') || lower.includes('drill')) return 'DRL';
  if (lower.includes('club')) return 'CLB';
  if (lower.includes('yoga')) return 'YOG';
  if (lower.includes('pet') || lower.includes('sport') || lower.includes('physical ed') || lower.includes('game')) {
    return 'PET';
  }
  if (lower.includes('art') || lower.includes('draw')) return 'ART';
  if (lower.includes('lib')) return 'LIB';
  if (lower.includes('evs') || lower.includes('environ')) return 'EVS';
  if (lower.includes('supw')) return 'SUPW';

  const words = raw.split(/[\s/&,-]+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return raw.slice(0, 3).toUpperCase();
}

export function formatCompactClass(className: string): string {
  const cleaned = (className || '').trim();
  if (!cleaned) return '';
  return cleaned.replace(/^(?:class|std\.?|grade)\s+/i, '').trim() || cleaned;
}

export function formatDayMatrixHeader(day: DayId): string {
  const map: Record<DayId, string> = {
    mon: 'MON',
    tue: 'TUES',
    wed: 'WED',
    thu: 'THURS',
    fri: 'FRI',
    sat: 'SAT',
  };
  return map[day] ?? day.toUpperCase();
}

export interface MasterMatrixPeriodColumn {
  key: string;
  day: DayId;
  periodIndex: number;
  periodNumber: number;
  timeRange: string;
  isDayStart: boolean;
  isDayEnd: boolean;
  hasBreakAfter: boolean;
  breakLabelAfter: string | null;
}

export interface MasterMatrixDayGroup {
  day: DayId;
  label: string;
  colSpan: number;
  startColIndex: number;
  endColIndex: number;
}

export function buildMasterMatrixColumns(
  config: TimetableConfig,
  days: DayId[]
): {
  columns: MasterMatrixPeriodColumn[];
  dayGroups: MasterMatrixDayGroup[];
} {
  const columns: MasterMatrixPeriodColumn[] = [];
  const dayGroups: MasterMatrixDayGroup[] = [];

  for (const day of days) {
    const activeCount = getActivePeriodCountForDay(config, day);
    const startColIndex = columns.length;
    for (let pIdx = 0; pIdx < activeCount; pIdx++) {
      const ev = getPeriodEventForDay(config, day, pIdx);
      const timeRange = ev ? formatCompactTimeRange(ev.startTime, ev.endTime) : `P${pIdx + 1}`;
      const isDayEnd = pIdx === activeCount - 1;
      const breakLabelAfter = !isDayEnd ? getBreakLabelAfterPeriod(config, day, pIdx) : null;
      columns.push({
        key: `${day}-p${pIdx}`,
        day,
        periodIndex: pIdx,
        periodNumber: pIdx + 1,
        timeRange,
        isDayStart: pIdx === 0,
        isDayEnd,
        hasBreakAfter: Boolean(breakLabelAfter),
        breakLabelAfter,
      });
    }
    if (activeCount > 0) {
      dayGroups.push({
        day,
        label: formatDayMatrixHeader(day),
        colSpan: activeCount,
        startColIndex,
        endColIndex: columns.length - 1,
      });
    }
  }

  return { columns, dayGroups };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Checks whether a subject name matches any configured Core First-Half Priority subject
 * (e.g., MTH / Mathematics, SSC / Social Science, SLE / Second Language English / English).
 */
export function isCorePrioritySubject(
  subject: string,
  keywords: string[] = DEFAULT_CORE_SUBJECT_KEYWORDS
): boolean {
  const normalized = subject.trim().toLowerCase();
  if (!normalized || !Array.isArray(keywords) || keywords.length === 0) return false;

  for (const rawKw of keywords) {
    const kw = rawKw.trim().toLowerCase();
    if (!kw) continue;
    if (normalized === kw) return true;

    // Built-in standard school code expansions
    if (kw === 'mth' && (/\bmth\b/.test(normalized) || normalized.includes('math'))) return true;
    if (
      kw === 'ssc' &&
      (/\bssc\b/.test(normalized) ||
        normalized.includes('social science') ||
        normalized.includes('social studies'))
    ) {
      return true;
    }
    if (
      kw === 'sle' &&
      (/\bsle\b/.test(normalized) ||
        normalized.includes('second language english') ||
        normalized.includes('english'))
    ) {
      return true;
    }

    if (kw.length <= 3) {
      const rx = new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i');
      if (rx.test(normalized)) return true;
    } else if (normalized.includes(kw)) {
      return true;
    }
  }
  return false;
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
  schoolName: 'School Sahayak',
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
  schedulingRules: { ...DEFAULT_SCHEDULING_RULES, coreSubjectKeywords: [...DEFAULT_CORE_SUBJECT_KEYWORDS] },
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

  const defaultTeacherMap = new Map(DEFAULT_TEACHERS.map((dt) => [dt.id, dt]));
  const teachers: TeacherInput[] =
    Array.isArray(raw.teachers) && raw.teachers.length > 0
      ? raw.teachers.map((t) => {
          const fallback = defaultTeacherMap.get(t.id);
          return {
            id: t.id,
            name: t.name,
            designation: t.designation?.trim() || fallback?.designation || undefined,
            subject: t.subject,
            classes: Array.isArray(t.classes) ? t.classes : [],
            periodsPerClassPerWeek: Math.max(1, Number(t.periodsPerClassPerWeek) || 4),
            availableDays:
              Array.isArray(t.availableDays) && t.availableDays.length > 0
                ? t.availableDays
                : [...ALL_DAY_IDS],
            unavailablePeriods: Array.isArray(t.unavailablePeriods) ? t.unavailablePeriods : [],
            maxWeeklyPeriods: Math.max(1, Number(t.maxWeeklyPeriods) || 30),
          };
        })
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

  const rawRules = raw.schedulingRules;
  const cleanKeywords =
    rawRules && Array.isArray(rawRules.coreSubjectKeywords)
      ? Array.from(
          new Set(
            rawRules.coreSubjectKeywords
              .map((k) => (typeof k === 'string' ? k.trim() : ''))
              .filter(Boolean)
          )
        )
      : [...DEFAULT_CORE_SUBJECT_KEYWORDS];

  const schedulingRules: SchedulingRulesConfig = {
    enforceMinDailyTeacherLoad:
      typeof rawRules?.enforceMinDailyTeacherLoad === 'boolean'
        ? rawRules.enforceMinDailyTeacherLoad
        : DEFAULT_SCHEDULING_RULES.enforceMinDailyTeacherLoad,
    enforceNoDuplicateSubjectPerDay:
      typeof rawRules?.enforceNoDuplicateSubjectPerDay === 'boolean'
        ? rawRules.enforceNoDuplicateSubjectPerDay
        : DEFAULT_SCHEDULING_RULES.enforceNoDuplicateSubjectPerDay,
    enforceCoreFirstHalf:
      typeof rawRules?.enforceCoreFirstHalf === 'boolean'
        ? rawRules.enforceCoreFirstHalf
        : DEFAULT_SCHEDULING_RULES.enforceCoreFirstHalf,
    coreSubjectKeywords:
      cleanKeywords.length > 0 ? cleanKeywords : [...DEFAULT_CORE_SUBJECT_KEYWORDS],
    enforceNoBackToBackSameSubject:
      typeof rawRules?.enforceNoBackToBackSameSubject === 'boolean'
        ? rawRules.enforceNoBackToBackSameSubject
        : DEFAULT_SCHEDULING_RULES.enforceNoBackToBackSameSubject,
    avoidTeacherBackToBack:
      typeof rawRules?.avoidTeacherBackToBack === 'boolean'
        ? rawRules.avoidTeacherBackToBack
        : DEFAULT_SCHEDULING_RULES.avoidTeacherBackToBack,
  };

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
    schedulingRules,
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
    broadcastEcosystemSync('timetable', { source: 'timetable-config' });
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
      typeof parsed.audit.periodLockViolations !== 'number' ||
      typeof parsed.audit.duplicateSubjectViolations !== 'number' ||
      typeof parsed.audit.teacherBackToBackCount !== 'number' ||
      !Array.isArray(parsed.conflicts)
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
    broadcastEcosystemSync('timetable', { source: 'timetable-result' });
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

  // 6. Advisory checks for advanced Scheduling Rules (Min Daily Load, No Duplicate Subjects, Core First-Half)
  const rules = config.schedulingRules ?? DEFAULT_SCHEDULING_RULES;

  if (rules.enforceMinDailyTeacherLoad) {
    for (const teacher of teachers) {
      const demand = teacherDemandMap.get(teacher.id) ?? 0;
      if (demand > 0 && demand < days.length) {
        warnings.push({
          code: 'TEACHER_MIN_DAILY_INSUFFICIENT_PERIODS',
          severity: 'warning',
          messageEn: `${teacher.name} has only ${demand} weekly period(s) across ${days.length} working days, so at least ${days.length - demand} day(s) will have 0 classes.`,
          messageOr: `${teacher.name} ଙ୍କର ${days.length} କାର୍ଯ୍ୟ ଦିବସ ପାଇଁ କେବଳ ${demand} ସାପ୍ତାହିକ ପିରିୟଡ୍ ଅଛି, ତେଣୁ ଅତିକମରେ ${days.length - demand} ଦିନ ଶୂନ୍ୟ କ୍ଲାସ୍ ରହିବ।`,
        });
      }
      const unavailWorkingDays = days.filter((d) => !teacher.availableDays.includes(d));
      if (demand > 0 && unavailWorkingDays.length > 0) {
        warnings.push({
          code: 'TEACHER_MIN_DAILY_UNAVAILABLE_DAY',
          severity: 'warning',
          messageEn: `${teacher.name} is marked unavailable on ${unavailWorkingDays.length} working day(s), which prevents assigning a class every day.`,
          messageOr: `${teacher.name} ${unavailWorkingDays.length}ଟି କାର୍ଯ୍ୟ ଦିବସରେ ଅନୁପଲବ୍ଧ ଅଛନ୍ତି, ତେଣୁ ପ୍ରତିଦିନ କ୍ଲାସ୍ ଦିଆଯାଇପାରିବ ନାହିଁ।`,
        });
      }
    }
  }

  if (rules.enforceNoDuplicateSubjectPerDay) {
    for (const cls of classes) {
      const bySubject = new Map<string, { label: string; count: number }>();
      for (const alloc of classSubjects) {
        if (alloc.className !== cls) continue;
        const key = alloc.subject.trim().toLowerCase();
        const prev = bySubject.get(key) ?? { label: alloc.subject, count: 0 };
        prev.count += alloc.weeklyLimit;
        bySubject.set(key, prev);
      }
      for (const entry of bySubject.values()) {
        if (entry.count > days.length) {
          warnings.push({
            code: 'SUBJECT_EXCEEDS_WORKING_DAYS',
            severity: 'warning',
            messageEn: `${cls} has ${entry.count} weekly periods of "${entry.label}" across ${days.length} working days; at least one day must repeat this subject.`,
            messageOr: `${cls} ରେ "${entry.label}" ର ${entry.count} ପିରିୟଡ୍ ଅଛି (${days.length} କାର୍ଯ୍ୟ ଦିବସ); ଅତିକମରେ ଗୋଟିଏ ଦିନରେ ଏହା ପୁନରାବୃତ୍ତି ହେବ।`,
          });
        }
      }
    }
  }

  if (rules.enforceCoreFirstHalf) {
    const totalWeeklyFirstHalfSlots = days.reduce(
      (sum, d) => sum + getFirstHalfPeriodCount(config, d),
      0
    );
    const coreDemandByTeacher = new Map<string, number>();
    for (const alloc of classSubjects) {
      if (!classes.includes(alloc.className)) continue;
      if (!isCorePrioritySubject(alloc.subject, rules.coreSubjectKeywords)) continue;
      const rem = Math.max(0, alloc.weeklyLimit - (deductedQuotaByAlloc.get(alloc.id) ?? 0));
      coreDemandByTeacher.set(alloc.teacherId, (coreDemandByTeacher.get(alloc.teacherId) ?? 0) + rem);
    }
    for (const [tid, coreCount] of coreDemandByTeacher.entries()) {
      const teacher = teacherMap.get(tid);
      if (!teacher) continue;
      const teacherFirstHalfCapacity = days.reduce((sum, d) => {
        if (!teacher.availableDays.includes(d)) return sum;
        const fh = getFirstHalfPeriodCount(config, d);
        let open = 0;
        for (let p = 0; p < fh; p++) {
          if (!teacher.unavailablePeriods.includes(p)) open++;
        }
        return sum + open;
      }, 0);
      if (coreCount > Math.min(totalWeeklyFirstHalfSlots, teacherFirstHalfCapacity)) {
        warnings.push({
          code: 'CORE_TEACHER_FIRST_HALF_OVERFLOW',
          severity: 'warning',
          messageEn: `${teacher.name} (${teacher.subject}) teaches ${coreCount} core periods/week but has only ${teacherFirstHalfCapacity} pre-break slot(s) available; extra periods will spill after Lunch/Recess.`,
          messageOr: `${teacher.name} (${teacher.subject}) ଙ୍କର ${coreCount}ଟି ମୁଖ୍ୟ ପିରିୟଡ୍ ଅଛି, କିନ୍ତୁ ମଧ୍ୟାନ୍ତର ପୂର୍ବରୁ କେବଳ ${teacherFirstHalfCapacity}ଟି ସ୍ଲଟ୍ ଉପଲବ୍ଧ; ଅତିରିକ୍ତ ପିରିୟଡ୍ ପରେ ପଡ଼ିବ।`,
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

  const rules: SchedulingRulesConfig = config.schedulingRules ?? DEFAULT_SCHEDULING_RULES;
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const dayActivePeriodsMap = new Map<DayId, number>(
    days.map((d) => [d, getActivePeriodCountForDay(config, d)])
  );
  const dayFirstHalfMap = new Map<DayId, number>(
    days.map((d) => [d, getFirstHalfPeriodCount(config, d)])
  );
  const getDayPeriods = (d: DayId) => dayActivePeriodsMap.get(d) ?? periodsPerDay;
  const getDayLastPeriod = (d: DayId) => Math.max(0, getDayPeriods(d) - 1);
  const getDayFirstHalf = (d: DayId) => dayFirstHalfMap.get(d) ?? Math.ceil(getDayPeriods(d) / 2);
  const totalAvailableSlots =
    classes.length * days.reduce((sum, d) => sum + getDayPeriods(d), 0);

  const isCoreSubject = (subject: string) =>
    rules.enforceCoreFirstHalf && isCorePrioritySubject(subject, rules.coreSubjectKeywords);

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

          // Prefer an allocation that isn't already manually locked on this day if duplicate rule is ON
          const chosenAlloc =
            ctAllocs.find(
              (a) =>
                (remainingByAlloc.get(a.id) ?? 0) > 0 &&
                (!rules.enforceNoDuplicateSubjectPerDay ||
                  !classGrid[cls][day].some((s) => s && subjectMatchesRule(s.subject, a.subject)))
            ) ?? ctAllocs.find((a) => (remainingByAlloc.get(a.id) ?? 0) > 0);
          if (!chosenAlloc) continue;

          placeSlot(cls, day, 0, ctTeacher, chosenAlloc.subject, 'class_teacher_p1');
          remainingByAlloc.set(chosenAlloc.id, (remainingByAlloc.get(chosenAlloc.id) ?? 1) - 1);
        }
      }
    }

    // PHASE 2: Place Pinned Subjects strictly, then Core Priority subjects, then General subjects
    interface PendingUnit {
      alloc: ClassSubjectAllocation;
      teacher: TeacherInput;
      pinPosition: PinPosition | null;
      isCore: boolean;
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
      const coreFlag = isCoreSubject(alloc.subject);
      const targetBucket = pinPos ? pinnedUnits : generalUnits;
      for (let i = 0; i < rem; i++) {
        targetBucket.push({
          alloc,
          teacher,
          pinPosition: pinPos,
          isCore: coreFlag,
        });
      }
    }

    const hasSameSubjectOnDay = (
      className: string,
      day: DayId,
      subject: string,
      excludePeriod = -1
    ): boolean => {
      const row = classGrid[className][day];
      for (let i = 0; i < row.length; i++) {
        if (i === excludePeriod) continue;
        const s = row[i];
        if (s && subjectMatchesRule(s.subject, subject)) return true;
      }
      return false;
    };

    const causesBackToBack = (
      className: string,
      day: DayId,
      period: number,
      teacherId: string,
      subject: string,
      ignorePeriod = -1
    ): boolean => {
      const dayCount = getDayPeriods(day);
      const row = classGrid[className][day];
      const checkAdj = (idx: number) => {
        if (idx < 0 || idx >= dayCount || idx === ignorePeriod) return false;
        const adj = row[idx];
        if (!adj) return false;
        if (subjectMatchesRule(adj.subject, subject)) return true;
        if (adj.teacherId === teacherId && !adj.isCollectiveActivity) return true;
        return false;
      };
      return checkAdj(period - 1) || checkAdj(period + 1);
    };

    const isUnbrokenAdjacent = (day: DayId, pA: number, pB: number): boolean =>
      Math.abs(pA - pB) === 1 && !hasBreakBetweenPeriods(config, day, pA, pB);

    const countTeacherBackToBackOnDay = (teacherId: string, day: DayId): number => {
      const dayCount = getDayPeriods(day);
      const tRow = teacherGrid[teacherId]?.[day];
      if (!tRow) return 0;
      let pairs = 0;
      for (let i = 0; i < dayCount - 1; i++) {
        const a = tRow[i];
        const b = tRow[i + 1];
        if (!a || !b) continue;
        if (a.isCollectiveActivity || b.isCollectiveActivity) continue;
        if (isUnbrokenAdjacent(day, i, i + 1)) {
          pairs++;
        }
      }
      return pairs;
    };

    const countFeasibleSlots = (unit: PendingUnit): number => {
      let count = 0;
      for (const day of days) {
        if (!unit.teacher.availableDays.includes(day)) continue;
        if (
          rules.enforceNoDuplicateSubjectPerDay &&
          hasSameSubjectOnDay(unit.alloc.className, day, unit.alloc.subject)
        ) {
          continue;
        }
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

    const findBestSlotForUnit = (
      unit: PendingUnit,
      strictMode: boolean
    ): { day: DayId; period: number; score: number } | null => {
      const { alloc, teacher, pinPosition, isCore } = unit;
      const className = alloc.className;
      let bestCandidate: { day: DayId; period: number; score: number } | null = null;

      for (const day of days) {
        if (!teacher.availableDays.includes(day)) continue;
        const allowedToday = getAllowedPeriodsForDay(pinPosition, day);
        const classDayRow = classGrid[className][day];
        const teacherDayRow = teacherGrid[teacher.id][day];
        const firstHalfEnd = getDayFirstHalf(day);

        const sameSubjectToday = classDayRow.filter(
          (s) => s && subjectMatchesRule(s.subject, alloc.subject)
        ).length;

        if (strictMode && rules.enforceNoDuplicateSubjectPerDay && sameSubjectToday > 0) {
          continue;
        }

        const teacherLoadToday = teacherDayRow.filter(Boolean).length;
        const classLoadToday = classDayRow.filter(Boolean).length;

        for (const p of allowedToday) {
          if (teacher.unavailablePeriods.includes(p)) continue;
          if (classDayRow[p] !== null) continue;
          if (teacherDayRow[p] !== null) continue;

          const isBackToBack = causesBackToBack(className, day, p, teacher.id, alloc.subject);
          if (strictMode && rules.enforceNoBackToBackSameSubject && isBackToBack) {
            continue;
          }

          let score = 0;

          // Rule 2: Minimum Daily Teacher Workload — strongly reward filling a teacher's 0-class working day
          if (rules.enforceMinDailyTeacherLoad && teacherLoadToday === 0) {
            score -= 320;
          }

          // Rule 3: No Duplicate Subject per Day (relaxed fallback penalty)
          if (sameSubjectToday > 0) {
            score += rules.enforceNoDuplicateSubjectPerDay ? 1400 * sameSubjectToday : 55 * sameSubjectToday;
          }

          // Rule 5: No Back-to-Back Repetition (relaxed fallback penalty)
          if (isBackToBack) {
            score += rules.enforceNoBackToBackSameSubject ? 950 : 28;
          }

          // Rule 4: First-Half Priority for Core Subjects (MTH, SSC, SLE before Lunch/Recess)
          if (rules.enforceCoreFirstHalf && !pinPosition) {
            if (isCore) {
              if (p >= firstHalfEnd) {
                score += 480 + (p - firstHalfEnd) * 18;
              } else {
                score -= 40;
                score += p * 1.5;
              }
            } else {
              // Gently steer non-core subjects toward second half so pre-break stays open for core subjects
              if (p < firstHalfEnd) {
                score += 26;
              } else {
                score += (p - firstHalfEnd) * 0.8;
              }
            }
          } else if (!pinPosition) {
            score += p * 0.5;
          }

          // Soft Constraint: Minimize back-to-back periods for any teacher (across same or different classes)
          if (rules.avoidTeacherBackToBack) {
            const prevBusy = p > 0 && teacherDayRow[p - 1] !== null && !teacherDayRow[p - 1]?.isCollectiveActivity;
            const nextBusy =
              p + 1 < periodsPerDay &&
              teacherDayRow[p + 1] !== null &&
              !teacherDayRow[p + 1]?.isCollectiveActivity;

            let unbrokenNeighbors = 0;
            let breakSeparatedNeighbors = 0;
            if (prevBusy) {
              if (isUnbrokenAdjacent(day, p - 1, p)) unbrokenNeighbors++;
              else breakSeparatedNeighbors++;
            }
            if (nextBusy) {
              if (isUnbrokenAdjacent(day, p, p + 1)) unbrokenNeighbors++;
              else breakSeparatedNeighbors++;
            }

            if (unbrokenNeighbors === 1) {
              score += 185;
            } else if (unbrokenNeighbors >= 2) {
              score += 410;
            }
            if (breakSeparatedNeighbors > 0) {
              score += breakSeparatedNeighbors * 12;
            }
          }

          score += teacherLoadToday * 8 + classLoadToday * 4;
          score += (hashUnit(`${teacher.id}-${className}-${alloc.subject}-${day}-${p}`) % 7) * 0.2;

          if (!bestCandidate || score < bestCandidate.score) {
            bestCandidate = { day, period: p, score };
          }
        }
      }

      return bestCandidate;
    };

    const trySwapRepair = (unit: PendingUnit, strictMode: boolean): boolean => {
      const { alloc, teacher, pinPosition } = unit;
      const className = alloc.className;
      const lockType: SlotLockType =
        pinPosition === 'first'
          ? 'pinned_first'
          : pinPosition === 'last'
          ? 'pinned_last'
          : null;

      for (const day of days) {
        if (!teacher.availableDays.includes(day)) continue;
        if (
          strictMode &&
          rules.enforceNoDuplicateSubjectPerDay &&
          hasSameSubjectOnDay(className, day, alloc.subject)
        ) {
          continue;
        }
        const allowedToday = getAllowedPeriodsForDay(pinPosition, day);
        for (const p of allowedToday) {
          if (teacher.unavailablePeriods.includes(p)) continue;
          if (classGrid[className][day][p] !== null) continue;
          if (
            strictMode &&
            rules.enforceNoBackToBackSameSubject &&
            causesBackToBack(className, day, p, teacher.id, alloc.subject)
          ) {
            continue;
          }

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
            if (
              strictMode &&
              rules.enforceNoDuplicateSubjectPerDay &&
              altDay !== day &&
              hasSameSubjectOnDay(otherClass, altDay, blocking.subject)
            ) {
              continue;
            }
            const blockingAllowedToday = getAllowedPeriodsForDay(blockingPin, altDay);
            for (const altP of blockingAllowedToday) {
              if (altDay === day && altP === p) continue;
              if (teacher.unavailablePeriods.includes(altP)) continue;
              if (
                classGrid[otherClass][altDay][altP] !== null ||
                teacherGrid[teacher.id][altDay][altP] !== null
              ) {
                continue;
              }
              if (
                strictMode &&
                rules.enforceNoBackToBackSameSubject &&
                causesBackToBack(
                  otherClass,
                  altDay,
                  altP,
                  teacher.id,
                  blocking.subject,
                  altDay === day ? p : -1
                )
              ) {
                continue;
              }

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

      return false;
    };

    const placeUnitWithRepair = (unit: PendingUnit): boolean => {
      const { alloc, teacher, pinPosition } = unit;
      const className = alloc.className;

      if ((teacherAssignedCount.get(teacher.id) ?? 0) >= teacher.maxWeeklyPeriods) {
        return false;
      }

      const lockType: SlotLockType =
        pinPosition === 'first'
          ? 'pinned_first'
          : pinPosition === 'last'
          ? 'pinned_last'
          : null;

      // Pass 1: Strict placement (no duplicate subject per day, no back-to-back)
      const strictCandidate = findBestSlotForUnit(unit, true);
      if (strictCandidate) {
        placeSlot(className, strictCandidate.day, strictCandidate.period, teacher, alloc.subject, lockType);
        return true;
      }

      // Pass 1b: Strict 1-step swap repair
      if (trySwapRepair(unit, true)) {
        return true;
      }

      // Pass 2: Relaxed placement fallback (highlights conflicts clearly after generation)
      const relaxedCandidate = findBestSlotForUnit(unit, false);
      if (relaxedCandidate) {
        placeSlot(className, relaxedCandidate.day, relaxedCandidate.period, teacher, alloc.subject, lockType);
        return true;
      }

      // Pass 2b: Relaxed 1-step swap repair
      return trySwapRepair(unit, false);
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

    // Place general units: prioritize Core subjects (MTH, SSC, SLE) first so they claim pre-break slots, then MRV
    const remainingGeneral = [...generalUnits];
    while (remainingGeneral.length > 0) {
      remainingGeneral.sort((a, b) => {
        if (rules.enforceCoreFirstHalf && a.isCore !== b.isCore) {
          return a.isCore ? -1 : 1;
        }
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

    // PHASE 2B: Post-Placement Repair Passes
    // 1) Core First-Half Swap Pass: pull any unlocked Core subject from after-break to before-break
    if (rules.enforceCoreFirstHalf) {
      for (const cls of classes) {
        for (const day of days) {
          const dayCount = getDayPeriods(day);
          const firstHalfEnd = getDayFirstHalf(day);
          for (let lateP = firstHalfEnd; lateP < dayCount; lateP++) {
            const lateSlot = classGrid[cls][day][lateP];
            if (!lateSlot || lateSlot.lockedBy !== null) continue;
            if (!isCoreSubject(lateSlot.subject)) continue;
            const lateTeacher = teacherMap.get(lateSlot.teacherId);
            if (!lateTeacher) continue;

            for (let earlyP = 0; earlyP < firstHalfEnd; earlyP++) {
              if (!isTeacherAvailableAt(lateTeacher, day, earlyP)) continue;
              const earlySlot = classGrid[cls][day][earlyP];

              if (earlySlot === null) {
                if (teacherGrid[lateTeacher.id][day][earlyP] !== null) continue;
                if (
                  rules.enforceNoBackToBackSameSubject &&
                  causesBackToBack(cls, day, earlyP, lateTeacher.id, lateSlot.subject, lateP)
                ) {
                  continue;
                }
                classGrid[cls][day][lateP] = null;
                teacherGrid[lateTeacher.id][day][lateP] = null;
                classGrid[cls][day][earlyP] = lateSlot;
                teacherGrid[lateTeacher.id][day][earlyP] = lateSlot;
                break;
              } else if (earlySlot.lockedBy === null && !isCoreSubject(earlySlot.subject)) {
                const earlyTeacher = teacherMap.get(earlySlot.teacherId);
                if (!earlyTeacher) continue;
                if (!isTeacherAvailableAt(earlyTeacher, day, lateP)) continue;
                if (
                  teacherGrid[lateTeacher.id][day][earlyP] !== null ||
                  teacherGrid[earlyTeacher.id][day][lateP] !== null
                ) {
                  continue;
                }
                // Temporarily swap and verify no back-to-back violation introduced
                classGrid[cls][day][earlyP] = lateSlot;
                classGrid[cls][day][lateP] = earlySlot;
                const b2bBad =
                  rules.enforceNoBackToBackSameSubject &&
                  (causesBackToBack(cls, day, earlyP, lateSlot.teacherId, lateSlot.subject) ||
                    causesBackToBack(cls, day, lateP, earlySlot.teacherId, earlySlot.subject));
                if (b2bBad) {
                  classGrid[cls][day][earlyP] = earlySlot;
                  classGrid[cls][day][lateP] = lateSlot;
                  continue;
                }
                teacherGrid[lateTeacher.id][day][lateP] = null;
                teacherGrid[earlyTeacher.id][day][earlyP] = null;
                teacherGrid[lateTeacher.id][day][earlyP] = lateSlot;
                teacherGrid[earlyTeacher.id][day][lateP] = earlySlot;
                break;
              }
            }
          }
        }
      }
    }

    // 2) Minimum Daily Teacher Workload Repair Pass: ensure every active teacher gets >= 1 period on every available day
    if (rules.enforceMinDailyTeacherLoad) {
      for (const teacher of teachers) {
        if ((teacherAssignedCount.get(teacher.id) ?? 0) < 2) continue;

        for (const zeroDay of days) {
          if (!teacher.availableDays.includes(zeroDay)) continue;
          const zeroDayLoad = teacherGrid[teacher.id][zeroDay].filter(Boolean).length;
          if (zeroDayLoad > 0) continue;

          const zeroDayCount = getDayPeriods(zeroDay);
          let fixed = false;

          // Search for a donor day where this teacher has >= 2 periods and an unlocked slot we can move/swap
          for (const donorDay of days) {
            if (fixed || donorDay === zeroDay) continue;
            const donorRow = teacherGrid[teacher.id][donorDay];
            if (donorRow.filter(Boolean).length < 2) continue;

            for (let donorP = 0; donorP < getDayPeriods(donorDay); donorP++) {
              if (fixed) break;
              const donorSlot = donorRow[donorP];
              if (!donorSlot || donorSlot.lockedBy !== null) continue;
              const cls = donorSlot.className;

              if (
                rules.enforceNoDuplicateSubjectPerDay &&
                hasSameSubjectOnDay(cls, zeroDay, donorSlot.subject)
              ) {
                continue;
              }

              // Option A: Direct move to an empty slot in the same class on zeroDay
              for (let targetP = 0; targetP < zeroDayCount; targetP++) {
                if (!isTeacherAvailableAt(teacher, zeroDay, targetP)) continue;
                if (classGrid[cls][zeroDay][targetP] !== null) continue;
                if (teacherGrid[teacher.id][zeroDay][targetP] !== null) continue;
                if (
                  rules.enforceNoBackToBackSameSubject &&
                  causesBackToBack(cls, zeroDay, targetP, teacher.id, donorSlot.subject)
                ) {
                  continue;
                }
                if (
                  rules.enforceCoreFirstHalf &&
                  isCoreSubject(donorSlot.subject) &&
                  donorP < getDayFirstHalf(donorDay) &&
                  targetP >= getDayFirstHalf(zeroDay)
                ) {
                  continue;
                }

                classGrid[cls][donorDay][donorP] = null;
                teacherGrid[teacher.id][donorDay][donorP] = null;
                classGrid[cls][zeroDay][targetP] = donorSlot;
                teacherGrid[teacher.id][zeroDay][targetP] = donorSlot;
                fixed = true;
                break;
              }

              if (fixed) break;

              // Option B: Swap with an unlocked slot in the same class on zeroDay whose teacher has >= 2 periods on zeroDay
              for (let targetP = 0; targetP < zeroDayCount; targetP++) {
                if (!isTeacherAvailableAt(teacher, zeroDay, targetP)) continue;
                if (teacherGrid[teacher.id][zeroDay][targetP] !== null) continue;
                const otherSlot = classGrid[cls][zeroDay][targetP];
                if (!otherSlot || otherSlot.lockedBy !== null || otherSlot.teacherId === teacher.id) {
                  continue;
                }
                const otherTeacher = teacherMap.get(otherSlot.teacherId);
                if (!otherTeacher) continue;
                // Do not create a new 0-period day for otherTeacher
                if (teacherGrid[otherTeacher.id][zeroDay].filter(Boolean).length < 2) continue;
                if (!isTeacherAvailableAt(otherTeacher, donorDay, donorP)) continue;
                if (teacherGrid[otherTeacher.id][donorDay][donorP] !== null) continue;
                if (
                  rules.enforceNoDuplicateSubjectPerDay &&
                  hasSameSubjectOnDay(cls, donorDay, otherSlot.subject, donorP)
                ) {
                  continue;
                }
                if (
                  rules.enforceNoBackToBackSameSubject &&
                  (causesBackToBack(cls, zeroDay, targetP, teacher.id, donorSlot.subject, targetP) ||
                    causesBackToBack(cls, donorDay, donorP, otherTeacher.id, otherSlot.subject, donorP))
                ) {
                  continue;
                }
                // Avoid moving core subjects out of first half
                if (
                  rules.enforceCoreFirstHalf &&
                  ((isCoreSubject(donorSlot.subject) &&
                    donorP < getDayFirstHalf(donorDay) &&
                    targetP >= getDayFirstHalf(zeroDay)) ||
                    (isCoreSubject(otherSlot.subject) &&
                      targetP < getDayFirstHalf(zeroDay) &&
                      donorP >= getDayFirstHalf(donorDay)))
                ) {
                  continue;
                }

                classGrid[cls][donorDay][donorP] = otherSlot;
                classGrid[cls][zeroDay][targetP] = donorSlot;
                teacherGrid[teacher.id][donorDay][donorP] = null;
                teacherGrid[teacher.id][zeroDay][targetP] = donorSlot;
                teacherGrid[otherTeacher.id][zeroDay][targetP] = null;
                teacherGrid[otherTeacher.id][donorDay][donorP] = otherSlot;
                fixed = true;
                break;
              }
            }
          }
        }
      }
    }

    // 3) Back-to-Back Same-Subject Repair Pass: break any accidental adjacent pair via same-day swap
    if (rules.enforceNoBackToBackSameSubject) {
      for (const cls of classes) {
        for (const day of days) {
          const dayCount = getDayPeriods(day);
          const firstHalfEnd = getDayFirstHalf(day);
          for (let p = 0; p < dayCount - 1; p++) {
            const slotA = classGrid[cls][day][p];
            const slotB = classGrid[cls][day][p + 1];
            if (!slotA || !slotB) continue;
            if (!subjectMatchesRule(slotA.subject, slotB.subject)) continue;
            if (slotA.lockedBy === 'period_lock' && slotB.lockedBy === 'period_lock') continue;

            const moveIdx = slotB.lockedBy === null ? p + 1 : slotA.lockedBy === null ? p : -1;
            if (moveIdx === -1) continue;
            const moveSlot = classGrid[cls][day][moveIdx]!;
            const moveTeacher = teacherMap.get(moveSlot.teacherId);
            if (!moveTeacher) continue;

            for (let q = 0; q < dayCount; q++) {
              if (Math.abs(q - p) <= 1 || Math.abs(q - (p + 1)) <= 1) continue;
              if (!isTeacherAvailableAt(moveTeacher, day, q)) continue;
              const targetSlot = classGrid[cls][day][q];
              if (targetSlot === null) {
                if (teacherGrid[moveTeacher.id][day][q] !== null) continue;
                if (causesBackToBack(cls, day, q, moveTeacher.id, moveSlot.subject, moveIdx)) continue;
                classGrid[cls][day][moveIdx] = null;
                teacherGrid[moveTeacher.id][day][moveIdx] = null;
                classGrid[cls][day][q] = moveSlot;
                teacherGrid[moveTeacher.id][day][q] = moveSlot;
                break;
              } else if (targetSlot.lockedBy === null) {
                const targetTeacher = teacherMap.get(targetSlot.teacherId);
                if (!targetTeacher) continue;
                if (!isTeacherAvailableAt(targetTeacher, day, moveIdx)) continue;
                if (
                  teacherGrid[moveTeacher.id][day][q] !== null ||
                  teacherGrid[targetTeacher.id][day][moveIdx] !== null
                ) {
                  continue;
                }
                if (
                  rules.enforceCoreFirstHalf &&
                  ((isCoreSubject(moveSlot.subject) && moveIdx < firstHalfEnd && q >= firstHalfEnd) ||
                    (isCoreSubject(targetSlot.subject) && q < firstHalfEnd && moveIdx >= firstHalfEnd))
                ) {
                  continue;
                }
                classGrid[cls][day][q] = moveSlot;
                classGrid[cls][day][moveIdx] = targetSlot;
                const bad =
                  causesBackToBack(cls, day, q, moveSlot.teacherId, moveSlot.subject) ||
                  causesBackToBack(cls, day, moveIdx, targetSlot.teacherId, targetSlot.subject);
                if (bad) {
                  classGrid[cls][day][q] = targetSlot;
                  classGrid[cls][day][moveIdx] = moveSlot;
                  continue;
                }
                teacherGrid[moveTeacher.id][day][moveIdx] = null;
                teacherGrid[targetTeacher.id][day][q] = null;
                teacherGrid[moveTeacher.id][day][q] = moveSlot;
                teacherGrid[targetTeacher.id][day][moveIdx] = targetSlot;
                break;
              }
            }
          }
        }
      }
    }

    // 4) Soft Constraint Repair Pass: Minimize un-broken back-to-back periods for any teacher (same or different classes)
    if (rules.avoidTeacherBackToBack) {
      for (let pass = 0; pass < 2; pass++) {
        let improvedInPass = false;
        for (const teacher of teachers) {
          for (const day of days) {
            const dayCount = getDayPeriods(day);
            const firstHalfEnd = getDayFirstHalf(day);
            const tRow = teacherGrid[teacher.id][day];

            for (let p = 0; p < dayCount - 1; p++) {
              const sA = tRow[p];
              const sB = tRow[p + 1];
              if (!sA || !sB) continue;
              if (sA.isCollectiveActivity || sB.isCollectiveActivity) continue;
              if (!isUnbrokenAdjacent(day, p, p + 1)) continue;

              const candidateIndices = [p + 1, p];
              let brokenPair = false;

              for (const moveIdx of candidateIndices) {
                const moveSlot = tRow[moveIdx];
                if (!moveSlot || moveSlot.lockedBy !== null) continue;
                const cls = moveSlot.className;
                const beforeTeacherCount = countTeacherBackToBackOnDay(teacher.id, day);

                for (let q = 0; q < dayCount; q++) {
                  if (q === moveIdx) continue;
                  if (!isTeacherAvailableAt(teacher, day, q)) continue;
                  if (tRow[q] !== null) continue;
                  // Never degrade Core First-Half priority
                  if (
                    rules.enforceCoreFirstHalf &&
                    isCoreSubject(moveSlot.subject) &&
                    moveIdx < firstHalfEnd &&
                    q >= firstHalfEnd
                  ) {
                    continue;
                  }

                  const targetSlot = classGrid[cls][day][q];
                  if (targetSlot === null) {
                    if (
                      rules.enforceNoBackToBackSameSubject &&
                      causesBackToBack(cls, day, q, teacher.id, moveSlot.subject, moveIdx)
                    ) {
                      continue;
                    }
                    classGrid[cls][day][moveIdx] = null;
                    tRow[moveIdx] = null;
                    classGrid[cls][day][q] = moveSlot;
                    tRow[q] = moveSlot;

                    const afterTeacherCount = countTeacherBackToBackOnDay(teacher.id, day);
                    if (afterTeacherCount < beforeTeacherCount) {
                      brokenPair = true;
                      improvedInPass = true;
                      break;
                    }
                    // Revert
                    classGrid[cls][day][q] = null;
                    tRow[q] = null;
                    classGrid[cls][day][moveIdx] = moveSlot;
                    tRow[moveIdx] = moveSlot;
                  } else if (targetSlot.lockedBy === null && !targetSlot.isCollectiveActivity) {
                    const otherTeacher = teacherMap.get(targetSlot.teacherId);
                    if (!otherTeacher || otherTeacher.id === teacher.id) continue;
                    if (!isTeacherAvailableAt(otherTeacher, day, moveIdx)) continue;
                    const otherRow = teacherGrid[otherTeacher.id][day];
                    if (otherRow[moveIdx] !== null) continue;
                    // Never degrade Core First-Half priority for swapped slot
                    if (
                      rules.enforceCoreFirstHalf &&
                      isCoreSubject(targetSlot.subject) &&
                      q < firstHalfEnd &&
                      moveIdx >= firstHalfEnd
                    ) {
                      continue;
                    }

                    const beforeOtherCount = countTeacherBackToBackOnDay(otherTeacher.id, day);
                    const beforeCombined = beforeTeacherCount + beforeOtherCount;

                    // Tentatively swap inside same class & day
                    classGrid[cls][day][q] = moveSlot;
                    classGrid[cls][day][moveIdx] = targetSlot;
                    tRow[moveIdx] = null;
                    tRow[q] = moveSlot;
                    otherRow[q] = null;
                    otherRow[moveIdx] = targetSlot;

                    const badSameClass =
                      rules.enforceNoBackToBackSameSubject &&
                      (causesBackToBack(cls, day, q, moveSlot.teacherId, moveSlot.subject) ||
                        causesBackToBack(cls, day, moveIdx, targetSlot.teacherId, targetSlot.subject));

                    const afterTeacherCount = countTeacherBackToBackOnDay(teacher.id, day);
                    const afterOtherCount = countTeacherBackToBackOnDay(otherTeacher.id, day);
                    const afterCombined = afterTeacherCount + afterOtherCount;

                    if (!badSameClass && afterCombined < beforeCombined && afterOtherCount <= beforeOtherCount) {
                      brokenPair = true;
                      improvedInPass = true;
                      break;
                    }

                    // Revert swap
                    classGrid[cls][day][q] = targetSlot;
                    classGrid[cls][day][moveIdx] = moveSlot;
                    tRow[q] = null;
                    tRow[moveIdx] = moveSlot;
                    otherRow[moveIdx] = null;
                    otherRow[q] = targetSlot;
                  }
                }

                if (brokenPair) break;
              }
            }
          }
        }
        if (!improvedInPass) break;
      }
    }

    // PHASE 3: Authoritative Post-Generation Constraint Audit & Conflict Detection
    let clashCount = 0;
    let availabilityViolations = 0;
    let classTeacherP1Violations = 0;
    let pinViolations = 0;
    let periodLockViolations = 0;
    let lockedSlotsCount = 0;
    let totalFilledSlots = 0;
    let duplicateSubjectViolations = 0;
    let backToBackViolations = 0;
    let teacherBackToBackCount = 0;
    let coreAfterBreakViolations = 0;
    let teacherZeroDayViolations = 0;

    const conflicts: TimetableConflict[] = [];
    let conflictSeq = 1;
    const pushConflict = (c: Omit<TimetableConflict, 'id'>) => {
      conflicts.push({ ...c, id: `cf-${conflictSeq++}` });
    };

    const scheduledCounts = new Map<string, number>();

    for (const day of days) {
      const dayMeta = ALL_DAYS.find((d) => d.id === day);
      const dayShortEn = dayMeta?.shortEn ?? day;
      const dayShortOr = dayMeta?.shortOr ?? day;

      for (let p = 0; p < periodsPerDay; p++) {
        const seenTeachers = new Map<string, string>();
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
              const firstCls = seenTeachers.get(slot.teacherId)!;
              pushConflict({
                type: 'TEACHER_CLASH',
                severity: 'error',
                className: cls,
                teacherId: slot.teacherId,
                teacherName: slot.teacherName,
                day,
                periodIndex: p,
                subject: slot.subject,
                messageEn: `${slot.teacherName} has a clash on ${dayShortEn} P${p + 1} (${firstCls} & ${cls}).`,
                messageOr: `${slot.teacherName} ଙ୍କର ${dayShortOr} P${p + 1} ରେ (${firstCls} ଓ ${cls}) ଦ୍ୱନ୍ଦ୍ୱ ଅଛି।`,
              });
            } else {
              seenTeachers.set(slot.teacherId, cls);
            }

            const teacher = teacherMap.get(slot.teacherId);
            if (teacher && !isTeacherAvailableAt(teacher, day, p)) {
              availabilityViolations++;
              pushConflict({
                type: 'AVAILABILITY_VIOLATION',
                severity: 'error',
                className: cls,
                teacherId: slot.teacherId,
                teacherName: slot.teacherName,
                day,
                periodIndex: p,
                subject: slot.subject,
                messageEn: `${slot.teacherName} is scheduled in ${cls} on ${dayShortEn} P${p + 1} despite being marked unavailable.`,
                messageOr: `${slot.teacherName} ଅନୁପଲବ୍ଧ ଥାଇ ମଧ୍ୟ ${cls} ର ${dayShortOr} P${p + 1} ରେ ଦିଆଯାଇଛି।`,
              });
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

    // Audit Rule 3 (No Duplicate Subject per Day), Rule 4 (Core First-Half), Rule 5 (No Back-to-Back)
    for (const cls of classes) {
      for (const day of days) {
        const dayMeta = ALL_DAYS.find((d) => d.id === day);
        const dayShortEn = dayMeta?.shortEn ?? day;
        const dayShortOr = dayMeta?.shortOr ?? day;
        const dayCount = getDayPeriods(day);
        const firstHalfEnd = getDayFirstHalf(day);
        const breakLabel = getFirstHalfBreakLabel(config, day);
        const row = classGrid[cls][day];

        // Rule 3: No Duplicate Subjects per Day (unless all occurrences are explicitly manually locked)
        if (rules.enforceNoDuplicateSubjectPerDay) {
          const subjectOccurrences = new Map<string, Array<{ p: number; slot: TimetableSlot }>>();
          for (let p = 0; p < dayCount; p++) {
            const slot = row[p];
            if (!slot) continue;
            const key = slot.subject.trim().toLowerCase();
            const arr = subjectOccurrences.get(key) ?? [];
            arr.push({ p, slot });
            subjectOccurrences.set(key, arr);
          }

          for (const occs of subjectOccurrences.values()) {
            if (occs.length <= 1) continue;
            const allManuallyLocked = occs.every((o) => o.slot.lockedBy === 'period_lock');
            if (allManuallyLocked) continue; // Explicitly overridden via manual locking

            duplicateSubjectViolations += occs.length - 1;
            const pList = occs.map((o) => `P${o.p + 1}`).join(', ');
            for (const o of occs) {
              pushConflict({
                type: 'DUPLICATE_SUBJECT_DAY',
                severity: 'error',
                className: cls,
                teacherId: o.slot.isCollectiveActivity ? undefined : o.slot.teacherId,
                teacherName: o.slot.teacherName,
                day,
                periodIndex: o.p,
                subject: o.slot.subject,
                messageEn: `${cls} (${dayShortEn}): "${o.slot.subject}" repeats ${occs.length}× on the same day (${pList}).`,
                messageOr: `${cls} (${dayShortOr}): "${o.slot.subject}" ଗୋଟିଏ ଦିନରେ ${occs.length} ଥର (${pList}) ପଡ଼ିଛି।`,
              });
            }
          }
        }

        // Rule 5: No Back-to-Back Repetition (same class + subject or same teacher/subject consecutively)
        if (rules.enforceNoBackToBackSameSubject) {
          for (let p = 0; p < dayCount - 1; p++) {
            const slotA = row[p];
            const slotB = row[p + 1];
            if (!slotA || !slotB) continue;
            if (!subjectMatchesRule(slotA.subject, slotB.subject)) continue;
            if (slotA.lockedBy === 'period_lock' && slotB.lockedBy === 'period_lock') continue;

            backToBackViolations++;
            const pairLabel = `P${p + 1}–P${p + 2}`;
            for (const [idx, s] of [
              [p, slotA],
              [p + 1, slotB],
            ] as const) {
              pushConflict({
                type: 'BACK_TO_BACK_SUBJECT',
                severity: 'error',
                className: cls,
                teacherId: s.isCollectiveActivity ? undefined : s.teacherId,
                teacherName: s.teacherName,
                day,
                periodIndex: idx,
                subject: s.subject,
                messageEn: `${cls} (${dayShortEn} ${pairLabel}): Back-to-back "${s.subject}" (${s.teacherName}).`,
                messageOr: `${cls} (${dayShortOr} ${pairLabel}): "${s.subject}" (${s.teacherName}) ଲଗାତାର ଦୁଇ ପିରିୟଡ୍ ପଡ଼ିଛି।`,
              });
            }
          }
        }

        // Rule 4: First-Half Priority for Core Subjects (MTH, SSC, SLE before Lunch/Recess)
        if (rules.enforceCoreFirstHalf) {
          for (let p = firstHalfEnd; p < dayCount; p++) {
            const slot = row[p];
            if (!slot) continue;
            if (slot.lockedBy === 'period_lock' || slot.lockedBy === 'pinned_last') continue;
            if (!isCoreSubject(slot.subject)) continue;

            coreAfterBreakViolations++;
            pushConflict({
              type: 'CORE_AFTER_BREAK',
              severity: 'warning',
              className: cls,
              teacherId: slot.isCollectiveActivity ? undefined : slot.teacherId,
              teacherName: slot.teacherName,
              day,
              periodIndex: p,
              subject: slot.subject,
              messageEn: `${cls} (${dayShortEn} P${p + 1}): Core subject "${slot.subject}" placed after ${breakLabel} due to teacher/slot availability.`,
              messageOr: `${cls} (${dayShortOr} P${p + 1}): ମୁଖ୍ୟ ବିଷୟ "${slot.subject}" ${breakLabel} ପରେ ପଡ଼ିଛି।`,
            });
          }
        }
      }
    }

    // Audit Rule 2: Minimum Daily Workload (>= 1 period per working day for every active teacher)
    if (rules.enforceMinDailyTeacherLoad) {
      for (const teacher of teachers) {
        const weeklyAssigned = teacherAssignedCount.get(teacher.id) ?? 0;
        const hasAnyConfiguredAlloc = classSubjects.some(
          (a) => a.teacherId === teacher.id && classes.includes(a.className) && a.weeklyLimit > 0
        );
        if (weeklyAssigned === 0 && !hasAnyConfiguredAlloc) continue;

        for (const day of days) {
          const countOnDay = teacherGrid[teacher.id][day].filter(Boolean).length;
          if (countOnDay > 0) continue;

          teacherZeroDayViolations++;
          const dayMeta = ALL_DAYS.find((d) => d.id === day);
          const dayShortEn = dayMeta?.shortEn ?? day;
          const dayShortOr = dayMeta?.shortOr ?? day;

          let reasonEn = 'blocked by locked slots or teacher schedule';
          let reasonOr = 'ଲକ୍ ସ୍ଲଟ୍ କିମ୍ବା ଅନ୍ୟ କ୍ଲାସ୍ ଯୋଗୁଁ ଖାଲି ରହିଛି';
          if (!teacher.availableDays.includes(day)) {
            reasonEn = `marked unavailable on ${dayShortEn}`;
            reasonOr = `${dayShortOr} ରେ ଅନୁପଲବ୍ଧ ଚିହ୍ନିତ`;
          } else if (weeklyAssigned < days.length) {
            reasonEn = `only ${weeklyAssigned} weekly period(s) across ${days.length} working days`;
            reasonOr = `${days.length} କାର୍ଯ୍ୟ ଦିବସ ପାଇଁ କେବଳ ${weeklyAssigned} ପିରିୟଡ୍ ଅଛି`;
          }

          pushConflict({
            type: 'TEACHER_ZERO_DAY',
            severity: 'error',
            teacherId: teacher.id,
            teacherName: teacher.name,
            day,
            subject: teacher.subject,
            messageEn: `${teacher.name} has 0 classes on ${dayShortEn} (${reasonEn}).`,
            messageOr: `${teacher.name} ଙ୍କର ${dayShortOr} ରେ କୌଣସି କ୍ଲାସ୍ ନାହିଁ (${reasonOr})।`,
          });
        }
      }
    }

    // Audit Soft Constraint: Un-broken Teacher Back-to-Back Periods (across same or different classes)
    if (rules.avoidTeacherBackToBack) {
      for (const teacher of teachers) {
        for (const day of days) {
          const dayCount = getDayPeriods(day);
          const tRow = teacherGrid[teacher.id][day];
          const dayMeta = ALL_DAYS.find((d) => d.id === day);
          const dayShortEn = dayMeta?.shortEn ?? day;
          const dayShortOr = dayMeta?.shortOr ?? day;

          for (let p = 0; p < dayCount - 1; p++) {
            const sA = tRow[p];
            const sB = tRow[p + 1];
            if (!sA || !sB) continue;
            if (sA.isCollectiveActivity || sB.isCollectiveActivity) continue;
            if (!isUnbrokenAdjacent(day, p, p + 1)) continue;

            teacherBackToBackCount++;
            const pairLabel = `P${p + 1}–P${p + 2}`;
            const detailEn = `${sA.className} (${sA.subject}) → ${sB.className} (${sB.subject})`;
            for (const [idx, s] of [
              [p, sA],
              [p + 1, sB],
            ] as const) {
              pushConflict({
                type: 'TEACHER_BACK_TO_BACK',
                severity: 'warning',
                teacherId: teacher.id,
                teacherName: teacher.name,
                day,
                periodIndex: idx,
                subject: s.subject,
                messageEn: `${teacher.name} (${dayShortEn} ${pairLabel}): Consecutive teaching stretch — ${detailEn} (soft limit).`,
                messageOr: `${teacher.name} (${dayShortOr} ${pairLabel}): ଲଗାତାର ଶିକ୍ଷାଦାନ — ${detailEn} (କୋମଳ ନିୟମ)।`,
              });
            }
          }
        }
      }
    }

    if (unplacedCount > 0) {
      pushConflict({
        type: 'UNPLACED_PERIOD',
        severity: 'error',
        messageEn: `${unplacedCount} weekly period(s) could not be placed due to teacher availability or locked slots.`,
        messageOr: `ଶିକ୍ଷକ ଉପଲବ୍ଧତା କିମ୍ବା ଲକ୍ ସ୍ଲଟ୍ ଯୋଗୁଁ ${unplacedCount}ଟି ପିରିୟଡ୍ ବସାଯାଇପାରିଲା ନାହିଁ।`,
      });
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

    const totalConflicts =
      clashCount +
      availabilityViolations +
      periodLockViolations +
      unplacedCount +
      duplicateSubjectViolations +
      backToBackViolations +
      coreAfterBreakViolations +
      teacherZeroDayViolations;

    const audit: TimetableAudit = {
      clashCount,
      availabilityViolations,
      classTeacherP1Violations,
      pinViolations,
      periodLockViolations,
      lockedSlotsCount,
      subjectLimitViolations,
      duplicateSubjectViolations,
      backToBackViolations,
      teacherBackToBackCount,
      coreAfterBreakViolations,
      teacherZeroDayViolations,
      totalConflicts,
      allConstraintsMet:
        validation.isValid &&
        clashCount === 0 &&
        availabilityViolations === 0 &&
        classTeacherP1Violations === 0 &&
        pinViolations === 0 &&
        periodLockViolations === 0 &&
        unplacedCount === 0 &&
        duplicateSubjectViolations === 0 &&
        backToBackViolations === 0 &&
        coreAfterBreakViolations === 0 &&
        teacherZeroDayViolations === 0,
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
      conflicts,
    };
  };

  const scoreCandidatePenalty = (r: GeneratedTimetable): number =>
    r.clashCount * 200 +
    r.audit.periodLockViolations * 200 +
    r.audit.classTeacherP1Violations * 100 +
    r.audit.pinViolations * 100 +
    r.audit.availabilityViolations * 100 +
    r.unplacedCount * 80 +
    r.audit.duplicateSubjectViolations * 50 +
    r.audit.backToBackViolations * 45 +
    r.audit.teacherZeroDayViolations * 35 +
    r.audit.coreAfterBreakViolations * 12 +
    r.audit.teacherBackToBackCount * 6;

  const isOptimalSchedule = (r: GeneratedTimetable): boolean =>
    r.audit.allConstraintsMet && (!rules.avoidTeacherBackToBack || r.audit.teacherBackToBackCount === 0);

  // Try up to 10 deterministic seeds to find the cleanest constraint-verified schedule with minimal teacher back-to-back periods
  let bestResult = runSingleAttempt(seedOffset);
  if (isOptimalSchedule(bestResult)) return bestResult;

  for (let retry = 1; retry <= 9; retry++) {
    const candidate = runSingleAttempt(seedOffset + retry * 97);
    if (scoreCandidatePenalty(candidate) < scoreCandidatePenalty(bestResult)) {
      bestResult = candidate;
    }
    if (isOptimalSchedule(bestResult)) break;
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

export interface AdjustmentSlipParams {
  schoolName: string;
  day: DayId;
  absentTeachers: TeacherInput[];
  adjustments: AdjustmentEntry[];
  teachers: TeacherInput[];
  lang: Language;
}

function getAdjustmentSlipDateStamp(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const dayOfMonth = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${dayOfMonth}`;
}

export function getAdjustmentSlipPdfFilename(dateStamp = getAdjustmentSlipDateStamp()): string {
  return `Adjustment_Slip_${dateStamp}.pdf`;
}

function buildAdjustmentSlipCaptureDom(params: AdjustmentSlipParams): {
  host: HTMLDivElement;
  sheet: HTMLElement;
} {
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

  const host = document.createElement('div');
  host.className = 'adjustment-slip-capture-host';
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.padding = '0';
  host.style.margin = '0';
  host.style.background = '#ffffff';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';

  host.innerHTML = `
  <style>
    .adjustment-slip-capture-host,
    .adjustment-slip-capture-host * {
      box-sizing: border-box;
    }
    .adjustment-slip-capture-host {
      color: #0f172a;
      font-family: "Plus Jakarta Sans", "Noto Sans Oriya", system-ui, sans-serif;
      background: #ffffff;
    }
    .adjustment-slip-capture-host .sheet {
      width: 100%;
      max-width: 200mm;
      margin: 0 auto;
      background: #ffffff;
      border: 1.5px solid #0f172a;
      padding: 16mm;
    }
    .adjustment-slip-capture-host header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .adjustment-slip-capture-host header h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.3;
    }
    .adjustment-slip-capture-host header p {
      margin: 4px 0 0 0;
      font-size: 13px;
      color: #334155;
      font-weight: 600;
      line-height: 1.4;
    }
    .adjustment-slip-capture-host .meta {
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
      color: #0f172a;
    }
    .adjustment-slip-capture-host table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      color: #0f172a;
    }
    .adjustment-slip-capture-host th {
      background: #0f172a;
      color: #ffffff;
      text-align: left;
      padding: 9px 10px;
      font-weight: 700;
      border: 1px solid #0f172a;
    }
    .adjustment-slip-capture-host td {
      border: 1px solid #cbd5e1;
      padding: 9px 10px;
      vertical-align: top;
      background: #ffffff;
      color: #0f172a;
    }
    .adjustment-slip-capture-host tr:nth-child(even) td {
      background: #f8fafc;
    }
    .adjustment-slip-capture-host .mono {
      font-family: ui-monospace, Menlo, monospace;
      font-weight: 700;
    }
    .adjustment-slip-capture-host .center {
      text-align: center;
    }
    .adjustment-slip-capture-host .bold {
      font-weight: 700;
    }
    .adjustment-slip-capture-host .muted {
      font-size: 11px;
      color: #475569;
    }
    .adjustment-slip-capture-host .warn {
      color: #b91c1c;
      font-weight: 700;
    }
    .adjustment-slip-capture-host .sig-col {
      width: 110px;
    }
    .adjustment-slip-capture-host .sign-row {
      margin-top: 32px;
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
    }
    .adjustment-slip-capture-host .sign-line {
      border-top: 1px solid #0f172a;
      padding-top: 6px;
      min-width: 180px;
      text-align: center;
    }
  </style>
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
  </main>`;

  const sheet = host.querySelector<HTMLElement>('main.sheet');
  if (!sheet) {
    throw new Error('Failed to build Adjustment Slip layout.');
  }
  return { host, sheet };
}

/**
 * Renders the existing Timetable Adjustment Slip HTML layout & styling off-screen,
 * captures it at high resolution (scale: 2, useCORS: true) using html2canvas-pro,
 * embeds it cleanly into a print-ready A4 jsPDF document with proper margins,
 * and returns a real PDF File object (Adjustment_Slip_${date}.pdf).
 */
export async function generateAdjustmentSlipPdfFile(params: AdjustmentSlipParams): Promise<File> {
  if (typeof document === 'undefined') {
    throw new Error('PDF generation requires a browser environment.');
  }

  const { host, sheet } = buildAdjustmentSlipCaptureDom(params);
  document.body.appendChild(host);

  try {
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      } catch {
        // Ignore font readiness errors
      }
    }

    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas-pro'),
      import('jspdf'),
    ]);

    const canvas = await html2canvas(sheet, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 794,
      scrollX: 0,
      scrollY: 0,
    });

    if (canvas.width === 0 || canvas.height === 0) {
      throw new Error('Captured Adjustment Slip canvas is empty.');
    }

    const pageWidthMm = 210; // A4 Portrait width
    const pageHeightMm = 297; // A4 Portrait height
    const marginMm = 10;
    const printableWidthMm = pageWidthMm - marginMm * 2; // 190mm
    const printableHeightMm = pageHeightMm - marginMm * 2; // 277mm

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const imgRatio = canvas.width / canvas.height;
    let renderW = printableWidthMm;
    let renderH = renderW / imgRatio;

    if (renderH <= printableHeightMm) {
      const imgData = canvas.toDataURL('image/png');
      const offsetX = marginMm + (printableWidthMm - renderW) / 2;
      pdf.addImage(imgData, 'PNG', offsetX, marginMm, renderW, renderH, undefined, 'FAST');
    } else if (renderH <= printableHeightMm * 1.35) {
      // Slightly tall single-day list: fit cleanly onto one A4 page inside margins with zero clipping
      const imgData = canvas.toDataURL('image/png');
      renderH = printableHeightMm;
      renderW = renderH * imgRatio;
      const offsetX = marginMm + (printableWidthMm - renderW) / 2;
      pdf.addImage(imgData, 'PNG', offsetX, marginMm, renderW, renderH, undefined, 'FAST');
    } else {
      // Extra-long substitution sheet: slice crisply across multiple A4 pages with zero clipping
      const slicePxHeight = Math.floor((printableHeightMm * canvas.width) / printableWidthMm);
      let yPx = 0;
      let pageIndex = 0;

      while (yPx < canvas.height) {
        const chunkPxHeight = Math.min(slicePxHeight, canvas.height - yPx);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = chunkPxHeight;
        const pageCtx = pageCanvas.getContext('2d');
        if (pageCtx) {
          pageCtx.fillStyle = '#ffffff';
          pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          pageCtx.drawImage(
            canvas,
            0,
            yPx,
            canvas.width,
            chunkPxHeight,
            0,
            0,
            canvas.width,
            chunkPxHeight
          );
        }
        const chunkImgData = pageCanvas.toDataURL('image/png');
        const chunkRenderH = (chunkPxHeight * printableWidthMm) / canvas.width;
        pageCanvas.width = 0;
        pageCanvas.height = 0;

        if (pageIndex > 0) {
          pdf.addPage('a4', 'portrait');
        }
        pdf.addImage(
          chunkImgData,
          'PNG',
          marginMm,
          marginMm,
          printableWidthMm,
          chunkRenderH,
          undefined,
          'FAST'
        );

        yPx += chunkPxHeight;
        pageIndex++;
      }
    }

    canvas.width = 0;
    canvas.height = 0;

    const filename = getAdjustmentSlipPdfFilename();
    const pdfBlob = pdf.output('blob');
    return new File([pdfBlob], filename, { type: 'application/pdf' });
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

function triggerAdjustmentPdfDownload(pdfFile: File): void {
  const url = URL.createObjectURL(pdfFile);
  const a = document.createElement('a');
  a.href = url;
  a.download = pdfFile.name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Generates and saves the Timetable Adjustment Slip as Adjustment_Slip_${date}.pdf.
 */
export async function downloadAdjustmentSlipPdf(params: AdjustmentSlipParams): Promise<File> {
  const pdfFile = await generateAdjustmentSlipPdfFile(params);
  triggerAdjustmentPdfDownload(pdfFile);
  return pdfFile;
}

/**
 * Shares the Adjustment Slip PDF directly on WhatsApp via navigator.share({ files: [pdfFile] })
 * when native file sharing is supported; otherwise downloads the .pdf and opens wa.me with a caption.
 */
export async function shareAdjustmentSlipPdfOnWhatsApp(
  params: AdjustmentSlipParams
): Promise<{ method: 'native_share' | 'download_and_wa_link' | 'cancelled'; filename: string }> {
  const pdfFile = await generateAdjustmentSlipPdfFile(params);

  const sharePayload: ShareData = {
    files: [pdfFile],
    title: 'Timetable Adjustment Slip',
    text: "Today's Timetable Adjustment Slip",
  };

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [pdfFile] }) &&
    typeof navigator.share === 'function'
  ) {
    try {
      await navigator.share(sharePayload);
      return { method: 'native_share', filename: pdfFile.name };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { method: 'cancelled', filename: pdfFile.name };
      }
      // Fall through to download + wa.me fallback if native share fails unexpectedly
    }
  }

  triggerAdjustmentPdfDownload(pdfFile);

  const caption =
    params.lang === 'or'
      ? `ଆଜିର ଦୈନିକ ଶିକ୍ଷକ ବ୍ୟବସ୍ଥା ସ୍ଲିପ୍ (${pdfFile.name})। ଦୟାକରି ଡାଉନଲୋଡ୍ ହୋଇଥିବା PDF ଫାଇଲ୍‌ଟିକୁ ଏଠାରେ ଆଟାଚ୍ କରନ୍ତୁ।`
      : `Today's Timetable Adjustment Slip (${pdfFile.name}). Please attach the downloaded PDF file here.`;

  const waAnchor = document.createElement('a');
  waAnchor.href = `https://wa.me/?text=${encodeURIComponent(caption)}`;
  waAnchor.target = '_blank';
  waAnchor.rel = 'noopener noreferrer';
  waAnchor.style.display = 'none';
  document.body.appendChild(waAnchor);
  waAnchor.click();
  document.body.removeChild(waAnchor);

  return { method: 'download_and_wa_link', filename: pdfFile.name };
}

export async function exportAdjustmentSlipHtml(params: AdjustmentSlipParams): Promise<void> {
  await downloadAdjustmentSlipPdf(params);
}
