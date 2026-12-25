import type { StudentSession } from '../types';

export type SchoolNoticeCategory = 'General' | 'Exam' | 'Holiday' | 'MDM' | 'Health' | 'PTM';

export interface SchoolNotice {
  id: string;
  title: string;
  body: string;
  category: SchoolNoticeCategory;
  audience: string;
  priority: 'Normal' | 'Urgent';
  pinned: boolean;
  author: string;
  createdAt: string;
}

export type CalendarEventType = 'Holiday' | 'Exam' | 'PTM' | 'Assembly' | 'Sports' | 'Academic';

export interface SchoolCalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  type: CalendarEventType;
  description: string;
  classes: string;
}

export interface SyllabusTrackItem {
  id: string;
  grade: string;
  subject: string;
  teacher: string;
  totalChapters: number;
  completedChapters: number;
  currentUnit: string;
  updatedAt: string;
}

export interface StudentAssignmentItem {
  id: string;
  grade: string;
  subject: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  completed: boolean;
  createdAt: string;
}

export interface ClassPerformanceMetric {
  grade: string;
  students: number;
  attendanceRate: number;
  avgScore: number;
}

export const SCHOOL_BRAND = {
  nameEn: 'School Sahayak',
  nameHi: 'स्कूल सहायक',
  nameOr: 'ସ୍କୁଲ୍ ସହାୟକ',
  taglineEn: 'Smart Education, Attendance & Daily Operations',
  taglineOr: 'ସ୍ମାର୍ଟ ଶିକ୍ଷା, ଉପସ୍ଥାନ ଓ ଦୈନିକ ପରିଚାଳନା',
};

const STUDENT_SESSION_KEY = 'ichhapur_student_session_v1';
const NOTICES_KEY = 'ichhapur_school_notices_v1';
const CALENDAR_KEY = 'ichhapur_academic_calendar_v1';
const SYLLABUS_KEY = 'ichhapur_syllabus_tracker_v1';
const ASSIGNMENTS_KEY = 'ichhapur_student_assignments_v1';
const STORE_EVENT = 'ichhapur:school_store_updated';

function emitUpdate(): void {
  try {
    window.dispatchEvent(new CustomEvent(STORE_EVENT));
  } catch {
    // ignore
  }
}

export function subscribeSchoolStore(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener(STORE_EVENT, handler);
  return () => window.removeEventListener(STORE_EVENT, handler);
}

/* -------------------------------------------------------------------------- */
/* STUDENT SESSION                                                            */
/* -------------------------------------------------------------------------- */

