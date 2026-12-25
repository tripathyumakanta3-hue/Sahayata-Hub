import type { StudyKitResult } from '../types';
import {
  computeDailyAdjustments,
  formatTime12h,
  generateClashFreeTimetable,
  getPeriodEventForDay,
  getProfileForDay,
  loadSavedTimetableConfig,
  loadSavedTimetableResult,
  parseTimeToMinutes,
  type AdjustmentEntry,
  type DayId,
  type GeneratedTimetable,
  type TimetableConfig,
} from './timetableEngine';
import { getTodayDayId } from './smartBellEngine';
import { canonicalClassMatches } from './schoolMasterSync';

/* -------------------------------------------------------------------------- */
/* STORAGE KEYS & CROSS-TAB / CROSS-DEVICE CHANNEL                            */
/* -------------------------------------------------------------------------- */

export const DAILY_ADJUSTMENTS_STORAGE_KEY = 'sahayata_daily_adjustments_v1';
export const SCHEDULED_STUDY_KITS_STORAGE_KEY = 'sahayata_scheduled_study_kits_v1';
export const CLASSROOM_LIVE_STATE_STORAGE_KEY = 'sahayata_classroom_live_state_v1';
export const COMPANION_TEACHER_STORAGE_KEY = 'sahayata_companion_teacher_v1';

export const CLASSROOM_HUB_UPDATED_EVENT = 'sahayata-classroom-hub-updated';
export const DAILY_ADJUSTMENTS_UPDATED_EVENT = 'sahayata-daily-adjustments-updated';
export const STUDY_KITS_UPDATED_EVENT = 'sahayata-scheduled-study-kits-updated';

const BROADCAST_CHANNEL_NAME = 'sahayata_classroom_hub_v1';

let sharedChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

export function getTodayLocalIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function getActiveWorkingDayId(config: TimetableConfig): DayId {
  const today = getTodayDayId();
  if (today && config.days.includes(today)) return today;
  return config.days[0] ?? 'mon';
}

/* -------------------------------------------------------------------------- */
/* PERSISTED DAILY ADJUSTMENTS (SUBSTITUTE) BRIDGE                            */
/* -------------------------------------------------------------------------- */

export interface SavedDailyAdjustmentState {
  dateIso: string;
  day: DayId;
  absentIds: string[];
  manualOverrides: Record<string, string | null>;
  adjustments: AdjustmentEntry[];
  updatedAt: string;
}

