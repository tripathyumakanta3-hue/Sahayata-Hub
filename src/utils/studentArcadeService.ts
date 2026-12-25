import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeSimpleUserId } from './userIdAuth';

export interface StudentLeaderboardProfile {
  uid: string;
  username: string;
  displayName: string;
  schoolId: string;
  grade?: string;
  section?: string;
  totalPoints: number;
  testsCompleted: number;
  currentStreak: number;
  bestStreak: number;
  lastActiveDate: string;
  activeDates: string[];
}

export interface StudentSyllabusChapter {
  id: string;
  uid: string;
  subject: string;
  chapterTitle: string;
  topics?: string;
  grade?: string;
  orderIndex: number;
  createdAtMs: number;
}

export interface StudentTestAttempt {
  id: string;
  uid: string;
  dateIso: string;
  testType: 'daily' | 'practice';
  subject: string;
  chapterTitle: string;
  totalQuestions: number;
  correctCount: number;
  percentage: number;
  pointsEarned: number;
  createdAtMs: number;
}

export interface StudentFriendRecord {
  uid: string;
  friendUid: string;
  friendUsername: string;
  profile: StudentLeaderboardProfile | null;
}

export interface DailyGeneratedQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  topicTag: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

const CACHE_PREFIX = 'sahayata_student_arcade_v1_';

function readCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function getRolling7Days(todayIso = getTodayIso()): Array<{
  dateIso: string;
  shortDay: string;
  dayNum: string;
}> {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const out: Array<{ dateIso: string; shortDay: string; dayNum: string }> = [];
  for (let i = -6; i <= 0; i += 1) {
    const iso = shiftIsoDate(todayIso, i);
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    out.push({
      dateIso: iso,
      shortDay: labels[dt.getUTCDay()],
      dayNum: String(d),
    });
  }
  return out;
}

export function computeStreakFromDates(activeDates: string[], todayIso = getTodayIso()): number {
  const set = new Set(activeDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (set.size === 0) return 0;
  let cursor = set.has(todayIso) ? todayIso : shiftIsoDate(todayIso, -1);
  if (!set.has(cursor)) return 0;
  let streak = 0;
  while (set.has(cursor) && streak < 3650) {
    streak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }
  return streak;
}

export function normalizeActiveDates(dates: string[]): string[] {
  return Array.from(new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))))
    .sort()
    .slice(-35);
}

export function calculateTestPoints(
  testType: 'daily' | 'practice',
  correctCount: number,
  totalQuestions: number
): { frequencyPoints: number; marksPoints: number; totalPoints: number; percentage: number } {
  const safeTotal = Math.max(1, totalQuestions);
  const safeCorrect = Math.max(0, Math.min(safeTotal, correctCount));
  const percentage = Math.round((safeCorrect / safeTotal) * 100);
  const frequencyPoints = testType === 'daily' ? 25 : 15;
  const marksPoints = Math.round(percentage * (testType === 'daily' ? 0.75 : 0.5));
  return {
    frequencyPoints,
    marksPoints,
    totalPoints: frequencyPoints + marksPoints,
    percentage,
  };
}

export function deriveCleanUsername(raw?: string | null, fallbackUid = 'student'): string {
  const fromRaw = sanitizeSimpleUserId(
    raw && raw.includes('@') ? raw.split('@')[0] : raw || ''
  );
  if (fromRaw && fromRaw.length >= 2) {
    return fromRaw.replace(/[^a-z0-9._-]/g, '').slice(0, 48);
  }
  return `stu_${fallbackUid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'user'}`;
}

export function pickDailyChapter(
  chapters: StudentSyllabusChapter[],
  dateIso = getTodayIso()
): StudentSyllabusChapter | null {
  if (chapters.length === 0) return null;
  const sorted = [...chapters].sort(
    (a, b) => a.orderIndex - b.orderIndex || a.createdAtMs - b.createdAtMs
  );
  const [y, m, d] = dateIso.split('-').map(Number);
  const daySeed = Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86_400_000);
  const index = Math.abs(daySeed) % sorted.length;
  return sorted[index];
}