export function loadStudentSession(): StudentSession | null {
  try {
    const raw = localStorage.getItem(STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudentSession>;
    if (!parsed.name || !parsed.grade || !parsed.rollNumber) return null;
    return {
      name: String(parsed.name).trim(),
      grade: String(parsed.grade).trim(),
      section: String(parsed.section || 'A').trim(),
      rollNumber: String(parsed.rollNumber).trim(),
      loggedInAt: parsed.loggedInAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveStudentSession(session: Omit<StudentSession, 'loggedInAt'>): StudentSession {
  const full: StudentSession = {
    name: session.name.trim(),
    grade: session.grade.trim(),
    section: session.section.trim() || 'A',
    rollNumber: session.rollNumber.trim(),
    loggedInAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(full));
  } catch {
    // ignore
  }
  emitUpdate();
  return full;
}

export function clearStudentSession(): void {
  try {
    localStorage.removeItem(STUDENT_SESSION_KEY);
  } catch {
    // ignore
  }
  emitUpdate();
}

/* -------------------------------------------------------------------------- */
/* SCHOOL-WIDE NOTIFICATIONS                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_NOTICES: SchoolNotice[] = [];

export function loadSchoolNotices(): SchoolNotice[] {
  try {
    const raw = localStorage.getItem(NOTICES_KEY);
    if (!raw) return DEFAULT_NOTICES;
    const parsed = JSON.parse(raw) as SchoolNotice[];
    return Array.isArray(parsed) ? parsed : DEFAULT_NOTICES;
  } catch {
    return DEFAULT_NOTICES;
  }
}

export function saveSchoolNotices(list: SchoolNotice[]): void {
  try {
    localStorage.setItem(NOTICES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  emitUpdate();
}

export function addSchoolNotice(
  input: Omit<SchoolNotice, 'id' | 'createdAt'>
): SchoolNotice[] {
  const nextItem: SchoolNotice = {
    ...input,
    id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [nextItem, ...loadSchoolNotices()];
  saveSchoolNotices(updated);
  return updated;
}

export function togglePinSchoolNotice(id: string): SchoolNotice[] {
  const updated = loadSchoolNotices().map((n) =>
    n.id === id ? { ...n, pinned: !n.pinned } : n
  );
  saveSchoolNotices(updated);
  return updated;
}

export function deleteSchoolNotice(id: string): SchoolNotice[] {
  const updated = loadSchoolNotices().filter((n) => n.id !== id);
  saveSchoolNotices(updated);
  return updated;
}

/* -------------------------------------------------------------------------- */
/* ACADEMIC CALENDAR                                                          */
/* -------------------------------------------------------------------------- */

export function loadCalendarEvents(): SchoolCalendarEvent[] {
  try {
    const raw = localStorage.getItem(CALENDAR_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SchoolCalendarEvent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCalendarEvents(events: SchoolCalendarEvent[]): void {
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
  try {
    localStorage.setItem(CALENDAR_KEY, JSON.stringify(sorted));
  } catch {
    // ignore
  }
  emitUpdate();
}

export function addCalendarEvent(
  input: Omit<SchoolCalendarEvent, 'id'>
): SchoolCalendarEvent[] {
  const next: SchoolCalendarEvent = {
    ...input,
    id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
  const updated = [...loadCalendarEvents(), next].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  saveCalendarEvents(updated);
  return updated;
}

export function deleteCalendarEvent(id: string): SchoolCalendarEvent[] {
  const updated = loadCalendarEvents().filter((e) => e.id !== id);
  saveCalendarEvents(updated);
  return updated;
}

/* -------------------------------------------------------------------------- */
/* SYLLABUS TRACKER (SHARED BETWEEN TEACHERS & ADMINS)                        */
/* -------------------------------------------------------------------------- */

const DEFAULT_SYLLABUS: SyllabusTrackItem[] = [];

export function loadSyllabusItems(): SyllabusTrackItem[] {
  try {
    const raw = localStorage.getItem(SYLLABUS_KEY);
    if (!raw) return DEFAULT_SYLLABUS;
    const parsed = JSON.parse(raw) as SyllabusTrackItem[];
    return Array.isArray(parsed) ? parsed : DEFAULT_SYLLABUS;
  } catch {
    return DEFAULT_SYLLABUS;
  }
}

export function saveSyllabusItems(items: SyllabusTrackItem[]): void {
  try {
    localStorage.setItem(SYLLABUS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
  emitUpdate();
}

export function updateSyllabusProgress(
  id: string,
  completedChapters: number,
  currentUnit?: string
): SyllabusTrackItem[] {
  const updated = loadSyllabusItems().map((item) => {
    if (item.id !== id) return item;
    const clamped = Math.max(0, Math.min(item.totalChapters, Math.round(completedChapters)));
    return {
      ...item,
      completedChapters: clamped,
      currentUnit: currentUnit !== undefined ? currentUnit : item.currentUnit,
      updatedAt: new Date().toISOString(),
    };
  });
  saveSyllabusItems(updated);
  return updated;
}

export function addSyllabusItem(
  input: Omit<SyllabusTrackItem, 'id' | 'updatedAt'>
): SyllabusTrackItem[] {
  const next: SyllabusTrackItem = {
    ...input,
    id: `syl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    completedChapters: Math.max(0, Math.min(input.totalChapters, input.completedChapters)),
    updatedAt: new Date().toISOString(),
  };
  const updated = [next, ...loadSyllabusItems()];
  saveSyllabusItems(updated);
  return updated;
}

/* -------------------------------------------------------------------------- */
/* STUDENT ASSIGNMENT TRACKER                                                 */
/* -------------------------------------------------------------------------- */

const DEFAULT_ASSIGNMENTS: StudentAssignmentItem[] = [];

export function loadStudentAssignments(): StudentAssignmentItem[] {
  try {
    const raw = localStorage.getItem(ASSIGNMENTS_KEY);
    if (!raw) return DEFAULT_ASSIGNMENTS;
    const parsed = JSON.parse(raw) as StudentAssignmentItem[];
    return Array.isArray(parsed) ? parsed : DEFAULT_ASSIGNMENTS;
  } catch {
    return DEFAULT_ASSIGNMENTS;
  }
}

export function saveStudentAssignments(items: StudentAssignmentItem[]): void {
  try {
    localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
  emitUpdate();
}

export function addStudentAssignment(
  input: Omit<StudentAssignmentItem, 'id' | 'completed' | 'createdAt'>
): StudentAssignmentItem[] {
  const next: StudentAssignmentItem = {
    ...input,
    id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    completed: false,
    createdAt: new Date().toISOString(),
  };
  const updated = [next, ...loadStudentAssignments()];
  saveStudentAssignments(updated);
  return updated;
}

export function toggleStudentAssignment(id: string): StudentAssignmentItem[] {
  const updated = loadStudentAssignments().map((item) =>
    item.id === id ? { ...item, completed: !item.completed } : item
  );
  saveStudentAssignments(updated);
  return updated;
}

export function deleteStudentAssignment(id: string): StudentAssignmentItem[] {
  const updated = loadStudentAssignments().filter((item) => item.id !== id);
  saveStudentAssignments(updated);
  return updated;
}

/* -------------------------------------------------------------------------- */
/* ANALYTICS BASELINE (LIVE DATA ONLY — EMPTY BY DEFAULT)                     */
/* -------------------------------------------------------------------------- */

export const CLASS_ANALYTICS_BASELINE: ClassPerformanceMetric[] = [];