export function loadSavedDailyAdjustments(): SavedDailyAdjustmentState | null {
  try {
    const raw = localStorage.getItem(DAILY_ADJUSTMENTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedDailyAdjustmentState;
    if (!parsed || typeof parsed.day !== 'string' || !Array.isArray(parsed.adjustments)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDailyAdjustmentsState(state: SavedDailyAdjustmentState): void {
  try {
    localStorage.setItem(DAILY_ADJUSTMENTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota safety
  }
  window.dispatchEvent(new CustomEvent(DAILY_ADJUSTMENTS_UPDATED_EVENT, { detail: state }));
  window.dispatchEvent(new CustomEvent(CLASSROOM_HUB_UPDATED_EVENT));
  try {
    getBroadcastChannel()?.postMessage({ type: 'adjustments', payload: state });
  } catch {
    // Ignore
  }
}

/* -------------------------------------------------------------------------- */
/* SCHEDULED TEACHER STUDY KITS / SLIDES / ATTACHMENTS                        */
/* -------------------------------------------------------------------------- */

export interface ScheduledStudyKitAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface ScheduledStudyKit {
  id: string;
  /** Specific date YYYY-MM-DD, or '' for recurring weekly slot */
  dateIso: string;
  className: string;
  periodNumber: number; // 1-based
  subject: string;
  teacherId?: string;
  teacherName?: string;
  kitType: 'studykit' | 'attachment';
  studyKit?: StudyKitResult;
  attachment?: ScheduledStudyKitAttachment;
  createdAt: string;
}

export function loadScheduledStudyKits(): ScheduledStudyKit[] {
  try {
    const raw = localStorage.getItem(SCHEDULED_STUDY_KITS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScheduledStudyKit[]) : [];
  } catch {
    return [];
  }
}

export function saveScheduledStudyKits(kits: ScheduledStudyKit[]): void {
  try {
    localStorage.setItem(SCHEDULED_STUDY_KITS_STORAGE_KEY, JSON.stringify(kits));
  } catch {
    // Quota safety
  }
  window.dispatchEvent(new CustomEvent(STUDY_KITS_UPDATED_EVENT));
  window.dispatchEvent(new CustomEvent(CLASSROOM_HUB_UPDATED_EVENT));
  try {
    getBroadcastChannel()?.postMessage({ type: 'study_kits', payload: kits });
  } catch {
    // Ignore
  }
}

export function upsertScheduledStudyKit(kit: ScheduledStudyKit): ScheduledStudyKit[] {
  const existing = loadScheduledStudyKits();
  // Replace if same id OR exact same slot (dateIso + className + periodNumber)
  const filtered = existing.filter(
    (item) =>
      item.id !== kit.id &&
      !(
        item.dateIso === kit.dateIso &&
        normalizeKey(item.className) === normalizeKey(kit.className) &&
        item.periodNumber === kit.periodNumber
      )
  );
  const next = [kit, ...filtered];
  saveScheduledStudyKits(next);
  return next;
}

export function deleteScheduledStudyKit(kitId: string): ScheduledStudyKit[] {
  const next = loadScheduledStudyKits().filter((k) => k.id !== kitId);
  saveScheduledStudyKits(next);
  return next;
}

function normalizeKey(s: string | undefined | null): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Checks whether a Study Kit / Slide Deck / PDF is scheduled for the exact
 * Date + Class + Period (+ optional Teacher), falling back to recurring Class + Period.
 */
export function findScheduledStudyKit(params: {
  dateIso?: string;
  className: string;
  periodNumber: number;
  teacherName?: string;
  kits?: ScheduledStudyKit[];
}): ScheduledStudyKit | null {
  const kits = params.kits ?? loadScheduledStudyKits();
  const targetDate = params.dateIso || getTodayLocalIso();
  const clsKey = normalizeKey(params.className);
  const teacherKey = normalizeKey(params.teacherName);

  // 1. Exact date + class + period + teacher match
  const exactTeacher = kits.find(
    (k) =>
      k.dateIso === targetDate &&
      normalizeKey(k.className) === clsKey &&
      k.periodNumber === params.periodNumber &&
      teacherKey &&
      normalizeKey(k.teacherName) === teacherKey
  );
  if (exactTeacher) return exactTeacher;

  // 2. Exact date + class + period match
  const exactDate = kits.find(
    (k) =>
      k.dateIso === targetDate &&
      normalizeKey(k.className) === clsKey &&
      k.periodNumber === params.periodNumber
  );
  if (exactDate) return exactDate;

  // 3. Recurring weekly (dateIso === '') + class + period match
  const recurring = kits.find(
    (k) =>
      k.dateIso === '' &&
      normalizeKey(k.className) === clsKey &&
      k.periodNumber === params.periodNumber
  );
  if (recurring) return recurring;

  return null;
}

/* -------------------------------------------------------------------------- */
/* TIMETABLE + DAILY ADJUSTMENT SLOT RESOLUTION                               */
/* -------------------------------------------------------------------------- */

export interface ResolvedClassroomPeriod {
  periodNumber: number; // 1-based
  periodIndex: number; // 0-based
  className: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timeRange12h: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  isSubstitute: boolean;
  absentTeacherName?: string;
  scheduledKit: ScheduledStudyKit | null;
}

export function loadActiveTimetableBundle(): {
  config: TimetableConfig;
  timetable: GeneratedTimetable;
  adjustments: SavedDailyAdjustmentState | null;
} {
  const config = loadSavedTimetableConfig();
  const savedResult = loadSavedTimetableResult();
  const timetable = savedResult ?? generateClashFreeTimetable(config, 0);
  const adjustments = loadSavedDailyAdjustments();
  return { config, timetable, adjustments };
}

/**
 * Resolves all periods for a given classroom and day, automatically merging
 * uploaded/active timetable periods, Daily Adjustment substitutes, and scheduled Study Kits.
 */
export function resolveClassScheduleForDay(params: {
  config: TimetableConfig;
  timetable: GeneratedTimetable;
  day: DayId;
  className: string;
  adjustments?: SavedDailyAdjustmentState | null;
  kits?: ScheduledStudyKit[];
  dateIso?: string;
}): ResolvedClassroomPeriod[] {
  const { config, timetable, day, className } = params;
  const dateIso = params.dateIso || getTodayLocalIso();
  const kits = params.kits ?? loadScheduledStudyKits();
  const savedAdj = params.adjustments !== undefined ? params.adjustments : loadSavedDailyAdjustments();

  const teacherMap = new Map(config.teachers.map((t) => [t.id, t]));
  const matchingGridKey =
    Object.keys(timetable.classGrid).find((k) => canonicalClassMatches(k, className)) ??
    className;
  const classRow = timetable.classGrid[matchingGridKey]?.[day] ?? [];
  const profile = getProfileForDay(config, day);
  const periodEvents = profile.events.filter((e) => e.type === 'period');

  // Recompute or pull active adjustments matching this day
  const dayAdjustments: AdjustmentEntry[] =
    savedAdj && savedAdj.day === day
      ? savedAdj.adjustments.length > 0
        ? savedAdj.adjustments
        : computeDailyAdjustments(
            timetable,
            config.teachers,
            day,
            savedAdj.absentIds,
            savedAdj.manualOverrides
          )
      : [];

  const result: ResolvedClassroomPeriod[] = [];

  for (let pIdx = 0; pIdx < periodEvents.length; pIdx++) {
    const pNum = pIdx + 1;
    const ev = getPeriodEventForDay(config, day, pIdx) ?? periodEvents[pIdx];
    const startTime = ev?.startTime ?? `${String(10 + pIdx).padStart(2, '0')}:00`;
    const endTime = ev?.endTime ?? `${String(10 + pIdx).padStart(2, '0')}:45`;
    const baseSlot = classRow[pIdx] ?? null;

    // Check if an active Daily Adjustment overrides this class & period
    const adj = dayAdjustments.find(
      (a) =>
        a.periodIndex === pIdx &&
        (normalizeKey(a.className) === normalizeKey(className) ||
          canonicalClassMatches(a.className, className))
    );

    let teacherId = baseSlot?.teacherId ?? '';
    let teacherName = baseSlot?.teacherName ?? 'Free / Self Study';
    const subject = adj?.subject ?? baseSlot?.subject ?? 'General Activity';
    let isSubstitute = false;
    let absentTeacherName: string | undefined;

    if (adj) {
      isSubstitute = true;
      absentTeacherName = adj.absentTeacherName;
      if (adj.assignedSubstituteId) {
        teacherId = adj.assignedSubstituteId;
        teacherName =
          teacherMap.get(adj.assignedSubstituteId)?.name ?? `Substitute (${adj.assignedSubstituteId})`;
      } else {
        teacherId = '';
        teacherName = 'Substitute Pending';
      }
    }

    const scheduledKit = findScheduledStudyKit({
      dateIso,
      className,
      periodNumber: pNum,
      teacherName,
      kits,
    });

    result.push({
      periodNumber: pNum,
      periodIndex: pIdx,
      className,
      startTime,
      endTime,
      timeRange12h: `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`,
      subject,
      teacherId,
      teacherName,
      isSubstitute,
      absentTeacherName,
      scheduledKit,
    });
  }

  return result;
}

/**
 * Resolves a specific teacher's daily periods — combining their regular classes
 * AND any newly assigned Adjustment (Substitute) periods.
 */
export function resolveTeacherScheduleForDay(params: {
  config: TimetableConfig;
  timetable: GeneratedTimetable;
  day: DayId;
  teacherId: string;
  adjustments?: SavedDailyAdjustmentState | null;
  kits?: ScheduledStudyKit[];
  dateIso?: string;
}): ResolvedClassroomPeriod[] {
  const { config, timetable, day, teacherId } = params;
  const dateIso = params.dateIso || getTodayLocalIso();
  const kits = params.kits ?? loadScheduledStudyKits();
  const savedAdj = params.adjustments !== undefined ? params.adjustments : loadSavedDailyAdjustments();

  const teacher = config.teachers.find((t) => t.id === teacherId);
  if (!teacher) return [];

  const profile = getProfileForDay(config, day);
  const periodEvents = profile.events.filter((e) => e.type === 'period');
  const teacherRow = timetable.teacherGrid[teacherId]?.[day] ?? [];

  const dayAdjustments: AdjustmentEntry[] =
    savedAdj && savedAdj.day === day
      ? savedAdj.adjustments.length > 0
        ? savedAdj.adjustments
        : computeDailyAdjustments(
            timetable,
            config.teachers,
            day,
            savedAdj.absentIds,
            savedAdj.manualOverrides
          )
      : [];

  const list: ResolvedClassroomPeriod[] = [];

  for (let pIdx = 0; pIdx < periodEvents.length; pIdx++) {
    const pNum = pIdx + 1;
    const ev = getPeriodEventForDay(config, day, pIdx) ?? periodEvents[pIdx];
    const startTime = ev?.startTime ?? `${String(10 + pIdx).padStart(2, '0')}:00`;
    const endTime = ev?.endTime ?? `${String(10 + pIdx).padStart(2, '0')}:45`;

    // Is this teacher assigned as a substitute for this period?
    const subAdj = dayAdjustments.find(
      (a) => a.periodIndex === pIdx && a.assignedSubstituteId === teacherId
    );
    if (subAdj) {
      const scheduledKit = findScheduledStudyKit({
        dateIso,
        className: subAdj.className,
        periodNumber: pNum,
        teacherName: teacher.name,
        kits,
      });
      list.push({
        periodNumber: pNum,
        periodIndex: pIdx,
        className: subAdj.className,
        startTime,
        endTime,
        timeRange12h: `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`,
        subject: subAdj.subject,
        teacherId,
        teacherName: teacher.name,
        isSubstitute: true,
        absentTeacherName: subAdj.absentTeacherName,
        scheduledKit,
      });
      continue;
    }

    // Otherwise check regular slot (skip if teacher is marked absent today)
    const isMarkedAbsent = Boolean(savedAdj && savedAdj.day === day && savedAdj.absentIds.includes(teacherId));
    const regularSlot = teacherRow[pIdx];
    if (regularSlot && !isMarkedAbsent) {
      const scheduledKit = findScheduledStudyKit({
        dateIso,
        className: regularSlot.className,
        periodNumber: pNum,
        teacherName: teacher.name,
        kits,
      });
      list.push({
        periodNumber: pNum,
        periodIndex: pIdx,
        className: regularSlot.className,
        startTime,
        endTime,
        timeRange12h: `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`,
        subject: regularSlot.subject,
        teacherId,
        teacherName: teacher.name,
        isSubstitute: false,
        scheduledKit,
      });
    }
  }

  return list;
}

/**
 * Returns seconds until a given HH:MM time today (negative if already started).
 */
export function getSecondsUntilHHMM(hhmm: string, now = new Date()): number {
  const targetMins = parseTimeToMinutes(hhmm);
  const nowSecs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  return targetMins * 60 - nowSecs;
}

/* -------------------------------------------------------------------------- */
/* DUAL-DEVICE LIVE CLASSROOM HANDOVER STATE                                  */
/* -------------------------------------------------------------------------- */

export type ClassroomPhase = 'teaching' | 'transition_grace' | 'handover_complete';
export type IncomingTeacherStatus = 'pending' | 'on_my_way' | 'in_class';

export interface ClassroomLiveState {
  roomId: string;
  className: string;
  day: DayId;
  dateIso: string;
  phase: ClassroomPhase;
  currentPeriodNumber: number;
  currentSubject: string;
  currentTeacherId: string;
  currentTeacherName: string;
  nextPeriodNumber: number | null;
  nextSubject: string | null;
  nextTeacherId: string | null;
  nextTeacherName: string | null;
  nextIsSubstitute: boolean;
  nextAbsentTeacherName?: string;
  /** Epoch ms when grace window automatically concludes unless extended */
  graceEndsAtMs: number | null;
  graceExtendedCount: number;
  incomingTeacherStatus: IncomingTeacherStatus;
  incomingTeacherAckAt?: string;
  /** Non-null when handover completed and a kit is open */
  activeStudyKitId: string | null;
  /** Triggered remotely from teacher smartphone "Start My Class / Open Slides" */
  startedByTeacherPhone?: boolean;
  demoMode: boolean;
  updatedAt: number;
}

export function loadClassroomLiveState(): ClassroomLiveState | null {
  try {
    const raw = localStorage.getItem(CLASSROOM_LIVE_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ClassroomLiveState;
    if (!parsed || typeof parsed.className !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveClassroomLiveState(
  state: ClassroomLiveState,
  options?: { syncServer?: boolean }
): void {
  const stamped: ClassroomLiveState = {
    ...state,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(CLASSROOM_LIVE_STATE_STORAGE_KEY, JSON.stringify(stamped));
  } catch {
    // Quota safety
  }
  window.dispatchEvent(new CustomEvent(CLASSROOM_HUB_UPDATED_EVENT, { detail: stamped }));
  try {
    getBroadcastChannel()?.postMessage({ type: 'live_state', payload: stamped });
  } catch {
    // Ignore
  }
  if (options?.syncServer !== false) {
    void pushClassroomSyncToServer(stamped.roomId || 'default', { liveState: stamped });
  }
}

export function subscribeClassroomHubEvents(onChange: () => void): () => void {
  const onWindow = () => onChange();
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === CLASSROOM_LIVE_STATE_STORAGE_KEY ||
      e.key === DAILY_ADJUSTMENTS_STORAGE_KEY ||
      e.key === SCHEDULED_STUDY_KITS_STORAGE_KEY
    ) {
      onChange();
    }
  };

  window.addEventListener(CLASSROOM_HUB_UPDATED_EVENT, onWindow);
  window.addEventListener(DAILY_ADJUSTMENTS_UPDATED_EVENT, onWindow);
  window.addEventListener(STUDY_KITS_UPDATED_EVENT, onWindow);
  window.addEventListener('storage', onStorage);

  const channel = getBroadcastChannel();
  const onMsg = () => onChange();
  if (channel) {
    channel.addEventListener('message', onMsg);
  }

  return () => {
    window.removeEventListener(CLASSROOM_HUB_UPDATED_EVENT, onWindow);
    window.removeEventListener(DAILY_ADJUSTMENTS_UPDATED_EVENT, onWindow);
    window.removeEventListener(STUDY_KITS_UPDATED_EVENT, onWindow);
    window.removeEventListener('storage', onStorage);
    if (channel) {
      channel.removeEventListener('message', onMsg);
    }
  };
}

export async function pushClassroomSyncToServer(
  roomId: string,
  payload: {
    liveState?: ClassroomLiveState | null;
    adjustments?: SavedDailyAdjustmentState | null;
    scheduledKits?: ScheduledStudyKit[];
  }
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await fetch('/api/classroom-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: roomId || 'default', ...payload }),
    });
  } catch {
    // Offline-first: fail silently if server is unreachable
  }
}

export async function pullClassroomSyncFromServer(roomId = 'default'): Promise<{
  liveState: ClassroomLiveState | null;
  adjustments: SavedDailyAdjustmentState | null;
  scheduledKits: ScheduledStudyKit[] | null;
} | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const res = await fetch(`/api/classroom-sync?room=${encodeURIComponent(roomId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      state?: {
        liveState?: ClassroomLiveState | null;
        adjustments?: SavedDailyAdjustmentState | null;
        scheduledKits?: ScheduledStudyKit[] | null;
      } | null;
    };
    if (!data?.ok || !data.state) return null;
    return {
      liveState: data.state.liveState ?? null,
      adjustments: data.state.adjustments ?? null,
      scheduledKits: data.state.scheduledKits ?? null,
    };
  } catch {
    return null;
  }
}
