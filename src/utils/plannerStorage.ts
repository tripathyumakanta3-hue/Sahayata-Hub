export type TaskCategory = 'study' | 'homework' | 'revision' | 'exam';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface PlannerTask {
  id: string;
  title: string;
  subject: string;
  category: TaskCategory;
  priority: TaskPriority;
  targetDate: string; // YYYY-MM-DD (local)
  targetTime: string; // HH:MM (24-hour)
  completed: boolean;
  reminderEnabled: boolean;
  lastNotifiedKey?: string;
  createdAt: number;
}

export interface PomodoroStats {
  date: string; // YYYY-MM-DD
  completedSessions: number;
  focusedMinutes: number;
}

const TASKS_STORAGE_KEY = 'sahayata_hub_student_planner_tasks_v1';
const POMODORO_STORAGE_KEY = 'sahayata_hub_student_pomodoro_stats_v1';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTimeHHMM(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return getLocalDateKey(dt);
}

export function daysBetweenDateKeys(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

export function formatTime12Hour(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getDefaultSampleTasks(): PlannerTask[] {
  const today = getLocalDateKey();
  const examDate = addDaysToDateKey(today, 6);
  const now = Date.now();
  return [
    {
      id: 'sample-1',
      title: 'Revise Light — Reflection & Refraction ray diagrams',
      subject: 'Science',
      category: 'revision',
      priority: 'high',
      targetDate: today,
      targetTime: '17:00',
      completed: false,
      reminderEnabled: true,
      createdAt: now - 4000,
    },
    {
      id: 'sample-2',
      title: 'Solve 10 Quadratic Equations practice problems',
      subject: 'Mathematics',
      category: 'homework',
      priority: 'high',
      targetDate: today,
      targetTime: '18:30',
      completed: false,
      reminderEnabled: true,
      createdAt: now - 3000,
    },
    {
      id: 'sample-3',
      title: 'Read Odia prose chapter and write 5 key points',
      subject: 'Odia',
      category: 'study',
      priority: 'medium',
      targetDate: today,
      targetTime: '20:00',
      completed: true,
      reminderEnabled: false,
      createdAt: now - 2000,
    },
    {
      id: 'sample-4',
      title: 'Unit Test — Physical Science & Algebra',
      subject: 'Science',
      category: 'exam',
      priority: 'high',
      targetDate: examDate,
      targetTime: '10:00',
      completed: false,
      reminderEnabled: true,
      createdAt: now - 1000,
    },
  ];
}

export function loadPlannerTasks(): PlannerTask[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) {
      const defaults = getDefaultSampleTasks();
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as PlannerTask[];
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return getDefaultSampleTasks();
}

export function savePlannerTasks(tasks: PlannerTask[]): void {
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore quota/storage errors
  }
}

export function loadPomodoroStats(): PomodoroStats {
  const today = getLocalDateKey();
  try {
    const raw = localStorage.getItem(POMODORO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PomodoroStats;
      if (parsed && parsed.date === today) {
        return {
          date: today,
          completedSessions: Number(parsed.completedSessions) || 0,
          focusedMinutes: Number(parsed.focusedMinutes) || 0,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { date: today, completedSessions: 0, focusedMinutes: 0 };
}

export function savePomodoroStats(stats: PomodoroStats): void {
  try {
    localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Plays a pleasant offline harmonic chime using the Web Audio API.
 * No network assets required.
 */
export function playStudyChime(kind: 'reminder' | 'pomodoro' = 'reminder'): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === 'pomodoro'
        ? [523.25, 659.25, 783.99, 1046.5] // C5-E5-G5-C6 uplifting completion chime
        : [587.33, 739.99, 880.0]; // D5-F#5-A5 calm study reminder bell

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.6);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1800);

    return true;
  } catch {
    return false;
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (isConcentrationModeActive()) {
    return false;
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: `sahayata-hub-planner-${Date.now()}`,
    });
    return true;
  } catch {
    return false;
  }
}

/* --------------------------------------------------------------------------
 * Enhanced Concentration Mode Persistence & Notification Shield
 * -------------------------------------------------------------------------- */
export type PermittedAppId =
  | 'emergency-call'
  | 'parent-call'
  | 'study-notes'
  | 'digital-library'
  | 'daily-test'
  | 'practice-tests'
  | 'doubt-solver'
  | 'english-tutor';

export interface ActiveConcentrationSession {
  active: boolean;
  startedAtMs: number;
  endAtMs: number;
  durationMinutes: number;
  permittedApps: PermittedAppId[];
  focusGoal: string;
  emergencyPhone: string;
  distractionCount: number;
}

export interface ConcentrationHistoryEntry {
  id: string;
  date: string;
  durationMinutes: number;
  permittedApps: PermittedAppId[];
  distractionCount: number;
  completedFull: boolean;
  focusGoal: string;
  endedAtMs: number;
}

const CONCENTRATION_ACTIVE_KEY = 'sahayata_concentration_active_v1';
const CONCENTRATION_PREFS_KEY = 'sahayata_concentration_prefs_v1';
const CONCENTRATION_HISTORY_KEY = 'sahayata_concentration_history_v1';

export function loadActiveConcentrationSession(): ActiveConcentrationSession | null {
  try {
    const raw = localStorage.getItem(CONCENTRATION_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveConcentrationSession;
    if (!parsed || !parsed.active || typeof parsed.endAtMs !== 'number') return null;
    if (parsed.endAtMs <= Date.now()) {
      localStorage.removeItem(CONCENTRATION_ACTIVE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveConcentrationSession(session: ActiveConcentrationSession | null): void {
  try {
    if (!session || !session.active) {
      localStorage.removeItem(CONCENTRATION_ACTIVE_KEY);
    } else {
      localStorage.setItem(CONCENTRATION_ACTIVE_KEY, JSON.stringify(session));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sahayata:concentration-changed'));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function isConcentrationModeActive(): boolean {
  return loadActiveConcentrationSession() !== null;
}

export function loadConcentrationPrefs(): {
  durationMinutes: number;
  permittedApps: PermittedAppId[];
  emergencyPhone: string;
} {
  try {
    const raw = localStorage.getItem(CONCENTRATION_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        durationMinutes: number;
        permittedApps: PermittedAppId[];
        emergencyPhone: string;
      }>;
      const apps = Array.isArray(parsed.permittedApps)
        ? parsed.permittedApps.slice(0, 3)
        : (['emergency-call', 'study-notes'] as PermittedAppId[]);
      return {
        durationMinutes: Math.max(5, Math.min(180, Number(parsed.durationMinutes) || 25)),
        permittedApps: apps.length > 0 ? apps : ['emergency-call'],
        emergencyPhone: typeof parsed.emergencyPhone === 'string' ? parsed.emergencyPhone : '',
      };
    }
  } catch {
    // Ignore read errors
  }
  return {
    durationMinutes: 25,
    permittedApps: ['emergency-call', 'study-notes'],
    emergencyPhone: '',
  };
}

export function saveConcentrationPrefs(prefs: {
  durationMinutes: number;
  permittedApps: PermittedAppId[];
  emergencyPhone: string;
}): void {
  try {
    localStorage.setItem(CONCENTRATION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function loadConcentrationHistory(): ConcentrationHistoryEntry[] {
  try {
    const raw = localStorage.getItem(CONCENTRATION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ConcentrationHistoryEntry[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function recordConcentrationHistory(entry: ConcentrationHistoryEntry): ConcentrationHistoryEntry[] {
  const existing = loadConcentrationHistory();
  const next = [entry, ...existing].slice(0, 30);
  try {
    localStorage.setItem(CONCENTRATION_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}