function mapLeaderboardDoc(id: string, data: Record<string, unknown>): StudentLeaderboardProfile {
  return {
    uid: String(data.uid || id),
    username: String(data.username || 'student'),
    displayName: String(data.displayName || data.username || 'Student'),
    schoolId: String(data.schoolId || 'odisha-demo-school'),
    grade: typeof data.grade === 'string' ? data.grade : undefined,
    section: typeof data.section === 'string' ? data.section : undefined,
    totalPoints: Math.max(0, Number(data.totalPoints || 0)),
    testsCompleted: Math.max(0, Number(data.testsCompleted || 0)),
    currentStreak: Math.max(0, Number(data.currentStreak || 0)),
    bestStreak: Math.max(0, Number(data.bestStreak || 0)),
    lastActiveDate: String(data.lastActiveDate || ''),
    activeDates: Array.isArray(data.activeDates)
      ? data.activeDates.filter((d): d is string => typeof d === 'string')
      : [],
  };
}

export function readCachedStudentProfile(uid: string): StudentLeaderboardProfile | null {
  return readCache<StudentLeaderboardProfile | null>(`profile_${uid}`, null);
}

export function readCachedSyllabus(uid: string): StudentSyllabusChapter[] {
  return readCache<StudentSyllabusChapter[]>(`syllabus_${uid}`, []);
}

export function readCachedAttempts(uid: string): StudentTestAttempt[] {
  return readCache<StudentTestAttempt[]>(`attempts_${uid}`, []);
}

function buildArcadeUpdateEvent() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sahayata:student-arcade-updated'));
  }
}

export function subscribeStudentArcade(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener('sahayata:student-arcade-updated', listener);
  return () => window.removeEventListener('sahayata:student-arcade-updated', listener);
}

/**
 * Ensures the student has a non-PII leaderboard profile and records today's check-in streak.
 * Awards +10 streak points once per new active day.
 */
export async function recordDailyCheckIn(meta: {
  uid: string;
  usernameRaw?: string | null;
  displayName: string;
  schoolId: string;
  grade?: string;
  section?: string;
}): Promise<{ profile: StudentLeaderboardProfile; checkedInNow: boolean }> {
  const todayIso = getTodayIso();
  const cached = readCachedStudentProfile(meta.uid);
  const cleanUsername = deriveCleanUsername(meta.usernameRaw || meta.displayName, meta.uid);
  const cleanSchoolId = String(meta.schoolId || 'odisha-demo-school').replace(/[^a-zA-Z0-9_-]/g, '') || 'odisha-demo-school';
  const cleanDisplayName = (meta.displayName || cleanUsername).trim().slice(0, 120) || 'Student';
  const ref = doc(db, 'studentLeaderboard', meta.uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const activeDates = [todayIso];
      const next: StudentLeaderboardProfile = {
        uid: meta.uid,
        username: cleanUsername,
        displayName: cleanDisplayName,
        schoolId: cleanSchoolId,
        grade: meta.grade?.trim().slice(0, 32) || undefined,
        section: meta.section?.trim().slice(0, 16) || undefined,
        totalPoints: 10,
        testsCompleted: 0,
        currentStreak: 1,
        bestStreak: 1,
        lastActiveDate: todayIso,
        activeDates,
      };
      const payload: Record<string, unknown> = {
        uid: next.uid,
        username: next.username,
        displayName: next.displayName,
        schoolId: next.schoolId,
        totalPoints: next.totalPoints,
        testsCompleted: next.testsCompleted,
        currentStreak: next.currentStreak,
        bestStreak: next.bestStreak,
        lastActiveDate: next.lastActiveDate,
        activeDates: next.activeDates,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (next.grade) payload.grade = next.grade;
      if (next.section) payload.section = next.section;
      await setDoc(ref, payload);
      writeCache(`profile_${meta.uid}`, next);
      buildArcadeUpdateEvent();
      return { profile: next, checkedInNow: true };
    }

    const existing = mapLeaderboardDoc(snap.id, snap.data() as Record<string, unknown>);
    const alreadyCheckedIn = existing.activeDates.includes(todayIso);
    const nextDates = normalizeActiveDates([...existing.activeDates, todayIso]);
    const nextStreak = computeStreakFromDates(nextDates, todayIso);
    const nextBest = Math.max(existing.bestStreak, nextStreak);
    const nextPoints = alreadyCheckedIn ? existing.totalPoints : existing.totalPoints + 10;

    const updated: StudentLeaderboardProfile = {
      ...existing,
      displayName: cleanDisplayName || existing.displayName,
      schoolId: cleanSchoolId || existing.schoolId,
      grade: meta.grade?.trim().slice(0, 32) || existing.grade,
      section: meta.section?.trim().slice(0, 16) || existing.section,
      totalPoints: nextPoints,
      currentStreak: nextStreak,
      bestStreak: nextBest,
      lastActiveDate: todayIso,
      activeDates: nextDates,
    };

    const needsWrite =
      !alreadyCheckedIn ||
      existing.currentStreak !== nextStreak ||
      existing.bestStreak !== nextBest ||
      existing.displayName !== updated.displayName ||
      existing.grade !== updated.grade ||
      existing.section !== updated.section;

    if (needsWrite) {
      const patch: Record<string, unknown> = {
        displayName: updated.displayName,
        schoolId: updated.schoolId,
        totalPoints: updated.totalPoints,
        testsCompleted: updated.testsCompleted,
        currentStreak: updated.currentStreak,
        bestStreak: updated.bestStreak,
        lastActiveDate: updated.lastActiveDate,
        activeDates: updated.activeDates,
        updatedAt: serverTimestamp(),
      };
      if (updated.grade) patch.grade = updated.grade;
      if (updated.section) patch.section = updated.section;
      await updateDoc(ref, patch);
    }

    writeCache(`profile_${meta.uid}`, updated);
    buildArcadeUpdateEvent();
    return { profile: updated, checkedInNow: !alreadyCheckedIn };
  } catch (err) {
    if (cached) return { profile: cached, checkedInNow: false };
    handleFirestoreError(err, OperationType.WRITE, `studentLeaderboard/${meta.uid}`);
  }
}

