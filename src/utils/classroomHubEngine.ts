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
  isDemoSample?: boolean;
  createdAt: string;
}

export function buildDemoClassXScienceStudyKit(isOr: boolean): StudyKitResult {
  if (isOr) {
    return {
      kitTitle: 'ଦଶମ ଶ୍ରେଣୀ ବିଜ୍ଞାନ: ଆଲୋକ — ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ (Class X Science)',
      summary:
        'ଗୋଲକୀୟ ଦର୍ପଣ, ପ୍ରତିବିମ୍ବ ଗଠନ, ଦର୍ପଣ ସୂତ୍ର (1/v + 1/u = 1/f) ଏବଂ ଆଲୋକର ପ୍ରତିସରଣର ସହଜ ଶ୍ରେଣୀଗୃହ ପାଠ୍ୟକ୍ରମ।',
      slides: [
        {
          slideNumber: 1,
          title: 'ଆଲୋକର ପ୍ରତିଫଳନର ନିୟମ (Laws of Reflection)',
          bullets: [
            'ଆପତନ କୋଣ (∠i) ସର୍ବଦା ପ୍ରତିଫଳନ କୋଣ (∠r) ସହ ସମାନ ଅଟେ।',
            'ଆପତିତ ରଶ୍ମି, ପ୍ରତିଫଳିତ ରଶ୍ମି ଓ ଅଭିଲମ୍ବ ଗୋଟିଏ ସମତଳରେ ଅବସ୍ଥିତ।',
            'ସମତଳ ଦର୍ପଣରେ ସର୍ବଦା ଆଭାସୀ, ସିଧା ଓ ସମାନ ଆକାରର ପ୍ରତିବିମ୍ବ ଗଠିତ ହୁଏ।',
          ],
          speakerNotes:
            'ଶ୍ରେଣୀଗୃହରେ ଏକ ଛୋଟ ଷ୍ଟିଲ୍ ଚାମଚ କିମ୍ବା ଦର୍ପଣ ଦେଖାଇ ଆପତନ ଓ ପ୍ରତିଫଳନ କୋଣ ବୁଝାନ୍ତୁ।',
        },
        {
          slideNumber: 2,
          title: 'ଅବତଳ ଓ ଉତ୍ତଳ ଦର୍ପଣ (Concave & Convex Mirrors)',
          bullets: [
            'ଅବତଳ ଦର୍ପଣ (Concave): ଟର୍ଚ୍ଚ, ଗାଡ଼ି ହେଡ୍‌ଲାଇଟ୍, ସୋଲାର କୁକର୍ ଓ ଦନ୍ତ ଚିକିତ୍ସକ ବ୍ୟବହାର କରନ୍ତି।',
            'ଉତ୍ତଳ ଦର୍ପଣ (Convex): ଗାଡ଼ିର ପଛ ଦେଖିବା ଦର୍ପଣ (Rear-view mirror) ଭାବେ ବ୍ୟବହୃତ ହୁଏ।',
            'ଉତ୍ତଳ ଦର୍ପଣ ସର୍ବଦା କ୍ଷୁଦ୍ର, ସିଧା ଓ ବିସ୍ତୃତ ଦୃଶ୍ୟ କ୍ଷେତ୍ର ପ୍ରଦାନ କରେ।',
          ],
          speakerNotes:
            'ଛାତ୍ରମାନଙ୍କୁ ପଚାରନ୍ତୁ: ବାଇକ୍ କିମ୍ବା ବସ୍ ସାଇଡ୍ ମିରର୍‌ରେ କେଉଁ ଦର୍ପଣ ଲାଗିଥାଏ ଏବଂ କାହିଁକି?',
        },
        {
          slideNumber: 3,
          title: 'ଦର୍ପଣ ସୂତ୍ର ଓ ବିବର୍ଦ୍ଧନ (Mirror Formula & Magnification)',
          bullets: [
            'ଦର୍ପଣ ସୂତ୍ର: 1/v + 1/u = 1/f (u = ବସ୍ତୁ ଦୂରତା, v = ପ୍ରତିବିମ୍ବ ଦୂରତା, f = ଫୋକସ୍ ଦୂରତା)',
            'ବିବର୍ଦ୍ଧନ (m) = h′ / h = −v / u',
            'm ଋଣାତ୍ମକ ହେଲେ ବାସ୍ତବ ଓ ଓଲଟା ପ୍ରତିବିମ୍ବ; ଧନାତ୍ମକ ହେଲେ ଆଭାସୀ ଓ ସିଧା ପ୍ରତିବିମ୍ବ।',
          ],
          speakerNotes:
            'ବୋର୍ଡରେ ଏକ ସହଜ ସଂଖ୍ୟାତ୍ମକ ଉଦାହରଣ (u = −20 cm, f = −10 cm) ସମାଧାନ କରି ଦେଖାନ୍ତୁ।',
        },
        {
          slideNumber: 4,
          title: 'ଆଲୋକର ପ୍ରତିସରଣ ଓ ସ୍ନେଲ୍‌ଙ୍କ ନିୟମ (Refraction & Snell’s Law)',
          bullets: [
            'ଆଲୋକ ଗୋଟିଏ ସ୍ୱଚ୍ଛ ମାଧ୍ୟମରୁ ଅନ୍ୟ ମାଧ୍ୟମକୁ ଗଲେ ତାହାର ଦିଗ ପରିବର୍ତ୍ତନ ହୁଏ।',
            'ସ୍ନେଲ୍‌ଙ୍କ ନିୟମ: sin(i) / sin(r) = ସ୍ଥିରାଙ୍କ (ପ୍ରତିସରଣାଙ୍କ n)।',
            'ପାଣି ଗ୍ଲାସ୍ ଭିତରେ ପେନ୍‌ସିଲ୍ ବଙ୍କା ଦେଖାଯିବା ପ୍ରତିସରଣର ଦୈନନ୍ଦିନ ଉଦାହରଣ।',
          ],
          speakerNotes:
            'ସ୍ୱଚ୍ଛ ପାଣି ଗ୍ଲାସ୍‌ରେ ପେନ୍‌ସିଲ୍ ବୁଡ଼ାଇ ପିଲାମାନଙ୍କୁ ପ୍ରତିସରଣର ସିଧା ପ୍ରଦର୍ଶନ ଦେଖାନ୍ତୁ।',
        },
      ],
      quiz: [
        {
          question: 'ଗାଡ଼ିର ପଛ ଦେଖିବା ଦର୍ପଣ (Rear-view mirror) ରେ କେଉଁ ଦର୍ପଣ ବ୍ୟବହୃତ ହୁଏ?',
          options: ['ସମତଳ ଦର୍ପଣ', 'ଅବତଳ ଦର୍ପଣ', 'ଉତ୍ତଳ ଦର୍ପଣ', 'ଦ୍ୱି-ଅବତଳ ଲେନ୍ସ'],
          correctIndex: 2,
          explanation:
            'ଉତ୍ତଳ ଦର୍ପଣ ସର୍ବଦା ସିଧା, କ୍ଷୁଦ୍ର ପ୍ରତିବିମ୍ବ ଗଠନ କରେ ଏବଂ ବିସ୍ତୃତ ଦୃଶ୍ୟ କ୍ଷେତ୍ର ଦିଏ।',
        },
        {
          question: 'ଗୋଲକୀୟ ଦର୍ପଣର ସୂତ୍ର କେଉଁଟି?',
          options: [
            '1/v − 1/u = 1/f',
            '1/v + 1/u = 1/f',
            'v + u = f',
            '1/f = u × v',
          ],
          correctIndex: 1,
          explanation: 'ଦର୍ପଣ ସୂତ୍ର ହେଉଛି 1/v + 1/u = 1/f।',
        },
        {
          question: 'ଦନ୍ତ ଚିକିତ୍ସକ ଦାନ୍ତର ବଡ଼ ପ୍ରତିବିମ୍ବ ଦେଖିବା ପାଇଁ କେଉଁ ଦର୍ପଣ ବ୍ୟବହାର କରନ୍ତି?',
          options: ['ଉତ୍ତଳ ଦର୍ପଣ', 'ସମତଳ ଦର୍ପଣ', 'ଅବତଳ ଦର୍ପଣ', 'କାଚ ପ୍ଲେଟ୍'],
          correctIndex: 2,
          explanation:
            'ବସ୍ତୁ ଫୋକସ୍ ଓ ପୋଲ୍ ମଧ୍ୟରେ ଥିଲେ ଅବତଳ ଦର୍ପଣ ବଡ଼ ଓ ସିଧା ଆଭାସୀ ପ୍ରତିବିମ୍ବ ଗଠନ କରେ।',
        },
      ],
      audioScript: {
        title: 'ଶ୍ରେଣୀଗୃହ ସଂକ୍ଷିପ୍ତ ଅଡିଓ ସାରାଂଶ — ଆଲୋକ',
        durationEstimate: '2 min',
        dialogue: [
          {
            speaker: 'ଶିକ୍ଷକ',
            line: 'ଆଜି ଆମେ ଦଶମ ଶ୍ରେଣୀ ବିଜ୍ଞାନର ଆଲୋକ — ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ ଅଧ୍ୟାୟର ମୁଖ୍ୟ ସୂତ୍ରଗୁଡ଼ିକୁ ଶିଖିବା।',
          },
          {
            speaker: 'ଛାତ୍ର',
            line: 'ସାର୍, ଅବତଳ ଓ ଉତ୍ତଳ ଦର୍ପଣର ବ୍ୟବହାର କିପରି ସହଜରେ ମନେ ରଖିବା?',
          },
          {
            speaker: 'ଶିକ୍ଷକ',
            line: 'ମନେରଖ: ହେଡ୍‌ଲାଇଟ୍ ଓ ସୋଲାର କୁକର୍‌ରେ ଅବତଳ ଦର୍ପଣ, ଏବଂ ଗାଡ଼ିର ସାଇଡ୍ ମିରର୍‌ରେ ଉତ୍ତଳ ଦର୍ପଣ ବ୍ୟବହୃତ ହୁଏ।',
          },
        ],
      },
    };
  }

  return {
    kitTitle: 'Class X Science: Light — Reflection & Refraction',
    summary:
      'Complete interactive classroom deck covering Laws of Reflection, Concave & Convex Mirrors, Mirror Formula (1/v + 1/u = 1/f), and Refraction with Speaker Notes & Practice Quiz.',
    slides: [
      {
        slideNumber: 1,
        title: 'Laws of Reflection & Plane Mirrors',
        bullets: [
          'Angle of incidence (∠i) is always equal to the angle of reflection (∠r).',
          'The incident ray, reflected ray, and normal at the point of incidence all lie in the same plane.',
          'Plane mirrors always form virtual, erect, laterally inverted images of the same size.',
        ],
        speakerNotes:
          'Start with a 30-second live demo using a steel spoon or small pocket mirror to contrast flat vs curved reflection.',
      },
      {
        slideNumber: 2,
        title: 'Spherical Mirrors: Concave vs Convex',
        bullets: [
          'Concave Mirror (Converging): Used in torches, vehicle headlights, solar furnaces, and dentist mirrors.',
          'Convex Mirror (Diverging): Used as rear-view mirrors in vehicles because it gives an erect, wider field of view.',
          'Principal Focus (F) lies halfway between Pole (P) and Centre of Curvature (C): R = 2f.',
        ],
        speakerNotes:
          'Ask students why ambulances have laterally inverted lettering and why vehicle side mirrors warn "Objects in mirror are closer than they appear".',
      },
      {
        slideNumber: 3,
        title: 'Mirror Formula & Linear Magnification',
        bullets: [
          'Mirror Formula: 1/v + 1/u = 1/f  (u = object distance, v = image distance, f = focal length).',
          'Magnification: m = h′ / h = −v / u.',
          'Sign Convention: Negative m indicates a real & inverted image; positive m indicates a virtual & erect image.',
        ],
        speakerNotes:
          'Walk through a quick board problem: Concave mirror with f = −10 cm and object at u = −20 cm (image forms at C, v = −20 cm, same size).',
      },
      {
        slideNumber: 4,
        title: 'Refraction of Light & Snell’s Law',
        bullets: [
          'Bending of light when passing obliquely from one transparent medium to another due to speed change.',
          'Snell’s Law: sin(i) / sin(r) = constant = refractive index (n₂₁).',
          'Everyday examples: Bent pencil in a glass of water, apparent raised bottom of a pond, twinkling stars.',
        ],
        speakerNotes:
          'Demonstrate with a pencil in a clear glass of water, then switch to the Practice Quiz toggle for a 2-minute formative check.',
      },
    ],
    quiz: [
      {
        question: 'Which mirror is preferred as a rear-view mirror in vehicles?',
        options: ['Plane mirror', 'Concave mirror', 'Convex mirror', 'Double concave lens'],
        correctIndex: 2,
        explanation:
          'A convex mirror always produces an erect, diminished image and provides a much wider field of view.',
      },
      {
        question: 'What is the correct Mirror Formula relating u, v, and f?',
        options: ['1/v − 1/u = 1/f', '1/v + 1/u = 1/f', 'v + u = f', '1/f = u × v'],
        correctIndex: 1,
        explanation:
          'For spherical mirrors, 1/v + 1/u = 1/f (whereas 1/v − 1/u = 1/f is the Lens Formula).',
      },
      {
        question: 'A dentist uses a concave mirror to examine teeth because it forms:',
        options: [
          'A real and diminished image',
          'A virtual, erect, and magnified image when held close',
          'An inverted image of the same size',
          'No lateral inversion',
        ],
        correctIndex: 1,
        explanation:
          'When an object is placed between the pole (P) and focus (F) of a concave mirror, it forms an enlarged virtual erect image.',
      },
    ],
    audioScript: {
      title: '2-Minute Classroom Recap — Light: Reflection & Refraction',
      durationEstimate: '2 min',
      dialogue: [
        {
          speaker: 'Teacher',
          line: 'Today we mastered spherical mirrors, the mirror formula 1/v + 1/u = 1/f, and Snell’s law of refraction.',
        },
        {
          speaker: 'Student',
          line: 'How can we remember the difference between concave and convex mirror uses?',
        },
        {
          speaker: 'Teacher',
          line: 'Remember: Concave converges light for headlights and solar cookers; Convex widens the view for vehicle rear-view mirrors!',
        },
      ],
    },
  };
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
  const classRow = timetable.classGrid[className]?.[day] ?? [];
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
      (a) => a.periodIndex === pIdx && normalizeKey(a.className) === normalizeKey(className)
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
