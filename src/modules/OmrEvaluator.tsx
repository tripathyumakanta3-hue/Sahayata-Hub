import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  broadcastEcosystemSync,
  normalizeRollKey,
  subscribeEcosystemSync,
  dispatchOpenMasterRosterTab,
} from '../utils/schoolMasterSync';
import {
  getStudentTodayAttendanceStatusMap,
  saveUnifiedEvaluationResult,
  sortStudentsByRollAndName,
} from '../utils/evaluationSyncService';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ScanLine,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  Language,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
  OmrResult,
  OmrRosterMatchStatus,
  OmrRosterStudent,
  OmrSetCode,
  RollDigitCount,
} from '../types';
import {
  OmrPrecisionViewfinder,
  type ViewfinderCapturePayload,
} from '../components/OmrPrecisionViewfinder';
// Master Roster is now a dedicated primary navigation tab (Teachers Hub -> Master Roster)
import { OmrExamsManager } from '../components/omr/OmrExamsManager';
import { OmrSheetGeneratorPanel } from '../components/omr/OmrSheetGeneratorPanel';
import {
  OmrMandatoryReviewScreen,
  type ApprovedMandatoryReviewPayload,
  type PendingMandatoryReviewData,
} from '../components/omr/OmrMandatoryReviewScreen';
import { OmrInlineRosterPanel } from '../components/omr/OmrInlineRosterPanel';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { useSharedClassRosters } from '../contexts/SharedClassRosterContext';
import {
  computeRankedOmrRecords,
  exportOmrBatchToExcel,
  exportOmrResultsPdf,
  exportOmrResultsToCsv,
  getBseOdishaGrade,
} from '../utils/learnerExports';
import {
  STRICT_CERTAINTY_THRESHOLD,
  processOmrSheetWithRegistrationMarks,
  type CornerQuad,
  type OmrOpticalPipelineResult,
} from '../utils/omrVisionEngine';
import {
  evaluateStrictOmrBreakdown,
  retallyOmrResult,
  type StrictMarkedChoice,
} from '../utils/omrGradingEngine';
import {
  clampRollDigits,
  formatClassSectionLabel,
  formatRollDigits,
  loadLocalClassRosters,
  lookupStudentInRosters,
} from '../utils/omrRosterStore';
import {
  OMR_SET_CODES,
  clampExamQuestionCount,
  clampMarksPerQuestion,
  clampNegativeMarks,
  countConfiguredSets,
  getTodayIsoDate,
  inferAnswerKeyTotalQuestions,
  loadLocalActiveExamId,
  loadLocalOmrExams,
  normalizeExamDate,
  normalizeSetCode,
  parseAnswerKeyToMap,
  resolveAnswerKeyForSet,
  sanitizeEnabledSetCodes,
  saveLocalActiveExamId,
  saveLocalOmrExams,
  serializeAnswerKeyMap,
} from '../utils/omrExamStore';
import {
  deletePersistedOmrMasterImage,
  loadPersistedOmrMasterImage,
  savePersistedOmrMasterImage,
} from '../utils/subjectiveAnswerKeyStore';
import {
  clearAllOmrResultsFromFirestore,
  deleteOmrExamFromFirestore,
  deleteOmrResultFromFirestore,
  saveOmrExamToFirestore,
  saveOmrResultToFirestore,
  subscribeTeacherExams,
  subscribeTeacherOmrResults,
  updateOmrExamInFirestore,
  updateOmrResultMetaInFirestore,
  updateOmrResultScoreInFirestore,
} from '../utils/omrFirestoreService';

interface OmrEvaluatorProps {
  lang: Language;
}

type WorkflowStep = 'setup' | 'scan' | 'results' | 'history';

const STORAGE_KEY_BATCH = 'sahayata_hub_omr_batch_v1';
const STORAGE_KEY_GRACE = 'sahayata_hub_omr_grace_v1';
const OPTIONS = ['A', 'B', 'C', 'D'] as const;
const ROLL_DIGIT_CHOICES: RollDigitCount[] = [2, 3, 4, 5];
const OVERRIDE_CHOICES: Array<{ value: StrictMarkedChoice; label: string }> = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
  { value: 'D', label: 'D' },
  { value: 'BLANK', label: 'Blank' },
  { value: 'MULTIPLE', label: 'Multi' },
];

function loadBatchFromStorage(): OmrBatchRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BATCH);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OmrBatchRecord[]) : [];
  } catch {
    return [];
  }
}

function loadGraceFromStorage(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GRACE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { questions?: unknown };
    return Array.isArray(parsed.questions)
      ? parsed.questions.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 100)
      : [];
  } catch {
    return [];
  }
}