export async function awardTestPoints(input: {
  uid: string;
  usernameRaw?: string | null;
  displayName: string;
  schoolId: string;
  grade?: string;
  section?: string;
  dateIso?: string;
  testType: 'daily' | 'practice';
  subject: string;
  chapterTitle: string;
  totalQuestions: number;
  correctCount: number;
}): Promise<{
  attempt: StudentTestAttempt;
  profile: StudentLeaderboardProfile;
  breakdown: { frequencyPoints: number; marksPoints: number; totalPoints: number; percentage: number };
}> {
  const dateIso = input.dateIso || getTodayIso();
  const breakdown = calculateTestPoints(input.testType, input.correctCount, input.totalQuestions);

  // 1. Write attempt doc under /studentProfiles/{uid}/attempts
  const attemptsCol = collection(db, 'studentProfiles', input.uid, 'attempts');
  let createdAttemptId = `local-${Date.now()}`;
  try {
    const created = await addDoc(attemptsCol, {
      uid: input.uid,
      dateIso,
      testType: input.testType,
      subject: input.subject.trim().slice(0, 80) || 'General',
      chapterTitle: input.chapterTitle.trim().slice(0, 160) || 'Daily Test',
      totalQuestions: Math.max(1, Math.min(100, Math.round(input.totalQuestions))),
      correctCount: Math.max(0, Math.min(input.totalQuestions, Math.round(input.correctCount))),
      percentage: breakdown.percentage,
      pointsEarned: breakdown.totalPoints,
      createdAt: serverTimestamp(),
    });
    createdAttemptId = created.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `studentProfiles/${input.uid}/attempts`);
  }

  const attempt: StudentTestAttempt = {
    id: createdAttemptId,
    uid: input.uid,
    dateIso,
    testType: input.testType,
    subject: input.subject.trim().slice(0, 80),
    chapterTitle: input.chapterTitle.trim().slice(0, 160),
    totalQuestions: input.totalQuestions,
    correctCount: input.correctCount,
    percentage: breakdown.percentage,
    pointsEarned: breakdown.totalPoints,
    createdAtMs: Date.now(),
  };

  const cachedAttempts = readCachedAttempts(input.uid);
  writeCache(`attempts_${input.uid}`, [attempt, ...cachedAttempts].slice(0, 50));

  // 2. Update leaderboard totals & streak
  const lbRef = doc(db, 'studentLeaderboard', input.uid);
  try {
    const snap = await getDoc(lbRef);
    const todayIso = getTodayIso();
    const baseProfile = snap.exists()
      ? mapLeaderboardDoc(snap.id, snap.data() as Record<string, unknown>)
      : {
          uid: input.uid,
          username: deriveCleanUsername(input.usernameRaw || input.displayName, input.uid),
          displayName: input.displayName.trim().slice(0, 120) || 'Student',
          schoolId: String(input.schoolId || 'odisha-demo-school').replace(/[^a-zA-Z0-9_-]/g, '') || 'odisha-demo-school',
          grade: input.grade?.trim().slice(0, 32),
          section: input.section?.trim().slice(0, 16),
          totalPoints: 0,
          testsCompleted: 0,
          currentStreak: 0,
          bestStreak: 0,
          lastActiveDate: todayIso,
          activeDates: [],
        };

    const nextDates = normalizeActiveDates([...baseProfile.activeDates, todayIso]);
    const nextStreak = computeStreakFromDates(nextDates, todayIso);
    const updated: StudentLeaderboardProfile = {
      ...baseProfile,
      totalPoints: baseProfile.totalPoints + breakdown.totalPoints,
      testsCompleted: baseProfile.testsCompleted + 1,
      currentStreak: nextStreak,
      bestStreak: Math.max(baseProfile.bestStreak, nextStreak),
      lastActiveDate: todayIso,
      activeDates: nextDates,
    };

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: updated.uid,
        username: updated.username,
        displayName: updated.displayName,
        schoolId: updated.schoolId,
        totalPoints: updated.totalPoints,
        testsCompleted: updated.testsCompleted,
        currentStreak: updated.currentStreak,
        bestStreak: updated.bestStreak,
        lastActiveDate: updated.lastActiveDate,
        activeDates: updated.activeDates,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (updated.grade) payload.grade = updated.grade;
      if (updated.section) payload.section = updated.section;
      await setDoc(lbRef, payload);
    } else {
      await updateDoc(lbRef, {
        totalPoints: updated.totalPoints,
        testsCompleted: updated.testsCompleted,
        currentStreak: updated.currentStreak,
        bestStreak: updated.bestStreak,
        lastActiveDate: updated.lastActiveDate,
        activeDates: updated.activeDates,
        updatedAt: serverTimestamp(),
      });
    }

    writeCache(`profile_${input.uid}`, updated);
    buildArcadeUpdateEvent();
    return { attempt, profile: updated, breakdown };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `studentLeaderboard/${input.uid}`);
  }
}

