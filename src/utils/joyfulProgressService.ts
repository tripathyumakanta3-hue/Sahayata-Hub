import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export interface JoyfulStudentProgress {
  playerName: string;
  xp: number;
  completedLevels: number[];
  completedStageIds: string[];
  solvedExpressionIds: string[];
  earnedBadgeIds: string[];
  formulaSprintBest: number;
  mirrorLevelsCleared: number;
  helpfulMessagesCount: number;
}

const LOCAL_STORAGE_KEY = 'sahayata_joyful_learning_progress_v1';
const PROGRESS_DOC_ID = 'primary-progress';

export function createDefaultJoyfulProgress(playerName = 'Student Explorer'): JoyfulStudentProgress {
  return {
    playerName: playerName.trim().slice(0, 60) || 'Student Explorer',
    xp: 0,
    completedLevels: [],
    completedStageIds: [],
    solvedExpressionIds: [],
    earnedBadgeIds: [],
    formulaSprintBest: 0,
    mirrorLevelsCleared: 0,
    helpfulMessagesCount: 0,
  };
}

export function normalizeJoyfulProgress(raw: Partial<JoyfulStudentProgress> | null | undefined): JoyfulStudentProgress {
  const base = createDefaultJoyfulProgress(raw?.playerName);
  const uniqNums = (arr: unknown, max: number) =>
    Array.isArray(arr)
      ? Array.from(new Set(arr.map((n) => Math.trunc(Number(n))).filter((n) => Number.isFinite(n) && n >= 1 && n <= 10))).slice(0, max)
      : [];
  const uniqStrs = (arr: unknown, max: number) =>
    Array.isArray(arr)
      ? Array.from(new Set(arr.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim().slice(0, 48)))).slice(0, max)
      : [];

  return {
    playerName:
      typeof raw?.playerName === 'string' && raw.playerName.trim()
        ? raw.playerName.trim().slice(0, 60)
        : base.playerName,
    xp: Math.max(0, Math.min(1000000, Math.trunc(Number(raw?.xp) || 0))),
    completedLevels: uniqNums(raw?.completedLevels, 10),
    completedStageIds: uniqStrs(raw?.completedStageIds, 30),
    solvedExpressionIds: uniqStrs(raw?.solvedExpressionIds, 20),
    earnedBadgeIds: uniqStrs(raw?.earnedBadgeIds, 20),
    formulaSprintBest: Math.max(0, Math.min(100000, Math.trunc(Number(raw?.formulaSprintBest) || 0))),
    mirrorLevelsCleared: Math.max(0, Math.min(20, Math.trunc(Number(raw?.mirrorLevelsCleared) || 0))),
    helpfulMessagesCount: Math.max(0, Math.min(10000, Math.trunc(Number(raw?.helpfulMessagesCount) || 0))),
  };
}

export function loadLocalJoyfulProgress(fallbackName = 'Student Explorer'): JoyfulStudentProgress {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createDefaultJoyfulProgress(fallbackName);
    return normalizeJoyfulProgress(JSON.parse(raw) as Partial<JoyfulStudentProgress>);
  } catch {
    return createDefaultJoyfulProgress(fallbackName);
  }
}

export function saveLocalJoyfulProgress(progress: JoyfulStudentProgress): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalizeJoyfulProgress(progress)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadCloudJoyfulProgress(uid: string): Promise<JoyfulStudentProgress | null> {
  const path = `teachers/${uid}/joyfulProgress/${PROGRESS_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'teachers', uid, 'joyfulProgress', PROGRESS_DOC_ID));
    if (!snap.exists()) return null;
    return normalizeJoyfulProgress(snap.data() as Partial<JoyfulStudentProgress>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudJoyfulProgress(
  uid: string,
  progress: JoyfulStudentProgress
): Promise<void> {
  const clean = normalizeJoyfulProgress(progress);
  const ref = doc(db, 'teachers', uid, 'joyfulProgress', PROGRESS_DOC_ID);
  const path = `teachers/${uid}/joyfulProgress/${PROGRESS_DOC_ID}`;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        playerName: clean.playerName,
        xp: clean.xp,
        completedLevels: clean.completedLevels,
        completedStageIds: clean.completedStageIds,
        solvedExpressionIds: clean.solvedExpressionIds,
        earnedBadgeIds: clean.earnedBadgeIds,
        formulaSprintBest: clean.formulaSprintBest,
        mirrorLevelsCleared: clean.mirrorLevelsCleared,
        helpfulMessagesCount: clean.helpfulMessagesCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        teacherId: uid,
        playerName: clean.playerName,
        xp: clean.xp,
        completedLevels: clean.completedLevels,
        completedStageIds: clean.completedStageIds,
        solvedExpressionIds: clean.solvedExpressionIds,
        earnedBadgeIds: clean.earnedBadgeIds,
        formulaSprintBest: clean.formulaSprintBest,
        mirrorLevelsCleared: clean.mirrorLevelsCleared,
        helpfulMessagesCount: clean.helpfulMessagesCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