export function OmrEvaluator({ lang }: OmrEvaluatorProps) {
  const isOr = lang === 'or';

  const { user, profileReady, signingIn, signIn, signOut } = useFirebaseAuth();
  const {
    schoolId,
    rosters,
    activeClassId,
    setActiveClassId,
    updateRosters,
  } = useSharedClassRosters();

  const masterUploadRef = useRef<HTMLInputElement | null>(null);
  const studentUploadRef = useRef<HTMLInputElement | null>(null);
  const keyFileUploadRef = useRef<HTMLInputElement | null>(null);
  const metaSyncTimersRef = useRef<Map<string, number>>(new Map());

  // Linear 3-step enterprise workflow
  const [step, setStep] = useState<WorkflowStep>('setup');

  // Exam & key state (zero demo defaults)
  const [initialSetup] = useState(() => {
    const list = loadLocalOmrExams(loadLocalClassRosters());
    const savedActiveId = loadLocalActiveExamId();
    const active =
      (savedActiveId ? list.find((e) => e.id === savedActiveId) : undefined) ??
      list[0] ??
      null;
    const initialSets = sanitizeEnabledSetCodes(
      active?.enabledSetCodes,
      active?.useSetCodes === true
    );
    return { list, active, initialSets };
  });

  const [exams, setExams] = useState<OmrExam[]>(initialSetup.list);
  const [activeExamId, setActiveExamId] = useState<string>(initialSetup.active?.id ?? '');

  // Draft setup fields synced with active exam (or ready to create a new exam)
  const initialActive = initialSetup.active;

  const [examTitle, setExamTitle] = useState<string>(initialActive?.name ?? '');
  const [examSubject, setExamSubject] = useState<string>(initialActive?.subject ?? '');
  const [examDate, setExamDate] = useState<string>(
    initialActive?.examDate ?? getTodayIsoDate()
  );
  const [expectedQuestions, setExpectedQuestions] = useState<number>(
    clampExamQuestionCount(initialActive?.questionCount ?? 20)
  );
  const [expectedQuestionsInput, setExpectedQuestionsInput] = useState<string>(() =>
    String(clampExamQuestionCount(initialActive?.questionCount ?? 20))
  );
  const [marksPerQuestion, setMarksPerQuestion] = useState<number>(
    clampMarksPerQuestion(initialActive?.marksPerQuestion ?? 1)
  );
  const [marksPerQInput, setMarksPerQInput] = useState<string>(() =>
    String(clampMarksPerQuestion(initialActive?.marksPerQuestion ?? 1))
  );
  const [negativeMarks, setNegativeMarks] = useState<number>(
    clampNegativeMarks(initialActive?.negativeMarks ?? 0)
  );
  const [negativeMarksInput, setNegativeMarksInput] = useState<string>(() =>
    String(clampNegativeMarks(initialActive?.negativeMarks ?? 0))
  );
  const [negativeEnabled, setNegativeEnabled] = useState<boolean>(
    clampNegativeMarks(initialActive?.negativeMarks ?? 0) > 0
  );
  const [rollDigits, setRollDigits] = useState<RollDigitCount>(
    clampRollDigits(initialActive?.rollDigits ?? 3)
  );
  const [enabledSetCodes, setEnabledSetCodes] = useState<OmrSetCode[]>(
    initialSetup.initialSets
  );
  const useSetCodes = enabledSetCodes.length > 0;
  const [activeSetCode, setActiveSetCode] = useState<OmrSetCode>(() => {
    const norm = normalizeSetCode(initialActive?.activeSetCode, 'A');
    return initialSetup.initialSets.includes(norm)
      ? norm
      : initialSetup.initialSets[0] ?? 'A';
  });
  const [answerKeysBySet, setAnswerKeysBySet] = useState<Record<OmrSetCode, string>>(
    () =>
      initialActive?.answerKeys ?? {
        A: '',
        B: '',
        C: '',
        D: '',
      }
  );
  const [examGraceQuestions, setExamGraceQuestions] = useState<number[]>(() =>
    initialActive?.examGraceQuestions ?? loadGraceFromStorage()
  );
  const [graceInputText, setGraceInputText] = useState<string>(() =>
    (initialActive?.examGraceQuestions ?? loadGraceFromStorage()).join(', ')
  );

  // Explicit Save Exam Setup Gate (Gate 1) & Independent Per-Set Master Key Save Gate (Gate 2)
  const [isExamLocked, setIsExamLocked] = useState<boolean>(
    Boolean(initialActive?.isLocked)
  );
  const [isExamDirty, setIsExamDirty] = useState<boolean>(false);
  const [savingExam, setSavingExam] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [savedKeySets, setSavedKeySets] = useState<OmrSetCode[]>(() =>
    sanitizeEnabledSetCodes(initialActive?.savedKeySets, false)
  );
  const [dirtyKeySets, setDirtyKeySets] = useState<OmrSetCode[]>([]);
  const [savingMasterKey, setSavingMasterKey] = useState<boolean>(false);
  const [keySaveBanner, setKeySaveBanner] = useState<string | null>(null);

  // Sub-panels within Step 1 (Setup)
  const [showPrintPanel, setShowPrintPanel] = useState(false);
  const [showRosterDrawer, setShowRosterDrawer] = useState(false);
  const [showBulkKeyInput, setShowBulkKeyInput] = useState(false);
  // Dedicated non-destructive preview selection inside 4. Exam History (never overwrites active live scan)
  const [historyReviewExamId, setHistoryReviewExamId] = useState<string | null>(null);

  // Optional student override on scan
  const [manualName, setManualName] = useState('');
  const [manualRoll, setManualRoll] = useState('');

  // Results & inspection
  const [batchRecords, setBatchRecords] = useState<OmrBatchRecord[]>(loadBatchFromStorage);
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<{
    recordId: string;
    studentName: string;
    rollNumber: string;
    setCode?: OmrSetCode;
    score: number;
    total: number;
    correct: number;
    wrong: number;
    blank: number;
    accuracy: number;
  } | null>(null);
  const [pendingReview, setPendingReview] = useState<PendingMandatoryReviewData | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Viewfinder & busy states
  const [viewfinderMode, setViewfinderMode] = useState<'master' | 'student' | null>(null);
  const [masterBusy, setMasterBusy] = useState(false);
  const [studentBusy, setStudentBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [masterImagePreview, setMasterImagePreview] = useState<string | null>(null);

  const activeExam = useMemo(
    () => exams.find((e) => e.id === activeExamId) ?? null,
    [exams, activeExamId]
  );

  const activeClass = useMemo(
    () => (activeClassId ? rosters.find((r) => r.id === activeClassId) ?? null : null),
    [rosters, activeClassId]
  );

  const handleSaveClassStudents = useCallback(
    (classId: string, nextStudents: OmrRosterStudent[]) => {
      const nowIso = new Date().toISOString();
      const sortedNext = sortStudentsByRollAndName(nextStudents);
      const nextRosters = rosters.map((cls) =>
        cls.id === classId
          ? {
              ...cls,
              students: sortedNext,
              updatedAt: nowIso,
            }
          : cls
      );
      updateRosters(nextRosters);
      setNotice({
        tone: 'ok',
        text: isOr
          ? `ଛାତ୍ର ତାଲିକା (${sortedNext.length}) ସେଭ୍ ହୋଇ ସବୁ ମଡ୍ୟୁଲ୍‌ରେ ଅପଡେଟ୍ ହେଲା।`
          : `Saved ${sortedNext.length} students — synced to School Setup and all modules.`,
      });
    },
    [rosters, updateRosters, isOr]
  );

  const answerKey = answerKeysBySet[activeSetCode] ?? '';
  const answerKeyMap = useMemo(
    () => parseAnswerKeyToMap(answerKey, 100),
    [answerKey]
  );

  const examScopedRecords = useMemo(() => {
    if (!activeExamId) return batchRecords;
    return batchRecords.filter((r) => !r.examId || r.examId === activeExamId);
  }, [batchRecords, activeExamId]);

  const rankedRecords = useMemo(
    () => computeRankedOmrRecords(examScopedRecords, marksPerQuestion, negativeMarks),
    [examScopedRecords, marksPerQuestion, negativeMarks]
  );

  const [attendanceTick, setAttendanceTick] = useState(0);
  useEffect(() => {
    return subscribeEcosystemSync(['attendance'], () => setAttendanceTick((v) => v + 1));
  }, []);

  const todayAttendanceMap = useMemo(() => {
    if (!activeClass) return new Map<string, 'Present' | 'Absent' | 'Late' | 'Excused'>();
    return getStudentTodayAttendanceStatusMap(
      activeClass.id,
      activeClass.className,
      activeClass.section
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClass, attendanceTick]);

  const syncedOmrRosterRows = useMemo(() => {
    const matchedRecordIds = new Set<string>();
    const sortedStudents = activeClass ? sortStudentsByRollAndName(activeClass.students) : [];

    const rows: Array<{
      key: string;
      student: OmrRosterStudent | null;
      ranked: (typeof rankedRecords)[number] | null;
      syncStatus: 'Evaluated' | 'Pending' | 'Absent';
      isUnmapped?: boolean;
    }> = [];

    for (const stu of sortedStudents) {
      const rollKey = normalizeRollKey(stu.rollNumber);
      const stuUserKey = (stu.userId || stu.admissionNo || '').trim().toLowerCase();
      const matched =
        rankedRecords.find((entry) => {
          const rec = entry.record;
          if (matchedRecordIds.has(rec.id)) return false;
          if (rec.studentUid && (rec.studentUid === stu.uid || rec.studentUid === stu.id)) {
            return true;
          }
          if (stuUserKey && rec.userId && rec.userId.trim().toLowerCase() === stuUserKey) {
            return true;
          }
          if (rollKey && normalizeRollKey(rec.rollNumber) === rollKey) {
            return true;
          }
          return false;
        }) ?? null;

      if (matched) matchedRecordIds.add(matched.record.id);

      const attStatus =
        todayAttendanceMap.get(`id:${stu.id}`) ??
        (stu.uid ? todayAttendanceMap.get(`id:${stu.uid}`) : undefined) ??
        (rollKey ? todayAttendanceMap.get(`roll:${rollKey}`) : undefined);

      rows.push({
        key: `stu-${stu.id}`,
        student: stu,
        ranked: matched,
        syncStatus: matched ? 'Evaluated' : attStatus === 'Absent' ? 'Absent' : 'Pending',
      });
    }

    // Preserve any scanned sheets that did not match a roster entry
    for (const entry of rankedRecords) {
      if (matchedRecordIds.has(entry.record.id)) continue;
      rows.push({
        key: `rec-${entry.record.id}`,
        student: null,
        ranked: entry,
        syncStatus: 'Evaluated',
        isUnmapped: true,
      });
    }

    return rows;
  }, [activeClass, rankedRecords, todayAttendanceMap]);

  const maxPossibleMarks = useMemo(
    () => Math.round(expectedQuestions * marksPerQuestion * 100) / 100,
    [expectedQuestions, marksPerQuestion]
  );

  const minPossibleMarks = useMemo(
    () =>
      negativeMarks > 0
        ? Math.round(-expectedQuestions * negativeMarks * 100) / 100
        : 0,
    [expectedQuestions, negativeMarks]
  );

  const classStats = useMemo(() => {
    if (rankedRecords.length === 0) return null;
    const total = rankedRecords.length;
    const avgMarks =
      rankedRecords.reduce((acc, r) => acc + r.totalMarks, 0) / total;
    const avgPct =
      rankedRecords.reduce((acc, r) => acc + r.percentage, 0) / total;
    const highestMarks = rankedRecords[0]?.totalMarks ?? 0;
    const maxMarks = rankedRecords[0]?.maxMarks ?? maxPossibleMarks;
    const passCount = rankedRecords.filter((r) => r.percentage >= 33).length;
    const passRate = Math.round((passCount / total) * 100);
    return {
      total,
      avgMarks: Math.round(avgMarks * 100) / 100,
      avgPct: Math.round(avgPct * 10) / 10,
      highestMarks,
      maxMarks,
      passRate,
    };
  }, [rankedRecords, maxPossibleMarks]);

  const lastScannedRanked = useMemo(() => {
    if (!lastScanned) return null;
    return rankedRecords.find((r) => r.record.id === lastScanned.recordId) ?? null;
  }, [rankedRecords, lastScanned]);

  const examsRef = useRef<OmrExam[]>(exams);
  const userUidRef = useRef<string | null>(
    user?.uid && user.emailVerified ? user.uid : null
  );
  const hydratedExamIdRef = useRef<string | null>(initialActive?.id ?? null);
  const examSyncTimerRef = useRef<number | null>(null);
  const pendingExamRef = useRef<OmrExam | null>(null);
  const pendingLocalExamIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    examsRef.current = exams;
  }, [exams]);

  useEffect(() => {
    userUidRef.current = user?.uid && user.emailVerified ? user.uid : null;
  }, [user?.uid, user?.emailVerified]);

  // Persist local state
  useEffect(() => {
    saveLocalOmrExams(exams);
  }, [exams]);

  useEffect(() => {
    saveLocalActiveExamId(activeExamId);
  }, [activeExamId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_BATCH, JSON.stringify(batchRecords));
      broadcastEcosystemSync('omr', { source: 'omr-evaluator-batch' });
    } catch {
      // Ignore storage quota errors
    }
  }, [batchRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_GRACE,
        JSON.stringify({ questions: examGraceQuestions })
      );
    } catch {
      // Ignore
    }
  }, [examGraceQuestions]);

  // Restore saved master key preview image if present
  useEffect(() => {
    const saved = loadPersistedOmrMasterImage(activeExamId || 'draft', activeSetCode);
    setMasterImagePreview(saved?.dataUrl || null);
  }, [activeExamId, activeSetCode]);

  // Flush any pending debounced exam save to Firestore immediately
  const flushPendingExamSync = () => {
    if (examSyncTimerRef.current !== null) {
      window.clearTimeout(examSyncTimerRef.current);
      examSyncTimerRef.current = null;
    }
    const pending = pendingExamRef.current;
    const uid = userUidRef.current;
    if (!pending || !uid) return;
    pendingExamRef.current = null;
    const snapshotUpdatedAt = pending.updatedAt;
    void updateOmrExamInFirestore(uid, pending)
      .catch(() => undefined)
      .finally(() => {
        if (pendingExamRef.current?.updatedAt !== snapshotUpdatedAt) {
          pendingLocalExamIdsRef.current.delete(pending.id);
        }
      });
  };

  useEffect(() => {
    const handleBeforeUnload = () => {
      flushPendingExamSync();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushPendingExamSync();
    };
  }, []);

  // Keep draft fields aligned when switching active exam
  const applyExamToForm = (exam: OmrExam) => {
    const nextSets = sanitizeEnabledSetCodes(exam.enabledSetCodes, exam.useSetCodes === true);
    const normActive = normalizeSetCode(exam.activeSetCode, 'A');
    const resolvedSet = nextSets.includes(normActive) ? normActive : nextSets[0] ?? 'A';
    hydratedExamIdRef.current = exam.id;
    setActiveExamId(exam.id);
    setExamTitle(exam.name);
    setExamSubject(exam.subject || '');
    setExamDate(exam.examDate);
    const clampedQ = clampExamQuestionCount(exam.questionCount);
    const clampedMarks = clampMarksPerQuestion(exam.marksPerQuestion);
    const clampedNeg = clampNegativeMarks(exam.negativeMarks);
    setExpectedQuestions(clampedQ);
    setExpectedQuestionsInput(String(clampedQ));
    setMarksPerQuestion(clampedMarks);
    setMarksPerQInput(String(clampedMarks));
    setNegativeMarks(clampedNeg);
    setNegativeMarksInput(String(clampedNeg));
    setNegativeEnabled(clampedNeg > 0);
    setRollDigits(clampRollDigits(exam.rollDigits));
    setEnabledSetCodes(nextSets);
    setActiveSetCode(resolvedSet);
    setAnswerKeysBySet({ ...exam.answerKeys });
    const nextGrace = exam.examGraceQuestions ?? [];
    setExamGraceQuestions(nextGrace);
    setGraceInputText(nextGrace.join(', '));
    setIsExamLocked(Boolean(exam.isLocked));
    setIsExamDirty(false);
    setSaveBanner(null);
    setSavedKeySets(sanitizeEnabledSetCodes(exam.savedKeySets, false));
    setDirtyKeySets([]);
    setKeySaveBanner(null);
    if (exam.classSectionId && rosters.some((r) => r.id === exam.classSectionId)) {
      setActiveClassId(exam.classSectionId);
    }
  };

  const applyExamToFormRef = useRef(applyExamToForm);
  applyExamToFormRef.current = applyExamToForm;

  // Firestore real-time sync when signed in (always hydrates fresh login without clobbering unsaved local edits)
  useEffect(() => {
    if (!user?.uid || !user.emailVerified || !profileReady) {
      hydratedExamIdRef.current = null;
      return;
    }
    hydratedExamIdRef.current = null;
    const unsubExams = subscribeTeacherExams(user.uid, (cloudExams) => {
      if (cloudExams.length > 0) {
        const localById = new Map(examsRef.current.map((e) => [e.id, e]));
        const merged = cloudExams.map((cloudExam) => {
          if (pendingLocalExamIdsRef.current.has(cloudExam.id)) {
            return localById.get(cloudExam.id) ?? cloudExam;
          }
          return cloudExam;
        });
        examsRef.current = merged;
        setExams(merged);

        const storedId = loadLocalActiveExamId();
        const target =
          (hydratedExamIdRef.current
            ? merged.find((e) => e.id === hydratedExamIdRef.current)
            : undefined) ??
          (storedId ? merged.find((e) => e.id === storedId) : undefined) ??
          merged[0];

        if (target) {
          const isDirty = pendingLocalExamIdsRef.current.has(target.id);
          if (hydratedExamIdRef.current !== target.id || !isDirty) {
            applyExamToFormRef.current(target);
          } else {
            setActiveExamId(target.id);
          }
        }
      }
    });
    const unsubResults = subscribeTeacherOmrResults(user.uid, (cloudRecords) => {
      setBatchRecords(cloudRecords);
    });
    return () => {
      unsubExams();
      unsubResults();
    };
  }, [user?.uid, user?.emailVerified, profileReady]);

  // Sync setup changes back to active exam if one exists (debounced >=1s, flushed on navigation/logout)
  // When an exam is explicitly saved & locked, reject parameter edits until the teacher clicks Edit.
  const persistActiveExamPatch = (
    patch: Partial<OmrExam>,
    options?: { allowWhenLocked?: boolean; keepLockState?: boolean }
  ) => {
    if (!activeExamId) return;
    if (isExamLocked && !options?.allowWhenLocked) return;
    const current = examsRef.current.find((ex) => ex.id === activeExamId);
    if (!current) return;
    const nextIsLocked = options?.keepLockState
      ? Boolean(current.isLocked)
      : patch.isLocked !== undefined
      ? patch.isLocked
      : options?.allowWhenLocked
      ? Boolean(current.isLocked)
      : false;
    const next: OmrExam = {
      ...current,
      ...patch,
      isLocked: nextIsLocked,
      updatedAt: new Date().toISOString(),
    };
    if (!options?.allowWhenLocked && !options?.keepLockState) {
      setIsExamDirty(true);
      setSaveBanner(null);
      if (isExamLocked) setIsExamLocked(false);
    }
    const nextList = examsRef.current.map((ex) => (ex.id === activeExamId ? next : ex));
    examsRef.current = nextList;
    setExams(nextList);
    pendingLocalExamIdsRef.current.add(next.id);
    pendingExamRef.current = next;
    if (userUidRef.current) {
      if (examSyncTimerRef.current !== null) {
        window.clearTimeout(examSyncTimerRef.current);
      }
      examSyncTimerRef.current = window.setTimeout(() => {
        flushPendingExamSync();
      }, 1000);
    }
  };

  // Helper: count valid A/B/C/D entries for Q1..targetQ in a set's Master Key string
  const countValidAnswersForSet = (rawKey: string, targetQ: number): number => {
    const map = parseAnswerKeyToMap(rawKey || '', 100);
    let filled = 0;
    for (let q = 1; q <= targetQ; q++) {
      const v = map.get(q);
      if (v === 'A' || v === 'B' || v === 'C' || v === 'D') filled += 1;
    }
    return filled;
  };

  // Gate 1: Explicit Save Exam Setup handler (saves & locks parameters independently from Master Keys)
  const handleSaveExam = async () => {
    const trimmedName = examTitle.trim();
    if (!trimmedName) {
      setNotice({
        tone: 'err',
        text: isOr
          ? 'ସେଭ୍ କରିବା ପୂର୍ବରୁ ପରୀକ୍ଷାର ନାମ ଲେଖନ୍ତୁ।'
          : 'Enter an Exam Name before saving.',
      });
      return;
    }

    const rawQ = expectedQuestionsInput.trim();
    const parsedQ = Number(rawQ);
    if (rawQ === '' || !Number.isInteger(parsedQ) || parsedQ < 1 || parsedQ > 100) {
      setNotice({
        tone: 'err',
        text: isOr
          ? '1 ରୁ 100 ମଧ୍ୟରେ ସଠିକ୍ ପ୍ରଶ୍ନ ସଂଖ୍ୟା (MCQ Count) ଦିଅନ୍ତୁ।'
          : 'Enter a valid MCQ Count between 1 and 100 before saving.',
      });
      return;
    }

    setSavingExam(true);
    setNotice(null);

    if (examSyncTimerRef.current !== null) {
      window.clearTimeout(examSyncTimerRef.current);
      examSyncTimerRef.current = null;
    }
    pendingExamRef.current = null;

    const now = new Date().toISOString();
    const cleanSets = sanitizeEnabledSetCodes(enabledSetCodes, false);
    const resolvedActiveSet = cleanSets.includes(activeSetCode)
      ? activeSetCode
      : cleanSets[0] ?? 'A';
    const clampedMarks = clampMarksPerQuestion(
      marksPerQInput.trim() === '' ? marksPerQuestion : Number(marksPerQInput)
    );
    const clampedNeg = negativeEnabled
      ? clampNegativeMarks(
          negativeMarksInput.trim() === '' ? negativeMarks : Number(negativeMarksInput)
        )
      : 0;

    const existing = activeExamId
      ? examsRef.current.find((e) => e.id === activeExamId) ?? null
      : null;

    // If MCQ count changed, invalidate previously saved Master Keys so they must be re-verified & saved
    const questionCountChanged = Boolean(existing && existing.questionCount !== parsedQ);
    const nextSavedKeySets: OmrSetCode[] = questionCountChanged
      ? []
      : sanitizeEnabledSetCodes(savedKeySets, false);

    const savedExam: OmrExam = existing
      ? {
          ...existing,
          name: trimmedName,
          subject: examSubject.trim() || undefined,
          examDate: normalizeExamDate(examDate),
          classSectionId: activeClass?.id || '',
          classSectionLabel: activeClass ? formatClassSectionLabel(activeClass) : '',
          questionCount: parsedQ,
          marksPerQuestion: clampedMarks,
          negativeMarks: clampedNeg,
          rollDigits: clampRollDigits(rollDigits),
          enabledSetCodes: cleanSets,
          useSetCodes: cleanSets.length > 0,
          activeSetCode: resolvedActiveSet,
          answerKeys: { ...answerKeysBySet },
          examGraceQuestions,
          savedKeySets: nextSavedKeySets,
          isLocked: true,
          savedAt: now,
          updatedAt: now,
        }
      : {
          id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          ...(examSubject.trim() ? { subject: examSubject.trim() } : {}),
          examDate: normalizeExamDate(examDate),
          classSectionId: activeClass?.id || '',
          classSectionLabel: activeClass ? formatClassSectionLabel(activeClass) : '',
          questionCount: parsedQ,
          marksPerQuestion: clampedMarks,
          negativeMarks: clampedNeg,
          rollDigits: clampRollDigits(rollDigits),
          enabledSetCodes: cleanSets,
          useSetCodes: cleanSets.length > 0,
          activeSetCode: resolvedActiveSet,
          answerKeys: { ...answerKeysBySet },
          examGraceQuestions,
          savedKeySets: nextSavedKeySets,
          isLocked: true,
          savedAt: now,
          createdAt: now,
          updatedAt: now,
        };

    pendingLocalExamIdsRef.current.add(savedExam.id);
    const nextList = existing
      ? examsRef.current.map((e) => (e.id === savedExam.id ? savedExam : e))
      : [savedExam, ...examsRef.current];
    examsRef.current = nextList;
    setExams(nextList);
    saveLocalOmrExams(nextList);
    saveLocalActiveExamId(savedExam.id);

    hydratedExamIdRef.current = savedExam.id;
    setActiveExamId(savedExam.id);
    setExpectedQuestions(parsedQ);
    setExpectedQuestionsInput(String(parsedQ));
    setMarksPerQuestion(clampedMarks);
    setMarksPerQInput(String(clampedMarks));
    setNegativeMarks(clampedNeg);
    setNegativeMarksInput(String(clampedNeg));
    setNegativeEnabled(clampedNeg > 0);
    setEnabledSetCodes(cleanSets);
    setActiveSetCode(resolvedActiveSet);
    setSavedKeySets(nextSavedKeySets);
    if (questionCountChanged) {
      setDirtyKeySets([]);
      setKeySaveBanner(null);
    }
    setIsExamLocked(true);
    setIsExamDirty(false);

    let cloudSynced = false;
    try {
      if (userUidRef.current) {
        if (existing) {
          await updateOmrExamInFirestore(userUidRef.current, savedExam);
        } else {
          await saveOmrExamToFirestore(userUidRef.current, savedExam);
        }
        cloudSynced = true;
      }
    } catch {
      cloudSynced = false;
    } finally {
      pendingLocalExamIdsRef.current.delete(savedExam.id);
      setSavingExam(false);
    }

    const msg = isOr
      ? cloudSynced
        ? 'ପରୀକ୍ଷା Setup ସେଭ୍ ଓ ଲକ୍ ହେଲା (ଅଫଲାଇନ୍ + କ୍ଲାଉଡ୍)। ଏବେ Master Key ସେଭ୍ କରନ୍ତୁ।'
        : 'ପରୀକ୍ଷା Setup ଅଫଲାଇନରେ ସେଭ୍ ହେଲା। ଏବେ Master Key ସେଭ୍ କରନ୍ତୁ।'
      : cloudSynced
      ? 'Exam Setup Saved (offline + cloud). Now save your Master Key to unlock Scan Now.'
      : 'Exam Setup Saved (locked locally). Now save your Master Key to unlock Scan Now.';

    setSaveBanner(msg);
    setNotice({ tone: 'ok', text: msg });
  };

  // Gate 2: Independent Save Master Key handler for the active Set Code
  const handleSaveMasterKey = async (targetSet: OmrSetCode = activeSetCode) => {
    const rawQ = expectedQuestionsInput.trim();
    const parsedQ = Number(rawQ);
    const targetQ =
      rawQ !== '' && Number.isInteger(parsedQ) && parsedQ >= 1 && parsedQ <= 100
        ? parsedQ
        : expectedQuestions;

    const filled = countValidAnswersForSet(answerKeysBySet[targetSet] || '', targetQ);
    if (filled < targetQ) {
      const label = useSetCodes ? `Set ${targetSet}` : isOr ? 'Master Key' : 'Master Key';
      setNotice({
        tone: 'err',
        text: isOr
          ? `${label} ସେଭ୍ କରିବା ପୂର୍ବରୁ ସମସ୍ତ ${targetQ} ଟି ଉତ୍ତର ପୂରଣ କରନ୍ତୁ (${filled}/${targetQ})।`
          : `Complete all ${targetQ} answers for ${label} before saving (${filled}/${targetQ}).`,
      });
      return;
    }

    setSavingMasterKey(true);
    setNotice(null);

    if (examSyncTimerRef.current !== null) {
      window.clearTimeout(examSyncTimerRef.current);
      examSyncTimerRef.current = null;
    }
    pendingExamRef.current = null;

    const now = new Date().toISOString();
    const baseExam = activeExamId
      ? examsRef.current.find((e) => e.id === activeExamId) ?? null
      : null;
    const nextSavedKeySets = sanitizeEnabledSetCodes(
      Array.from(new Set([...savedKeySets, targetSet])),
      false
    );
    const cleanSets = sanitizeEnabledSetCodes(enabledSetCodes, false);

    const updatedExam: OmrExam = baseExam
      ? {
          ...baseExam,
          activeSetCode: targetSet,
          answerKeys: { ...answerKeysBySet },
          savedKeySets: nextSavedKeySets,
          updatedAt: now,
        }
      : {
          id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: examTitle.trim() || (isOr ? 'OMR ପରୀକ୍ଷା' : 'Untitled Exam'),
          ...(examSubject.trim() ? { subject: examSubject.trim() } : {}),
          examDate: normalizeExamDate(examDate),
          classSectionId: activeClass?.id || '',
          classSectionLabel: activeClass ? formatClassSectionLabel(activeClass) : '',
          questionCount: targetQ,
          marksPerQuestion: clampMarksPerQuestion(marksPerQuestion),
          negativeMarks: clampNegativeMarks(negativeMarks),
          rollDigits: clampRollDigits(rollDigits),
          enabledSetCodes: cleanSets,
          useSetCodes: cleanSets.length > 0,
          activeSetCode: targetSet,
          answerKeys: { ...answerKeysBySet },
          examGraceQuestions,
          savedKeySets: nextSavedKeySets,
          isLocked: false,
          createdAt: now,
          updatedAt: now,
        };

    pendingLocalExamIdsRef.current.add(updatedExam.id);
    const nextList = baseExam
      ? examsRef.current.map((e) => (e.id === updatedExam.id ? updatedExam : e))
      : [updatedExam, ...examsRef.current];
    examsRef.current = nextList;
    setExams(nextList);
    saveLocalOmrExams(nextList);
    saveLocalActiveExamId(updatedExam.id);

    hydratedExamIdRef.current = updatedExam.id;
    setActiveExamId(updatedExam.id);
    setSavedKeySets(nextSavedKeySets);
    setDirtyKeySets((prev) => prev.filter((c) => c !== targetSet));

    let cloudSynced = false;
    try {
      if (userUidRef.current) {
        if (baseExam) {
          await updateOmrExamInFirestore(userUidRef.current, updatedExam);
        } else {
          await saveOmrExamToFirestore(userUidRef.current, updatedExam);
        }
        cloudSynced = true;
      }
    } catch {
      cloudSynced = false;
    } finally {
      pendingLocalExamIdsRef.current.delete(updatedExam.id);
      setSavingMasterKey(false);
    }

    const setLabel = useSetCodes ? ` (Set ${targetSet})` : '';
    const msg = isOr
      ? cloudSynced
        ? `Master Key ସେଭ୍ ହେଲା${setLabel} (ଅଫଲାଇନ୍ + କ୍ଲାଉଡ୍)।`
        : `Master Key ଅଫଲାଇନରେ ସେଭ୍ ହେଲା${setLabel}।`
      : cloudSynced
      ? `Master Key Saved${setLabel} (offline + cloud).`
      : `Master Key Saved${setLabel} (local).`;

    setKeySaveBanner(msg);
    setNotice({ tone: 'ok', text: msg });
  };

  const handleUnlockMasterKey = (targetSet: OmrSetCode = activeSetCode) => {
    const nextSaved = savedKeySets.filter((c) => c !== targetSet);
    setSavedKeySets(nextSaved);
    setDirtyKeySets((prev) => (prev.includes(targetSet) ? prev : [...prev, targetSet]));
    setKeySaveBanner(null);
    persistActiveExamPatch(
      { savedKeySets: nextSaved, activeSetCode: targetSet },
      { allowWhenLocked: true, keepLockState: true }
    );
    const setLabel = useSetCodes ? ` (Set ${targetSet})` : '';
    setNotice({
      tone: 'ok',
      text: isOr
        ? `Master Key ଏଡିଟ୍ ମୋଡ୍ ଖୋଲିଲା${setLabel}। ପରିବର୍ତ୍ତନ ପରେ "Save Master Key" ଦବାନ୍ତୁ।`
        : `Master Key unlocked for editing${setLabel}. Click "Save Master Key" when done.`,
    });
  };

  const handleUnlockForEdit = () => {
    setIsExamLocked(false);
    setIsExamDirty(true);
    setSaveBanner(null);
    if (activeExamId) {
      const current = examsRef.current.find((e) => e.id === activeExamId);
      if (current) {
        const unlocked: OmrExam = {
          ...current,
          isLocked: false,
          updatedAt: new Date().toISOString(),
        };
        const nextList = examsRef.current.map((e) => (e.id === unlocked.id ? unlocked : e));
        examsRef.current = nextList;
        setExams(nextList);
        saveLocalOmrExams(nextList);
      }
    }
    setNotice({
      tone: 'ok',
      text: isOr
        ? 'ଏଡିଟ୍ ମୋଡ୍ ଖୋଲିଲା। ପରିବର୍ତ୍ତନ ପରେ ପୁଣି "Save Exam" ଦବାନ୍ତୁ।'
        : 'Exam Setup unlocked for editing. Click "Save Exam" again to lock setup.',
    });
  };

  const ensureActiveExamExists = (): OmrExam => {
    const cleanSets = sanitizeEnabledSetCodes(enabledSetCodes, false);
    const resolvedActiveSet = cleanSets.includes(activeSetCode)
      ? activeSetCode
      : cleanSets[0] ?? 'A';
    if (activeExam) {
      if (activeExam.isLocked && isExamLocked) {
        return activeExam;
      }
      const updated: OmrExam = {
        ...activeExam,
        name: examTitle.trim() || activeExam.name,
        subject: examSubject.trim() || undefined,
        examDate: normalizeExamDate(examDate),
        classSectionId: activeClass?.id || activeExam.classSectionId,
        classSectionLabel: activeClass
          ? formatClassSectionLabel(activeClass)
          : activeExam.classSectionLabel,
        questionCount: clampExamQuestionCount(expectedQuestions),
        marksPerQuestion: clampMarksPerQuestion(marksPerQuestion),
        negativeMarks: clampNegativeMarks(negativeMarks),
        rollDigits: clampRollDigits(rollDigits),
        enabledSetCodes: cleanSets,
        useSetCodes: cleanSets.length > 0,
        activeSetCode: resolvedActiveSet,
        answerKeys: { ...answerKeysBySet },
        examGraceQuestions,
        savedKeySets: sanitizeEnabledSetCodes(savedKeySets, false),
        updatedAt: new Date().toISOString(),
      };
      if (examSyncTimerRef.current !== null) {
        window.clearTimeout(examSyncTimerRef.current);
        examSyncTimerRef.current = null;
      }
      pendingExamRef.current = null;
      pendingLocalExamIdsRef.current.delete(updated.id);
      const nextList = examsRef.current.map((e) => (e.id === updated.id ? updated : e));
      examsRef.current = nextList;
      setExams(nextList);
      if (userUidRef.current) {
        void updateOmrExamInFirestore(userUidRef.current, updated).catch(() => undefined);
      }
      return updated;
    }

    const now = new Date().toISOString();
    const created: OmrExam = {
      id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: examTitle.trim() || (isOr ? 'OMR ପରୀକ୍ଷା' : 'Untitled Exam'),
      ...(examSubject.trim() ? { subject: examSubject.trim() } : {}),
      examDate: normalizeExamDate(examDate),
      classSectionId: activeClass?.id || '',
      classSectionLabel: activeClass ? formatClassSectionLabel(activeClass) : '',
      questionCount: clampExamQuestionCount(expectedQuestions),
      marksPerQuestion: clampMarksPerQuestion(marksPerQuestion),
      negativeMarks: clampNegativeMarks(negativeMarks),
      rollDigits: clampRollDigits(rollDigits),
      enabledSetCodes: cleanSets,
      useSetCodes: cleanSets.length > 0,
      activeSetCode: resolvedActiveSet,
      answerKeys: { ...answerKeysBySet },
      examGraceQuestions,
      savedKeySets: sanitizeEnabledSetCodes(savedKeySets, false),
      createdAt: now,
      updatedAt: now,
    };
    const nextList = [created, ...examsRef.current];
    examsRef.current = nextList;
    setExams(nextList);
    hydratedExamIdRef.current = created.id;
    setActiveExamId(created.id);
    if (userUidRef.current) {
      void saveOmrExamToFirestore(userUidRef.current, created).catch(() => undefined);
    }
    return created;
  };

  // Update answer key string for a specific set independently from Exam Setup lock
  const updateAnswerKeyString = (nextKey: string, targetSet: OmrSetCode = activeSetCode) => {
    const isSetLocked = savedKeySets.includes(targetSet) && !dirtyKeySets.includes(targetSet);
    if (isSetLocked) return;
    const updatedMap = {
      ...answerKeysBySet,
      [targetSet]: nextKey,
    };
    const nextSaved = savedKeySets.filter((c) => c !== targetSet);
    setAnswerKeysBySet(updatedMap);
    setSavedKeySets(nextSaved);
    setKeySaveBanner(null);
    persistActiveExamPatch(
      { answerKeys: updatedMap, activeSetCode: targetSet, savedKeySets: nextSaved },
      { allowWhenLocked: true, keepLockState: true }
    );
  };

  const handleToggleGridAnswer = (qNum: number, option: (typeof OPTIONS)[number]) => {
    const isSetLocked = savedKeySets.includes(activeSetCode) && !dirtyKeySets.includes(activeSetCode);
    if (isSetLocked) return;
    const next = new Map(answerKeyMap);
    if (next.get(qNum) === option) {
      next.delete(qNum);
    } else {
      next.set(qNum, option);
    }
    updateAnswerKeyString(serializeAnswerKeyMap(next));
  };

  const handleClearCurrentKey = () => {
    const isSetLocked = savedKeySets.includes(activeSetCode) && !dirtyKeySets.includes(activeSetCode);
    if (isSetLocked) return;
    updateAnswerKeyString('');
    deletePersistedOmrMasterImage(activeExamId || 'draft', activeSetCode);
    setMasterImagePreview(null);
    setNotice({
      tone: 'ok',
      text: isOr ? 'Master Key ସଫା କରାଗଲା।' : 'Master key cleared.',
    });
  };

  const handleKeyFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (savedKeySets.includes(activeSetCode) && !dirtyKeySets.includes(activeSetCode)) {
      setNotice({
        tone: 'err',
        text: isOr
          ? 'ଫାଇଲ୍ ଅପଲୋଡ୍ କରିବା ପୂର୍ବରୁ "Edit Key" ଦବାନ୍ତୁ।'
          : 'Click "Edit Key" first to modify this saved Master Key.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseAnswerKeyToMap(content, 100);
      if (parsed.size === 0) {
        setNotice({
          tone: 'err',
          text: isOr
            ? 'ଫାଇଲରୁ ଉତ୍ତର ପଢ଼ିହେଲା ନାହିଁ। 1:A, 2:B ଫର୍ମାଟ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
            : 'No valid answers found. Use format like 1:A, 2:B, 3:C or JSON.',
        });
        return;
      }
      const inferred = Math.min(100, inferAnswerKeyTotalQuestions(parsed));
      updateAnswerKeyString(serializeAnswerKeyMap(parsed));
      setNotice({
        tone: 'ok',
        text:
          inferred > expectedQuestions
            ? isOr
              ? `${parsed.size} ଟି ଉତ୍ତର ଲୋଡ୍ ହେଲା। ଆପଣଙ୍କ ପ୍ରଶ୍ନ ସଂଖ୍ୟା ${expectedQuestions} ଅପରିବର୍ତ୍ତିତ ରହିଲା।`
              : `Loaded ${parsed.size} answers from ${file.name}. Question count stayed locked at ${expectedQuestions} MCQs.`
            : isOr
            ? `${parsed.size} ଟି ଉତ୍ତର ଲୋଡ୍ ହେଲା।`
            : `Loaded ${parsed.size} answers from ${file.name}.`,
      });
    };
    reader.readAsText(file);
  };

  // Create / Update / Delete Exam handlers
  const handleCreateExam = (input: {
    name: string;
    subject: string;
    examDate: string;
    classSectionId: string;
    questionCount: number;
    useSetCodes: boolean;
    enabledSetCodes: OmrSetCode[];
  }) => {
    flushPendingExamSync();
    const linked = rosters.find((r) => r.id === input.classSectionId);
    const savedSets = sanitizeEnabledSetCodes(input.enabledSetCodes, input.useSetCodes);
    const now = new Date().toISOString();
    const created: OmrExam = {
      id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name,
      ...(input.subject ? { subject: input.subject } : {}),
      examDate: normalizeExamDate(input.examDate),
      classSectionId: input.classSectionId,
      classSectionLabel: linked ? formatClassSectionLabel(linked) : '',
      questionCount: clampExamQuestionCount(input.questionCount),
      marksPerQuestion: clampMarksPerQuestion(marksPerQuestion),
      negativeMarks: clampNegativeMarks(negativeMarks),
      rollDigits: linked ? clampRollDigits(linked.rollDigits) : rollDigits,
      enabledSetCodes: savedSets,
      useSetCodes: savedSets.length > 0,
      activeSetCode: savedSets[0] ?? 'A',
      answerKeys: { A: '', B: '', C: '', D: '' },
      examGraceQuestions: [],
      savedKeySets: [],
      createdAt: now,
      updatedAt: now,
    };
    const nextList = [created, ...examsRef.current];
    examsRef.current = nextList;
    setExams(nextList);
    applyExamToForm(created);
    if (userUidRef.current) {
      void saveOmrExamToFirestore(userUidRef.current, created).catch(() => undefined);
    }
    setNotice({
      tone: 'ok',
      text: isOr ? `"${created.name}" ତିଆରି ହେଲା।` : `Created "${created.name}".`,
    });
  };

  const handleUpdateExam = (
    examId: string,
    updates: {
      name: string;
      subject: string;
      examDate: string;
      classSectionId: string;
      questionCount: number;
      useSetCodes: boolean;
      enabledSetCodes: OmrSetCode[];
    }
  ) => {
    const linked = rosters.find((r) => r.id === updates.classSectionId);
    const current = examsRef.current.find((ex) => ex.id === examId);
    if (!current) return;
    const savedSets = sanitizeEnabledSetCodes(updates.enabledSetCodes, updates.useSetCodes);
    const resolvedActiveSet = savedSets.includes(current.activeSetCode)
      ? current.activeSetCode
      : savedSets[0] ?? 'A';
    const nextQ = clampExamQuestionCount(updates.questionCount);
    const nextSavedKeySets =
      nextQ !== current.questionCount
        ? []
        : sanitizeEnabledSetCodes(current.savedKeySets, false);
    const next: OmrExam = {
      ...current,
      name: updates.name,
      subject: updates.subject || undefined,
      examDate: normalizeExamDate(updates.examDate),
      classSectionId: updates.classSectionId,
      classSectionLabel: linked ? formatClassSectionLabel(linked) : current.classSectionLabel,
      questionCount: nextQ,
      rollDigits: linked ? clampRollDigits(linked.rollDigits) : current.rollDigits,
      enabledSetCodes: savedSets,
      useSetCodes: savedSets.length > 0,
      activeSetCode: resolvedActiveSet,
      savedKeySets: nextSavedKeySets,
      updatedAt: new Date().toISOString(),
    };
    const nextList = examsRef.current.map((ex) => (ex.id === examId ? next : ex));
    examsRef.current = nextList;
    setExams(nextList);
    if (examId === activeExamId) {
      applyExamToForm(next);
    }
    if (userUidRef.current) {
      void updateOmrExamInFirestore(userUidRef.current, next).catch(() => undefined);
    }
  };

  const handleDeleteExam = (examId: string) => {
    if (pendingExamRef.current?.id === examId) {
      if (examSyncTimerRef.current !== null) {
        window.clearTimeout(examSyncTimerRef.current);
        examSyncTimerRef.current = null;
      }
      pendingExamRef.current = null;
    }
    pendingLocalExamIdsRef.current.delete(examId);
    const remaining = examsRef.current.filter((e) => e.id !== examId);
    examsRef.current = remaining;
    setExams(remaining);
    if (activeExamId === examId) {
      if (remaining[0]) {
        applyExamToForm(remaining[0]);
      } else {
        hydratedExamIdRef.current = null;
        setActiveExamId('');
      }
    }
    if (userUidRef.current) {
      void deleteOmrExamFromFirestore(userUidRef.current, examId).catch(() => undefined);
    }
  };

  // Master Key Physical Sheet Scan (silent 16-point alignment)
  const processMasterKeySheet = async (
    imageDataUrl: string,
    manualNormalizedCorners?: CornerQuad | null,
    precomputedOptical?: OmrOpticalPipelineResult | null
  ) => {
    if (savedKeySets.includes(activeSetCode) && !dirtyKeySets.includes(activeSetCode)) {
      setNotice({
        tone: 'err',
        text: isOr
          ? 'Master Key ସ୍କାନ୍ କରିବା ପୂର୍ବରୁ "Edit Key" ଦବାନ୍ତୁ।'
          : 'Click "Edit Key" first to rescan this saved Master Key.',
      });
      return;
    }
    setMasterBusy(true);
    setNotice(null);
    const targetQ = clampExamQuestionCount(expectedQuestions);

    try {
      savePersistedOmrMasterImage(activeExamId || 'draft', activeSetCode, {
        dataUrl: imageDataUrl,
        fileName: `master-key-${activeSetCode}.jpg`,
        savedAt: new Date().toISOString(),
      });
      setMasterImagePreview(imageDataUrl);

      let optical = precomputedOptical ?? null;
      if (!optical) {
        try {
          optical = await processOmrSheetWithRegistrationMarks(imageDataUrl, {
            questionCount: targetQ,
            manualNormalizedCorners: manualNormalizedCorners ?? undefined,
            rollDigits,
          });
        } catch {
          optical = null;
        }
      }

      // Strictly enforce 16-point optical fiducial lock — zero server AI fallback
      if (!optical || !optical.registration.found || !optical.registration.all16PointsLocked) {
        throw new Error(
          optical?.registration.alignmentError ||
            (isOr
              ? '16-Point ଆଲାଇନ୍ମେଣ୍ଟ୍ ମିଳିଲା ନାହିଁ। ଦୟାକରି ସମ୍ପୂର୍ଣ୍ଣ ପ୍ରିଣ୍ଟ OMR ସିଟ୍ ସଫା ଆଲୋକରେ ପୁଣି ସ୍କାନ୍ କରନ୍ତୁ।'
              : '16-point alignment lock failed. Ensure all 4 corners and 12 perimeter markers are clearly visible and rescan.')
        );
      }

      const extractedMap = new Map<number, string>();
      for (const r of optical.readings) {
        if (r.questionNumber >= 1 && r.questionNumber <= targetQ) {
          if (r.markedOption === 'A' || r.markedOption === 'B' || r.markedOption === 'C' || r.markedOption === 'D') {
            extractedMap.set(r.questionNumber, r.markedOption);
          }
        }
      }
      if (extractedMap.size === 0) {
        throw new Error(
          isOr
            ? 'କୌଣସି ଗାଢ଼ ଉତ୍ତର ଚିହ୍ନଟ ହେଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
            : 'No darkened bubbles detected on the Master Key sheet. Darken options clearly and rescan.'
        );
      }

      updateAnswerKeyString(serializeAnswerKeyMap(extractedMap));
      setNotice({
        tone: 'ok',
        text: isOr
          ? `Master Key ରୁ ${extractedMap.size}/${targetQ} ଟି ଉତ୍ତର ସେଭ୍ ହେଲା।`
          : `Captured ${extractedMap.size}/${targetQ} answers into Master Key.`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Master key scan failed.',
      });
    } finally {
      setMasterBusy(false);
    }
  };

  // Save scored student record locally + Firestore
  const commitScoredRecord = (params: {
    exam: OmrExam;
    result: OmrResult;
    studentName: string;
    rollNumber: string;
    setCode: OmrSetCode;
    classSectionId?: string;
    classSectionLabel?: string;
    rosterMatchStatus: OmrRosterMatchStatus;
    scanDurationMs: number;
  }) => {
    const targetCls =
      rosters.find((c) => c.id === (params.classSectionId || activeClass?.id)) ?? activeClass;
    const rollKey = normalizeRollKey(params.rollNumber);
    const matchedStudent =
      targetCls?.students.find(
        (s) => rollKey && normalizeRollKey(s.rollNumber) === rollKey
      ) ?? null;

    const marksObtained = Math.round(
      Math.max(
        0,
        (params.result.correctCount + (params.result.graceCount ?? 0)) * marksPerQuestion -
          (params.result.incorrectCount + (params.result.invalidMultipleCount ?? 0)) * negativeMarks
      ) * 100
    ) / 100;
    const maxMarks = Math.round((params.result.totalQuestions || expectedQuestions) * marksPerQuestion * 100) / 100;
    const scannedAt = new Date().toISOString();

    const rec: OmrBatchRecord = {
      id: `omr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      schoolId,
      studentUid: matchedStudent?.uid || matchedStudent?.id,
      userId: matchedStudent?.userId || matchedStudent?.admissionNo,
      examId: params.exam.id,
      examTitle: params.exam.name,
      examDate: params.exam.examDate,
      subject: params.exam.subject || examSubject.trim() || 'General',
      className: targetCls?.className || '',
      section: targetCls?.section || 'A',
      marksObtained,
      maxMarks,
      questionSetCode: params.setCode,
      studentName:
        matchedStudent?.name ||
        params.studentName ||
        (params.rollNumber ? `Roll ${params.rollNumber}` : 'Student'),
      rollNumber: params.rollNumber || matchedStudent?.rollNumber || '',
      classSectionId: params.classSectionId || targetCls?.id,
      classSectionLabel: params.classSectionLabel || (targetCls ? formatClassSectionLabel(targetCls) : undefined),
      detectedRollNumber: params.result.detectedRollNumber || undefined,
      rosterMatchStatus: matchedStudent ? 'MATCHED' : params.rosterMatchStatus,
      scannedAt,
      scanDurationMs: params.scanDurationMs,
      result: params.result,
    };

    setBatchRecords((prev) => [rec, ...prev]);
    setLastScanned({
      recordId: rec.id,
      studentName: rec.studentName,
      rollNumber: rec.rollNumber,
      setCode: useSetCodes ? params.setCode : undefined,
      score: rec.result.score,
      total: rec.result.totalQuestions,
      correct: rec.result.correctCount + (rec.result.graceCount ?? 0),
      wrong: rec.result.incorrectCount + (rec.result.invalidMultipleCount ?? 0),
      blank: rec.result.unattemptedCount,
      accuracy: rec.result.accuracyPercent,
    });
    setManualName('');
    setManualRoll('');
    setExpandedRecordId(rec.id);
    setStep('results');

    if (user?.uid) {
      void saveOmrResultToFirestore(user.uid, rec, params.exam.name).catch(() => undefined);
    }

    void saveUnifiedEvaluationResult({
      id: rec.id,
      schoolId,
      studentUid: rec.studentUid || rec.userId || rec.rollNumber || rec.id,
      userId: rec.userId,
      rollNo: rec.rollNumber,
      studentName: rec.studentName,
      class: rec.className || targetCls?.className || 'Class',
      section: rec.section || targetCls?.section || 'A',
      classSectionId: rec.classSectionId || targetCls?.id || '',
      subject: rec.subject || 'General',
      examId: rec.examId || params.exam.id,
      examTitle: rec.examTitle || params.exam.name,
      type: 'OMR',
      marksObtained,
      maxMarks,
      timestamp: scannedAt,
    }).catch(() => undefined);
  };

  // Student sheet scanning (silent 16-point alignment + auto-roster lookup + live score)
  const evaluateStudentSheet = async (
    imageDataUrl: string,
    fileName: string,
    manualNormalizedCorners?: CornerQuad | null,
    precomputedOptical?: OmrOpticalPipelineResult | null
  ) => {
    const exam = ensureActiveExamExists();
    const totalCount = countConfiguredSets(exam);
    if (totalCount === 0 && answerKeyMap.size === 0) {
      setNotice({
        tone: 'err',
        text: isOr
          ? 'ପ୍ରଥମେ Step 1 ରେ Master Answer Key ଯୋଗ କରନ୍ତୁ।'
          : 'Add a Master Answer Key in Step 1 before scanning sheets.',
      });
      setStep('setup');
      return;
    }

    setStudentBusy(true);
    setNotice(null);
    const startedAt = performance.now();

    try {
      const targetQ = clampExamQuestionCount(exam.questionCount || expectedQuestions);
      const fallbackKey = resolveAnswerKeyForSet(exam, useSetCodes ? undefined : activeSetCode);
      const effectiveKeyMap =
        fallbackKey.keyMap.size > 0 ? fallbackKey.keyMap : answerKeyMap;

      let optical = precomputedOptical ?? null;
      if (!optical) {
        try {
          optical = await processOmrSheetWithRegistrationMarks(imageDataUrl, {
            questionCount: targetQ,
            manualNormalizedCorners: manualNormalizedCorners ?? undefined,
            answerKeyMap: effectiveKeyMap,
            rollDigits: exam.rollDigits,
          });
        } catch {
          optical = null;
        }
      }

      const detectedSet: OmrSetCode | null = useSetCodes
        ? optical?.detectedSetCode ?? null
        : activeSetCode;
      const resolved = resolveAnswerKeyForSet(exam, detectedSet);
      const gradingKeyMap = resolved.keyMap.size > 0 ? resolved.keyMap : effectiveKeyMap;
      const qNumbers = Array.from(gradingKeyMap.keys())
        .filter((q) => q >= 1 && q <= 100)
        .sort((a, b) => a - b);

      const detectedRoll = optical?.detectedRollNumber || '';
      const rollToLookup = manualRoll.trim() || detectedRoll;
      const lookup = lookupStudentInRosters({
        rosters,
        rollNumber: rollToLookup,
        preferredClassSectionId: activeClass?.id || exam.classSectionId || null,
      });

      const resolvedName =
        manualName.trim() ||
        (lookup.matched && lookup.student ? lookup.student.name : '');
      const resolvedClassId =
        lookup.matched && lookup.classSection
          ? lookup.classSection.id
          : activeClass?.id || exam.classSectionId || undefined;
      const resolvedClassLabel =
        lookup.matched && lookup.classSection
          ? formatClassSectionLabel(lookup.classSection)
          : activeClass
          ? formatClassSectionLabel(activeClass)
          : exam.classSectionLabel || undefined;
      const rosterMatchStatus: OmrRosterMatchStatus = lookup.matched
        ? 'MATCHED'
        : rollToLookup
        ? 'UNMAPPED'
        : 'MANUAL';

      const graceSet = new Set(examGraceQuestions);

      // Strictly enforce 16-point optical fiducial lock — zero server AI vision fallback
      if (!optical || !optical.registration.found || !optical.registration.all16PointsLocked) {
        throw new Error(
          optical?.registration.alignmentError ||
            (isOr
              ? '16-Point ଆଲାଇନ୍ମେଣ୍ଟ୍ ଲକ୍ ହେଲା ନାହିଁ। ସମ୍ପୂର୍ଣ୍ଣ OMR ସିଟ୍ (୪ଟି କୋଣ ଓ ୧୨ଟି ଧାର ଚିହ୍ନ) ସ୍ପଷ୍ଟ ଦେଖାଯିବା ଭଳି ପୁଣି ସ୍କାନ୍ କରନ୍ତୁ।'
              : '16-point alignment lock failed. Ensure all 4 corner squares and 12 perimeter markers are clearly visible and rescan.')
        );
      }

      const readingsMap = new Map(optical.readings.map((r) => [r.questionNumber, r]));
      const detectedChoices: Record<number, StrictMarkedChoice> = {};
      const questionConfidence: Record<number, number> = {};
      const fillScoresByQuestion: Record<number, Record<'A' | 'B' | 'C' | 'D', number>> = {};

      for (const q of qNumbers) {
        const rd = readingsMap.get(q);
        detectedChoices[q] = rd ? rd.markedOption : 'BLANK';
        questionConfidence[q] = rd ? rd.confidence : 0;
        fillScoresByQuestion[q] = rd
          ? rd.fillScores
          : { A: 0, B: 0, C: 0, D: 0 };
      }

      const durationMs = Math.round(performance.now() - startedAt);

      if (
        optical.requiresMandatoryReview &&
        optical.overallCertaintyPercent < STRICT_CERTAINTY_THRESHOLD
      ) {
        setPendingReview({
          sourceImage: imageDataUrl,
          fileName,
          optical,
          engineUsed: 'OPTICAL_FIDUCIAL',
          preprocessedForAi: optical.visionPreprocessedGrid,
          overallCertaintyPercent: optical.overallCertaintyPercent,
          flaggedQuestions: optical.flaggedQuestions.filter((q) => qNumbers.includes(q)),
          questionNumbers: qNumbers,
          detectedChoices,
          originalChoices: { ...detectedChoices },
          questionConfidence,
          fillScoresByQuestion,
          initialStudentName: resolvedName,
          initialRollNumber: rollToLookup,
          detectedRollNumber: detectedRoll || null,
          detectedSetCode: detectedSet,
          initialSetCode: resolved.resolvedSetCode,
          detectedClassSection: resolvedClassLabel ?? null,
          resolvedClassId,
          resolvedClassLabel,
          rosterMatchStatus,
          scanDurationMs: durationMs,
          detectedCount: optical.readings.length,
        });
        return;
      }

      const evalSummary = evaluateStrictOmrBreakdown({
        questionInputs: qNumbers.map((q) => ({
          questionNumber: q,
          markedOption: detectedChoices[q] ?? 'BLANK',
        })),
        answerKeyMap: gradingKeyMap,
        examGraceQuestions: graceSet,
      });

      commitScoredRecord({
        exam,
        result: {
          ...evalSummary,
          detectedCount: optical.readings.length,
          sheetNotes: '',
          scanDurationMs: durationMs,
          detectedRollNumber: detectedRoll || null,
          detectedClassSection: resolvedClassLabel ?? null,
          detectedSetCode: detectedSet,
        },
        studentName: resolvedName,
        rollNumber: rollToLookup,
        setCode: resolved.resolvedSetCode,
        classSectionId: resolvedClassId,
        classSectionLabel: resolvedClassLabel,
        rosterMatchStatus,
        scanDurationMs: durationMs,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Scan failed. Please try again.',
      });
    } finally {
      setStudentBusy(false);
    }
  };

  const handleApproveReview = (payload: ApprovedMandatoryReviewPayload) => {
    if (!pendingReview) return;
    const exam = ensureActiveExamExists();
    const resolved = resolveAnswerKeyForSet(exam, payload.questionSetCode);
    const gradingMap = resolved.keyMap.size > 0 ? resolved.keyMap : answerKeyMap;

    const evalSummary = evaluateStrictOmrBreakdown({
      questionInputs: pendingReview.questionNumbers.map((q) => ({
        questionNumber: q,
        markedOption: payload.verifiedChoices[q] ?? 'BLANK',
        originalMarkedOption: pendingReview.originalChoices[q] ?? 'BLANK',
        isOverridden:
          (payload.verifiedChoices[q] ?? 'BLANK') !==
          (pendingReview.originalChoices[q] ?? 'BLANK'),
      })),
      answerKeyMap: gradingMap,
      examGraceQuestions: new Set(examGraceQuestions),
    });

    commitScoredRecord({
      exam,
      result: {
        ...evalSummary,
        detectedCount: pendingReview.detectedCount,
        sheetNotes: '',
        scanDurationMs: pendingReview.scanDurationMs,
        detectedRollNumber: payload.rollNumber || null,
        detectedClassSection: payload.classSectionLabel ?? null,
        detectedSetCode: payload.questionSetCode,
      },
      studentName: payload.studentName,
      rollNumber: payload.rollNumber,
      setCode: payload.questionSetCode,
      classSectionId: payload.classSectionId,
      classSectionLabel: payload.classSectionLabel,
      rosterMatchStatus: payload.rosterMatchStatus,
      scanDurationMs: pendingReview.scanDurationMs,
    });
    setPendingReview(null);
  };

  const handleViewfinderConfirm = (payload: ViewfinderCapturePayload) => {
    const mode = viewfinderMode;
    setViewfinderMode(null);
    if (mode === 'master') {
      void processMasterKeySheet(
        payload.imageDataUrl,
        payload.manualNormalizedCorners,
        payload.precomputedOptical
      );
    } else if (mode === 'student') {
      void evaluateStudentSheet(
        payload.imageDataUrl,
        payload.fileName,
        payload.manualNormalizedCorners,
        payload.precomputedOptical
      );
    }
  };

  const handleMasterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) void processMasterKeySheet(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleStudentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) void evaluateStudentSheet(dataUrl, file.name);
    };
    reader.readAsDataURL(file);
  };

  // Inline record edits (Name, Roll, Answer override, Grace mark, Delete)
  const handleRecordMetaEdit = (
    recordId: string,
    patch: { studentName?: string; rollNumber?: string }
  ) => {
    let updated: OmrBatchRecord | null = null;
    setBatchRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        let nextName = patch.studentName ?? rec.studentName;
        const nextRoll = patch.rollNumber ?? rec.rollNumber;
        let matchStatus = rec.rosterMatchStatus;
        let classSectionId = rec.classSectionId;
        let classSectionLabel = rec.classSectionLabel;

        if (patch.rollNumber !== undefined && patch.studentName === undefined) {
          const lookup = lookupStudentInRosters({
            rosters,
            rollNumber: nextRoll,
            preferredClassSectionId: rec.classSectionId || activeClass?.id || null,
          });
          if (lookup.matched && lookup.student && lookup.classSection) {
            nextName = lookup.student.name;
            classSectionId = lookup.classSection.id;
            classSectionLabel = formatClassSectionLabel(lookup.classSection);
            matchStatus = 'MATCHED';
          } else {
            matchStatus = nextRoll.trim() ? 'UNMAPPED' : 'MANUAL';
          }
        }

        updated = {
          ...rec,
          studentName: nextName,
          rollNumber: nextRoll,
          classSectionId,
          classSectionLabel,
          rosterMatchStatus: matchStatus,
        };
        return updated;
      })
    );

    if (user?.uid && updated) {
      const snap = updated;
      const existing = metaSyncTimersRef.current.get(recordId);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        void updateOmrResultMetaInFirestore(user.uid, snap).catch(() => undefined);
      }, 450);
      metaSyncTimersRef.current.set(recordId, timer);
    }
  };

  const syncUpdatedOmrRecord = (rec: OmrBatchRecord) => {
    const marksObtained = Math.round(
      Math.max(
        0,
        (rec.result.correctCount + (rec.result.graceCount ?? 0)) * marksPerQuestion -
          (rec.result.incorrectCount + (rec.result.invalidMultipleCount ?? 0)) * negativeMarks
      ) * 100
    ) / 100;
    const maxMarks =
      Math.round((rec.result.totalQuestions || expectedQuestions) * marksPerQuestion * 100) / 100;

    if (user?.uid) {
      void updateOmrResultScoreInFirestore(user.uid, rec, examTitle || 'OMR Exam').catch(
        () => undefined
      );
    }
    void saveUnifiedEvaluationResult({
      id: rec.id,
      schoolId: rec.schoolId || schoolId,
      studentUid: rec.studentUid || rec.userId || rec.rollNumber || rec.id,
      userId: rec.userId,
      rollNo: rec.rollNumber,
      studentName: rec.studentName,
      class: rec.className || activeClass?.className || 'Class',
      section: rec.section || activeClass?.section || 'A',
      classSectionId: rec.classSectionId || activeClass?.id || '',
      subject: rec.subject || examSubject.trim() || 'General',
      examId: rec.examId || activeExamId || 'exam',
      examTitle: rec.examTitle || examTitle || 'OMR Exam',
      type: 'OMR',
      marksObtained,
      maxMarks,
      timestamp: new Date().toISOString(),
    }).catch(() => undefined);
  };

  const handleOverrideAnswer = (
    recordId: string,
    questionNumber: number,
    nextChoice: StrictMarkedChoice
  ) => {
    let updated: OmrBatchRecord | null = null;
    setBatchRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        const nextResult = retallyOmrResult(
          rec.result,
          answerKeyMap,
          new Set(examGraceQuestions),
          { overrideQuestion: { questionNumber, nextChoice } }
        );
        updated = { ...rec, result: nextResult };
        return updated;
      })
    );
    if (updated) syncUpdatedOmrRecord(updated);
  };

  const handleToggleStudentGrace = (recordId: string, questionNumber: number) => {
    let updated: OmrBatchRecord | null = null;
    setBatchRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        const nextResult = retallyOmrResult(
          rec.result,
          answerKeyMap,
          new Set(examGraceQuestions),
          { toggleStudentGraceQuestion: questionNumber }
        );
        updated = { ...rec, result: nextResult };
        return updated;
      })
    );
    if (updated) syncUpdatedOmrRecord(updated);
  };

  const handleDeleteRecord = (recordId: string) => {
    setBatchRecords((prev) => prev.filter((r) => r.id !== recordId));
    if (expandedRecordId === recordId) setExpandedRecordId(null);
    if (lastScanned?.recordId === recordId) setLastScanned(null);
    if (user?.uid) {
      void deleteOmrResultFromFirestore(user.uid, recordId).catch(() => undefined);
    }
  };

  const parseGraceQuestionsText = (raw: string, maxQ: number): number[] => {
    const out = new Set<number>();
    const tokens = raw.split(/[,;\s]+/).map((t) => t.trim()).filter(Boolean);
    for (const token of tokens) {
      const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (rangeMatch) {
        const start = Math.max(1, Math.min(maxQ, Number(rangeMatch[1])));
        const end = Math.max(1, Math.min(maxQ, Number(rangeMatch[2])));
        const lo = Math.min(start, end);
        const hi = Math.max(start, end);
        for (let q = lo; q <= hi; q++) out.add(q);
      } else if (/^\d+$/.test(token)) {
        const n = Number(token);
        if (n >= 1 && n <= maxQ) out.add(n);
      }
    }
    return Array.from(out).sort((a, b) => a - b);
  };

  const applyExamGraceQuestions = (nextGrace: number[], announce = false) => {
    setExamGraceQuestions(nextGrace);
    setGraceInputText(nextGrace.join(', '));
    persistActiveExamPatch({ examGraceQuestions: nextGrace }, { allowWhenLocked: true });
    const nextGraceSet = new Set(nextGrace);
    const updatedToSync: OmrBatchRecord[] = [];
    setBatchRecords((prev) =>
      prev.map((rec) => {
        if (activeExamId && rec.examId && rec.examId !== activeExamId) return rec;
        const resolved = activeExam
          ? resolveAnswerKeyForSet(activeExam, rec.questionSetCode)
          : null;
        const kMap = resolved && resolved.keyMap.size > 0 ? resolved.keyMap : answerKeyMap;
        const nextResult = retallyOmrResult(rec.result, kMap, nextGraceSet);
        const updated = { ...rec, result: nextResult };
        updatedToSync.push(updated);
        return updated;
      })
    );
    if (user?.uid && updatedToSync.length > 0) {
      updatedToSync.forEach((rec) => {
        void updateOmrResultScoreInFirestore(user.uid, rec, examTitle || 'OMR Exam').catch(
          () => undefined
        );
      });
    }
    if (announce) {
      setNotice({
        tone: 'ok',
        text:
          nextGrace.length > 0
            ? isOr
              ? `ଗ୍ରେସ୍ ମାର୍କ ଲାଗୁ ହେଲା: ${nextGrace.map((q) => `Q${q}`).join(', ')}`
              : `Grace marks applied to: ${nextGrace.map((q) => `Q${q}`).join(', ')}`
            : isOr
            ? 'ସମସ୍ତ ଗ୍ରେସ୍ ମାର୍କ ହଟାଗଲା।'
            : 'All grace marks cleared.',
      });
    }
  };

  const handleClearAllResults = () => {
    const ids = examScopedRecords.map((r) => r.id);
    const idSet = new Set(ids);
    setBatchRecords((prev) => prev.filter((r) => !idSet.has(r.id)));
    setLastScanned(null);
    setExpandedRecordId(null);
    setConfirmClearAll(false);
    if (user?.uid && ids.length > 0) {
      void clearAllOmrResultsFromFirestore(user.uid, ids).catch(() => undefined);
    }
  };

  const handleExportCsv = () => {
    if (examScopedRecords.length === 0) return;
    exportOmrResultsToCsv(examScopedRecords, {
      examTitle: examTitle || activeExam?.name || 'OMR Results',
      subject: examSubject || activeExam?.subject,
      section: activeExam?.section,
      examDate,
      marksPerQuestion,
      negativeMarks,
      includeSetCode: useSetCodes,
    });
  };

  const handleExportExcel = () => {
    if (examScopedRecords.length === 0) return;
    const keysBySet: Partial<Record<OmrSetCode, Map<number, string>>> = {};
    for (const code of OMR_SET_CODES) {
      const m = parseAnswerKeyToMap(answerKeysBySet[code] || '', 100);
      if (m.size > 0) keysBySet[code] = m;
    }
    exportOmrBatchToExcel(
      examScopedRecords,
      examTitle || activeExam?.name || 'OMR Results',
      answerKeyMap,
      {
        examDate,
        answerKeysBySet: useSetCodes ? keysBySet : undefined,
      }
    );
  };

  const handleExportPdf = () => {
    if (examScopedRecords.length === 0) return;
    exportOmrResultsPdf(
      examScopedRecords,
      examTitle || activeExam?.name || 'OMR Results',
      examDate
    );
  };

  const getRecordsForExam = (examId: string) =>
    batchRecords.filter((r) => r.examId === examId);

  const handleExportExamCsv = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    const recs = getRecordsForExam(examId);
    if (!target || recs.length === 0) return;
    exportOmrResultsToCsv(recs, {
      examTitle: target.name || 'OMR Results',
      subject: target.subject,
      section: target.section,
      examDate: target.examDate,
      marksPerQuestion: target.marksPerQuestion,
      negativeMarks: target.negativeMarks,
      includeSetCode: Boolean(target.useSetCodes),
    });
  };

  const handleExportExamExcel = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    const recs = getRecordsForExam(examId);
    if (!target || recs.length === 0) return;
    const keysBySet: Partial<Record<OmrSetCode, Map<number, string>>> = {};
    for (const code of OMR_SET_CODES) {
      const m = parseAnswerKeyToMap(target.answerKeys?.[code] || '', 100);
      if (m.size > 0) keysBySet[code] = m;
    }
    const primaryKeyMap =
      keysBySet[target.activeSetCode] ||
      keysBySet.A ||
      parseAnswerKeyToMap(target.answerKeys?.[target.activeSetCode] || '', 100);
    exportOmrBatchToExcel(recs, target.name || 'OMR Results', primaryKeyMap, {
      examDate: target.examDate,
      answerKeysBySet: target.useSetCodes ? keysBySet : undefined,
    });
  };

  const handleExportExamPdf = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    const recs = getRecordsForExam(examId);
    if (!target || recs.length === 0) return;
    exportOmrResultsPdf(recs, target.name || 'OMR Results', target.examDate);
  };

  const historyReviewExam = useMemo(
    () =>
      historyReviewExamId
        ? exams.find((e) => e.id === historyReviewExamId) ?? null
        : exams[0] ?? null,
    [exams, historyReviewExamId]
  );

  const historyReviewRanked = useMemo(() => {
    if (!historyReviewExam) return [];
    const recs = batchRecords.filter((r) => r.examId === historyReviewExam.id);
    return computeRankedOmrRecords(
      recs,
      historyReviewExam.marksPerQuestion,
      historyReviewExam.negativeMarks
    );
  }, [batchRecords, historyReviewExam]);

  const steps: Array<{ id: WorkflowStep; label: string; icon: typeof SlidersHorizontal }> = [
    {
      id: 'setup',
      label: isOr ? '1. ସେଟଅପ୍' : '1. Setup',
      icon: SlidersHorizontal,
    },
    {
      id: 'scan',
      label: isOr ? '2. ସ୍କାନ୍' : '2. Scan',
      icon: ScanLine,
    },
    {
      id: 'results',
      label: isOr ? '3. ଫଳାଫଳ' : '3. Results',
      icon: BarChart3,
    },
    {
      id: 'history',
      label: isOr ? '4. ଇତିହାସ' : '4. Exam History',
      icon: History,
    },
  ];

  const isMcqInputValid = useMemo(() => {
    const raw = expectedQuestionsInput.trim();
    const num = Number(raw);
    return raw !== '' && Number.isInteger(num) && num >= 1 && num <= 100;
  }, [expectedQuestionsInput]);

  const effectiveTargetQ = isMcqInputValid ? Number(expectedQuestionsInput) : expectedQuestions;

  const activeKeyFilledCount = useMemo(
    () => countValidAnswersForSet(answerKeysBySet[activeSetCode] || '', effectiveTargetQ),
    [answerKeysBySet, activeSetCode, effectiveTargetQ]
  );

  const isActiveKeyComplete = activeKeyFilledCount >= effectiveTargetQ;
  const isActiveKeyLocked =
    savedKeySets.includes(activeSetCode) && !dirtyKeySets.includes(activeSetCode);
  const isActiveKeySaved = isActiveKeyComplete && isActiveKeyLocked;

  const isSetupComplete = examTitle.trim().length > 0 && isMcqInputValid;
  const isSetupSaved = Boolean(activeExamId) && isExamLocked && !isExamDirty && isSetupComplete;

  // Strict 2-gate unlock: Scan Now stays disabled until BOTH Exam Setup AND active set's Master Key are saved
  const isScanReady = isSetupSaved && isActiveKeySaved;

  const scanLockReason = useMemo(() => {
    const setLabel = useSetCodes ? `Set ${activeSetCode}` : 'Master Key';
    if (!examTitle.trim()) {
      return isOr
        ? 'ପ୍ରଥମେ ପରୀକ୍ଷାର ନାମ ଲେଖନ୍ତୁ ଓ "Save Exam" ଦବାନ୍ତୁ।'
        : 'Enter an Exam Name and click "Save Exam" first.';
    }
    if (!isMcqInputValid) {
      return isOr
        ? '1 ରୁ 100 ମଧ୍ୟରେ ସଠିକ୍ MCQ Count ଦିଅନ୍ତୁ ଓ "Save Exam" ଦବାନ୍ତୁ।'
        : 'Enter a valid MCQ Count (1–100) and click "Save Exam" first.';
    }
    if (!isSetupSaved) {
      return isOr
        ? 'ସ୍କାନ୍ ଖୋଲିବା ପୂର୍ବରୁ ପ୍ରଥମେ Setup ତଳେ ଥିବା "Save Exam" ବଟନ୍ ଦବାନ୍ତୁ।'
        : 'Click "Save Exam" in Setup first to save and lock exam parameters.';
    }
    if (!isActiveKeyComplete) {
      return isOr
        ? `${setLabel} ର Master Key ପୂରଣ କରନ୍ତୁ (${activeKeyFilledCount}/${effectiveTargetQ}) ଓ "Save Master Key" ଦବାନ୍ତୁ।`
        : `Complete the Master Key for ${setLabel} (${activeKeyFilledCount}/${effectiveTargetQ}) and click "Save Master Key".`;
    }
    if (!isActiveKeySaved) {
      return isOr
        ? `"Scan Now" ଖୋଲିବା ପାଇଁ ${setLabel} ତଳେ ଥିବା "Save Master Key" ବଟନ୍ ଦବାନ୍ତୁ।`
        : `Click "Save Master Key" for ${setLabel} to unlock "Scan Now".`;
    }
    return '';
  }, [
    examTitle,
    isMcqInputValid,
    isSetupSaved,
    isActiveKeyComplete,
    isActiveKeySaved,
    activeKeyFilledCount,
    effectiveTargetQ,
    useSetCodes,
    activeSetCode,
    isOr,
  ]);

  const activeExamSummary = [
    examTitle.trim() || activeExam?.name || (isOr ? 'ନୂଆ ପରୀକ୍ଷା' : 'Untitled Exam'),
    examSubject.trim() || activeExam?.subject || '',
    activeClass ? formatClassSectionLabel(activeClass) : '',
    `${expectedQuestions} MCQs`,
    enabledSetCodes.length > 0 ? `Set ${enabledSetCodes.join(',')}` : 'Set Blank',
    `${minPossibleMarks}–${maxPossibleMarks} marks`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="w-full space-y-4 sm:space-y-5 pb-10">
      {/* Device-Native Bold-Bordered Full-Width Header Card */}
      <div className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl px-4 sm:px-6 pt-4 pb-0">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 break-words">
              {isOr ? 'OMR ମୂଲ୍ୟାଙ୍କନ' : 'OMR Evaluator'}
            </h2>
            {step !== 'scan' && (
              <p className="text-xs sm:text-sm text-slate-600 mt-1 break-words leading-relaxed">
                {activeExamSummary}
              </p>
            )}
          </div>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  flushPendingExamSync();
                  void signOut();
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer min-h-[40px]"
              >
                <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="break-all">{user.email?.split('@')[0] || 'Synced'}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signIn()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer min-h-[40px]"
              >
                <LogIn className="w-4 h-4 text-slate-600 shrink-0" />
                <span>{isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Sign in to sync'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Point Horizontal Boxed Navigation Bar */}
        <nav
          aria-label="OMR Workflow Steps"
          className="grid grid-cols-4 gap-1.5 sm:gap-3 pt-2 pb-4 border-t border-slate-100"
        >
          {steps.map((item) => {
            const StepIcon = item.icon;
            const isCurrent = step === item.id;
            const isScanTabLocked = item.id === 'scan' && !isScanReady;
            return (
              <button
                key={item.id}
                type="button"
                aria-disabled={isScanTabLocked}
                onClick={() => {
                  if (isScanTabLocked) {
                    setNotice({
                      tone: 'err',
                      text: scanLockReason,
                    });
                    setStep('setup');
                    return;
                  }
                  flushPendingExamSync();
                  setStep(item.id);
                }}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-2xl border-2 px-1.5 sm:px-3.5 py-2.5 sm:py-3 text-[11px] sm:text-sm font-extrabold leading-tight text-center transition active:scale-[0.98] min-h-[56px] ${
                  isCurrent
                    ? 'bg-indigo-700 border-indigo-900 text-white shadow-md shadow-indigo-900/20 cursor-pointer'
                    : isScanTabLocked
                    ? 'bg-slate-100 border-slate-300 text-slate-500 cursor-not-allowed opacity-85'
                    : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-indigo-300 hover:bg-indigo-50/60 shadow-2xs cursor-pointer'
                }`}
              >
                {isScanTabLocked ? (
                  <Lock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-slate-500" strokeWidth={2.4} />
                ) : (
                  <StepIcon
                    className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${
                      isCurrent ? 'text-white' : 'text-indigo-700'
                    }`}
                    strokeWidth={2.4}
                  />
                )}
                <span className="break-words">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Transient feedback notice */}
      {notice && (
        <div
          className={`w-full flex items-center justify-between gap-3 border-b sm:border sm:rounded-xl px-4 sm:px-5 py-3 text-sm font-medium ${
            notice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span className="break-words">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-2 hover:opacity-70 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hidden inputs for file uploads */}
      <input
        ref={masterUploadRef}
        type="file"
        accept="image/*"
        onChange={handleMasterUpload}
        className="hidden"
      />
      <input
        ref={studentUploadRef}
        type="file"
        accept="image/*"
        onChange={handleStudentUpload}
        className="hidden"
      />
      <input
        ref={keyFileUploadRef}
        type="file"
        accept=".txt,.csv,.json"
        onChange={handleKeyFileUpload}
        className="hidden"
      />

      {/* ============================================================
          STEP 1: DISTINCT BOLD-BORDERED CARDS
          Card 1: OMR Setup | Card 2: Master Answer Key | Card 3: Grace Marks
      ============================================================ */}
      {step === 'setup' && (
        <div className="w-full space-y-4 sm:space-y-5">
          {/* Card 1: OMR Setup */}
          <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl divide-y-2 divide-slate-200 overflow-hidden">
            {/* Native Header */}
            <div className="px-4 sm:px-6 py-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {isOr ? '1. OMR ସେଟଅପ୍' : '1. OMR Setup'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 break-words">
                  {isOr
                    ? 'ବିଷୟ, ପ୍ରଶ୍ନ ସଂଖ୍ୟା (1–100), Set Code (A–D କିମ୍ବା ଖାଲି) ଓ ଛାତ୍ର ତାଲିକା।'
                    : 'Subject, question count (1–100), marks range, Set Codes (A–D or Blank), and roster.'}
                </p>
              </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  flushPendingExamSync();
                  const fresh: OmrExam = {
                    id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    name: isOr ? `ନୂଆ ପରୀକ୍ଷା (${getTodayIsoDate()})` : `New Exam (${getTodayIsoDate()})`,
                    examDate: getTodayIsoDate(),
                    classSectionId: activeClass?.id || '',
                    classSectionLabel: activeClass ? formatClassSectionLabel(activeClass) : '',
                    questionCount: 20,
                    marksPerQuestion: 1,
                    negativeMarks: 0,
                    rollDigits: activeClass ? clampRollDigits(activeClass.rollDigits) : 2,
                    enabledSetCodes: [],
                    useSetCodes: false,
                    activeSetCode: 'A',
                    answerKeys: { A: '', B: '', C: '', D: '' },
                    examGraceQuestions: [],
                    savedKeySets: [],
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
                  const nextList = [fresh, ...examsRef.current];
                  examsRef.current = nextList;
                  setExams(nextList);
                  applyExamToForm(fresh);
                  if (userUidRef.current) {
                    void saveOmrExamToFirestore(userUidRef.current, fresh).catch(() => undefined);
                  }
                  setNotice({
                    tone: 'ok',
                    text: isOr ? 'ନୂଆ ପରୀକ୍ଷା ତିଆରି ହେଲା।' : 'Created a new exam record without overwriting past exams.',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white px-3.5 py-2.5 text-xs sm:text-sm font-bold cursor-pointer min-h-[44px] shadow-xs"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ନୂଆ ପରୀକ୍ଷା' : 'New Exam'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  flushPendingExamSync();
                  setShowPrintPanel(true);
                  setShowRosterDrawer(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer min-h-[44px]"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'OMR ପ୍ରିଣ୍ଟ' : 'Print Sheet'}</span>
              </button>
            </div>
          </div>

          {/* Compact 4-Box Setup Grid — All Core Controls Visible in One Glance */}
          <fieldset
            disabled={isExamLocked}
            className={`m-0 border-0 p-3 sm:p-4 min-w-0 ${isExamLocked ? 'opacity-85' : ''}`}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
              {/* Box 1: Exam Details */}
              <div className="rounded-xl border-2 border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    {isOr ? 'ପରୀକ୍ଷା ବିବରଣୀ' : 'Exam Details'}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ପରୀକ୍ଷାର ନାମ' : 'Exam Name'}
                  </label>
                  <input
                    type="text"
                    value={examTitle}
                    onChange={(e) => {
                      setExamTitle(e.target.value);
                      persistActiveExamPatch({ name: e.target.value });
                    }}
                    placeholder={isOr ? 'ଉଦା: Unit Test 1' : 'e.g., Unit Test 1'}
                    className="w-full rounded-lg border-2 border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[42px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ବିଷୟ' : 'Subject'}
                    </label>
                    <input
                      type="text"
                      value={examSubject}
                      onChange={(e) => {
                        setExamSubject(e.target.value);
                        persistActiveExamPatch({ subject: e.target.value || undefined });
                      }}
                      placeholder={isOr ? 'ବିଜ୍ଞାନ' : 'Science'}
                      className="w-full rounded-lg border-2 border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ତାରିଖ' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={examDate}
                      onChange={(e) => {
                        setExamDate(e.target.value);
                        persistActiveExamPatch({ examDate: normalizeExamDate(e.target.value) });
                      }}
                      className="w-full rounded-lg border-2 border-slate-300 bg-white px-2 py-2 font-mono tabular-nums text-xs text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[42px]"
                    />
                  </div>
                </div>
              </div>

              {/* Box 2: MCQ Count & Marks (Direct Text Entry — Zero Slider / Zero Drift) */}
              <div className="rounded-xl border-2 border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    {isOr ? 'ପ୍ରଶ୍ନ ଓ ନମ୍ବର' : 'MCQ Count & Marks'}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums font-bold text-indigo-800">
                    {minPossibleMarks}–{maxPossibleMarks} pts
                  </span>
                </div>
                <div>
                  <label
                    htmlFor="omr-mcq-count-input"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    {isOr ? 'ପ୍ରଶ୍ନ ସଂଖ୍ୟା (1–100)' : 'MCQ Count (1–100)'}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="omr-mcq-count-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={expectedQuestionsInput}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '').slice(0, 3);
                        setExpectedQuestionsInput(raw);
                        if (raw === '' || raw === '0') return;
                        const parsed = Number(raw);
                        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100) {
                          setExpectedQuestions(parsed);
                          persistActiveExamPatch({ questionCount: parsed });
                        }
                      }}
                      onBlur={() => {
                        const parsed = Number(expectedQuestionsInput);
                        if (
                          expectedQuestionsInput.trim() === '' ||
                          !Number.isFinite(parsed) ||
                          parsed < 1
                        ) {
                          setExpectedQuestionsInput(String(expectedQuestions));
                          return;
                        }
                        const clamped = clampExamQuestionCount(parsed);
                        setExpectedQuestions(clamped);
                        setExpectedQuestionsInput(String(clamped));
                        persistActiveExamPatch({ questionCount: clamped });
                      }}
                      placeholder="1–100"
                      className="w-full rounded-lg border-2 border-slate-300 bg-white pl-3 pr-9 py-2 font-mono tabular-nums text-base font-extrabold text-slate-900 focus:border-emerald-700 focus:outline-none min-h-[42px]"
                    />
                    {expectedQuestionsInput !== '' && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpectedQuestionsInput('');
                          const el = document.getElementById('omr-mcq-count-input');
                          if (el instanceof HTMLInputElement) el.focus();
                        }}
                        aria-label={isOr ? 'ପ୍ରଶ୍ନ ସଂଖ୍ୟା ସଫା କରନ୍ତୁ' : 'Clear MCQ count'}
                        className="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {(expectedQuestionsInput === '' ||
                    Number(expectedQuestionsInput) < 1 ||
                    Number(expectedQuestionsInput) > 100) && (
                    <p className="mt-1 text-[11px] font-semibold text-amber-700">
                      {isOr ? '1 ରୁ 100 ମଧ୍ୟରେ ଲେଖନ୍ତୁ।' : 'Enter a value between 1 and 100.'}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ସଠିକ୍ (+)' : 'Marks / Q (+)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={marksPerQInput}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9.]/g, '');
                        setMarksPerQInput(raw);
                        if (raw === '' || raw.endsWith('.')) return;
                        const num = Number(raw);
                        if (Number.isFinite(num) && num >= 0.25 && num <= 10) {
                          const next = clampMarksPerQuestion(num);
                          setMarksPerQuestion(next);
                          persistActiveExamPatch({ marksPerQuestion: next });
                        }
                      }}
                      onBlur={() => {
                        const num = Number(marksPerQInput);
                        if (marksPerQInput.trim() === '' || !Number.isFinite(num) || num <= 0) {
                          setMarksPerQInput(String(marksPerQuestion));
                          return;
                        }
                        const next = clampMarksPerQuestion(num);
                        setMarksPerQuestion(next);
                        setMarksPerQInput(String(next));
                        persistActiveExamPatch({ marksPerQuestion: next });
                      }}
                      className="w-full rounded-lg border-2 border-slate-300 bg-white px-2.5 py-2 font-mono tabular-nums text-sm font-bold text-slate-900 focus:border-emerald-700 focus:outline-none min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ଭୁଲ୍ କଟା (-)' : 'Wrong (-)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      disabled={!negativeEnabled}
                      value={negativeEnabled ? negativeMarksInput : '0'}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9.]/g, '');
                        setNegativeMarksInput(raw);
                        if (raw === '' || raw.endsWith('.')) return;
                        const num = Number(raw);
                        if (Number.isFinite(num) && num >= 0 && num <= 5) {
                          const next = clampNegativeMarks(num);
                          setNegativeMarks(next);
                          persistActiveExamPatch({ negativeMarks: next });
                        }
                      }}
                      onBlur={() => {
                        const num = Number(negativeMarksInput);
                        if (negativeMarksInput.trim() === '' || !Number.isFinite(num) || num < 0) {
                          setNegativeMarksInput(String(negativeMarks));
                          return;
                        }
                        const next = clampNegativeMarks(num);
                        setNegativeMarks(next);
                        setNegativeMarksInput(String(next));
                        setNegativeEnabled(next > 0);
                        persistActiveExamPatch({ negativeMarks: next });
                      }}
                      className="w-full rounded-lg border-2 border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-400 px-2.5 py-2 font-mono tabular-nums text-sm font-bold text-slate-900 focus:border-emerald-700 focus:outline-none min-h-[42px]"
                    />
                  </div>
                </div>
              </div>

              {/* Box 3: Set Codes (Checkboxes) */}
              <div className="rounded-xl border-2 border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    {isOr ? 'Set Codes' : 'Set Codes'}
                  </span>
                  <span className="text-[11px] font-mono font-bold text-slate-600">
                    {enabledSetCodes.length === 0
                      ? isOr
                        ? 'ଖାଲି'
                        : 'Blank'
                      : enabledSetCodes.join(', ')}
                  </span>
                </div>
                <label
                  className={`flex items-center gap-2.5 rounded-lg border-2 px-3 py-2 cursor-pointer transition min-h-[42px] ${
                    enabledSetCodes.length === 0
                      ? 'border-slate-900 bg-white text-slate-950 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={enabledSetCodes.length === 0}
                    onChange={() => {
                      setEnabledSetCodes([]);
                      setActiveSetCode('A');
                      persistActiveExamPatch({
                        enabledSetCodes: [],
                        useSetCodes: false,
                        activeSetCode: 'A',
                      });
                    }}
                    className="h-4 w-4 accent-slate-900 cursor-pointer shrink-0"
                  />
                  <span className="text-xs sm:text-sm font-bold">
                    {isOr ? 'ଖାଲି (No Set Code)' : 'Blank (No Set Code)'}
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {OMR_SET_CODES.map((code) => {
                    const active = enabledSetCodes.includes(code);
                    return (
                      <label
                        key={code}
                        className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2 cursor-pointer transition min-h-[42px] ${
                          active
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => {
                            const next = active
                              ? enabledSetCodes.filter((c) => c !== code)
                              : OMR_SET_CODES.filter(
                                  (c) => c === code || enabledSetCodes.includes(c)
                                );
                            const nextActive = next.includes(activeSetCode)
                              ? activeSetCode
                              : next[0] ?? 'A';
                            setEnabledSetCodes(next);
                            setActiveSetCode(nextActive);
                            persistActiveExamPatch({
                              enabledSetCodes: next,
                              useSetCodes: next.length > 0,
                              activeSetCode: nextActive,
                            });
                          }}
                          className="h-4 w-4 accent-emerald-700 cursor-pointer shrink-0"
                        />
                        <span className="text-sm font-mono font-extrabold">Set {code}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Box 4: Roster & Field Toggles */}
              <div className="rounded-xl border-2 border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    {isOr ? 'ତାଲିକା ଓ ବିକଳ୍ପ' : 'Roster & Toggles'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPrintPanel(false);
                      dispatchOpenMasterRosterTab();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>{isOr ? 'ମାଷ୍ଟର ରୋଷ୍ଟର୍' : 'Master Roster'}</span>
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeClass?.id)}
                    onChange={(e) => {
                      if (!e.target.checked) {
                        setActiveClassId('');
                        persistActiveExamPatch({
                          classSectionId: '',
                          classSectionLabel: '',
                        });
                      } else if (rosters[0]) {
                        const chosen = rosters[0];
                        setActiveClassId(chosen.id);
                        setRollDigits(chosen.rollDigits);
                        persistActiveExamPatch({
                          classSectionId: chosen.id,
                          classSectionLabel: formatClassSectionLabel(chosen),
                          rollDigits: chosen.rollDigits,
                        });
                      } else {
                        dispatchOpenMasterRosterTab();
                      }
                    }}
                    className="h-4 w-4 accent-indigo-700 cursor-pointer shrink-0"
                  />
                  <span>{isOr ? 'ଶ୍ରେଣୀ ତାଲିକା ସଂଯୋଗ' : 'Link Class Roster'}</span>
                </label>

                <select
                  value={activeClass?.id || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setActiveClassId(nextId);
                    const chosen = rosters.find((r) => r.id === nextId);
                    if (chosen) {
                      setRollDigits(chosen.rollDigits);
                      persistActiveExamPatch({
                        classSectionId: chosen.id,
                        classSectionLabel: formatClassSectionLabel(chosen),
                        rollDigits: chosen.rollDigits,
                      });
                    } else {
                      persistActiveExamPatch({
                        classSectionId: '',
                        classSectionLabel: '',
                      });
                    }
                  }}
                  className="w-full rounded-lg border-2 border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none min-h-[40px]"
                >
                  <option value="">
                    {rosters.length === 0
                      ? isOr
                        ? 'କୌଣସି ତାଲିକା ନାହିଁ'
                        : 'No roster linked'
                      : isOr
                      ? 'ଶ୍ରେଣୀ ଚୟନ କରନ୍ତୁ'
                      : 'Select class roster'}
                  </option>
                  {rosters.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {formatClassSectionLabel(cls)} ({cls.students.length})
                    </option>
                  ))}
                </select>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-xs font-bold text-slate-700 shrink-0">
                    {isOr ? 'ରୋଲ୍ ଅଙ୍କ:' : 'Roll Digits:'}
                  </span>
                  <div className="grid grid-cols-4 gap-1 flex-1 max-w-[168px]">
                    {ROLL_DIGIT_CHOICES.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setRollDigits(d);
                          persistActiveExamPatch({ rollDigits: d });
                        }}
                        className={`rounded-md border-2 py-1 text-xs font-mono tabular-nums font-extrabold cursor-pointer transition min-h-[32px] ${
                          rollDigits === d
                            ? 'border-indigo-700 bg-indigo-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <label
                  className={`flex items-center gap-2 rounded-lg border-2 px-2.5 py-1.5 cursor-pointer transition min-h-[36px] ${
                    negativeEnabled
                      ? 'border-amber-500 bg-amber-50 text-amber-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={negativeEnabled}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setNegativeEnabled(checked);
                      if (!checked) {
                        setNegativeMarks(0);
                        setNegativeMarksInput('0');
                        persistActiveExamPatch({ negativeMarks: 0 });
                      } else if (negativeMarks === 0) {
                        setNegativeMarks(0.25);
                        setNegativeMarksInput('0.25');
                        persistActiveExamPatch({ negativeMarks: 0.25 });
                      }
                    }}
                    className="h-4 w-4 accent-amber-600 cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-bold">
                    {isOr ? 'ଭୁଲ୍ କଟା ମାର୍କ୍ (−) ଚାଲୁ କରନ୍ତୁ' : 'Enable Negative Marking (−)'}
                  </span>
                </label>
              </div>
            </div>
          </fieldset>

          {/* Gate 1: Explicit Save Exam Setup Bar at Bottom of Setup Boxed-Card Grid */}
          <div
            className={`px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
              isSetupSaved
                ? 'bg-emerald-50 border-t-2 border-emerald-700'
                : 'bg-slate-50 border-t-2 border-slate-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {isSetupSaved ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p
                  className={`text-sm font-extrabold break-words ${
                    isSetupSaved ? 'text-emerald-950' : 'text-slate-900'
                  }`}
                >
                  {isSetupSaved
                    ? saveBanner ||
                      (isOr ? 'ପରୀକ୍ଷା Setup ସେଭ୍ ଓ ଲକ୍ ଅଛି' : 'Exam Setup Saved & Locked')
                    : isOr
                    ? 'ପ୍ରଥମେ Setup ସେଭ୍ କରିବାକୁ "Save Exam" ଦବାନ୍ତୁ'
                    : 'Save Exam Setup First (Master Keys can be saved separately below)'}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5 break-words">
                  {isOr ? 'Setup:' : 'Exam Setup:'}{' '}
                  <span className={isSetupSaved ? 'text-emerald-800 font-bold' : 'text-amber-800 font-bold'}>
                    {isSetupSaved ? (isOr ? 'ସେଭ୍ ✓' : 'Saved ✓') : isOr ? 'ବାକି' : 'Save required'}
                  </span>
                  {' · '}
                  {useSetCodes ? `Master Key (Set ${activeSetCode}):` : 'Master Key:'}{' '}
                  <span className={isActiveKeySaved ? 'text-emerald-800 font-bold' : 'text-amber-800 font-bold'}>
                    {isActiveKeySaved
                      ? isOr
                        ? 'ସେଭ୍ ✓'
                        : 'Saved ✓'
                      : `${activeKeyFilledCount}/${effectiveTargetQ}`}
                  </span>
                  {activeExamId ? ` · ID ${activeExamId.slice(-8)}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isSetupSaved ? (
                <button
                  type="button"
                  onClick={handleUnlockForEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-white hover:bg-slate-100 px-4 py-2.5 text-sm font-extrabold text-slate-900 cursor-pointer min-h-[46px]"
                >
                  <Edit3 className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'Setup ଏଡିଟ୍' : 'Edit Setup'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingExam}
                  onClick={() => void handleSaveExam()}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-indigo-950 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm cursor-pointer min-h-[48px]"
                >
                  {savingExam ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Save className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {savingExam
                      ? isOr
                        ? 'ସେଭ୍ ହେଉଛି...'
                        : 'Saving...'
                      : isOr
                      ? 'Save Exam'
                      : 'Save Exam'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Linked Class Roster inline editor (strictly sorted by roll number, persisted to Master School Setup) */}
          {activeClass && (
            <OmrInlineRosterPanel
              lang={lang}
              activeClass={activeClass}
              onSaveClassStudents={handleSaveClassStudents}
              onOpenMasterSetup={() => {
                setShowPrintPanel(false);
                dispatchOpenMasterRosterTab();
              }}
            />
          )}

          {/* Exam History moved to dedicated Step 4 ('history') workspace */}
          </section>

          {/* Card 2: Answer Key & Master Key Scan */}
          <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl overflow-hidden divide-y-2 divide-slate-200">
            <div className="px-4 sm:px-6 py-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{isOr ? '2. Answer Key ଓ Master Key ସ୍କାନ୍' : '2. Answer Key & Master Key Scan'}</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 font-mono tabular-nums">
                  {answerKeyMap.size} / {expectedQuestions}{' '}
                  {isOr ? 'ଟି ଉତ୍ତର ପୂରଣ ହୋଇଛି' : 'answers saved'}
                  {useSetCodes ? ` · Set ${activeSetCode}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isActiveKeyLocked ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                    <span>
                      {useSetCodes
                        ? isOr
                          ? `Set ${activeSetCode} ସେଭ୍ ଅଛି`
                          : `Set ${activeSetCode} Key Saved`
                        : isOr
                        ? 'Master Key ସେଭ୍ ଅଛି'
                        : 'Master Key Saved'}
                    </span>
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={masterBusy}
                      onClick={() => setViewfinderMode('master')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer min-h-[44px]"
                    >
                      {masterBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Camera className="w-4 h-4 shrink-0" />
                      )}
                      <span>{isOr ? 'Key ସ୍କାନ୍' : 'Scan Key'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={masterBusy}
                      onClick={() => masterUploadRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 cursor-pointer min-h-[44px]"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>{isOr ? 'ଫଟୋ ଅପଲୋଡ୍' : 'Upload Photo'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowBulkKeyInput((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2.5 text-sm font-medium text-slate-800 cursor-pointer min-h-[44px]"
                    >
                      <span>{showBulkKeyInput ? (isOr ? 'ଗ୍ରିଡ୍' : 'Grid') : isOr ? 'ଟେକ୍ସଟ୍ / CSV' : 'Bulk Text'}</span>
                    </button>

                    {answerKeyMap.size > 0 && (
                      <button
                        type="button"
                        onClick={handleClearCurrentKey}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 px-3.5 py-2.5 text-sm font-medium text-slate-600 cursor-pointer min-h-[44px]"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>{isOr ? 'ସଫା କରନ୍ତୁ' : 'Clear'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="px-4 sm:px-6 py-5 space-y-4">
            {enabledSetCodes.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 w-fit max-w-full">
                {enabledSetCodes.map((code) => {
                  const count = countValidAnswersForSet(answerKeysBySet[code] || '', effectiveTargetQ);
                  const active = activeSetCode === code;
                  const saved =
                    savedKeySets.includes(code) &&
                    !dirtyKeySets.includes(code) &&
                    count >= effectiveTargetQ;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setActiveSetCode(code);
                        setKeySaveBanner(null);
                        persistActiveExamPatch(
                          { activeSetCode: code },
                          { allowWhenLocked: true, keepLockState: true }
                        );
                      }}
                      className={`inline-flex items-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold font-mono tabular-nums transition cursor-pointer min-h-[42px] ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>
                        Set {code} ({count}/{effectiveTargetQ})
                      </span>
                      {saved && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {masterImagePreview && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <img
                  src={masterImagePreview}
                  alt="Scanned Master Key"
                  className="h-14 w-11 rounded object-cover border border-slate-200 bg-white shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800 break-words">
                    {isOr ? 'ସ୍କାନ୍ ହୋଇଥିବା Master Key ସିଟ୍' : 'Scanned Master Key Sheet'}
                  </p>
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    {answerKeyMap.size} / {expectedQuestions}{' '}
                    {isOr ? 'ଉତ୍ତର ଚିହ୍ନିତ' : 'answers captured'}
                  </p>
                </div>
              </div>
            )}

            <fieldset disabled={isActiveKeyLocked} className="m-0 border-0 p-0 min-w-0">
            {showBulkKeyInput ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm text-slate-600 break-words">
                    {isOr
                      ? 'ଫର୍ମାଟ୍: 1:A, 2:C, 3:B, 4:D (କିମ୍ବା JSON/CSV ଫାଇଲ୍ ଅପଲୋଡ୍)'
                      : 'Format: 1:A, 2:C, 3:B, 4:D (or import .txt / .csv / .json)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => keyFileUploadRef.current?.click()}
                    className="text-sm font-semibold text-emerald-700 hover:underline cursor-pointer min-h-[40px]"
                  >
                    {isOr ? 'ଫାଇଲ୍ ଅପଲୋଡ୍' : 'Import File'}
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={answerKey}
                  onChange={(e) => updateAnswerKeyString(e.target.value)}
                  placeholder="1:A, 2:B, 3:C, 4:D, 5:A..."
                  className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 p-3.5 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            ) : (
              /* Full-height A/B/C/D grid with ZERO nested scrollbox */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {Array.from({ length: expectedQuestions }, (_, i) => i + 1).map((qNum) => {
                  const current = answerKeyMap.get(qNum);
                  return (
                    <div
                      key={qNum}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                    >
                      <span className="w-8 text-sm font-mono tabular-nums font-bold text-slate-800 shrink-0">
                        {String(qNum).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {OPTIONS.map((opt) => {
                          const selected = current === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleToggleGridAnswer(qNum, opt)}
                              className={`h-9 w-9 rounded-lg text-sm font-mono font-bold transition ${
                                isActiveKeyLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                              } ${
                                selected
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            </fieldset>
            </div>

            {/* Gate 2: Independent Save Master Key Footer for the Active Set Code */}
            <div
              className={`px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                isActiveKeySaved
                  ? 'bg-emerald-50 border-t-2 border-emerald-700'
                  : 'bg-slate-50 border-t-2 border-slate-200'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {isActiveKeySaved ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-extrabold break-words ${
                      isActiveKeySaved ? 'text-emerald-950' : 'text-slate-900'
                    }`}
                  >
                    {isActiveKeySaved
                      ? keySaveBanner ||
                        (useSetCodes
                          ? isOr
                            ? `Set ${activeSetCode} Master Key ସେଭ୍ ଓ ଲକ୍ ଅଛି`
                            : `Master Key Saved (Set ${activeSetCode})`
                          : isOr
                          ? 'Master Key ସେଭ୍ ଓ ଲକ୍ ଅଛି'
                          : 'Master Key Saved')
                      : useSetCodes
                      ? isOr
                        ? `Set ${activeSetCode} Master Key ସେଭ୍ କରନ୍ତୁ (${activeKeyFilledCount}/${effectiveTargetQ})`
                        : `Save Master Key for Set ${activeSetCode} (${activeKeyFilledCount}/${effectiveTargetQ})`
                      : isOr
                      ? `Master Key ସେଭ୍ କରନ୍ତୁ (${activeKeyFilledCount}/${effectiveTargetQ})`
                      : `Save Master Key (${activeKeyFilledCount}/${effectiveTargetQ})`}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 break-words">
                    {isOr
                      ? 'ପରୀକ୍ଷା Setup ଠାରୁ ଅଲଗା ଭାବେ ପ୍ରତ୍ୟେକ Set ର Key ସେଭ୍ କରିପାରିବେ।'
                      : 'Enter and save each Set Code’s Master Key independently from Exam Setup.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isActiveKeyLocked ? (
                  <button
                    type="button"
                    onClick={() => handleUnlockMasterKey(activeSetCode)}
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-white hover:bg-slate-100 px-4 py-2.5 text-sm font-extrabold text-slate-900 cursor-pointer min-h-[46px]"
                  >
                    <Edit3 className="w-4 h-4 shrink-0" />
                    <span>{isOr ? 'Key ଏଡିଟ୍' : 'Edit Key'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingMasterKey}
                    onClick={() => void handleSaveMasterKey(activeSetCode)}
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-emerald-950 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm cursor-pointer min-h-[48px]"
                  >
                    {savingMasterKey ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Save className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {savingMasterKey
                        ? isOr
                          ? 'ସେଭ୍ ହେଉଛି...'
                          : 'Saving...'
                        : useSetCodes
                        ? isOr
                          ? `Set ${activeSetCode} Key ସେଭ୍`
                          : `Save Set ${activeSetCode} Key`
                        : isOr
                        ? 'Save Master Key'
                        : 'Save Master Key'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Card 3: Dedicated Grace Mark Management (Post-Master Key Entry) */}
          <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl overflow-hidden divide-y-2 divide-slate-200">
            <div className="px-4 sm:px-6 py-4 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {isOr ? '3. ଗ୍ରେସ୍ ମାର୍କ ପରିଚାଳନା' : '3. Grace Mark Management'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 break-words">
                  {isOr
                    ? 'ଭୁଲ୍ ପ୍ରଶ୍ନ ପାଇଁ ଗ୍ରେସ୍ ମାର୍କ ନମ୍ବର ଦିଅନ୍ତୁ (ଉଦା: 3, 7, 12-14)।'
                    : 'Assign full grace marks for erroneous questions (e.g., 3, 7, 12-14).'}
                </p>
              </div>
              <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                {examGraceQuestions.length} {isOr ? 'ଗ୍ରେସ୍' : 'grace'}
              </span>
            </div>

            <div className="px-4 sm:px-6 py-5 space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1">
                  <label
                    htmlFor="omr-grace-marks-input"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    {isOr
                      ? `ଗ୍ରେସ୍ ପ୍ରଶ୍ନ ନମ୍ବର (1–${expectedQuestions})`
                      : `Erroneous Question Numbers (1–${expectedQuestions})`}
                  </label>
                  <input
                    id="omr-grace-marks-input"
                    type="text"
                    value={graceInputText}
                    onChange={(e) => setGraceInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        applyExamGraceQuestions(
                          parseGraceQuestionsText(graceInputText, expectedQuestions),
                          true
                        );
                      }
                    }}
                    placeholder={isOr ? 'ଉଦା: 3, 7, 12-14' : 'e.g., 3, 7, 12-14'}
                    className="w-full rounded-xl border-2 border-slate-300 bg-white px-3.5 py-3 font-mono tabular-nums text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none min-h-[46px]"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      applyExamGraceQuestions(
                        parseGraceQuestionsText(graceInputText, expectedQuestions),
                        true
                      )
                    }
                    className="flex-1 sm:flex-none inline-flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-3 text-sm font-bold text-white cursor-pointer min-h-[46px]"
                  >
                    {isOr ? 'ଲାଗୁ କରନ୍ତୁ' : 'Apply Grace'}
                  </button>
                  {examGraceQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => applyExamGraceQuestions([], true)}
                      className="inline-flex items-center justify-center rounded-xl border-2 border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 px-4 py-3 text-sm font-bold text-slate-700 cursor-pointer min-h-[46px]"
                    >
                      {isOr ? 'ସଫା' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>

              {examGraceQuestions.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    {isOr ? 'ସକ୍ରିୟ ଗ୍ରେସ୍ ପ୍ରଶ୍ନ:' : 'Active grace questions:'}
                  </span>
                  {examGraceQuestions.map((qNum) => (
                    <button
                      key={qNum}
                      type="button"
                      onClick={() =>
                        applyExamGraceQuestions(
                          examGraceQuestions.filter((item) => item !== qNum),
                          false
                        )
                      }
                      aria-label={`Remove grace mark for Q${qNum}`}
                      className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-400 bg-amber-50 px-2.5 py-1 font-mono tabular-nums text-xs font-bold text-amber-950 hover:bg-amber-100 cursor-pointer min-h-[34px]"
                    >
                      <span>Q{qNum}</span>
                      <X className="w-3 h-3 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Step 1 Footer Primary CTA — Scan Now stays strictly disabled until BOTH gates are saved */}
          <div className="px-4 sm:px-0 pt-1 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-semibold text-slate-600 break-words">
              {isScanReady
                ? useSetCodes
                  ? isOr
                    ? `Setup ଓ Set ${activeSetCode} Master Key ସେଭ୍ ଅଛି — ସ୍କାନ୍ କରିବାକୁ ପ୍ରସ୍ତୁତ।`
                    : `Exam Setup & Set ${activeSetCode} Master Key saved — ready to scan.`
                  : isOr
                  ? 'Setup ଓ Master Key ସେଭ୍ ଅଛି — ସ୍କାନ୍ କରିବାକୁ ପ୍ରସ୍ତୁତ।'
                  : 'Exam Setup & Master Key saved — ready to scan.'
                : scanLockReason}
            </p>
            <button
              type="button"
              disabled={!isScanReady}
              onClick={() => {
                if (!isScanReady) {
                  setNotice({ tone: 'err', text: scanLockReason });
                  return;
                }
                setStep('scan');
              }}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border-2 px-8 py-3.5 text-base font-bold min-h-[52px] transition ${
                isScanReady
                  ? 'border-emerald-900 bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                  : 'border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isScanReady ? (
                <ScanLine className="w-5 h-5 shrink-0" />
              ) : (
                <Lock className="w-5 h-5 shrink-0" />
              )}
              <span>{isOr ? 'ଏବେ ସ୍କାନ୍ କରନ୍ତୁ' : 'Scan Now'}</span>
              {isScanReady && <ArrowRight className="w-5 h-5 shrink-0" />}
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          STEP 2: PURE SCAN GATE (Strictly locked until Exam Setup & active Master Key are saved)
      ============================================================ */}
      {step === 'scan' && (
        <div className="w-full">
          {!isScanReady ? (
            <section className="w-full bg-white border-y-2 sm:border-2 border-amber-500 sm:rounded-2xl px-6 py-14 flex flex-col items-center justify-center text-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 border-2 border-amber-400 text-amber-800 flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="text-lg font-extrabold text-slate-950">
                  {isOr ? 'ସ୍କାନ୍ ବନ୍ଦ ଅଛି' : 'Scan Now Locked'}
                </h3>
                <p className="text-sm font-medium text-slate-700 leading-relaxed">
                  {scanLockReason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('setup')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-indigo-950 bg-indigo-700 hover:bg-indigo-800 px-6 py-3 text-sm font-extrabold text-white cursor-pointer min-h-[48px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{isOr ? 'Setup କୁ ଫେରନ୍ତୁ ଓ Save କରନ୍ତୁ' : 'Return to Setup'}</span>
              </button>
            </section>
          ) : pendingReview ? (
            <OmrMandatoryReviewScreen
              lang={lang}
              pending={pendingReview}
              rosters={rosters}
              activeClassId={activeClass?.id || ''}
              onApproveAndScore={handleApproveReview}
              onDiscard={() => setPendingReview(null)}
            />
          ) : (
            <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl px-6 py-16 sm:py-24 flex flex-col items-center justify-center text-center">
              <button
                type="button"
                disabled={studentBusy || !isScanReady}
                onClick={() => {
                  if (!isScanReady) {
                    setNotice({ tone: 'err', text: scanLockReason });
                    setStep('setup');
                    return;
                  }
                  setViewfinderMode('student');
                }}
                className="w-full max-w-xs inline-flex items-center justify-center gap-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-white px-10 py-5 text-xl font-bold shadow-sm transition active:scale-[0.98] cursor-pointer min-h-[72px]"
              >
                {studentBusy ? (
                  <Loader2 className="w-6 h-6 animate-spin shrink-0" />
                ) : (
                  <Camera className="w-6 h-6 shrink-0" />
                )}
                <span>
                  {studentBusy
                    ? isOr
                      ? 'ସ୍କାନ୍ ହେଉଛି...'
                      : 'Scanning...'
                    : isOr
                    ? 'ଏବେ ସ୍କାନ୍ କରନ୍ତୁ'
                    : 'Scan Now'}
                </span>
              </button>
            </section>
          )}
        </div>
      )}

      {/* ============================================================
          STEP 3: RESULTS (Immediate score, BSE Odisha grade, rank, direct CSV)
      ============================================================ */}
      {step === 'results' && (
        <div className="w-full space-y-4 sm:space-y-5">
          {/* Immediate Post-Scan Score Card */}
          {lastScanned && (
            <section className="w-full bg-emerald-50/80 border-y-2 sm:border-2 border-emerald-800 sm:rounded-2xl px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold text-slate-900 break-words">
                    {lastScanned.studentName || (isOr ? 'ଛାତ୍ର' : 'Student')}
                  </p>
                  <p className="text-sm text-slate-700 font-mono tabular-nums break-words mt-0.5">
                    {lastScanned.rollNumber ? `Roll ${lastScanned.rollNumber}` : 'No roll'}
                    {lastScanned.setCode ? ` · Set ${lastScanned.setCode}` : ''}
                    {lastScannedRanked ? ` · Rank #${lastScannedRanked.rank}` : ''}
                    {` · ${lastScanned.correct} Correct · ${lastScanned.wrong} Wrong · ${lastScanned.blank} Blank`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-5 shrink-0">
                <div className="text-right font-mono tabular-nums">
                  <div className="text-2xl font-bold text-slate-900 leading-none">
                    {lastScannedRanked
                      ? `${lastScannedRanked.totalMarks} / ${lastScannedRanked.maxMarks}`
                      : `${lastScanned.score} / ${lastScanned.total}`}
                  </div>
                  <div className="text-sm font-semibold text-emerald-800 mt-1">
                    {lastScannedRanked
                      ? `${lastScannedRanked.percentage}% · Grade ${lastScannedRanked.grade}`
                      : `${lastScanned.accuracy}% · Grade ${getBseOdishaGrade(lastScanned.accuracy)}`}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Full-Width Bold-Bordered Ranked Results Card (ZERO internal scrollboxes) */}
          <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl overflow-hidden divide-y-2 divide-slate-200">
            <div className="px-4 sm:px-6 py-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {isOr ? 'ଫଳାଫଳ ତାଲିକା' : 'Results'}
                </h3>
                {classStats ? (
                  <p className="text-xs sm:text-sm text-slate-600 font-mono tabular-nums mt-0.5 break-words">
                    {classStats.total} {isOr ? 'ଜଣ' : 'students'} · Avg {classStats.avgMarks}/{classStats.maxMarks} ({classStats.avgPct}%) · High {classStats.highestMarks} · Pass {classStats.passRate}%
                  </p>
                ) : (
                  <p className="text-sm text-slate-500 mt-0.5">
                    {isOr ? 'କୌଣସି ସ୍କାନ୍ ଫଳାଫଳ ନାହିଁ।' : 'No scanned sheets yet.'}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={rankedRecords.length === 0}
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:cursor-not-allowed min-h-[44px]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'CSV ଡାଉନଲୋଡ୍' : 'Export CSV'}</span>
                </button>

                <button
                  type="button"
                  disabled={rankedRecords.length === 0}
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 px-3.5 py-2.5 text-sm font-semibold text-slate-800 cursor-pointer disabled:cursor-not-allowed min-h-[44px]"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>Excel</span>
                </button>

                <button
                  type="button"
                  disabled={rankedRecords.length === 0}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 px-3.5 py-2.5 text-sm font-semibold text-slate-800 cursor-pointer disabled:cursor-not-allowed min-h-[44px]"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ପ୍ରିଣ୍ଟ' : 'Print'}</span>
                </button>

                {rankedRecords.length > 0 &&
                  (confirmClearAll ? (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm min-h-[44px]">
                      <button
                        type="button"
                        onClick={handleClearAllResults}
                        className="font-bold text-rose-700 hover:underline cursor-pointer"
                      >
                        {isOr ? 'ସବୁ ବିଲୋପ' : 'Confirm Clear'}
                      </button>
                      <span className="text-rose-300">/</span>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="text-slate-700 hover:underline cursor-pointer"
                      >
                        {isOr ? 'ନା' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 p-2.5 text-slate-500 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                      title={isOr ? 'ସବୁ ସଫା କରନ୍ତୁ' : 'Clear all results'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ))}
              </div>
            </div>

            {syncedOmrRosterRows.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-4">
                <p className="text-sm text-slate-500">
                  {isOr
                    ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ରଛାତ୍ରୀ ନାହାନ୍ତି। ପ୍ରଥମେ Master Class Registry ରେ ଛାତ୍ର ଯୋଗ କରନ୍ତୁ କିମ୍ବା OMR ସ୍କାନ୍ କରନ୍ତୁ।'
                    : 'No students found in Master Class Roster for this class. Add students in Master Class Registry or scan a sheet.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => dispatchOpenMasterRosterTab()}
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-900 bg-white hover:bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-900 cursor-pointer min-h-[48px]"
                  >
                    <Users className="w-4 h-4" />
                    <span>{isOr ? 'ମାଷ୍ଟର ରୋଷ୍ଟର୍ ଖୋଲନ୍ତୁ' : 'Open Master Roster'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isScanReady) {
                        setNotice({ tone: 'err', text: scanLockReason });
                        setStep('setup');
                        return;
                      }
                      setStep('scan');
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-6 py-3 text-sm font-semibold text-white cursor-pointer min-h-[48px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{isOr ? 'ସ୍କାନ୍ କରନ୍ତୁ' : 'Go to Scan'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Desktop Full-Width Header Row (No horizontal scroll) */}
                <div className="hidden md:grid grid-cols-12 items-center gap-2 px-6 py-3 bg-slate-50 text-xs font-semibold text-slate-600">
                  <div className="col-span-1">{isOr ? 'ରୋଲ୍' : 'Roll'}</div>
                  <div className="col-span-3">{isOr ? 'ଛାତ୍ରଙ୍କ ନାମ / ID' : 'Student / User ID'}</div>
                  <div className="col-span-2">{isOr ? 'ସ୍ଥିତି' : 'Sync Status'}</div>
                  <div className="col-span-2 text-right">{isOr ? 'ମୋଟ ନମ୍ବର' : 'Marks'}</div>
                  <div className="col-span-1 text-center">{isOr ? 'ଗ୍ରେଡ୍' : 'Grade'}</div>
                  <div className="col-span-3 text-right">{isOr ? 'କାର୍ଯ୍ୟ' : 'Actions'}</div>
                </div>

                {/* Clickable Master Roster Rows (100% interactive on mobile & desktop) */}
                <div className="divide-y divide-slate-100">
                  {syncedOmrRosterRows.map((item) => {
                    const entry = item.ranked;
                    const rec = entry?.record ?? null;
                    const stu = item.student;
                    const isExpanded = rec ? expandedRecordId === rec.id : false;
                    const rawRoll = rec?.rollNumber || stu?.rollNumber || '';
                    const formattedRoll = rawRoll ? formatRollDigits(rawRoll, rollDigits) : '—';
                    const displayName = rec?.studentName || stu?.name || 'Student';
                    const displayUserId = rec?.userId || stu?.userId || stu?.admissionNo || '';

                    const openScanForStudent = () => {
                      setManualName(displayName);
                      setManualRoll(rawRoll);
                      if (!isScanReady) {
                        setNotice({ tone: 'err', text: scanLockReason });
                        setStep('setup');
                        return;
                      }
                      setStep('scan');
                    };

                    const handleRowClick = () => {
                      if (rec) {
                        setExpandedRecordId(isExpanded ? null : rec.id);
                      } else {
                        openScanForStudent();
                      }
                    };

                    const statusClasses =
                      item.syncStatus === 'Evaluated'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : item.syncStatus === 'Absent'
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200';

                    return (
                      <div key={item.key} className="w-full">
                        {/* Desktop Clickable Row */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={handleRowClick}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleRowClick();
                            }
                          }}
                          className={`hidden md:grid grid-cols-12 items-center gap-2 px-6 py-3.5 text-sm cursor-pointer transition-colors ${
                            isExpanded ? 'bg-emerald-50/40' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="col-span-1 font-mono tabular-nums font-bold text-slate-900">
                            {formattedRoll}
                          </div>
                          <div className="col-span-3 min-w-0">
                            <div className="truncate font-semibold text-slate-900">
                              {displayName}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono truncate">
                              {displayUserId && <span>ID: {displayUserId}</span>}
                              {entry && <span>Rank #{entry.rank}</span>}
                              {useSetCodes && rec?.questionSetCode && (
                                <span>Set {rec.questionSetCode}</span>
                              )}
                              {item.isUnmapped && (
                                <span className="text-amber-700 font-sans font-semibold">
                                  Unmapped Scan
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="col-span-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusClasses}`}
                            >
                              {item.syncStatus}
                            </span>
                          </div>
                          <div className="col-span-2 text-right font-mono tabular-nums font-bold text-slate-900">
                            {entry ? (
                              <span>
                                {entry.totalMarks} / {entry.maxMarks}{' '}
                                <span className="text-xs font-semibold text-slate-500">
                                  ({entry.percentage}%)
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                          <div className="col-span-1 text-center font-mono font-bold text-emerald-800">
                            {entry ? entry.grade : '—'}
                          </div>
                          <div
                            className="col-span-3 flex items-center justify-end gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={openScanForStudent}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 cursor-pointer min-h-[34px]"
                            >
                              <ScanLine className="w-3.5 h-3.5" />
                              <span>{rec ? (isOr ? 'ପୁଣି ସ୍କାନ୍' : 'Rescan') : isOr ? 'ସ୍କାନ୍' : 'Scan / Upload'}</span>
                            </button>
                            {rec && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setExpandedRecordId(isExpanded ? null : rec.id)}
                                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer min-h-[34px]"
                                >
                                  {isExpanded ? (isOr ? 'ବନ୍ଦ' : 'Hide') : isOr ? 'ଫଳାଫଳ' : 'View Result'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRecord(rec.id)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer min-h-[34px] min-w-[34px] flex items-center justify-center"
                                  aria-label="Delete result"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Mobile Clickable Stacked Card */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={handleRowClick}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleRowClick();
                            }
                          }}
                          className={`md:hidden px-4 py-4 space-y-2.5 cursor-pointer transition-colors ${
                            isExpanded ? 'bg-emerald-50/40' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-base font-bold text-slate-900 truncate">
                                {displayName}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                                <span className="font-bold text-slate-900">Roll {formattedRoll}</span>
                                {displayUserId && (
                                  <>
                                    <span>·</span>
                                    <span>ID: {displayUserId}</span>
                                  </>
                                )}
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-sans font-bold ${statusClasses}`}
                                >
                                  {item.syncStatus}
                                </span>
                              </div>
                            </div>

                            <div className="text-right font-mono tabular-nums shrink-0">
                              {entry ? (
                                <>
                                  <div className="text-lg font-bold text-slate-900 leading-tight">
                                    {entry.totalMarks} / {entry.maxMarks}
                                  </div>
                                  <div className="text-xs font-semibold text-emerald-800 mt-0.5">
                                    {entry.percentage}% · {entry.grade}
                                  </div>
                                </>
                              ) : (
                                <div className="text-sm font-semibold text-slate-400">—</div>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex flex-wrap items-center justify-between gap-2 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {entry ? (
                              <span className="text-xs text-slate-600 font-mono tabular-nums">
                                {entry.correctWithGrace}C · {entry.wrongWithInvalid}W · {entry.unattempted}B
                              </span>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {isOr ? 'ସ୍କାନ୍ ବାକି ଅଛି' : 'Tap to scan OMR sheet'}
                              </span>
                            )}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={openScanForStudent}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 cursor-pointer min-h-[38px]"
                              >
                                <ScanLine className="w-3.5 h-3.5" />
                                <span>{rec ? (isOr ? 'ପୁଣି ସ୍କାନ୍' : 'Rescan') : isOr ? 'ସ୍କାନ୍' : 'Scan / Upload'}</span>
                              </button>
                              {rec && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedRecordId(isExpanded ? null : rec.id)}
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer min-h-[38px]"
                                  >
                                    {isExpanded ? (isOr ? 'ବନ୍ଦ' : 'Hide') : isOr ? 'ଫଳାଫଳ' : 'View Result'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRecord(rec.id)}
                                    className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
                                    aria-label="Delete result"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Expanded Student Detail & Bubble-vs-Answer-Key Panel */}
                        {isExpanded && rec && (
                          <div className="border-t border-slate-200 bg-slate-50/80 px-4 sm:px-6 py-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                                  <span>{isOr ? 'ନାମ:' : 'Name:'}</span>
                                  <input
                                    type="text"
                                    value={rec.studentName}
                                    onChange={(e) =>
                                      handleRecordMetaEdit(rec.id, { studentName: e.target.value })
                                    }
                                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs sm:text-sm font-semibold text-slate-900"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                                  <span>{isOr ? 'ରୋଲ୍:' : 'Roll:'}</span>
                                  <input
                                    type="text"
                                    value={formattedRoll}
                                    onChange={(e) =>
                                      handleRecordMetaEdit(rec.id, { rollNumber: e.target.value })
                                    }
                                    className="w-20 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs sm:text-sm font-bold text-slate-900"
                                  />
                                </label>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  exportOmrResultsPdf(
                                    [rec],
                                    `${examTitle || 'OMR Exam'} - ${displayName}`,
                                    examDate
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>{isOr ? 'PDF ଡାଉନଲୋଡ୍' : 'Download Student PDF'}</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              {rec.result.breakdown.map((row) => (
                                <div
                                  key={row.questionNumber}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                                >
                                  <div className="flex items-center gap-2 font-mono tabular-nums">
                                    <span className="font-bold text-slate-900">
                                      Q{row.questionNumber}
                                    </span>
                                    <span className="text-slate-500">
                                      Key {row.correctOption}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {OVERRIDE_CHOICES.map((opt) => (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() =>
                                          handleOverrideAnswer(
                                            rec.id,
                                            row.questionNumber,
                                            opt.value
                                          )
                                        }
                                        className={`h-8 min-w-[28px] px-1.5 rounded-md font-mono text-xs font-bold cursor-pointer ${
                                          row.markedOption === opt.value
                                            ? opt.value === row.correctOption
                                              ? 'bg-emerald-700 text-white'
                                              : 'bg-rose-600 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                      >
                                        {opt.label === 'Blank'
                                          ? '—'
                                          : opt.label === 'Multi'
                                          ? 'M'
                                          : opt.label}
                                      </button>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleStudentGrace(rec.id, row.questionNumber)
                                      }
                                      title="Award grace mark"
                                      className={`ml-1 h-8 min-w-[28px] rounded-md px-1.5 text-xs font-bold cursor-pointer flex items-center justify-center ${
                                        row.isStudentGrace
                                          ? 'bg-amber-500 text-white'
                                          : 'bg-slate-100 text-slate-500 hover:text-amber-700'
                                      }`}
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Bottom Navigation Actions */}
          <div className="px-4 sm:px-0 py-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep('setup')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-800 cursor-pointer min-h-[48px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isOr ? 'ସେଟଅପ୍ ବଦଳାନ୍ତୁ' : 'Edit Setup'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isScanReady) {
                  setNotice({ tone: 'err', text: scanLockReason });
                  setStep('setup');
                  return;
                }
                setStep('scan');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-6 py-3 text-sm font-semibold text-white cursor-pointer min-h-[48px]"
            >
              <Camera className="w-4 h-4" />
              <span>{isOr ? 'ପରବର୍ତ୍ତୀ ସ୍କାନ୍' : 'Scan Next Sheet'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          STEP 4: DEDICATED EXAM HISTORY WORKSPACE
          Isolated review, export (CSV / Excel / PDF), & deletion
          without interfering with active live scans.
      ============================================================ */}
      {step === 'history' && (
        <div className="w-full space-y-4 sm:space-y-5">
          <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl p-4 sm:p-6 space-y-5">
            <OmrExamsManager
              lang={lang}
              exams={exams}
              activeExamId={activeExamId}
              selectedReviewId={historyReviewExam?.id ?? null}
              rosters={rosters}
              batchRecords={batchRecords}
              onSelectExam={(id) => {
                // Non-destructive selection: previews records in History without touching active live scan
                setHistoryReviewExamId(id);
              }}
              onCreateExam={handleCreateExam}
              onUpdateExam={handleUpdateExam}
              onDeleteExam={(id) => {
                if (historyReviewExamId === id) {
                  setHistoryReviewExamId(null);
                }
                handleDeleteExam(id);
              }}
              onOpenScanner={(id) => {
                const found = exams.find((e) => e.id === id);
                if (!found) return;
                applyExamToForm(found);
                const sets = sanitizeEnabledSetCodes(found.enabledSetCodes, found.useSetCodes === true);
                const resolvedActive = sets.includes(found.activeSetCode)
                  ? found.activeSetCode
                  : sets[0] ?? 'A';
                const savedSets = sanitizeEnabledSetCodes(found.savedKeySets, false);
                const activeFilled = countValidAnswersForSet(
                  found.answerKeys?.[resolvedActive] || '',
                  found.questionCount
                );
                const activeKeyOk =
                  savedSets.includes(resolvedActive) && activeFilled >= found.questionCount;
                if (!found.isLocked) {
                  setNotice({
                    tone: 'err',
                    text: isOr
                      ? 'ସ୍କାନ୍ ଖୋଲିବା ପୂର୍ବରୁ ଏହି ପରୀକ୍ଷାର Setup ସେଭ୍ କରିବାକୁ "Save Exam" ଦବାନ୍ତୁ।'
                      : 'Click "Save Exam" in Setup to save and lock this exam before scanning.',
                  });
                  setStep('setup');
                  return;
                }
                if (!activeKeyOk) {
                  const setLabel = sets.length > 0 ? `Set ${resolvedActive}` : 'Master Key';
                  setNotice({
                    tone: 'err',
                    text: isOr
                      ? `ସ୍କାନ୍ ଖୋଲିବା ପୂର୍ବରୁ ${setLabel} ର Master Key ପୂରଣ କରି "Save Master Key" ଦବାନ୍ତୁ।`
                      : `Complete and click "Save Master Key" for ${setLabel} to unlock "Scan Now".`,
                  });
                  setStep('setup');
                  return;
                }
                setStep('scan');
              }}
              onViewResults={(id) => {
                const found = exams.find((e) => e.id === id);
                if (found) applyExamToForm(found);
                setStep('results');
              }}
              onOpenPrintSheets={(id) => {
                const found = exams.find((e) => e.id === id);
                if (found) applyExamToForm(found);
                setShowPrintPanel(true);
              }}
              onExportCsv={handleExportExamCsv}
              onExportExcel={handleExportExamExcel}
              onExportPdf={handleExportExamPdf}
              onOpenManageClasses={() => {
                dispatchOpenMasterRosterTab();
              }}
            />
          </section>

          {/* Non-Destructive Read-Only Archive Preview for Selected Exam */}
          {historyReviewExam && (
            <section className="w-full bg-white border-y-2 sm:border-2 border-slate-900 sm:rounded-2xl overflow-hidden divide-y-2 divide-slate-200">
              <div className="px-4 sm:px-6 py-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950 break-words">
                    {historyReviewExam.name}
                  </h3>
                  <p className="text-xs sm:text-sm font-mono tabular-nums text-slate-600 mt-0.5">
                    {historyReviewExam.examDate} · {historyReviewExam.questionCount} MCQs ·{' '}
                    {historyReviewRanked.length}{' '}
                    {historyReviewRanked.length === 1 ? 'scanned sheet' : 'scanned sheets'}
                  </p>
                </div>

                {historyReviewRanked.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportExamCsv(historyReviewExam.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs sm:text-sm font-bold text-slate-800 cursor-pointer min-h-[42px]"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportExamExcel(historyReviewExam.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs sm:text-sm font-bold text-emerald-900 cursor-pointer min-h-[42px]"
                    >
                      <FileSpreadsheet className="w-4 h-4 shrink-0" />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportExamPdf(historyReviewExam.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-3 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer min-h-[42px]"
                    >
                      <Printer className="w-4 h-4 shrink-0" />
                      <span>PDF</span>
                    </button>
                  </div>
                )}
              </div>

              {historyReviewRanked.length === 0 ? (
                <div className="px-4 sm:px-6 py-10 text-center text-sm text-slate-500">
                  {isOr
                    ? 'ଏହି ପରୀକ୍ଷା ପାଇଁ କୌଣସି ସ୍କାନ୍ ହୋଇଥିବା ଫଳାଫଳ ନାହିଁ।'
                    : 'No scanned sheets archived for this exam yet.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="bg-slate-100 border-b border-slate-200 text-xs font-extrabold text-slate-700">
                      <tr>
                        <th className="px-4 py-3">Rank</th>
                        <th className="px-4 py-3">Roll</th>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3 text-right">Marks</th>
                        <th className="px-4 py-3 text-right">%</th>
                        <th className="px-4 py-3 text-center">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {historyReviewRanked.map(({ record, rank, totalMarks, maxMarks, percentage, grade }) => (
                        <tr key={record.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono tabular-nums font-bold text-slate-900">
                            #{rank}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                            {record.rollNumber || '—'}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-950">
                            {record.studentName}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                            {totalMarks} / {maxMarks}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                            {percentage.toFixed(1)}%
                          </td>
                          <td className="px-4 py-3 text-center font-extrabold text-indigo-800">
                            {grade}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Ultra-Minimal Enterprise Camera Viewfinder */}
      <OmrPrecisionViewfinder
        open={viewfinderMode !== null}
        lang={lang}
        questionCount={expectedQuestions}
        rollDigits={rollDigits}
        targetLabel={
          viewfinderMode === 'master'
            ? isOr
              ? 'Master Key ସ୍କାନ୍'
              : 'Scan Master Key'
            : isOr
            ? 'OMR ସିଟ୍ ସ୍କାନ୍'
            : 'Scan Sheet'
        }
        answerKeyMap={viewfinderMode === 'student' ? answerKeyMap : undefined}
        onClose={() => setViewfinderMode(null)}
        onConfirmCapture={handleViewfinderConfirm}
      />

      {/* Immediate Non-Scrolling Print Sheet Modal Overlay */}
      {showPrintPanel && (
        <OmrSheetGeneratorPanel
          lang={lang}
          examTitle={examTitle}
          examDate={examDate}
          questionCount={expectedQuestions}
          rollDigits={rollDigits}
          enabledSetCodes={enabledSetCodes}
          useSetCodes={useSetCodes}
          rosters={rosters}
          selectedClassId={activeClass?.id || ''}
          onSelectClassId={setActiveClassId}
          onClose={() => setShowPrintPanel(false)}
        />
      )}
    </div>
  );
}