export async function fetchLeaderboard(schoolId?: string): Promise<StudentLeaderboardProfile[]> {
  try {
    const col = collection(db, 'studentLeaderboard');
    const q = schoolId
      ? query(
          col,
          where('schoolId', '==', schoolId),
          orderBy('totalPoints', 'desc'),
          limit(50)
        )
      : query(col, orderBy('totalPoints', 'desc'), limit(50));

    let rows: StudentLeaderboardProfile[] = [];
    try {
      const snap = await getDocs(q);
      rows = snap.docs.map((d) => mapLeaderboardDoc(d.id, d.data() as Record<string, unknown>));
    } catch {
      // Fallback without composite index requirement if schoolId filter index is not built yet
      const fallbackSnap = await getDocs(query(col, orderBy('totalPoints', 'desc'), limit(100)));
      rows = fallbackSnap.docs
        .map((d) => mapLeaderboardDoc(d.id, d.data() as Record<string, unknown>))
        .filter((r) => !schoolId || r.schoolId === schoolId)
        .slice(0, 50);
    }

    writeCache(`leaderboard_${schoolId || 'all'}`, rows);
    return rows;
  } catch (err) {
    const cached = readCache<StudentLeaderboardProfile[]>(`leaderboard_${schoolId || 'all'}`, []);
    if (cached.length > 0) return cached;
    handleFirestoreError(err, OperationType.LIST, 'studentLeaderboard');
  }
}

export async function searchStudentsByUsername(rawQuery: string): Promise<StudentLeaderboardProfile[]> {
  const cleaned = sanitizeSimpleUserId(rawQuery).replace(/[^a-z0-9._-]/g, '');
  if (!cleaned) return [];
  try {
    const col = collection(db, 'studentLeaderboard');
    const q = query(
      col,
      where('username', '>=', cleaned),
      where('username', '<=', `${cleaned}\uf8ff`),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapLeaderboardDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'studentLeaderboard');
  }
}

export async function loadStudentSyllabus(uid: string): Promise<StudentSyllabusChapter[]> {
  try {
    const col = collection(db, 'studentProfiles', uid, 'syllabus');
    const q = query(col, orderBy('orderIndex', 'asc'), limit(100));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: d.id,
        uid: String(data.uid || uid),
        subject: String(data.subject || 'Science'),
        chapterTitle: String(data.chapterTitle || ''),
        topics: typeof data.topics === 'string' ? data.topics : '',
        grade: typeof data.grade === 'string' ? data.grade : undefined,
        orderIndex: Number(data.orderIndex || 0),
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    });
    writeCache(`syllabus_${uid}`, rows);
    return rows;
  } catch (err) {
    const cached = readCachedSyllabus(uid);
    if (cached.length > 0) return cached;
    handleFirestoreError(err, OperationType.LIST, `studentProfiles/${uid}/syllabus`);
  }
}

export async function addSyllabusChapter(
  uid: string,
  input: {
    subject: string;
    chapterTitle: string;
    topics?: string;
    grade?: string;
    orderIndex: number;
  }
): Promise<StudentSyllabusChapter> {
  try {
    const col = collection(db, 'studentProfiles', uid, 'syllabus');
    const payload: Record<string, unknown> = {
      uid,
      subject: input.subject.trim().slice(0, 80),
      chapterTitle: input.chapterTitle.trim().slice(0, 160),
      orderIndex: Math.max(0, Math.min(1000, Math.round(input.orderIndex))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.topics?.trim()) payload.topics = input.topics.trim().slice(0, 500);
    if (input.grade?.trim()) payload.grade = input.grade.trim().slice(0, 32);

    const created = await addDoc(col, payload);
    const row: StudentSyllabusChapter = {
      id: created.id,
      uid,
      subject: String(payload.subject),
      chapterTitle: String(payload.chapterTitle),
      topics: input.topics?.trim() || '',
      grade: input.grade?.trim() || undefined,
      orderIndex: Number(payload.orderIndex),
      createdAtMs: Date.now(),
    };
    const next = [...readCachedSyllabus(uid), row];
    writeCache(`syllabus_${uid}`, next);
    buildArcadeUpdateEvent();
    return row;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `studentProfiles/${uid}/syllabus`);
  }
}

export async function deleteSyllabusChapter(uid: string, chapterId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'studentProfiles', uid, 'syllabus', chapterId));
    const next = readCachedSyllabus(uid).filter((c) => c.id !== chapterId);
    writeCache(`syllabus_${uid}`, next);
    buildArcadeUpdateEvent();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studentProfiles/${uid}/syllabus/${chapterId}`);
  }
}

export async function loadStudentAttempts(uid: string): Promise<StudentTestAttempt[]> {
  try {
    const col = collection(db, 'studentProfiles', uid, 'attempts');
    const q = query(col, orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: d.id,
        uid: String(data.uid || uid),
        dateIso: String(data.dateIso || getTodayIso()),
        testType: (data.testType === 'daily' ? 'daily' : 'practice') as 'daily' | 'practice',
        subject: String(data.subject || ''),
        chapterTitle: String(data.chapterTitle || ''),
        totalQuestions: Number(data.totalQuestions || 0),
        correctCount: Number(data.correctCount || 0),
        percentage: Number(data.percentage || 0),
        pointsEarned: Number(data.pointsEarned || 0),
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    });
    writeCache(`attempts_${uid}`, rows);
    return rows;
  } catch (err) {
    const cached = readCachedAttempts(uid);
    if (cached.length > 0) return cached;
    handleFirestoreError(err, OperationType.LIST, `studentProfiles/${uid}/attempts`);
  }
}

export async function loadFriends(uid: string): Promise<StudentFriendRecord[]> {
  try {
    const col = collection(db, 'studentProfiles', uid, 'friends');
    const q = query(col, limit(100));
    const snap = await getDocs(q);
    const baseLinks = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: String(data.uid || uid),
        friendUid: String(data.friendUid || d.id),
        friendUsername: String(data.friendUsername || 'student'),
      };
    });

    const enriched = await Promise.all(
      baseLinks.map(async (link): Promise<StudentFriendRecord> => {
        try {
          const lbSnap = await getDoc(doc(db, 'studentLeaderboard', link.friendUid));
          return {
            ...link,
            profile: lbSnap.exists()
              ? mapLeaderboardDoc(lbSnap.id, lbSnap.data() as Record<string, unknown>)
              : null,
          };
        } catch {
          return { ...link, profile: null };
        }
      })
    );

    writeCache(`friends_${uid}`, enriched);
    return enriched;
  } catch (err) {
    const cached = readCache<StudentFriendRecord[]>(`friends_${uid}`, []);
    if (cached.length > 0) return cached;
    handleFirestoreError(err, OperationType.LIST, `studentProfiles/${uid}/friends`);
  }
}

export async function addFriend(
  uid: string,
  friend: StudentLeaderboardProfile
): Promise<void> {
  if (friend.uid === uid) return;
  try {
    await setDoc(doc(db, 'studentProfiles', uid, 'friends', friend.uid), {
      uid,
      friendUid: friend.uid,
      friendUsername: friend.username,
      createdAt: serverTimestamp(),
    });
    buildArcadeUpdateEvent();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `studentProfiles/${uid}/friends/${friend.uid}`);
  }
}

export async function removeFriend(uid: string, friendUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'studentProfiles', uid, 'friends', friendUid));
    buildArcadeUpdateEvent();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studentProfiles/${uid}/friends/${friendUid}`);
  }
}
