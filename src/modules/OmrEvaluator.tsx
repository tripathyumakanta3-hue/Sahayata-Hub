import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ScanLine,
  Printer,
  KeyRound,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  XCircle,
  Trash2,
  User,
  Hash,
  Eye,
  Wand2,
  RotateCcw,
  SlidersHorizontal,
  ClipboardCheck,
  Crosshair,
  ShieldCheck,
  AlertTriangle,
  Camera,
  Upload,
  Award,
  Ban,
  MinusCircle,
  Undo2,
  X,
  Users,
  LogIn,
  LogOut,
  Cloud,
  CloudOff,
  UploadCloud,
  UserCheck,
  GraduationCap,
  Calendar,
} from 'lucide-react';
import type {
  Language,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
  OmrMasterKeyResult,
  OmrResult,
  OmrRosterMatchStatus,
  OmrSetCode,
  RollDigitCount,
} from '../types';
import {
  OmrPrecisionViewfinder,
  type ViewfinderCapturePayload,
} from '../components/OmrPrecisionViewfinder';
import { ClassRosterManager } from '../components/omr/ClassRosterManager';
import { OmrExamsManager } from '../components/omr/OmrExamsManager';
import { OmrSheetGeneratorPanel } from '../components/omr/OmrSheetGeneratorPanel';
import {
  OmrMandatoryReviewScreen,
  type ApprovedMandatoryReviewPayload,
  type PendingMandatoryReviewData,
} from '../components/omr/OmrMandatoryReviewScreen';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { useSharedClassRosters } from '../contexts/SharedClassRosterContext';
import { exportOmrBatchToExcel } from '../utils/learnerExports';
import { renderSyntheticOmrSheetDataUrl } from '../utils/omrLayout';
import {
  STRICT_CERTAINTY_THRESHOLD,
  preprocessOmrGridForGeminiVision,
  processOmrSheetWithRegistrationMarks,
  type CornerQuad,
  type OmrOpticalPipelineResult,
  type PreprocessedVisionGridResult,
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
  OMR_QUESTION_PRESETS,
  OMR_SET_CODES,
  clampExamQuestionCount,
  generateSampleKeyForSet,
  getTodayIsoDate,
  loadLocalOmrExams,
  normalizeExamDate,
  normalizeSetCode,
  parseAnswerKeyToMap,
  resolveAnswerKeyForSet,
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

const STORAGE_KEY_BATCH = 'sahayata_hub_omr_batch_v1';
const STORAGE_KEY_GRACE = 'sahayata_hub_omr_grace_v1';
const QUESTION_PRESETS = OMR_QUESTION_PRESETS;
const ROLL_DIGIT_CHOICES: RollDigitCount[] = [2, 3, 4, 5];
const OPTIONS = ['A', 'B', 'C', 'D'] as const;
const OVERRIDE_CHOICES: Array<{ value: StrictMarkedChoice; label: string }> = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
  { value: 'D', label: 'D' },
  { value: 'BLANK', label: 'Blank' },
  { value: 'MULTIPLE', label: 'Multi' },
];

type BreakdownFilter =
  | 'ALL'
  | 'INCORRECT'
  | 'INVALID_MULTIPLE'
  | 'UNATTEMPTED'
  | 'GRACE'
  | 'OVERRIDDEN';

function parseKeyToMap(rawKey: string, maxQ = 100): Map<number, string> {
  return parseAnswerKeyToMap(rawKey, maxQ);
}

function serializeKeyMap(map: Map<number, string>): string {
  return serializeAnswerKeyMap(map);
}

function generateSampleKeyString(count: number, setCode: OmrSetCode = 'A'): string {
  return generateSampleKeyForSet(count, setCode);
}


interface ActiveOpticalInspector {
  sourceOverlayDataUrl: string | null;
  mappedGridOverlayDataUrl: string | null;
  deskewedSheetDataUrl: string | null;
  visionPreprocessedGrid: PreprocessedVisionGridResult | null;
  marksDetected: number;
  skewAngleDeg: number;
  perspectiveSkewPercent: number;
  gridLockConfidence: number;
  gridOffsetPx: { dx: number; dy: number };
  engine: 'OPTICAL_FIDUCIAL' | 'DESKEWED_AI' | 'AI_FALLBACK';
  processingMs: number;
}

interface StoredGraceConfig {
  questions: number[];
  note: string;
}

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

function loadGraceFromStorage(): StoredGraceConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GRACE);
    if (!raw) return { questions: [], note: '' };
    const parsed = JSON.parse(raw) as Partial<StoredGraceConfig>;
    return {
      questions: Array.isArray(parsed.questions)
        ? parsed.questions.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 100)
        : [],
      note: typeof parsed.note === 'string' ? parsed.note : '',
    };
  } catch {
    return { questions: [], note: '' };
  }
}

export function OmrEvaluator({ lang }: OmrEvaluatorProps) {
  const isOr = lang === 'or';
  const {
    user,
    authReady,
    profileReady,
    isOnline,
    signingIn,
    authError,
    clearAuthError,
    signIn,
    signOut,
  } = useFirebaseAuth();

  const masterFileInputRef = useRef<HTMLInputElement | null>(null);
  const studentFileInputRef = useRef<HTMLInputElement | null>(null);
  const demoStudentIdxRef = useRef<number>(0);
  const metaSyncTimersRef = useRef<Map<string, number>>(new Map());
  const pendingCleanupJobIdRef = useRef<string | null>(null);

  // Shared Class & Student Database (linked across both OMR & Subjective evaluation)
  const {
    rosters,
    activeClassId,
    setActiveClassId,
    updateRosters,
    importLocalRostersToCloud,
    cloudClassesLoaded,
    cloudFromCache: sharedRosterFromCache,
    cloudSyncError: sharedRosterSyncError,
  } = useSharedClassRosters();

  // 5-Sub-Tab OMR Scanner Interface: Exams | Scan Sheet | Master Key | Manage Classes | Results
  const [workspaceTab, setWorkspaceTab] = useState<
    'exams' | 'scan' | 'master-key' | 'classes' | 'results'
  >('scan');
  const [showSheetGenerator, setShowSheetGenerator] = useState(false);

  // Strict <98% Certainty Mandatory Review Queue (pauses final score calculation until teacher approves)
  const [pendingMandatoryReview, setPendingMandatoryReview] =
    useState<PendingMandatoryReviewData | null>(null);
  const [lastAutoScoredNotice, setLastAutoScoredNotice] = useState<{
    recordId: string;
    studentLabel: string;
    score: number;
    total: number;
    certainty: number;
    setCode?: OmrSetCode;
  } | null>(null);

  const [exams, setExams] = useState<OmrExam[]>(() =>
    loadLocalOmrExams(loadLocalClassRosters())
  );
  const [activeExamId, setActiveExamId] = useState<string>(
    () => loadLocalOmrExams(loadLocalClassRosters())[0]?.id ?? ''
  );
  const [activeSetCode, setActiveSetCode] = useState<OmrSetCode>(
    () => loadLocalOmrExams(loadLocalClassRosters())[0]?.activeSetCode ?? 'A'
  );
  const [rollDigits, setRollDigits] = useState<RollDigitCount>(
    () =>
      loadLocalOmrExams(loadLocalClassRosters())[0]?.rollDigits ??
      loadLocalClassRosters()[0]?.rollDigits ??
      3
  );
  const [resultsFilterMode, setResultsFilterMode] = useState<'ACTIVE_EXAM' | 'ALL'>('ACTIVE_EXAM');

  // Cloud Firestore Sync UI state (Spark Plan only: Firestore + Auth + Offline Persistence)
  const [omrCloudFromCache, setOmrCloudFromCache] = useState(false);
  const [omrCloudSyncError, setOmrCloudSyncError] = useState<string | null>(null);
  const [syncingStarterOrLocal, setSyncingStarterOrLocal] = useState(false);

  const cloudFromCache = sharedRosterFromCache || omrCloudFromCache;
  const cloudSyncError = omrCloudSyncError || sharedRosterSyncError;
  const setCloudSyncError = setOmrCloudSyncError;

  const activeExam = useMemo(
    () => exams.find((e) => e.id === activeExamId) ?? exams[0] ?? null,
    [exams, activeExamId]
  );

  // Template & Exam configuration (Dynamic 20–100 Questions, linked to Active Exam)
  const [examTitle, setExamTitle] = useState(
    () => loadLocalOmrExams(loadLocalClassRosters())[0]?.name || (isOr ? 'ଦଶମ ଶ୍ରେଣୀ ବିଜ୍ଞାନ ପରୀକ୍ଷା' : 'Unit Test 1 — Science')
  );
  const [examDate, setExamDate] = useState<string>(
    () => loadLocalOmrExams(loadLocalClassRosters())[0]?.examDate || getTodayIsoDate()
  );
  const [questionCount, setQuestionCount] = useState<number>(
    () => clampExamQuestionCount(loadLocalOmrExams(loadLocalClassRosters())[0]?.questionCount ?? 20)
  );
  const [scanMode, setScanMode] = useState<'auto_optical' | 'deskew_ai'>('auto_optical');

  // Full-Screen Precision Viewfinder modal target
  const [viewfinderTarget, setViewfinderTarget] = useState<null | 'master' | 'student'>(null);

  // Master Answer Key state (reflects activeExam.answerKeys[activeSetCode])
  const [answerKey, setAnswerKey] = useState<string>(
    () =>
      loadLocalOmrExams(loadLocalClassRosters())[0]?.answerKeys.A ||
      generateSampleKeyString(20, 'A')
  );
  const [showMasterScanner, setShowMasterScanner] = useState<boolean>(true);
  const [showKeyGrid, setShowKeyGrid] = useState<boolean>(false);
  const [masterImage, setMasterImage] = useState<string | null>(null);
  const [masterFileName, setMasterFileName] = useState<string | null>(null);
  const [masterOpticalMeta, setMasterOpticalMeta] = useState<ActiveOpticalInspector | null>(null);
  const [scanningMaster, setScanningMaster] = useState(false);
  const [masterResult, setMasterResult] = useState<OmrMasterKeyResult | null>(null);
  const [masterError, setMasterError] = useState<string | null>(null);

  // Exam-Wide Grace Marks for Flawed / Ambiguous Questions
  const initialGrace = useMemo(() => loadGraceFromStorage(), []);
  const [examGraceQuestions, setExamGraceQuestions] = useState<number[]>(
    () =>
      loadLocalOmrExams(loadLocalClassRosters())[0]?.examGraceQuestions ??
      initialGrace.questions
  );
  const [graceNote, setGraceNote] = useState<string>(initialGrace.note);
  const [showGracePicker, setShowGracePicker] = useState<boolean>(false);
  const [reTallyNotice, setReTallyNotice] = useState<string | null>(null);

  // Student OMR Scan state
  const [studentName, setStudentName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [studentImage, setStudentImage] = useState<string | null>(null);
  const [studentFileName, setStudentFileName] = useState<string | null>(null);
  const [evaluatingStudent, setEvaluatingStudent] = useState(false);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<OmrResult | null>(null);
  const [activeStudentLabel, setActiveStudentLabel] = useState<string>('');
  const [activeOpticalInspector, setActiveOpticalInspector] =
    useState<ActiveOpticalInspector | null>(null);
  const [studentError, setStudentError] = useState<string | null>(null);
  const [breakdownFilter, setBreakdownFilter] = useState<BreakdownFilter>('ALL');

  // Compiled Class Batch Register (persisted in Firestore when signed in + cached locally offline)
  const [batchRecords, setBatchRecords] = useState<OmrBatchRecord[]>(() => loadBatchFromStorage());

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === activeClassId) ?? null,
    [rosters, activeClassId]
  );

  const answerKeysBySetMap = useMemo<Record<OmrSetCode, Map<number, string>>>(() => {
    const maxQ = clampExamQuestionCount(questionCount);
    const keys = activeExam?.answerKeys;
    return {
      A: parseKeyToMap(keys?.A ?? (activeSetCode === 'A' ? answerKey : ''), maxQ),
      B: parseKeyToMap(keys?.B ?? (activeSetCode === 'B' ? answerKey : ''), maxQ),
      C: parseKeyToMap(keys?.C ?? (activeSetCode === 'C' ? answerKey : ''), maxQ),
      D: parseKeyToMap(keys?.D ?? (activeSetCode === 'D' ? answerKey : ''), maxQ),
    };
  }, [activeExam, activeSetCode, answerKey, questionCount]);

  // Helper to update the active exam cleanly in state + localStorage + Firestore
  const mutateActiveExam = (updater: (exam: OmrExam) => OmrExam) => {
    if (!activeExam) return;
    const updatedExam = updater({
      ...activeExam,
      updatedAt: new Date().toISOString(),
    });
    setExams((prev) => {
      const next = prev.map((e) => (e.id === updatedExam.id ? updatedExam : e));
      saveLocalOmrExams(next);
      return next;
    });
    if (user && profileReady) {
      void updateOmrExamInFirestore(user.uid, updatedExam).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to sync exam update.');
      });
    }
  };

  const handleSelectExam = (nextExamId: string) => {
    const target = exams.find((e) => e.id === nextExamId);
    if (!target) return;
    setActiveExamId(target.id);
    setExamTitle(target.name);
    setExamDate(target.examDate);
    setQuestionCount(clampExamQuestionCount(target.questionCount));
    setRollDigits(clampRollDigits(target.rollDigits));
    if (target.classSectionId && rosters.some((r) => r.id === target.classSectionId)) {
      setActiveClassId(target.classSectionId);
    }
    const nextSet = normalizeSetCode(target.activeSetCode, 'A');
    setActiveSetCode(nextSet);
    setAnswerKey(target.answerKeys[nextSet] || '');
    setExamGraceQuestions(target.examGraceQuestions || []);
    setReTallyNotice(null);
  };

  const handleSelectSetCode = (nextSet: OmrSetCode) => {
    setActiveSetCode(nextSet);
    if (activeExam) {
      setAnswerKey(activeExam.answerKeys[nextSet] || '');
      mutateActiveExam((ex) => ({ ...ex, activeSetCode: nextSet }));
    }
  };

  const handleCreateExam = (input: {
    name: string;
    examDate: string;
    classSectionId: string;
    questionCount: number;
  }) => {
    const linkedClass = rosters.find((c) => c.id === input.classSectionId) ?? null;
    const clampedQ = clampExamQuestionCount(input.questionCount);
    const nowIso = new Date().toISOString();
    const newExam: OmrExam = {
      id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim().slice(0, 120) || 'New OMR Exam',
      examDate: normalizeExamDate(input.examDate),
      classSectionId: linkedClass?.id || '',
      classSectionLabel: linkedClass ? formatClassSectionLabel(linkedClass) : '',
      questionCount: clampedQ,
      rollDigits: linkedClass ? clampRollDigits(linkedClass.rollDigits) : rollDigits,
      activeSetCode: 'A',
      answerKeys: {
        A: generateSampleKeyForSet(clampedQ, 'A'),
        B: '',
        C: '',
        D: '',
      },
      examGraceQuestions: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setExams((prev) => {
      const next = [newExam, ...prev];
      saveLocalOmrExams(next);
      return next;
    });
    setActiveExamId(newExam.id);
    setExamTitle(newExam.name);
    setExamDate(newExam.examDate);
    setQuestionCount(newExam.questionCount);
    setRollDigits(newExam.rollDigits);
    if (newExam.classSectionId) setActiveClassId(newExam.classSectionId);
    setActiveSetCode('A');
    setAnswerKey(newExam.answerKeys.A);
    setExamGraceQuestions([]);

    if (user && profileReady) {
      void saveOmrExamToFirestore(user.uid, newExam).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to save exam to cloud.');
      });
    }
  };

  const handleUpdateExam = (
    examId: string,
    updates: {
      name: string;
      examDate: string;
      classSectionId: string;
      questionCount: number;
    }
  ) => {
    const linkedClass = rosters.find((c) => c.id === updates.classSectionId) ?? null;
    const clampedQ = clampExamQuestionCount(updates.questionCount);
    let updatedRef: OmrExam | null = null;
    setExams((prev) => {
      const next = prev.map((e) => {
        if (e.id !== examId) return e;
        updatedRef = {
          ...e,
          name: updates.name.trim().slice(0, 120) || e.name,
          examDate: normalizeExamDate(updates.examDate),
          classSectionId: linkedClass?.id || '',
          classSectionLabel: linkedClass ? formatClassSectionLabel(linkedClass) : '',
          questionCount: clampedQ,
          rollDigits: linkedClass ? clampRollDigits(linkedClass.rollDigits) : e.rollDigits,
          updatedAt: new Date().toISOString(),
        };
        return updatedRef;
      });
      saveLocalOmrExams(next);
      return next;
    });

    if (updatedRef && examId === activeExam?.id) {
      const ex = updatedRef as OmrExam;
      setExamTitle(ex.name);
      setExamDate(ex.examDate);
      setQuestionCount(ex.questionCount);
      setRollDigits(ex.rollDigits);
      if (ex.classSectionId) setActiveClassId(ex.classSectionId);
    }

    if (user && profileReady && updatedRef) {
      void updateOmrExamInFirestore(user.uid, updatedRef).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to update exam in cloud.');
      });
    }
  };

  const handleDeleteExam = (examId: string) => {
    setExams((prev) => {
      const remaining = prev.filter((e) => e.id !== examId);
      saveLocalOmrExams(remaining);
      if (examId === activeExamId && remaining[0]) {
        const first = remaining[0];
        setActiveExamId(first.id);
        setExamTitle(first.name);
        setExamDate(first.examDate);
        setQuestionCount(first.questionCount);
        setRollDigits(first.rollDigits);
        setActiveSetCode(first.activeSetCode);
        setAnswerKey(first.answerKeys[first.activeSetCode] || '');
      }
      return remaining;
    });
    if (user && profileReady) {
      void deleteOmrExamFromFirestore(user.uid, examId).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to delete exam from cloud.');
      });
    }
  };

  // Clear pending debounce timers on unmount
  useEffect(() => {
    const timers = metaSyncTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Keep rollDigits aligned when the shared activeClass changes
  useEffect(() => {
    if (activeClass) {
      setRollDigits(clampRollDigits(activeClass.rollDigits));
    }
  }, [activeClass]);

  // Restore locally persisted Master Key sheet image for the active exam & set
  useEffect(() => {
    const persisted = loadPersistedOmrMasterImage(activeExamId, activeSetCode);
    if (persisted) {
      setMasterImage(persisted.dataUrl);
      setMasterFileName(persisted.fileName);
    } else {
      setMasterImage(null);
      setMasterFileName(null);
    }
  }, [activeExamId, activeSetCode]);

  // Subscribe to Firestore Exams & OMR Results when signed in (rosters come from SharedClassRosterContext)
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      setOmrCloudFromCache(false);
      setOmrCloudSyncError(null);
      setBatchRecords(loadBatchFromStorage());
      return;
    }

    if (!profileReady) return;

    setOmrCloudSyncError(null);
    const teacherId = user.uid;

    const unsubExams = subscribeTeacherExams(
      teacherId,
      (cloudExams, fromCache) => {
        setOmrCloudFromCache((prev) => prev || fromCache);
        if (cloudExams.length > 0) {
          setExams(cloudExams);
          saveLocalOmrExams(cloudExams);
          setActiveExamId((prevId) => {
            if (prevId && cloudExams.some((e) => e.id === prevId)) return prevId;
            const first = cloudExams[0];
            setExamTitle(first.name);
            setExamDate(first.examDate);
            setQuestionCount(first.questionCount);
            setRollDigits(first.rollDigits);
            setActiveSetCode(first.activeSetCode);
            setAnswerKey(first.answerKeys[first.activeSetCode] || '');
            setExamGraceQuestions(first.examGraceQuestions || []);
            return first.id;
          });
        }
      },
      (err) => {
        setOmrCloudSyncError(err.message);
      }
    );

    const unsubResults = subscribeTeacherOmrResults(
      teacherId,
      (cloudRecords, fromCache) => {
        setBatchRecords(cloudRecords);
        setOmrCloudFromCache((prev) => prev || fromCache);
        setActiveRecordId((currId) => {
          if (!currId) return currId;
          const match = cloudRecords.find((r) => r.id === currId);
          if (match) {
            setActiveResult(match.result);
          }
          return currId;
        });
      },
      (err) => {
        setOmrCloudSyncError(err.message);
      }
    );

    return () => {
      unsubExams();
      unsubResults();
    };
  }, [authReady, profileReady, user]);

  // Persist local offline mirror when signed out (and keep grace settings local)
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_KEY_BATCH, JSON.stringify(batchRecords));
    } catch {
      // Ignore storage quota issues
    }
  }, [batchRecords, user]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_GRACE,
        JSON.stringify({ questions: examGraceQuestions, note: graceNote })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [examGraceQuestions, graceNote]);

  const handleSelectActiveClass = (nextId: string) => {
    setActiveClassId(nextId);
    const found = rosters.find((c) => c.id === nextId);
    if (found) {
      setRollDigits(clampRollDigits(found.rollDigits));
    }
  };

  const handleUpdateRosters = (nextRosters: OmrClassSection[]) => {
    updateRosters(nextRosters);
  };

  const handleLoadStarterClassesToCloud = async () => {
    if (!user || !profileReady) return;
    setSyncingStarterOrLocal(true);
    setOmrCloudSyncError(null);
    try {
      const uploaded = await importLocalRostersToCloud();
      if (uploaded[0]) {
        setRollDigits(uploaded[0].rollDigits);
      }

      // Also upload any locally scanned guest OMR results if cloud results are empty
      const localResults = loadBatchFromStorage();
      if (batchRecords.length === 0 && localResults.length > 0) {
        await Promise.allSettled(
          localResults.map((rec) => saveOmrResultToFirestore(user.uid, rec, examTitle))
        );
      }
    } catch (err) {
      setOmrCloudSyncError(
        err instanceof Error ? err.message : 'Failed to import classes to cloud.'
      );
    } finally {
      setSyncingStarterOrLocal(false);
    }
  };

  const parsedKeyMap = useMemo(
    () => parseKeyToMap(answerKey, Math.max(100, questionCount)),
    [answerKey, questionCount]
  );

  const examGraceSet = useMemo(() => new Set(examGraceQuestions), [examGraceQuestions]);

  // Re-tally all existing batch sheets & active result whenever Answer Key or Exam-Wide Grace changes post-scan
  const reTallyAllSheets = (
    nextKeyMap: Map<number, string>,
    nextGraceSet: ReadonlySet<number>,
    reasonLabel: string,
    targetSetCode?: OmrSetCode
  ) => {
    if (batchRecords.length === 0 && !activeResult) {
      setReTallyNotice(null);
      return;
    }

    const updatedList = batchRecords.map((rec) => {
      if (activeExam && rec.examId && rec.examId !== activeExam.id) return rec;
      if (targetSetCode && rec.questionSetCode && rec.questionSetCode !== targetSetCode) return rec;
      return {
        ...rec,
        result: retallyOmrResult(rec.result, nextKeyMap, nextGraceSet),
      };
    });
    setBatchRecords(updatedList);
    setActiveResult((prev) => (prev ? retallyOmrResult(prev, nextKeyMap, nextGraceSet) : null));

    if (user && profileReady && updatedList.length > 0) {
      void Promise.allSettled(
        updatedList
          .filter((rec) => !activeExam || !rec.examId || rec.examId === activeExam.id)
          .map((rec) => updateOmrResultScoreInFirestore(user.uid, rec, examTitle))
      );
    }

    const affected = updatedList.filter(
      (rec) =>
        (!activeExam || !rec.examId || rec.examId === activeExam.id) &&
        (!targetSetCode || !rec.questionSetCode || rec.questionSetCode === targetSetCode)
    ).length;
    if (affected > 0) {
      setReTallyNotice(
        isOr
          ? `${reasonLabel} — ${affected}ଟି ସ୍କାନ୍ ପତ୍ରର ନମ୍ବର ପୁନଃ ଗଣନା ହୋଇଛି।`
          : `${reasonLabel} — re-tallied ${affected} scanned ${affected === 1 ? 'sheet' : 'sheets'} automatically.`
      );
    }
  };

  const applyAnswerKeyString = (nextKeyString: string, reasonLabel?: string) => {
    setAnswerKey(nextKeyString);
    mutateActiveExam((ex) => ({
      ...ex,
      answerKeys: {
        ...ex.answerKeys,
        [activeSetCode]: nextKeyString,
      },
    }));
    const nextMap = parseKeyToMap(nextKeyString, Math.max(100, questionCount));
    if (batchRecords.length > 0 || activeResult) {
      reTallyAllSheets(
        nextMap,
        examGraceSet,
        reasonLabel ||
          (isOr
            ? `ସେଟ୍ ${activeSetCode} ଉତ୍ତର ସୂଚୀ ଅପଡେଟ୍ ହୋଇଛି`
            : `Set ${activeSetCode} answer key updated`),
        activeSetCode
      );
    }
  };

  const handleQuestionCountChange = (nextCount: number) => {
    const clamped = clampExamQuestionCount(nextCount);
    setQuestionCount(clamped);
    mutateActiveExam((ex) => ({ ...ex, questionCount: clamped }));
  };

  const handleCycleKeyCell = (qNum: number) => {
    const nextMap = new Map(parsedKeyMap);
    const current = nextMap.get(qNum);
    const cycle = ['A', 'B', 'C', 'D', ''] as const;
    const idx = current ? cycle.indexOf(current as (typeof cycle)[number]) : -1;
    const nextVal = cycle[(idx + 1) % cycle.length];
    if (nextVal) {
      nextMap.set(qNum, nextVal);
    } else {
      nextMap.delete(qNum);
    }
    applyAnswerKeyString(
      serializeKeyMap(nextMap),
      isOr ? `Q${qNum} ଉତ୍ତର ସୂଚୀ ବଦଳାଗଲା` : `Q${qNum} answer key set to ${nextVal || 'Blank'}`
    );
  };

  const handleInlineMasterKeyChange = (qNum: number, nextOption: 'A' | 'B' | 'C' | 'D') => {
    const nextMap = new Map(parsedKeyMap);
    nextMap.set(qNum, nextOption);
    applyAnswerKeyString(
      serializeKeyMap(nextMap),
      isOr ? `Q${qNum} ସଠିକ୍ ଉତ୍ତର ${nextOption} ସେଟ୍ ହେଲା` : `Post-scan key updated: Q${qNum} → ${nextOption}`
    );
  };

  const handleToggleExamGraceQuestion = (qNum: number) => {
    const exists = examGraceQuestions.includes(qNum);
    const nextList = exists
      ? examGraceQuestions.filter((n) => n !== qNum)
      : [...examGraceQuestions, qNum].sort((a, b) => a - b);
    setExamGraceQuestions(nextList);
    const nextSet = new Set(nextList);
    reTallyAllSheets(
      parsedKeyMap,
      nextSet,
      exists
        ? isOr
          ? `Q${qNum} ରୁ ଗ୍ରେସ୍ ମାର୍କ ହଟାଗଲା`
          : `Removed exam-wide grace mark on Q${qNum}`
        : isOr
        ? `Q${qNum} ରେ +1 ଗ୍ରେସ୍ ମାର୍କ ଯୋଡ଼ାଗଲା`
        : `Awarded +1 exam-wide grace mark on Q${qNum}`
    );
  };

  const handleClearAllExamGrace = () => {
    setExamGraceQuestions([]);
    setGraceNote('');
    reTallyAllSheets(
      parsedKeyMap,
      new Set<number>(),
      isOr ? 'ସମସ୍ତ ଗ୍ରେସ୍ ମାର୍କ ସଫା କରାଗଲା' : 'Cleared all exam-wide grace marks'
    );
  };

  // Manual student answer override on active sheet (persists directly into batchRecords + Firestore)
  const applyPatchToActiveStudent = (
    patch: Parameters<typeof retallyOmrResult>[3]
  ) => {
    if (!activeResult) return;
    const updated = retallyOmrResult(activeResult, parsedKeyMap, examGraceSet, patch);
    setActiveResult(updated);
    if (activeRecordId) {
      let updatedRecForCloud: OmrBatchRecord | null = null;
      setBatchRecords((prev) =>
        prev.map((rec) => {
          if (rec.id !== activeRecordId) return rec;
          updatedRecForCloud = { ...rec, result: updated };
          return updatedRecForCloud;
        })
      );
      if (user && profileReady && updatedRecForCloud) {
        void updateOmrResultScoreInFirestore(user.uid, updatedRecForCloud, examTitle).catch((err) => {
          setCloudSyncError(err instanceof Error ? err.message : 'Could not save override to cloud.');
        });
      }
    }
  };

  const handleOverrideStudentAnswer = (qNum: number, nextChoice: StrictMarkedChoice) => {
    applyPatchToActiveStudent({
      overrideQuestion: { questionNumber: qNum, nextChoice },
    });
  };

  const handleRevertStudentAnswer = (qNum: number) => {
    applyPatchToActiveStudent({ revertQuestionNumber: qNum });
  };

  const handleToggleStudentOnlyGrace = (qNum: number) => {
    applyPatchToActiveStudent({ toggleStudentGraceQuestion: qNum });
  };

  const buildInspectorFromPipeline = (
    optical: OmrOpticalPipelineResult,
    engine: ActiveOpticalInspector['engine'],
    preprocessedOverride?: PreprocessedVisionGridResult | null
  ): ActiveOpticalInspector => ({
    sourceOverlayDataUrl: optical.sourceOverlayDataUrl,
    mappedGridOverlayDataUrl: optical.mappedGridOverlayDataUrl,
    deskewedSheetDataUrl: optical.deskewedSheetDataUrl,
    visionPreprocessedGrid: preprocessedOverride ?? optical.visionPreprocessedGrid,
    marksDetected: optical.registration.detectedMarksCount,
    skewAngleDeg: optical.registration.skewAngleDeg,
    perspectiveSkewPercent: optical.registration.perspectiveSkewPercent,
    gridLockConfidence: optical.gridLockConfidence,
    gridOffsetPx: optical.gridOffsetPx,
    engine,
    processingMs: optical.processingMs,
  });

  // Master Key Digitization: Registration-Mark Deskew + Optical Grid Mapping (with AI Fallback)
  const handleScanMasterKey = async (options?: {
    imageOverride?: string;
    manualCornersOverride?: CornerQuad | null;
    precomputedOptical?: OmrOpticalPipelineResult | null;
  }) => {
    const sourceImage = options?.imageOverride ?? masterImage;
    if (!sourceImage) return;
    setScanningMaster(true);
    setMasterError(null);
    setMasterResult(null);
    setMasterOpticalMeta(null);

    try {
      const started = performance.now();
      const optical =
        options?.precomputedOptical ??
        (await processOmrSheetWithRegistrationMarks(sourceImage, {
          questionCount,
          rollDigits,
          manualNormalizedCorners: options?.manualCornersOverride ?? null,
        }));

      const canScoreOptically =
        scanMode === 'auto_optical' &&
        optical.registration.found &&
        optical.gridLockConfidence >= 48 &&
        optical.readings.length === questionCount;

      if (canScoreOptically) {
        const keyPairs: string[] = [];
        const answerList: Array<{ questionNumber: number; correctOption: string }> = [];
        let detectedCount = 0;

        for (const r of optical.readings) {
          if (
            r.markedOption === 'A' ||
            r.markedOption === 'B' ||
            r.markedOption === 'C' ||
            r.markedOption === 'D'
          ) {
            keyPairs.push(`${r.questionNumber}:${r.markedOption}`);
            answerList.push({ questionNumber: r.questionNumber, correctOption: r.markedOption });
            detectedCount++;
          } else {
            answerList.push({ questionNumber: r.questionNumber, correctOption: '-' });
          }
        }

        const elapsedMs = Math.round(performance.now() - started);
        const result: OmrMasterKeyResult = {
          totalQuestions: questionCount,
          answerKeyString: keyPairs.join(', '),
          answers: answerList,
          detectedCount,
          sheetNotes: isOr
            ? `୪ କୋଣା ଚିହ୍ନ ଚିହ୍ନଟ (${optical.registration.skewAngleDeg}° ସିଧା) · ଅପ୍ଟିକାଲ୍ ଗ୍ରିଡ୍ ଲକ୍ ${optical.gridLockConfidence}%`
            : `Locked ${optical.registration.detectedMarksCount}/4 corner marks (deskewed ${optical.registration.skewAngleDeg}°) · Optical Grid Lock ${optical.gridLockConfidence}%`,
          scanDurationMs: elapsedMs,
        };

        setMasterOpticalMeta(buildInspectorFromPipeline(optical, 'OPTICAL_FIDUCIAL'));
        setMasterResult(result);
        if (result.answerKeyString) {
          applyAnswerKeyString(
            result.answerKeyString,
            isOr ? 'ନୂତନ ମାଷ୍ଟର ଉତ୍ତର ସୂଚୀ ସ୍କାନ୍ ହେଲା' : 'New Master Answer Key digitized'
          );
        }
        setShowKeyGrid(true);
        return;
      }

      const useDeskewed = Boolean(optical.registration.found && optical.deskewedSheetDataUrl);
      const preprocessed =
        optical.visionPreprocessedGrid ??
        (await preprocessOmrGridForGeminiVision(
          useDeskewed ? optical.deskewedSheetDataUrl! : sourceImage,
          { questionCount }
        ));

      const resp = await fetch('/api/learner/omr-master-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: preprocessed.dataUrl,
          totalQuestions: questionCount,
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Master key digitization failed.');

      const elapsedMs = Math.round(performance.now() - started);
      const engineUsed: ActiveOpticalInspector['engine'] = useDeskewed
        ? 'DESKEWED_AI'
        : 'AI_FALLBACK';

      const result: OmrMasterKeyResult = {
        ...data,
        sheetNotes: useDeskewed
          ? isOr
            ? `କୋଣା ଚିହ୍ନରୁ ସିଧା (${optical.registration.skewAngleDeg}°) · ମୋନୋକ୍ରୋମ୍ ଗ୍ରିଡ୍ (${preprocessed.width}×${preprocessed.height}, ${preprocessed.payloadKb}KB) + Gemini Vision`
            : `Deskewed (${optical.registration.skewAngleDeg}°) · Clipped Monochrome Grid (${preprocessed.width}×${preprocessed.height}, ${preprocessed.payloadKb}KB) + Gemini Vision`
          : isOr
          ? `କ୍ଲିପ୍ ମୋନୋକ୍ରୋମ୍ ବବଲ୍ ଗ୍ରିଡ୍ (${preprocessed.width}×${preprocessed.height}, ${preprocessed.payloadKb}KB) + Gemini Vision`
          : `Clipped Monochrome Grid (${preprocessed.width}×${preprocessed.height}, ${preprocessed.payloadKb}KB, -${preprocessed.sizeReductionPercent}%) + Gemini Vision`,
        scanDurationMs: elapsedMs,
      };
      setMasterOpticalMeta(buildInspectorFromPipeline(optical, engineUsed, preprocessed));
      setMasterResult(result);
      if (result.answerKeyString) {
        applyAnswerKeyString(
          result.answerKeyString,
          isOr ? 'ନୂତନ ମାଷ୍ଟର ଉତ୍ତର ସୂଚୀ ସ୍କାନ୍ ହେଲା' : 'New Master Answer Key digitized'
        );
      }
      setShowKeyGrid(true);
    } catch (err) {
      setMasterError(
        err instanceof Error ? err.message : 'Could not digitize Master Answer Key.'
      );
    } finally {
      setScanningMaster(false);
    }
  };

  // Finalize & persist a scored OMR sheet (called immediately when certainty >= 98%, or after teacher approves Mandatory Review)
  const commitFinalScoredSheet = (params: {
    questionNumbers: number[];
    finalChoices: Record<number, StrictMarkedChoice>;
    originalChoices: Record<number, StrictMarkedChoice>;
    optical: OmrOpticalPipelineResult;
    engineUsed: ActiveOpticalInspector['engine'];
    preprocessedForAi: PreprocessedVisionGridResult | null;
    overallCertaintyPercent: number;
    flaggedQuestionCount: number;
    teacherVerified: boolean;
    studentName: string;
    rollNumber: string;
    detectedRollNumber: string | null;
    questionSetCode: OmrSetCode;
    classSectionId?: string;
    classSectionLabel?: string;
    rosterMatchStatus: OmrRosterMatchStatus;
    scanDurationMs: number;
    jumpToResults?: boolean;
  }) => {
    const setKeyResolution = activeExam
      ? resolveAnswerKeyForSet(activeExam, params.questionSetCode)
      : {
          resolvedSetCode: params.questionSetCode,
          keyMap: parsedKeyMap,
          usedDetectedSet: false,
          fellBackFromSet: null,
        };
    const effectiveKeyMap =
      setKeyResolution.keyMap.size > 0 ? setKeyResolution.keyMap : parsedKeyMap;
    const effectiveSetCode = setKeyResolution.resolvedSetCode;
    const effectiveQuestionNums =
      effectiveKeyMap.size > 0
        ? Array.from(effectiveKeyMap.keys())
            .filter((q) => q >= 1 && q <= questionCount)
            .sort((a, b) => a - b)
        : params.questionNumbers;

    const strict = evaluateStrictOmrBreakdown({
      questionInputs: effectiveQuestionNums.map((qNum) => {
        const chosen = params.finalChoices[qNum] ?? 'BLANK';
        const original = params.originalChoices[qNum] ?? chosen;
        return {
          questionNumber: qNum,
          markedOption: chosen,
          originalMarkedOption: original,
        };
      }),
      answerKeyMap: effectiveKeyMap,
      examGraceQuestions: examGraceSet,
    });

    const stages = params.optical.preprocessingStages;
    const verificationSuffix = params.teacherVerified
      ? isOr
        ? ` · ଶିକ୍ଷକ ନିଶ୍ଚିତ (${params.overallCertaintyPercent.toFixed(1)}%→100%)`
        : ` · Teacher Verified (${params.overallCertaintyPercent.toFixed(1)}%→100%)`
      : isOr
      ? ` · ନିଶ୍ଚିତତା ${params.overallCertaintyPercent.toFixed(1)}%`
      : ` · Certainty ${params.overallCertaintyPercent.toFixed(1)}%`;

    const perimeterCount =
      params.optical.registration.perimeterDotCount ??
      params.optical.registration.detectedMarksCount;
    const sheetNotes = isOr
      ? `Set ${effectiveSetCode} · ${perimeterCount}/8 ପେରିମିଟର୍ ଲକ୍ · ${params.optical.registration.skewAngleDeg.toFixed(1)}° ଡେସ୍କ୍ୟୁ · Otsu ${stages.otsuThreshold}${verificationSuffix}${params.detectedRollNumber ? ` · ରୋଲ୍ ${params.detectedRollNumber}` : ''}`
      : `Set ${effectiveSetCode} · ${perimeterCount}/8 perimeter lock · Deskewed ${params.optical.registration.skewAngleDeg.toFixed(1)}° · Adaptive Otsu ${stages.otsuThreshold}${verificationSuffix}${params.detectedRollNumber ? ` · Roll ${params.detectedRollNumber}` : ''}`;

    const evaluated: OmrResult = {
      ...strict,
      detectedRollNumber: params.detectedRollNumber,
      detectedSetCode: effectiveSetCode,
      detectedClassSection: params.classSectionLabel ?? null,
      sheetNotes,
      scanDurationMs: params.scanDurationMs,
      alignmentInfo: {
        marksDetected: params.optical.registration.detectedMarksCount,
        skewAngleDeg: params.optical.registration.skewAngleDeg,
        perspectiveSkewPercent: params.optical.registration.perspectiveSkewPercent,
        gridLockConfidence: params.optical.gridLockConfidence,
        overallCertaintyPercent: params.teacherVerified ? 100 : params.overallCertaintyPercent,
        teacherVerified: params.teacherVerified,
        flaggedQuestionCount: params.flaggedQuestionCount,
        autoCroppedToFiducials: stages.autoCroppedToFiducials,
        adaptiveThresholdUsed: stages.otsuThreshold,
        engine: params.engineUsed,
      },
    };

    const newRecord: OmrBatchRecord = {
      id: `omr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      examId: activeExam?.id,
      examTitle: activeExam?.name || examTitle,
      examDate: activeExam?.examDate || examDate,
      questionSetCode: effectiveSetCode,
      studentName: params.studentName,
      rollNumber: params.rollNumber,
      classSectionId: params.classSectionId,
      classSectionLabel: params.classSectionLabel,
      detectedRollNumber: params.detectedRollNumber ?? undefined,
      rosterMatchStatus: params.rosterMatchStatus,
      scannedAt: new Date().toISOString(),
      scanDurationMs: params.scanDurationMs,
      result: evaluated,
    };

    const label = `${newRecord.studentName}${newRecord.rollNumber ? ` (Roll ${newRecord.rollNumber})` : ''} · Set ${effectiveSetCode}${
      newRecord.classSectionLabel ? ` · ${newRecord.classSectionLabel}` : ''
    }`;

    setBatchRecords((prev) => [newRecord, ...prev]);
    setActiveRecordId(newRecord.id);
    setActiveResult(evaluated);
    setActiveOpticalInspector(
      buildInspectorFromPipeline(params.optical, params.engineUsed, params.preprocessedForAi)
    );
    setActiveStudentLabel(label);
    setBreakdownFilter('ALL');
    setReTallyNotice(null);
    setPendingMandatoryReview(null);

    const syncAndCleanup = async () => {
      if (user && profileReady) {
        try {
          await saveOmrResultToFirestore(user.uid, newRecord, activeExam?.name || examTitle);
        } catch (err) {
          setCloudSyncError(err instanceof Error ? err.message : 'Failed to save OMR scan to cloud.');
        }
      }
      const cleanupJobId = pendingCleanupJobIdRef.current;
      pendingCleanupJobIdRef.current = null;
      if (cleanupJobId) {
        void fetch('/api/teacher/cleanup-student-copy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cleanupJobId }),
        }).catch(() => {
          // Server already purged copy in finally block
        });
      }
    };
    void syncAndCleanup();

    setStudentName('');
    setRollNumber('');
    // Clear evaluated student sheet copy from client memory right after marks are synced
    setStudentImage(null);
    setStudentFileName(null);

    if (params.jumpToResults) {
      setLastAutoScoredNotice(null);
      setWorkspaceTab('results');
    } else {
      setLastAutoScoredNotice({
        recordId: newRecord.id,
        studentLabel: label,
        score: evaluated.score,
        total: evaluated.totalQuestions,
        certainty: params.overallCertaintyPercent,
        setCode: effectiveSetCode,
      });
    }
  };

  const handleApproveMandatoryReview = (payload: ApprovedMandatoryReviewPayload) => {
    if (!pendingMandatoryReview) return;
    const fallbackName = isOr
      ? `ଛାତ୍ର ${batchRecords.length + 1}`
      : `Student ${batchRecords.length + 1}`;
    const finalName = payload.studentName || fallbackName;
    const finalRoll =
      payload.rollNumber ||
      pendingMandatoryReview.detectedRollNumber ||
      String(batchRecords.length + 1).padStart(rollDigits, '0');

    commitFinalScoredSheet({
      questionNumbers: pendingMandatoryReview.questionNumbers,
      finalChoices: payload.verifiedChoices,
      originalChoices: pendingMandatoryReview.originalChoices,
      optical: pendingMandatoryReview.optical,
      engineUsed: pendingMandatoryReview.engineUsed,
      preprocessedForAi: pendingMandatoryReview.preprocessedForAi,
      overallCertaintyPercent: pendingMandatoryReview.overallCertaintyPercent,
      flaggedQuestionCount: pendingMandatoryReview.flaggedQuestions.length,
      teacherVerified: true,
      studentName: finalName,
      rollNumber: finalRoll,
      detectedRollNumber: pendingMandatoryReview.detectedRollNumber,
      questionSetCode: payload.questionSetCode,
      classSectionId: payload.classSectionId,
      classSectionLabel: payload.classSectionLabel,
      rosterMatchStatus: payload.rosterMatchStatus,
      scanDurationMs: pendingMandatoryReview.scanDurationMs,
      jumpToResults: true,
    });
  };

  // Student OMR Scanning Pipeline:
  // Enforces Automated Pre-Processing (Auto-Crop to Fiducials -> Perspective Correction -> Adaptive Thresholding)
  // and strict 98% certainty gate (pauses score calculation for Mandatory Teacher Review when certainty < 98%).
  const handleEvaluateStudentOmr = async (options?: {
    imageOverride?: string;
    manualCornersOverride?: CornerQuad | null;
    precomputedOptical?: OmrOpticalPipelineResult | null;
    autoCaptured?: boolean;
  }) => {
    const sourceImage = options?.imageOverride ?? studentImage;
    if (!sourceImage || parsedKeyMap.size === 0) return;
    setEvaluatingStudent(true);
    setStudentError(null);
    setLastAutoScoredNotice(null);

    try {
      const started = performance.now();
      const optical =
        options?.precomputedOptical ??
        (await processOmrSheetWithRegistrationMarks(sourceImage, {
          questionCount,
          rollDigits,
          answerKeyMap: parsedKeyMap,
          manualNormalizedCorners: options?.manualCornersOverride ?? null,
        }));

      const canScoreOptically =
        (scanMode === 'auto_optical' || Boolean(options?.manualCornersOverride)) &&
        optical.registration.found &&
        optical.gridLockConfidence >= 48 &&
        optical.readings.length > 0;

      let engineUsed: ActiveOpticalInspector['engine'];
      let preprocessedForAi: PreprocessedVisionGridResult | null = optical.visionPreprocessedGrid;
      let aiDetectedRoll: string | null = null;
      let aiDetectedClassSection: string | null = null;

      const questionNumbers = Array.from(parsedKeyMap.keys())
        .filter((q) => q >= 1 && q <= questionCount)
        .sort((a, b) => a - b);

      const detectedChoices: Record<number, StrictMarkedChoice> = {};
      const originalChoices: Record<number, StrictMarkedChoice> = {};
      const questionConfidence: Record<number, number> = {};
      const fillScoresByQuestion: Record<number, Record<'A' | 'B' | 'C' | 'D', number>> = {};

      let overallCertaintyPercent = optical.overallCertaintyPercent;
      let flaggedQuestions = [...optical.flaggedQuestions];

      if (canScoreOptically) {
        engineUsed = 'OPTICAL_FIDUCIAL';
        const readingMap = new Map(optical.readings.map((r) => [r.questionNumber, r]));

        for (const qNum of questionNumbers) {
          const reading = readingMap.get(qNum);
          const marked = (reading?.markedOption ?? 'BLANK') as StrictMarkedChoice;
          detectedChoices[qNum] = marked;
          originalChoices[qNum] = marked;
          questionConfidence[qNum] = reading?.confidence ?? 85;
          if (reading?.fillScores) {
            fillScoresByQuestion[qNum] = reading.fillScores;
          }
        }
      } else {
        const useDeskewed = Boolean(optical.registration.found && optical.deskewedSheetDataUrl);
        engineUsed = useDeskewed ? 'DESKEWED_AI' : 'AI_FALLBACK';
        preprocessedForAi =
          optical.visionPreprocessedGrid ??
          (await preprocessOmrGridForGeminiVision(
            useDeskewed ? optical.deskewedSheetDataUrl! : sourceImage,
            { questionCount }
          ));

        const resp = await fetch('/api/learner/omr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image: preprocessedForAi.dataUrl,
            headerImage: optical.headerStripDataUrl ?? undefined,
            rollDigits,
            answerKey: answerKey.trim(),
            totalQuestions: questionCount,
            lang,
          }),
        });
        const data = (await resp.json()) as OmrResult & {
          error?: string;
          cleanupJobId?: string;
        };
        if (!resp.ok) throw new Error(data.error || 'OMR evaluation failed.');
        pendingCleanupJobIdRef.current = data.cleanupJobId ?? null;

        aiDetectedRoll = data.detectedRollNumber ? String(data.detectedRollNumber).trim() : null;
        aiDetectedClassSection = data.detectedClassSection
          ? String(data.detectedClassSection).trim()
          : null;

        const aiRowMap = new Map(
          (Array.isArray(data.breakdown) ? data.breakdown : []).map((row) => [
            row.questionNumber,
            row.markedOption,
          ])
        );
        const opticalReadingMap = new Map(optical.readings.map((r) => [r.questionNumber, r]));

        const aiFlagged: number[] = [];
        for (const qNum of questionNumbers) {
          const rawMarked = String(aiRowMap.get(qNum) ?? 'BLANK').toUpperCase();
          const normalizedChoice: StrictMarkedChoice =
            rawMarked === 'A' ||
            rawMarked === 'B' ||
            rawMarked === 'C' ||
            rawMarked === 'D' ||
            rawMarked === 'MULTIPLE'
              ? rawMarked
              : 'BLANK';
          detectedChoices[qNum] = normalizedChoice;
          originalChoices[qNum] = normalizedChoice;

          const optRead = opticalReadingMap.get(qNum);
          if (optRead?.fillScores) {
            fillScoresByQuestion[qNum] = optRead.fillScores;
          }
          // AI-assisted scans are capped at 94% certainty when fiducials weren't locked so teacher verifies
          const qConf = useDeskewed
            ? Math.min(97.2, optRead?.confidence ?? 94.5)
            : 88.0;
          questionConfidence[qNum] = qConf;
          if (qConf < STRICT_CERTAINTY_THRESHOLD || normalizedChoice === 'MULTIPLE') {
            aiFlagged.push(qNum);
          }
        }
        overallCertaintyPercent = useDeskewed ? Math.min(95.8, optical.overallCertaintyPercent) : 88.0;
        flaggedQuestions = aiFlagged;
      }

      const elapsedMs = Math.round(performance.now() - started);

      // Automated Student Roster Mapping (Optical Roll Number + Class/Section -> Student Name)
      const trimmedName = studentName.trim();
      const trimmedRoll = rollNumber.trim();
      const detectedRoll = optical.detectedRollNumber || aiDetectedRoll || null;
      const rollForLookup = trimmedRoll || detectedRoll || '';

      const rosterLookup = lookupStudentInRosters({
        rosters,
        rollNumber: rollForLookup,
        preferredClassSectionId: activeClassId || null,
        detectedClassSectionText: aiDetectedClassSection,
      });

      const resolvedClass = rosterLookup.classSection || activeClass || null;
      const resolvedClassLabel = resolvedClass
        ? formatClassSectionLabel(resolvedClass)
        : aiDetectedClassSection || undefined;

      const fallbackName = isOr
        ? `ଛାତ୍ର ${batchRecords.length + 1}`
        : `Student ${batchRecords.length + 1}`;

      const resolvedName =
        trimmedName ||
        (rosterLookup.matched && rosterLookup.student ? rosterLookup.student.name : fallbackName);

      const resolvedRoll =
        trimmedRoll ||
        (rosterLookup.matched
          ? rosterLookup.normalizedRoll
          : detectedRoll || String(batchRecords.length + 1).padStart(rollDigits, '0'));

      const rosterMatchStatus: OmrRosterMatchStatus =
        rosterLookup.matched
          ? 'MATCHED'
          : detectedRoll
          ? 'UNMAPPED'
          : 'MANUAL';

      // Detect Question Set Code (A/B/C/D) automatically from the darkened Set Code row
      const detectedSetCode = optical.detectedSetCode ?? null;
      const resolvedSetCode: OmrSetCode = detectedSetCode ?? activeSetCode;

      // Instant-Lock 8-Point Auto-Capture scores immediately without blocking modals or re-scan loops.
      // Only manual unaligned photo uploads with <98% certainty open the teacher review screen.
      const isInstantLockedAutoScan = Boolean(options?.autoCaptured && canScoreOptically);
      const needsMandatoryReview =
        !isInstantLockedAutoScan &&
        (overallCertaintyPercent < STRICT_CERTAINTY_THRESHOLD || flaggedQuestions.length > 0);

      if (needsMandatoryReview) {
        setPendingMandatoryReview({
          sourceImage,
          fileName: studentFileName || `omr-scan-${Date.now()}.jpg`,
          optical,
          engineUsed,
          preprocessedForAi,
          overallCertaintyPercent,
          flaggedQuestions,
          questionNumbers,
          detectedChoices,
          originalChoices,
          questionConfidence,
          fillScoresByQuestion,
          initialStudentName: resolvedName,
          initialRollNumber: resolvedRoll,
          detectedRollNumber: detectedRoll,
          detectedSetCode,
          initialSetCode: resolvedSetCode,
          detectedClassSection: resolvedClassLabel ?? null,
          resolvedClassId: resolvedClass?.id,
          resolvedClassLabel,
          rosterMatchStatus,
          scanDurationMs: elapsedMs,
        });
        setWorkspaceTab('scan');
        return;
      }

      // 8-Point Locked or >=98% Certainty: Score & save immediately using the detected Question Set Key
      commitFinalScoredSheet({
        questionNumbers,
        finalChoices: detectedChoices,
        originalChoices,
        optical,
        engineUsed,
        preprocessedForAi,
        overallCertaintyPercent,
        flaggedQuestionCount: 0,
        teacherVerified: false,
        studentName: resolvedName,
        rollNumber: resolvedRoll,
        detectedRollNumber: detectedRoll,
        questionSetCode: resolvedSetCode,
        classSectionId: resolvedClass?.id,
        classSectionLabel: resolvedClassLabel,
        rosterMatchStatus,
        scanDurationMs: elapsedMs,
        jumpToResults: false,
      });
    } catch (err) {
      setStudentError(err instanceof Error ? err.message : 'Could not evaluate OMR sheet.');
    } finally {
      setEvaluatingStudent(false);
    }
  };

  // Demo synthetic sheet generators (cycles through saved Class Roster students to showcase live Roll -> Name auto-mapping)
  const buildDemoMasterSheetUrl = (simulateCameraSkew = true): string => {
    const sampleMap = parseKeyToMap(generateSampleKeyString(questionCount), questionCount);
    return renderSyntheticOmrSheetDataUrl(
      questionCount,
      sampleMap,
      'MASTER ANSWER KEY SHEET',
      {
        simulateCameraSkew,
        rollDigits,
      }
    );
  };

  const buildDemoStudentSheetUrl = (
    simulateCameraSkew = true,
    includeAmbiguousDoubleMarks = true
  ): string => {
    const baseKey =
      parsedKeyMap.size >= 5
        ? parsedKeyMap
        : parseKeyToMap(generateSampleKeyString(questionCount), questionCount);
    const studentMap = new Map<number, string>();
    for (let q = 1; q <= questionCount; q++) {
      const right = baseKey.get(q) || OPTIONS[(q - 1) % 4];
      if (q % 9 === 0) {
        // Strictly blank (UNATTEMPTED — 0 impact)
        continue;
      } else if (includeAmbiguousDoubleMarks && (q === 4 || q % 13 === 0)) {
        // Double darkened bubbles (INVALID_MULTIPLE — triggers <98% Mandatory Review Screen)
        const second = OPTIONS[(OPTIONS.indexOf(right as (typeof OPTIONS)[number]) + 1) % 4];
        studentMap.set(q, `${right}${second}`);
      } else if (q % 6 === 0) {
        // Single incorrect option
        const alt = OPTIONS[(OPTIONS.indexOf(right as (typeof OPTIONS)[number]) + 1) % 4];
        studentMap.set(q, alt);
      } else {
        studentMap.set(q, right);
      }
    }

    const demoClass =
      activeClass && activeClass.students.length > 0
        ? activeClass
        : rosters.find((c) => c.students.length > 0) ?? null;
    const demoStudent =
      demoClass && demoClass.students.length > 0
        ? demoClass.students[demoStudentIdxRef.current++ % demoClass.students.length]
        : null;
    const demoDigits = demoClass ? demoClass.rollDigits : rollDigits;
    const demoRoll = demoStudent
      ? formatRollDigits(demoStudent.rollNumber, demoDigits)
      : formatRollDigits(rollNumber || '01', demoDigits);
    const demoClassLabel = demoClass ? formatClassSectionLabel(demoClass) : 'Class 10 - Sec A';

    return renderSyntheticOmrSheetDataUrl(
      questionCount,
      studentMap,
      examTitle.trim() || `STUDENT OMR — ROLL ${demoRoll}`,
      {
        simulateCameraSkew,
        rollDigits: demoDigits,
        prefilledRollNumber: demoRoll,
        questionSetCode: activeSetCode,
        studentName: demoStudent?.name,
        classSectionLabel: demoClassLabel,
      }
    );
  };

  const handleLoadDemoMasterSheet = () => {
    const dataUrl = buildDemoMasterSheetUrl();
    setMasterImage(dataUrl);
    setMasterFileName(`demo-skewed-master-${questionCount}q.jpg`);
    setMasterResult(null);
    setMasterOpticalMeta(null);
    setMasterError(null);
  };

  const handleLoadDemoStudentSheet = (cleanHighCertainty = false) => {
    const dataUrl = buildDemoStudentSheetUrl(true, !cleanHighCertainty);
    // Leave manual inputs empty so grading demonstrates optical Roll -> Roster Student Name auto-mapping
    setStudentName('');
    setRollNumber('');
    setStudentImage(dataUrl);
    setStudentFileName(
      cleanHighCertainty
        ? `demo-clean-99pct-${questionCount}q-${rollDigits}d.jpg`
        : `demo-review-needed-${questionCount}q-${rollDigits}d.jpg`
    );
    setStudentError(null);
  };

  const handleViewfinderConfirm = (payload: ViewfinderCapturePayload) => {
    if (viewfinderTarget === 'master') {
      setMasterImage(payload.imageDataUrl);
      setMasterFileName(payload.fileName);
      savePersistedOmrMasterImage(activeExamId, activeSetCode, {
        dataUrl: payload.imageDataUrl,
        fileName: payload.fileName,
        savedAt: new Date().toISOString(),
      });
      setMasterError(null);
      void handleScanMasterKey({
        imageOverride: payload.imageDataUrl,
        manualCornersOverride: payload.manualNormalizedCorners ?? null,
        precomputedOptical: payload.precomputedOptical ?? null,
      });
    } else if (viewfinderTarget === 'student') {
      setStudentImage(payload.imageDataUrl);
      setStudentFileName(payload.fileName);
      setStudentError(null);
      if (parsedKeyMap.size > 0) {
        void handleEvaluateStudentOmr({
          imageOverride: payload.imageDataUrl,
          manualCornersOverride: payload.manualNormalizedCorners ?? null,
          precomputedOptical: payload.precomputedOptical ?? null,
          autoCaptured: payload.autoCaptured,
        });
      }
    }
  };

  const handleDirectFileUpload = (file: File, target: 'master' | 'student') => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      if (target === 'master') {
        setMasterImage(reader.result);
        setMasterFileName(file.name);
        savePersistedOmrMasterImage(activeExamId, activeSetCode, {
          dataUrl: reader.result,
          fileName: file.name,
          savedAt: new Date().toISOString(),
        });
        setMasterResult(null);
        setMasterOpticalMeta(null);
        setMasterError(null);
      } else {
        setStudentImage(reader.result);
        setStudentFileName(file.name);
        setStudentError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpdateRecordMeta = (
    id: string,
    field: 'studentName' | 'rollNumber',
    value: string
  ) => {
    let updatedForCloud: OmrBatchRecord | null = null;
    setBatchRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== id) return rec;
        let nextRec: OmrBatchRecord = { ...rec, [field]: value };

        // If teacher edits roll number, re-attempt roster auto-mapping cleanly
        if (field === 'rollNumber') {
          const lookup = lookupStudentInRosters({
            rosters,
            rollNumber: value,
            preferredClassSectionId: rec.classSectionId || activeClassId || null,
          });
          if (lookup.matched && lookup.student && lookup.classSection) {
            nextRec = {
              ...nextRec,
              studentName: lookup.student.name,
              classSectionId: lookup.classSection.id,
              classSectionLabel: formatClassSectionLabel(lookup.classSection),
              rosterMatchStatus: 'MATCHED',
            };
          } else {
            nextRec = {
              ...nextRec,
              rosterMatchStatus: value.trim() ? 'UNMAPPED' : 'MANUAL',
            };
          }
        }

        updatedForCloud = nextRec;
        if (id === activeRecordId) {
          setActiveStudentLabel(
            `${nextRec.studentName}${nextRec.rollNumber ? ` (Roll ${nextRec.rollNumber})` : ''}${
              nextRec.classSectionLabel ? ` · ${nextRec.classSectionLabel}` : ''
            }`
          );
        }
        return nextRec;
      })
    );

    if (user && profileReady && updatedForCloud) {
      const targetRecord = updatedForCloud;
      const existingTimer = metaSyncTimersRef.current.get(id);
      if (existingTimer) window.clearTimeout(existingTimer);
      const timerId = window.setTimeout(() => {
        metaSyncTimersRef.current.delete(id);
        void updateOmrResultMetaInFirestore(user.uid, targetRecord).catch((err) => {
          setCloudSyncError(err instanceof Error ? err.message : 'Failed to update student metadata.');
        });
      }, 450);
      metaSyncTimersRef.current.set(id, timerId);
    }
  };

  const handleDeleteRecord = (id: string) => {
    setBatchRecords((prev) => prev.filter((r) => r.id !== id));
    if (activeRecordId === id) {
      setActiveRecordId(null);
      setActiveResult(null);
      setActiveOpticalInspector(null);
    }
    if (user && profileReady) {
      void deleteOmrResultFromFirestore(user.uid, id).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to delete result from cloud.');
      });
    }
  };

  const handleClearBatch = () => {
    const idsToDelete = batchRecords.map((r) => r.id);
    setBatchRecords([]);
    setActiveRecordId(null);
    setActiveResult(null);
    setActiveOpticalInspector(null);
    setReTallyNotice(null);
    if (user && profileReady && idsToDelete.length > 0) {
      void clearAllOmrResultsFromFirestore(user.uid, idsToDelete).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to clear cloud results.');
      });
    }
  };

  const visibleBatchRecords = useMemo(() => {
    if (resultsFilterMode === 'ALL' || !activeExam) return batchRecords;
    return batchRecords.filter(
      (r) => !r.examId || r.examId === activeExam.id
    );
  }, [batchRecords, resultsFilterMode, activeExam]);

  const batchStats = useMemo(() => {
    if (visibleBatchRecords.length === 0) {
      return { avgScore: 0, avgAccuracy: 0, highestScore: 0, avgTimeSec: 0 };
    }
    const totalScore = visibleBatchRecords.reduce((acc, r) => acc + r.result.score, 0);
    const totalAcc = visibleBatchRecords.reduce((acc, r) => acc + r.result.accuracyPercent, 0);
    const totalMs = visibleBatchRecords.reduce((acc, r) => acc + r.scanDurationMs, 0);
    const highestScore = Math.max(...visibleBatchRecords.map((r) => r.result.score));
    return {
      avgScore: Number((totalScore / visibleBatchRecords.length).toFixed(1)),
      avgAccuracy: Number((totalAcc / visibleBatchRecords.length).toFixed(1)),
      highestScore,
      avgTimeSec: Number((totalMs / visibleBatchRecords.length / 1000).toFixed(2)),
    };
  }, [visibleBatchRecords]);

  const activeCounts = useMemo(() => {
    if (!activeResult) {
      return {
        graceCount: 0,
        invalidMultipleCount: 0,
        overriddenCount: 0,
      };
    }
    const graceCount =
      activeResult.graceCount ??
      activeResult.breakdown.filter((r) => r.status === 'GRACE').length;
    const invalidMultipleCount =
      activeResult.invalidMultipleCount ??
      activeResult.breakdown.filter((r) => r.status === 'INVALID_MULTIPLE').length;
    const overriddenCount = activeResult.breakdown.filter((r) => Boolean(r.isOverridden)).length;
    return { graceCount, invalidMultipleCount, overriddenCount };
  }, [activeResult]);

  const filteredBreakdown = useMemo(() => {
    if (!activeResult) return [];
    if (breakdownFilter === 'ALL') return activeResult.breakdown;
    if (breakdownFilter === 'OVERRIDDEN') {
      return activeResult.breakdown.filter((row) => Boolean(row.isOverridden));
    }
    return activeResult.breakdown.filter((row) => row.status === breakdownFilter);
  }, [activeResult, breakdownFilter]);

  const colLayoutCount = questionCount <= 40 ? 2 : questionCount <= 60 ? 3 : 4;

  const totalRosterStudents = useMemo(
    () => rosters.reduce((sum, c) => sum + c.students.length, 0),
    [rosters]
  );

  return (
    <div className="space-y-6">
      {/* FULL-SCREEN PRECISION VIEWFINDER & ALIGNMENT STUDIO */}
      <OmrPrecisionViewfinder
        open={viewfinderTarget !== null}
        lang={lang}
        questionCount={questionCount}
        rollDigits={rollDigits}
        targetLabel={
          viewfinderTarget === 'master'
            ? isOr
              ? 'ମାଷ୍ଟର ଉତ୍ତର ପତ୍ର'
              : 'Master Answer Key'
            : isOr
            ? `ଛାତ୍ର OMR (${studentName.trim() || (rollNumber ? `Roll ${rollNumber}` : `${rollDigits}-Digit Auto Roll`)})`
            : `Student OMR (${studentName.trim() || (rollNumber ? `Roll ${rollNumber}` : `${rollDigits}-Digit Auto Roll`)})`
        }
        answerKeyMap={viewfinderTarget === 'student' ? parsedKeyMap : undefined}
        onClose={() => setViewfinderTarget(null)}
        onConfirmCapture={handleViewfinderConfirm}
        onRequestDemoSheet={
          viewfinderTarget === 'master'
            ? () => buildDemoMasterSheetUrl(true)
            : () => buildDemoStudentSheetUrl(true, false)
        }
        onRequestFlatDemoSheet={
          viewfinderTarget === 'master'
            ? () => buildDemoMasterSheetUrl(false)
            : () => buildDemoStudentSheetUrl(false, false)
        }
      />

      {/* Hidden direct file inputs for optional gallery upload */}
      <input
        ref={masterFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleDirectFileUpload(f, 'master');
          e.target.value = '';
        }}
      />
      <input
        ref={studentFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleDirectFileUpload(f, 'student');
          e.target.value = '';
        }}
      />

      {/* TEACHER CLOUD ACCOUNT & OFFLINE PERSISTENCE BAR (SPARK PLAN: FIRESTORE + GOOGLE AUTH) */}
      <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {user ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Teacher'}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full border border-emerald-200 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'T').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {user.displayName || (isOr ? 'ଶିକ୍ଷକ ଖାତା' : 'Teacher Account')}
                    </p>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                      {isOnline ? (
                        <Cloud className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CloudOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      )}
                      <span>
                        {!isOnline
                          ? isOr
                            ? 'ଅଫଲାଇନ୍ ମୋଡ୍ (ସ୍ଥାନୀୟ କ୍ୟାଶ୍ ସକ୍ରିୟ)'
                            : 'Offline Mode (Changes Saved Locally)'
                          : cloudFromCache
                          ? isOr
                            ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍ (ଅଫଲାଇନ୍ ସୁରକ୍ଷିତ)'
                            : 'Cloud Sync · Offline Ready'
                          : isOr
                          ? 'ଫାୟାରଷ୍ଟୋର୍ ସିଙ୍କ୍ ସକ୍ରିୟ'
                          : 'Cloud Synced · Offline Ready'}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {cloudClassesLoaded && rosters.length === 0 && (
                  <button
                    type="button"
                    disabled={syncingStarterOrLocal}
                    onClick={() => void handleLoadStarterClassesToCloud()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[40px]"
                  >
                    {syncingStarterOrLocal ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isOr ? 'ନମୁନା ଶ୍ରେଣୀ କ୍ଲାଉଡ୍‌ରେ ଯୋଡ଼ନ୍ତୁ' : 'Import Local / Starter Rosters'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[40px]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ସାଇନ୍ ଆଉଟ୍' : 'Sign Out'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                  <Cloud className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {isOr
                      ? 'ଶିକ୍ଷକ କ୍ଲାଉଡ୍ ସିଙ୍କ୍ ଓ ଅଫଲାଇନ୍ ବ୍ୟାକଅପ୍'
                      : 'Teacher Cloud Sync & Offline Persistence'}
                  </p>
                  <p className="text-xs text-slate-600">
                    {isOr
                      ? 'Google ସହିତ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ — ଶ୍ରେଣୀ, ଛାତ୍ର ତାଲିକା ଓ OMR ଫଳାଫଳ ସୁରକ୍ଷିତ ରହିବ ଏବଂ ଇଣ୍ଟରନେଟ୍ ନଥିଲେ ବି କାମ କରିବ।'
                      : 'Sign in with Google to save Classes, Student Rosters, and OMR Results securely under your teacher ID with offline support.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={signingIn || !authReady}
                onClick={() => void signIn()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px] shrink-0"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4 text-emerald-400" />
                )}
                <span>{isOr ? 'Google ସହିତ ସାଇନ୍ ଇନ୍' : 'Sign in with Google'}</span>
              </button>
            </>
          )}
        </div>

        {(authError || cloudSyncError) && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
            <span>{authError || cloudSyncError}</span>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setCloudSyncError(null);
              }}
              className="text-amber-800 hover:text-amber-950 font-semibold cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ' : 'Dismiss'}
            </button>
          </div>
        )}
      </section>

      {/* 5-SUB-TAB OMR SCANNER NAVIGATION: Exams | Scan Sheet | Master Key | Manage Classes | Results */}
      <nav
        aria-label="OMR Scanner Sub-Tabs"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200"
      >
        <button
          type="button"
          onClick={() => setWorkspaceTab('exams')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold transition-all cursor-pointer min-h-[46px] ${
            workspaceTab === 'exams'
              ? 'bg-white text-emerald-950 shadow-xs border border-emerald-200'
              : 'text-slate-700 hover:text-slate-950'
          }`}
        >
          <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{isOr ? 'ପରୀକ୍ଷା' : 'Exams'}</span>
          <span className="font-mono-tabular text-xs font-semibold text-slate-500">
            ({exams.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceTab('scan')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold transition-all cursor-pointer min-h-[46px] ${
            workspaceTab === 'scan'
              ? 'bg-white text-emerald-950 shadow-xs border border-emerald-200'
              : 'text-slate-700 hover:text-slate-950'
          }`}
        >
          <ScanLine className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{isOr ? 'ସିଟ୍ ସ୍କାନ୍' : 'Scan Sheet'}</span>
          {pendingMandatoryReview && (
            <span className="font-mono-tabular text-xs font-bold text-amber-700">(!)</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceTab('master-key')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold transition-all cursor-pointer min-h-[46px] ${
            workspaceTab === 'master-key'
              ? 'bg-white text-emerald-950 shadow-xs border border-emerald-200'
              : 'text-slate-700 hover:text-slate-950'
          }`}
        >
          <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{isOr ? 'ମାଷ୍ଟର କି' : 'Master Key'}</span>
          <span className="font-mono-tabular text-xs font-semibold text-slate-500">
            ({activeSetCode}:{parsedKeyMap.size}/{questionCount})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceTab('classes')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold transition-all cursor-pointer min-h-[46px] ${
            workspaceTab === 'classes'
              ? 'bg-white text-emerald-950 shadow-xs border border-emerald-200'
              : 'text-slate-700 hover:text-slate-950'
          }`}
        >
          <Users className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{isOr ? 'ଶ୍ରେଣୀ' : 'Manage Classes'}</span>
          <span className="font-mono-tabular text-xs font-semibold text-slate-500">
            ({rosters.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceTab('results')}
          className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold transition-all cursor-pointer min-h-[46px] col-span-2 sm:col-span-1 ${
            workspaceTab === 'results'
              ? 'bg-white text-emerald-950 shadow-xs border border-emerald-200'
              : 'text-slate-700 hover:text-slate-950'
          }`}
        >
          <ClipboardCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{isOr ? 'ଫଳାଫଳ' : 'Results'}</span>
          <span className="font-mono-tabular text-xs font-bold text-emerald-800">
            ({visibleBatchRecords.length})
          </span>
        </button>
      </nav>

      {/* ===================================================================== */}
      {/* SUB-TAB 0: EXAMS (EXAM & DATE MANAGEMENT + 20-100 MCQs)                */}
      {/* ===================================================================== */}
      {workspaceTab === 'exams' && (
        <OmrExamsManager
          lang={lang}
          exams={exams}
          activeExamId={activeExam?.id || ''}
          rosters={rosters}
          batchRecords={batchRecords}
          onSelectExam={handleSelectExam}
          onCreateExam={handleCreateExam}
          onUpdateExam={handleUpdateExam}
          onDeleteExam={handleDeleteExam}
          onOpenMasterKey={(examId) => {
            handleSelectExam(examId);
            setWorkspaceTab('master-key');
          }}
          onOpenScan={(examId) => {
            handleSelectExam(examId);
            setWorkspaceTab('scan');
          }}
          onOpenResults={(examId) => {
            handleSelectExam(examId);
            setResultsFilterMode('ACTIVE_EXAM');
            setWorkspaceTab('results');
          }}
          onOpenPrintSheets={(examId) => {
            handleSelectExam(examId);
            setShowSheetGenerator(true);
            setWorkspaceTab('classes');
          }}
          onOpenManageClasses={() => {
            setShowSheetGenerator(false);
            setWorkspaceTab('classes');
          }}
        />
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 1: SCAN SHEET (ENFORCED PRE-PROCESSING + 98% MANDATORY REVIEW) */}
      {/* ===================================================================== */}
      {workspaceTab === 'scan' && (
        <div className="space-y-6">
          {/* Mandatory Review Screen triggered automatically whenever certainty < 98% */}
          {pendingMandatoryReview ? (
            <OmrMandatoryReviewScreen
              lang={lang}
              pending={pendingMandatoryReview}
              rosters={rosters}
              activeClassId={activeClassId}
              onApproveAndScore={handleApproveMandatoryReview}
              onDiscard={() => setPendingMandatoryReview(null)}
            />
          ) : (
            <>
              {/* Instant-Lock Auto-Scored Confirmation Banner */}
              {lastAutoScoredNotice && (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-emerald-950">
                        {isOr
                          ? `8-Point ଲକ୍ ସ୍କୋରିଂ ସମ୍ପୂର୍ଣ୍ଣ (${lastAutoScoredNotice.certainty.toFixed(1)}%)`
                          : `8-Point Lock Scored (${lastAutoScoredNotice.certainty.toFixed(1)}% Certainty)`}
                      </p>
                      <p className="text-xs text-emerald-900 font-mono-tabular mt-0.5">
                        {lastAutoScoredNotice.studentLabel} · Score: {lastAutoScoredNotice.score}/
                        {lastAutoScoredNotice.total}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setViewfinderTarget('student')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ପରବର୍ତ୍ତୀ ସିଟ୍ ସ୍କାନ୍' : 'Scan Next Sheet'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkspaceTab('results')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-100/60 text-emerald-950 px-4 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଫଳାଫଳ ଦେଖନ୍ତୁ' : 'View Results'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Compact Active Exam & Class Context Strip */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      {isOr ? 'OMR ସିଟ୍ ସ୍କାନର୍' : 'Scan Student OMR Sheet'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                      {isOr
                        ? 'ଅଟୋ-କ୍ରପ୍, ପର୍ସପେକ୍ଟିଭ୍ ସଂଶୋଧନ ଓ ଆଡାପ୍ଟିଭ୍ ଥ୍ରେସହୋଲ୍ଡିଂ ସହିତ 98% ନିଶ୍ଚିତତା ଯାଞ୍ଚ।'
                        : 'Enforces fiducial auto-crop, perspective correction, adaptive thresholding, and a strict 98% certainty review gate.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWorkspaceTab('master-key')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer min-h-[40px]"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-emerald-800" />
                      <span>
                        {parsedKeyMap.size}/{questionCount}Q {isOr ? 'ମାଷ୍ଟର କି' : 'Master Key'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSheetGenerator(true);
                        setWorkspaceTab('classes');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-950 cursor-pointer min-h-[40px]"
                    >
                      <Printer className="w-3.5 h-3.5 text-emerald-800" />
                      <span>{isOr ? 'OMR ପ୍ରିଣ୍ଟ୍' : 'Print Sheets'}</span>
                    </button>
                  </div>
                </div>

                {/* Enforced Automated Pre-Processing Pipeline Readout */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <span className="font-mono-tabular text-[11px] font-bold text-emerald-800">
                      01 · AUTO-CROP
                    </span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {isOr ? '୪ କୋଣା ଫିଡୁସିଆଲ୍ ଲକ୍' : '4-Corner Fiducial Lock'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <span className="font-mono-tabular text-[11px] font-bold text-emerald-800">
                      02 · DESKEW
                    </span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {isOr ? 'ପର୍ସପେକ୍ଟିଭ୍ ସଂଶୋଧନ' : 'Homography Correction'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <span className="font-mono-tabular text-[11px] font-bold text-emerald-800">
                      03 · BINARIZE
                    </span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {isOr ? 'ଆଡାପ୍ଟିଭ୍ ଥ୍ରେସହୋଲ୍ଡିଂ' : 'Adaptive Thresholding'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                    <span className="font-mono-tabular text-[11px] font-bold text-amber-900">
                      04 · ≥ 98% GATE
                    </span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {isOr ? '<98% ହେଲେ ବାଧ୍ୟତାମୂଳକ ଯାଞ୍ଚ' : 'Mandatory Review < 98%'}
                    </p>
                  </div>
                </div>

                {/* Active Exam + Class Roster + Optional Student Override Row */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end pt-1">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                      <span>{isOr ? 'ସକ୍ରିୟ ପରୀକ୍ଷା' : 'Active Exam'}</span>
                    </label>
                    <select
                      value={activeExam?.id || ''}
                      onChange={(e) => handleSelectExam(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                    >
                      {exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} · {ex.examDate} · {ex.questionCount}Q
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                      <span>{isOr ? 'ସକ୍ରିୟ ଶ୍ରେଣୀ ତାଲିକା' : 'Active Class Roster'}</span>
                    </label>
                    <select
                      value={activeClassId}
                      onChange={(e) => handleSelectActiveClass(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                    >
                      <option value="">
                        {isOr
                          ? `ସମସ୍ତ ଶ୍ରେଣୀ (${rosters.length})`
                          : `Auto-Detect All (${rosters.length})`}
                      </option>
                      {rosters.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {formatClassSectionLabel(cls)} · {cls.students.length} · {cls.rollDigits}D
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {isOr
                        ? 'ଛାତ୍ରଙ୍କ ନାମ (ଅଟୋ ମ୍ୟାପ୍)'
                        : 'Student Name (Auto-Map)'}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder={isOr ? 'ରୋଲ୍‌ରୁ ସ୍ୱୟଂ ଚିହ୍ନଟ' : 'Auto-mapped'}
                        className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {isOr ? `ରୋଲ୍ (${rollDigits}D)` : `Roll (${rollDigits}D)`}
                    </label>
                    <div className="relative">
                      <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder={'0'.repeat(rollDigits)}
                        className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm font-mono-tabular text-slate-900 min-h-[44px]"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* PRIMARY CAPTURE & UPLOAD WORKSPACE */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs">
                  {parsedKeyMap.size === 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-center justify-between gap-3 text-xs text-amber-950">
                      <span className="font-semibold">
                        {isOr
                          ? 'ସ୍କାନ୍ ପୂର୍ବରୁ ମାଷ୍ଟର ଉତ୍ତର ସୂଚୀ ସେଟ୍ କରନ୍ତୁ।'
                          : 'Set up your Master Answer Key before scanning student sheets.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('master-key')}
                        className="rounded-lg bg-amber-700 text-white px-3 py-1.5 font-bold cursor-pointer shrink-0"
                      >
                        {isOr ? 'ମାଷ୍ଟର କି ଖୋଲନ୍ତୁ' : 'Go to Master Key'}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={parsedKeyMap.size === 0 || evaluatingStudent}
                    onClick={() => setViewfinderTarget('student')}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-5 py-4 text-base font-bold cursor-pointer min-h-[56px]"
                  >
                    <Camera className="w-5 h-5 shrink-0" />
                    <span>
                      {isOr
                        ? '8-Point ଅଟୋ-ସ୍କାନର୍ ଖୋଲନ୍ତୁ'
                        : 'Open 8-Point Instant Auto-Scanner'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => studentFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer min-h-[42px]"
                    >
                      <Upload className="w-4 h-4 text-slate-600" />
                      <span>{isOr ? 'ଫଟୋ ଫାଇଲ୍ ଅପଲୋଡ୍' : 'Upload Sheet Photo'}</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleLoadDemoStudentSheet(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{isOr ? '8-Point ସଫା ଡେମୋ' : '8-Point Clean Demo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadDemoStudentSheet(false)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>
                          {isOr ? 'ଡେମୋ (<98% ଯାଞ୍ଚ)' : 'Flagged Demo (<98%)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Uploaded Student Sheet Preview */}
                  {studentImage && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 truncate">
                          {studentFileName || 'student-omr-sheet.jpg'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentImage(null);
                            setStudentFileName(null);
                          }}
                          aria-label="Clear student sheet preview"
                          className="text-slate-500 hover:text-red-700 p-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <img
                        src={studentImage}
                        alt="Student OMR sheet preview"
                        className="w-full h-56 object-contain rounded-lg bg-white border border-slate-200"
                      />

                      <button
                        type="button"
                        disabled={parsedKeyMap.size === 0 || evaluatingStudent}
                        onClick={() => void handleEvaluateStudentOmr()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer min-h-[46px]"
                      >
                        {evaluatingStudent ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>
                              {isOr
                                ? '8-Point ଲକ୍ ଓ ଗ୍ରେଡିଂ ଚାଲିଛି...'
                                : 'Running 8-Point Homography & Bubble Decode...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <ScanLine className="w-4 h-4" />
                            <span>
                              {isOr
                                ? 'ସିଟ୍ ମୂଲ୍ୟାୟନ କରନ୍ତୁ'
                                : 'Decode & Score Sheet'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {studentError && (
                    <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900">
                      {studentError}
                    </div>
                  )}
                </section>

                {/* RIGHT SIDEBAR: RECENT SCANS QUICK SUMMARY & QUALITY POLICY */}
                <aside className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {isOr ? 'ସଦ୍ୟ ସ୍କାନ୍ ସାରାଂଶ' : 'Session Scan Summary'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('results')}
                        className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
                      >
                        {isOr ? 'ସବୁ ଫଳାଫଳ →' : 'Open Results →'}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-600">
                          {isOr ? 'ସ୍କାନ୍' : 'Scanned'}
                        </p>
                        <p className="text-xl font-bold font-mono-tabular text-slate-900">
                          {batchRecords.length}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-600">
                          {isOr ? 'ହାରାହାରି' : 'Avg Score'}
                        </p>
                        <p className="text-xl font-bold font-mono-tabular text-emerald-800">
                          {batchRecords.length > 0 ? batchStats.avgScore : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-600">
                          {isOr ? 'ସର୍ବାଧିକ' : 'Highest'}
                        </p>
                        <p className="text-xl font-bold font-mono-tabular text-slate-900">
                          {batchRecords.length > 0 ? batchStats.highestScore : '—'}
                        </p>
                      </div>
                    </div>

                    {batchRecords.length > 0 && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                        {batchRecords.slice(0, 4).map((rec) => (
                          <div
                            key={rec.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {rec.studentName}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono-tabular">
                                Roll {rec.rollNumber}
                                {rec.result.alignmentInfo?.teacherVerified
                                  ? ' · Verified'
                                  : rec.result.alignmentInfo?.overallCertaintyPercent
                                  ? ` · ${rec.result.alignmentInfo.overallCertaintyPercent.toFixed(1)}%`
                                  : ''}
                              </p>
                            </div>
                            <span className="font-mono-tabular font-bold text-emerald-800 shrink-0">
                              {rec.result.score}/{rec.result.totalQuestions}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs text-slate-600">
                    <p className="font-bold text-slate-900">
                      {isOr ? 'କଠୋର ଗ୍ରେଡିଂ ଓ 98% ନିଶ୍ଚିତତା ନିୟମ' : 'Strict Grading & 98% Certainty Policy'}
                    </p>
                    <ul className="space-y-1.5 list-disc list-inside">
                      <li>
                        {isOr
                          ? 'ସଠିକ୍ = +1 · ଖାଲି = 0 (ଅନୁତ୍ତରିତ) · ଏକାଧିକ ବବଲ୍ = 0 (ଅବୈଧ)'
                          : 'Correct = +1 · Strictly Blank = 0 (Unattempted) · Multiple Bubbles = 0 (Invalid)'}
                      </li>
                      <li>
                        {isOr
                          ? 'ଯେକୌଣସି ସିଟ୍‌ର ନିଶ୍ଚିତତା 98% ରୁ କମ୍ ହେଲେ ସ୍କୋର୍ ଗଣନା ପୂର୍ବରୁ ବାଧ୍ୟତାମୂଳକ ଶିକ୍ଷକ ଯାଞ୍ଚ ଖୋଲିବ।'
                          : 'Any scan with certainty below 98% (light marks, smudges, double bubbles, or missing fiducials) pauses score calculation for mandatory teacher verification.'}
                      </li>
                    </ul>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: MASTER KEY (EXAM CONFIG, MASTER SCANNER, BUBBLE KEY, GRACE) */}
      {/* ===================================================================== */}
      {workspaceTab === 'master-key' && (
        <div className="space-y-6">
          {/* Exam Template Configuration */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                  {isOr ? 'ପରୀକ୍ଷା ସେଟିଂସ୍ ଓ ମାଷ୍ଟର ଉତ୍ତର ସୂଚୀ' : 'Exam Configuration & Master Answer Key'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  {isOr
                    ? 'ପ୍ରଶ୍ନ ସଂଖ୍ୟା (୨୦–୮୦), ରୋଲ୍ ଅଙ୍କ (୨–୫) ଓ ମାଷ୍ଟର ଉତ୍ତର ସୂଚୀ ସେଟ୍ କରନ୍ତୁ। ପରବର୍ତ୍ତୀ ପରିବର୍ତ୍ତନ ସବୁ ଫଳାଫଳକୁ ସ୍ୱୟଂ ଅପଡେଟ୍ କରିବ।'
                    : 'Configure question count (20–80), roll number grid (2–5 digits), Master Answer Key, and exam-wide grace marks. Post-scan edits re-tally all results automatically.'}
                </p>
              </div>
              {reTallyNotice && (
                <span className="text-xs font-bold text-emerald-800">{reTallyNotice}</span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
              <div className="lg:col-span-4 space-y-2">
                <label className="block text-sm font-semibold text-slate-800">
                  {isOr ? 'ସକ୍ରିୟ ପରୀକ୍ଷା (Set A–D କି)' : 'Active Exam & Set Code (A–D)'}
                </label>
                <select
                  value={activeExam?.id || ''}
                  onChange={(e) => handleSelectExam(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} · {ex.examDate}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {OMR_SET_CODES.map((code) => {
                    const count = answerKeysBySetMap[code].size;
                    const active = activeSetCode === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleSelectSetCode(code)}
                        className={`rounded-lg border py-2 text-xs font-bold font-mono-tabular transition-colors cursor-pointer min-h-[38px] ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Set {code} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-emerald-800" />
                    <span>{isOr ? 'ପ୍ରଶ୍ନ ସଂଖ୍ୟା (୨୦–୧୦୦)' : 'Question Count (20–100)'}</span>
                  </label>
                  <span className="text-xs font-bold text-emerald-900 font-mono-tabular">
                    {questionCount}Q · {colLayoutCount} {isOr ? 'ସ୍ତମ୍ଭ' : 'Cols'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUESTION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleQuestionCountChange(preset)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono-tabular border transition-colors cursor-pointer min-h-[36px] ${
                        questionCount === preset
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {preset}Q
                    </button>
                  ))}
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={questionCount}
                    onChange={(e) => handleQuestionCountChange(Number(e.target.value) || 20)}
                    aria-label="Exact question count between 20 and 100"
                    className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono-tabular font-bold text-slate-900 text-center min-h-[36px]"
                  />
                </div>
              </div>

              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-emerald-800" />
                    <span>{isOr ? 'ରୋଲ୍ ବବଲ୍ ଗ୍ରିଡ୍' : 'Roll Number Grid'}</span>
                  </label>
                  <span className="text-[11px] font-mono-tabular font-semibold text-emerald-900">
                    {'0'.repeat(rollDigits)}–{'9'.repeat(rollDigits)}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {ROLL_DIGIT_CHOICES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRollDigits(d)}
                      className={`rounded-lg border py-2 text-xs font-bold font-mono-tabular transition-colors cursor-pointer min-h-[38px] ${
                        rollDigits === d
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {d}D
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Crosshair className="w-4 h-4 text-emerald-800 shrink-0" />
                <span className="font-semibold">
                  {isOr ? 'ସ୍କାନିଂ ଇଞ୍ଜିନ୍:' : 'Scanning Engine:'}
                </span>
                <select
                  value={scanMode}
                  onChange={(e) => setScanMode(e.target.value as 'auto_optical' | 'deskew_ai')}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="auto_optical">
                    {isOr
                      ? 'Auto-Crop + Perspective + Adaptive Optical (ଦ୍ରୁତ ଅଫଲାଇନ୍)'
                      : 'Auto-Crop + Perspective + Adaptive Optical (Fast Offline)'}
                  </option>
                  <option value="deskew_ai">
                    {isOr
                      ? 'Auto-Crop + Deskew + Gemini Vision ଯାଞ୍ଚ'
                      : 'Auto-Crop + Deskew + Gemini Vision Verify'}
                  </option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setWorkspaceTab('scan')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଛାତ୍ର ସିଟ୍ ସ୍କାନ୍ କରନ୍ତୁ →' : 'Proceed to Scan Sheet →'}</span>
              </button>
            </div>
          </section>

          {/* TWO-COLUMN MASTER KEY STUDIO */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT (5 cols): DIGITIZE MASTER SHEET VIA CAMERA / UPLOAD */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Camera className="w-5 h-5 text-emerald-800 shrink-0" />
                  <h3 className="text-base font-bold text-slate-900">
                    {isOr ? 'ମାଷ୍ଟର ସିଟ୍ ସ୍କାନ୍ କରନ୍ତୁ' : 'Digitize Master Answer Sheet'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMasterScanner((v) => !v)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  {showMasterScanner ? (isOr ? 'ଲୁଚାନ୍ତୁ' : 'Hide') : isOr ? 'ଦେଖାନ୍ତୁ' : 'Show'}
                </button>
              </div>

              {showMasterScanner && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => setViewfinderTarget('master')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-3 text-sm font-semibold cursor-pointer min-h-[46px]"
                  >
                    <Camera className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      {isOr
                        ? 'ଭ୍ୟୁଫାଇଣ୍ଡରରେ ମାଷ୍ଟର ସିଟ୍ ସ୍କାନ୍ କରନ୍ତୁ'
                        : 'Open Viewfinder (Master Sheet)'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => masterFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[36px]"
                    >
                      <Upload className="w-3.5 h-3.5 text-slate-600" />
                      <span>{isOr ? 'ଫଟୋ ଅପଲୋଡ୍' : 'Upload Photo'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadDemoMasterSheet}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଡେମୋ ମାଷ୍ଟର ସିଟ୍' : 'Load Demo Master Sheet'}</span>
                    </button>
                  </div>

                  {masterImage && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-600 truncate">
                          {masterFileName || 'master-omr-sheet.jpg'}{' '}
                          <span className="text-[10px] font-semibold text-emerald-700">
                            ({isOr ? 'ଲୋକାଲ୍ ସେଭ୍' : 'Saved Locally'})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            deletePersistedOmrMasterImage(activeExamId, activeSetCode);
                            setMasterImage(null);
                            setMasterFileName(null);
                            setMasterResult(null);
                            setMasterOpticalMeta(null);
                            applyAnswerKeyString(
                              '',
                              isOr
                                ? `ସେଟ୍ ${activeSetCode} ମାଷ୍ଟର କି ଡିଲିଟ୍ କରାଗଲା`
                                : `Deleted Set ${activeSetCode} Master Answer Key`
                            );
                          }}
                          aria-label="Delete saved master key sheet"
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isOr ? 'Key ଡିଲିଟ୍' : 'Delete Saved Key'}</span>
                        </button>
                      </div>
                      <img
                        src={masterImage}
                        alt="Uploaded Master OMR sheet preview"
                        className="w-full h-40 object-contain rounded bg-slate-100"
                      />
                      <button
                        type="button"
                        disabled={scanningMaster}
                        onClick={() => void handleScanMasterKey()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 text-white px-3.5 py-2.5 text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[40px]"
                      >
                        {scanningMaster ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>
                              {isOr
                                ? 'ଅଟୋ-କ୍ରପ୍ ଓ ମାଷ୍ଟର କି ଚିହ୍ନଟ ହେଉଛି...'
                                : 'Auto-Cropping & Reading Master Key...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" />
                            <span>
                              {isOr
                                ? `${questionCount} ପ୍ରଶ୍ନ ମାଷ୍ଟର ଉତ୍ତର ଚିହ୍ନଟ କରନ୍ତୁ`
                                : `Extract ${questionCount}Q Master Key`}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {masterResult && (
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          {isOr
                            ? `${masterResult.detectedCount}/${masterResult.totalQuestions} ଉତ୍ତର ଚିହ୍ନଟ ହୋଇଛି`
                            : `Digitized ${masterResult.detectedCount}/${masterResult.totalQuestions} answers`}
                        </span>
                        <span className="font-mono-tabular">
                          {((masterResult.scanDurationMs ?? 0) / 1000).toFixed(2)}s
                        </span>
                      </div>
                      {masterResult.sheetNotes && (
                        <p className="text-emerald-900">{masterResult.sheetNotes}</p>
                      )}
                      {masterOpticalMeta?.mappedGridOverlayDataUrl && (
                        <img
                          src={masterOpticalMeta.mappedGridOverlayDataUrl}
                          alt="Master key deskewed bubble grid"
                          className="w-full h-36 object-contain rounded border border-emerald-200 bg-white"
                        />
                      )}
                    </div>
                  )}

                  {masterError && (
                    <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900">
                      {masterError}
                    </div>
                  )}
                </div>
              )}

              {/* Exam-Wide Grace Marks Allocator */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs font-bold text-slate-900">
                      {isOr
                        ? 'ତ୍ରୁଟିପୂର୍ଣ୍ଣ ପ୍ରଶ୍ନ ପାଇଁ ଗ୍ରେସ୍ ମାର୍କ (+1)'
                        : 'Grace Marks · Flawed Questions'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {examGraceQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllExamGrace}
                        className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                      >
                        {isOr ? 'ସଫା' : 'Clear'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowGracePicker((v) => !v)}
                      className="text-xs font-semibold text-amber-900 underline cursor-pointer"
                    >
                      {showGracePicker
                        ? isOr
                          ? 'ବନ୍ଦ'
                          : 'Done'
                        : isOr
                        ? 'ପ୍ରଶ୍ନ ବାଛନ୍ତୁ'
                        : 'Select Qs'}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-700">
                  {examGraceQuestions.length > 0 ? (
                    <>
                      <span className="font-semibold text-amber-900">
                        {isOr ? 'ସକ୍ରିୟ ଗ୍ରେସ୍ (+1):' : 'Awarding +1 to all sheets for:'}
                      </span>{' '}
                      <span className="font-mono-tabular font-bold text-slate-900">
                        {examGraceQuestions.map((q) => `Q${q}`).join(', ')}
                      </span>
                    </>
                  ) : isOr ? (
                    'କୌଣସି ପ୍ରଶ୍ନରେ ଛପା ଭୁଲ୍ ଥିଲେ ସମସ୍ତ ଛାତ୍ରଙ୍କୁ +1 ଗ୍ରେସ୍ ମାର୍କ ଦିଅନ୍ତୁ।'
                  ) : (
                    'Flag flawed or ambiguous questions to award +1 grace mark to all students.'
                  )}
                </p>

                {showGracePicker && (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5 max-h-44 overflow-y-auto pr-1">
                      {Array.from({ length: questionCount }, (_, idx) => {
                        const qNum = idx + 1;
                        const active = examGraceSet.has(qNum);
                        return (
                          <button
                            key={qNum}
                            type="button"
                            onClick={() => handleToggleExamGraceQuestion(qNum)}
                            className={`px-2 py-1.5 rounded-md border text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                            }`}
                          >
                            Q{qNum}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={graceNote}
                      onChange={(e) => setGraceNote(e.target.value)}
                      placeholder={
                        isOr
                          ? 'କାରଣ ଲେଖନ୍ତୁ (ଯଥା: Q7 ରେ ଛପା ତ୍ରୁଟି)'
                          : 'Optional note (e.g., Q7 printing error)'
                      }
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT (7 cols): INTERACTIVE MASTER ANSWER KEY GRID + TEXT EDITOR */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-emerald-800 shrink-0" />
                  <h3 className="text-base font-bold text-slate-900">
                    {isOr ? 'ସକ୍ରିୟ ଉତ୍ତର ସୂଚୀ ଏଡିଟର୍' : 'Active Answer Key Editor'}
                  </h3>
                  <span className="text-xs font-mono-tabular font-semibold text-slate-500">
                    {parsedKeyMap.size}/{questionCount}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      applyAnswerKeyString(
                        generateSampleKeyString(questionCount),
                        isOr ? 'ନମୁନା ଉତ୍ତର ସୂଚୀ ଲୋଡ୍ ହେଲା' : 'Loaded sample answer key'
                      )
                    }
                    className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                  >
                    {isOr ? `${questionCount}Q ନମୁନା ଭରନ୍ତୁ` : `Fill ${questionCount}Q Sample`}
                  </button>
                  {(answerKey.trim().length > 0 || Boolean(masterImage)) && (
                    <button
                      type="button"
                      onClick={() => {
                        deletePersistedOmrMasterImage(activeExamId, activeSetCode);
                        setMasterImage(null);
                        setMasterFileName(null);
                        setMasterResult(null);
                        setMasterOpticalMeta(null);
                        applyAnswerKeyString(
                          '',
                          isOr
                            ? `ସେଟ୍ ${activeSetCode} ଉତ୍ତର ସୂଚୀ ଡିଲିଟ୍ କରାଗଲା`
                            : `Deleted Set ${activeSetCode} Answer Key from local storage`
                        );
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isOr ? 'Key ଡିଲିଟ୍' : 'Delete Key'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowKeyGrid((v) => !v)}
                    className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer"
                  >
                    {showKeyGrid
                      ? isOr
                        ? 'ଟେକ୍ସଟ୍ ମୋଡ୍'
                        : 'Compact View'
                      : isOr
                      ? 'ସମ୍ପୂର୍ଣ୍ଣ ଗ୍ରିଡ୍'
                      : 'Expand Grid'}
                  </button>
                </div>
              </div>

              {/* Interactive Clickable Q1..QN Bubble Key Grid */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ଯେକୌଣସି ପ୍ରଶ୍ନ ଉପରେ କ୍ଲିକ୍ କରି A → B → C → D ବଦଳାନ୍ତୁ (ସମସ୍ତ ସ୍କାନ୍ ପତ୍ର ଅଟୋ ଅପଡେଟ୍ ହେବ):'
                    : 'Click any question cell to cycle A → B → C → D → Blank (post-scan edits auto re-tally all results):'}
                </p>
                <div
                  className={`grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 gap-1.5 ${
                    showKeyGrid ? '' : 'max-h-64 overflow-y-auto pr-1'
                  }`}
                >
                  {Array.from({ length: questionCount }, (_, idx) => {
                    const qNum = idx + 1;
                    const val = parsedKeyMap.get(qNum);
                    const isGraceQ = examGraceSet.has(qNum);
                    return (
                      <button
                        key={qNum}
                        type="button"
                        onClick={() => handleCycleKeyCell(qNum)}
                        className={`px-2 py-2 rounded-lg border text-xs font-mono-tabular font-semibold transition-colors cursor-pointer flex items-center justify-between ${
                          isGraceQ
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : val
                            ? 'bg-white border-emerald-300 text-slate-900 hover:bg-emerald-50'
                            : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-white'
                        }`}
                      >
                        <span className="text-slate-500">{qNum}</span>
                        <span className={val ? 'text-emerald-800 font-bold' : 'text-slate-400'}>
                          {val || '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ବଲ୍କ୍ ଉତ୍ତର ସୂଚୀ (କମା ଦ୍ୱାରା ପୃଥକ)' : 'Bulk Answer Key Text (Comma-Separated)'}
                </label>
                <textarea
                  rows={3}
                  value={answerKey}
                  onChange={(e) => applyAnswerKeyString(e.target.value)}
                  placeholder="1:A, 2:C, 3:B, 4:D, 5:A..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm font-mono-tabular text-slate-900"
                />
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: MANAGE CLASSES (ROSTERS + PRINTABLE OMR SHEET GENERATOR)    */}
      {/* ===================================================================== */}
      {workspaceTab === 'classes' && (
        <div className="space-y-5">
          {/* Quick Toggle between Class Roster Manager & Printable Pre-Filled/Blank OMR Sheet Generator */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {showSheetGenerator
                  ? isOr
                    ? 'OMR ସିଟ୍ ଜେନେରେଟର୍ (ପ୍ରି-ଫିଲ୍ଡ୍ ଓ ବ୍ଲାଙ୍କ୍)'
                    : 'Printable OMR Sheet Generator (Pre-Filled & Blank)'
                  : isOr
                  ? 'ଶ୍ରେଣୀ, ବିଭାଗ ଓ ଛାତ୍ର ତାଲିକା ପରିଚାଳନା'
                  : 'Class, Section & Student Roster Management'}
              </h2>
              <p className="text-xs text-slate-600">
                {showSheetGenerator
                  ? isOr
                    ? '୨–୫ ଅଙ୍କ ରୋଲ୍ ବବଲ୍ ଗ୍ରିଡ୍ ସହିତ ଛାତ୍ରଙ୍କ ନାମ ପ୍ରି-ଫିଲ୍ଡ୍ କିମ୍ବା ଖାଲି OMR ସିଟ୍ ପ୍ରିଣ୍ଟ୍ କରନ୍ତୁ।'
                    : 'Print personalized pre-filled OMR sheets or standard blank sheets with 2–5 digit roll number grids.'
                  : isOr
                  ? 'ଶ୍ରେଣୀ ଓ ଛାତ୍ର ତାଲିକା ଅପଲୋଡ୍ କରନ୍ତୁ ଯାହା ସ୍କାନ୍ ସମୟରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଛାତ୍ରଙ୍କ ନାମ ଚିହ୍ନଟ କରିବ।'
                  : 'Manage classes, sections, and student rosters used for automated roll-number-to-name mapping during scanning.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSheetGenerator((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer min-h-[42px] ${
                showSheetGenerator
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'border-emerald-700 bg-emerald-800 text-white hover:bg-emerald-900'
              }`}
            >
              {showSheetGenerator ? (
                <>
                  <Users className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'ଶ୍ରେଣୀ ତାଲିକାକୁ ଫେରନ୍ତୁ' : 'Back to Class Rosters'}</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>
                    {isOr
                      ? `OMR ସିଟ୍ ପ୍ରିଣ୍ଟ୍ (${rollDigits}D)`
                      : `Print OMR Sheets (${rollDigits}D)`}
                  </span>
                </>
              )}
            </button>
          </div>

          {showSheetGenerator ? (
            <OmrSheetGeneratorPanel
              lang={lang}
              examTitle={examTitle}
              onChangeExamTitle={(val) => {
                setExamTitle(val);
                mutateActiveExam((ex) => ({ ...ex, name: val }));
              }}
              examDate={examDate}
              questionCount={questionCount}
              onChangeQuestionCount={handleQuestionCountChange}
              rollDigits={rollDigits}
              onChangeRollDigits={(d) => {
                setRollDigits(d);
                mutateActiveExam((ex) => ({ ...ex, rollDigits: d }));
              }}
              rosters={rosters}
              selectedClassId={activeClassId}
              onSelectClassId={handleSelectActiveClass}
              onOpenRosterManager={() => setShowSheetGenerator(false)}
            />
          ) : (
            <ClassRosterManager
              lang={lang}
              rosters={rosters}
              selectedClassId={activeClassId}
              onSelectClassId={handleSelectActiveClass}
              onUpdateRosters={handleUpdateRosters}
              onJumpToGenerator={(classId) => {
                handleSelectActiveClass(classId);
                setShowSheetGenerator(true);
              }}
              onJumpToScanner={(classId) => {
                handleSelectActiveClass(classId);
                setWorkspaceTab('scan');
              }}
            />
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 4: RESULTS (COMPILED CLASS REGISTER, EXCEL EXPORT, INSPECTOR) */}
      {/* ===================================================================== */}
      {workspaceTab === 'results' && (
        <div className="space-y-6">
          {/* COMPILED CLASS RESULTS REGISTER & EXCEL DOWNLOAD */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-emerald-800 shrink-0" />
                  <span>
                    {isOr
                      ? 'ସଂକଳିତ ଫଳାଫଳ ରେଜିଷ୍ଟର (Excel Export)'
                      : 'Compiled Class Results Register'}
                  </span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  {isOr
                    ? 'ଯେକୌଣସି ଛାତ୍ରଙ୍କ ଆଖି ଆଇକନ୍ କ୍ଲିକ୍ କରି ଉତ୍ତର ଓଭରରାଇଡ୍, ଗ୍ରେସ୍ ମାର୍କ କିମ୍ବା ଉତ୍ତର ସୂଚୀ ସଂଶୋଧନ କରନ୍ତୁ।'
                    : 'Click Inspect on any student to manually override answers, edit the key post-scan, or adjust grace marks before exporting to Excel.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={resultsFilterMode === 'ALL' ? '__ALL__' : activeExam?.id || ''}
                  onChange={(e) => {
                    if (e.target.value === '__ALL__') {
                      setResultsFilterMode('ALL');
                    } else {
                      setResultsFilterMode('ACTIVE_EXAM');
                      handleSelectExam(e.target.value);
                    }
                  }}
                  aria-label="Filter results by exam"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 min-h-[44px]"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.examDate})
                    </option>
                  ))}
                  <option value="__ALL__">
                    {isOr ? `ସମସ୍ତ ପରୀକ୍ଷା (${batchRecords.length})` : `All Exams (${batchRecords.length})`}
                  </option>
                </select>

                {visibleBatchRecords.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearBatch}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{isOr ? 'ସବୁ ସଫା' : 'Clear Batch'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={visibleBatchRecords.length === 0}
                  onClick={() =>
                    exportOmrBatchToExcel(
                      visibleBatchRecords,
                      activeExam?.name || examTitle.trim() || 'OMR Exam Results',
                      parsedKeyMap,
                      {
                        examDate: activeExam?.examDate || examDate,
                        answerKeysBySet: answerKeysBySetMap,
                      }
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 disabled:opacity-40 cursor-pointer min-h-[44px]"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>
                    {isOr
                      ? `Excel ଡାଉନଲୋଡ୍ (${visibleBatchRecords.length})`
                      : `Download Excel (.xlsx) · ${visibleBatchRecords.length}`}
                  </span>
                </button>
              </div>
            </div>

            {/* Batch Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-600">
                  {isOr ? 'ମୋଟ ସ୍କାନ୍' : 'Sheets Scanned'}
                </p>
                <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                  {visibleBatchRecords.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-600">
                  {isOr ? 'ହାରାହାରି ନମ୍ବର' : 'Class Avg Score'}
                </p>
                <p className="text-2xl font-bold text-emerald-800 font-mono-tabular mt-0.5">
                  {batchStats.avgScore}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-600">
                  {isOr ? 'ସର୍ବାଧିକ ନମ୍ବର' : 'Highest Score'}
                </p>
                <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                  {batchStats.highestScore}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-600">
                  {isOr ? 'ହାରାହାରି ସ୍କାନ୍ ସମୟ' : 'Avg Scan Speed'}
                </p>
                <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                  {visibleBatchRecords.length > 0 ? `${batchStats.avgTimeSec}s` : '—'}
                </p>
              </div>
            </div>

            {visibleBatchRecords.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-3 px-3">{isOr ? 'ରୋଲ୍ ନଂ.' : 'Roll No.'}</th>
                      <th className="py-3 px-3">{isOr ? 'ଛାତ୍ରଙ୍କ ନାମ, ସେଟ୍ ଓ ଶ୍ରେଣୀ' : 'Student, Set & Class'}</th>
                      <th className="py-3 px-3">{isOr ? 'ଫାଇନାଲ୍ ନମ୍ବର' : 'Final Score'}</th>
                      <th className="py-3 px-3">{isOr ? 'ସଠିକତା' : 'Accuracy'}</th>
                      <th className="py-3 px-3">{isOr ? 'ଅବୈଧ / ଖାଲି' : 'Multi / Blank'}</th>
                      <th className="py-3 px-3 text-right">{isOr ? 'କାର୍ଯ୍ୟ' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {visibleBatchRecords.map((rec) => {
                      const isSelected = rec.id === activeRecordId;
                      const gCount =
                        rec.result.graceCount ??
                        rec.result.breakdown.filter((r) => r.status === 'GRACE').length;
                      const invCount =
                        rec.result.invalidMultipleCount ??
                        rec.result.breakdown.filter((r) => r.status === 'INVALID_MULTIPLE').length;

                      return (
                        <tr
                          key={rec.id}
                          className={
                            isSelected
                              ? 'bg-emerald-50/60'
                              : 'bg-white hover:bg-slate-50/70'
                          }
                        >
                          <td className="py-2.5 px-3 align-top">
                            <input
                              type="text"
                              value={rec.rollNumber}
                              onChange={(e) =>
                                handleUpdateRecordMeta(rec.id, 'rollNumber', e.target.value)
                              }
                              aria-label="Edit roll number"
                              className="w-20 rounded-md border border-transparent hover:border-slate-300 focus:border-emerald-700 focus:bg-white bg-transparent px-1.5 py-1 font-mono-tabular text-sm font-semibold text-slate-900"
                            />
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <input
                              type="text"
                              value={rec.studentName}
                              onChange={(e) =>
                                handleUpdateRecordMeta(rec.id, 'studentName', e.target.value)
                              }
                              aria-label="Edit student name"
                              className="w-full min-w-[140px] rounded-md border border-transparent hover:border-slate-300 focus:border-emerald-700 focus:bg-white bg-transparent px-1.5 py-1 text-sm font-semibold text-slate-900"
                            />
                            <div className="px-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                              {rec.classSectionLabel && (
                                <span className="text-slate-600 font-medium">
                                  {rec.classSectionLabel}
                                </span>
                              )}
                              {rec.rosterMatchStatus === 'MATCHED' && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-800 font-semibold">
                                  <UserCheck className="w-3 h-3" />
                                  {isOr ? 'ଅଟୋ-ମ୍ୟାପ୍' : 'Auto-Mapped'}
                                </span>
                              )}
                              {rec.rosterMatchStatus === 'UNMAPPED' && (
                                <span className="text-amber-700 font-medium">
                                  {isOr ? 'ତାଲିକାରେ ନାହିଁ' : 'Unmapped Roll'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap align-top">
                            <span className="font-bold text-slate-900">
                              {rec.result.score} / {rec.result.totalQuestions}
                            </span>
                            {gCount > 0 && (
                              <span className="block text-[11px] font-medium text-amber-800">
                                incl. +{gCount} grace
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular font-semibold text-emerald-800 whitespace-nowrap align-top">
                            {rec.result.accuracyPercent}%
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-xs text-slate-600 whitespace-nowrap align-top">
                            <span className={invCount > 0 ? 'text-red-700 font-semibold' : ''}>
                              {invCount}M
                            </span>
                            {' · '}
                            <span>{rec.result.unattemptedCount}B</span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveRecordId(rec.id);
                                  setActiveResult(rec.result);
                                  setActiveOpticalInspector(null);
                                  setActiveStudentLabel(
                                    `${rec.studentName}${rec.rollNumber ? ` (Roll ${rec.rollNumber})` : ''}${
                                      rec.classSectionLabel ? ` · ${rec.classSectionLabel}` : ''
                                    }`
                                  );
                                  setBreakdownFilter('ALL');
                                }}
                                title={
                                  isOr
                                    ? 'ବିସ୍ତୃତ ବିବରଣୀ ଓ ଓଭରରାଇଡ୍ ଏଡିଟର୍'
                                    : 'Inspect & edit overrides'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                  isSelected
                                    ? 'border-emerald-700 bg-emerald-800 text-white'
                                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isOr ? 'ଏଡିଟ୍' : 'Review'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(rec.id)}
                                title={isOr ? 'ହଟାନ୍ତୁ' : 'Delete record'}
                                className="p-2 rounded-lg border border-slate-200 text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2">
                <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  {isOr
                    ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଛାତ୍ର OMR ପତ୍ର ସ୍କାନ୍ ହୋଇନାହିଁ'
                    : 'No Student Sheets Scanned Yet'}
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  {isOr
                    ? 'ଫୁଲ୍-ସ୍କ୍ରିନ୍ ଭ୍ୟୁଫାଇଣ୍ଡର୍ ଖୋଲନ୍ତୁ କିମ୍ବା ଡେମୋ ଛାତ୍ର ସିଟ୍ ଲୋଡ୍ କରି କଠୋର ଗ୍ରେଡିଂ ଓ ମାନୁଆଲ୍ ଓଭରରାଇଡ୍ ଯାଞ୍ଚ କରନ୍ତୁ।'
                    : 'Launch the Full-Screen Precision Viewfinder or load a Demo Student Sheet to test automated deskewing, strict blank/multiple evaluation, and manual overrides.'}
                </p>
              </div>
            )}
          </section>

          {/* INTERACTIVE MANUAL OVERRIDE, POST-SCAN KEY & GRACE MARKS REVIEW EDITOR */}
          {activeResult ? (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wide">
                    {isOr
                      ? 'ମାନୁଆଲ୍ ଓଭରରାଇଡ୍ ଓ ଗ୍ରେଡିଂ ଏଡିଟର୍'
                      : 'Interactive Grading, Override & Grace Editor'}
                  </p>
                  <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                    {activeStudentLabel || (isOr ? 'ସ୍କାନ୍ ଫଳାଫଳ' : 'Scanned Sheet')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    {activeResult.sheetNotes}
                    {activeResult.scanDurationMs
                      ? ` · ${(activeResult.scanDurationMs / 1000).toFixed(2)}s`
                      : ''}
                    {activeCounts.overriddenCount > 0 && (
                      <>
                        {' · '}
                        <span className="font-semibold text-slate-800">
                          {activeCounts.overriddenCount}{' '}
                          {isOr ? 'ମାନୁଆଲ୍ ପରିବର୍ତ୍ତନ' : 'manual overrides'}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <ReadAloudButton
                  text={`${activeStudentLabel}. Final Score: ${activeResult.score} out of ${activeResult.totalQuestions}. Accuracy: ${activeResult.accuracyPercent} percent. Correct: ${activeResult.correctCount}, Grace: ${activeCounts.graceCount}, Incorrect: ${activeResult.incorrectCount}, Invalid multiple marks: ${activeCounts.invalidMultipleCount}, Blank: ${activeResult.unattemptedCount}.`}
                  lang={lang}
                />
              </div>

              {/* Automated Pre-Processing Verification Inspector */}
              {(activeOpticalInspector || activeResult.alignmentInfo) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900">
                      {(activeResult.alignmentInfo?.marksDetected ??
                        activeOpticalInspector?.marksDetected ??
                        0) >= 3 ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span>
                        {isOr
                          ? 'ଅଟୋ-କ୍ରପ୍, ଡେସ୍କ୍ୟୁ ଓ ଆଡାପ୍ଟିଭ୍ ଥ୍ରେସହୋଲ୍ଡ ଯାଞ୍ଚ'
                          : 'Auto-Crop, Perspective Correction & Adaptive Threshold Check'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular text-slate-700">
                      <span>
                        {isOr ? 'କୋଣା:' : 'Marks:'}{' '}
                        <strong className="text-emerald-900">
                          {activeResult.alignmentInfo?.marksDetected ??
                            activeOpticalInspector?.marksDetected ??
                            0}
                          /4
                        </strong>
                      </span>
                      <span>
                        {isOr ? 'ତିର୍ଯ୍ୟକ:' : 'Skew:'}{' '}
                        <strong>
                          {(
                            activeResult.alignmentInfo?.skewAngleDeg ??
                            activeOpticalInspector?.skewAngleDeg ??
                            0
                          ).toFixed(1)}
                          °
                        </strong>
                      </span>
                      <span>
                        {isOr ? 'ଗ୍ରିଡ୍ ଲକ୍:' : 'Grid Lock:'}{' '}
                        <strong className="text-emerald-900">
                          {activeResult.alignmentInfo?.gridLockConfidence ??
                            activeOpticalInspector?.gridLockConfidence ??
                            0}
                          %
                        </strong>
                      </span>
                    </div>
                  </div>

                  {(activeOpticalInspector?.sourceOverlayDataUrl ||
                    activeOpticalInspector?.mappedGridOverlayDataUrl ||
                    activeOpticalInspector?.visionPreprocessedGrid) && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {activeOpticalInspector.sourceOverlayDataUrl && (
                        <figure className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                          <img
                            src={activeOpticalInspector.sourceOverlayDataUrl}
                            alt="Detected corner registration marks on OMR sheet"
                            className="w-full h-44 object-contain rounded bg-slate-100"
                          />
                          <figcaption className="text-[11px] font-semibold text-slate-600 text-center">
                            {isOr ? '୧. କୋଣା ଚିହ୍ନଟ' : '1. Fiducial Lock'}
                          </figcaption>
                        </figure>
                      )}
                      {activeOpticalInspector.mappedGridOverlayDataUrl && (
                        <figure className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                          <img
                            src={activeOpticalInspector.mappedGridOverlayDataUrl}
                            alt="Perspective-corrected sheet with optical bubble grid"
                            className="w-full h-44 object-contain rounded bg-slate-100"
                          />
                          <figcaption className="text-[11px] font-semibold text-slate-600 text-center">
                            {isOr ? '୨. ସିଧା ବବଲ୍ ଗ୍ରିଡ୍' : '2. Perspective-Corrected Grid'}
                          </figcaption>
                        </figure>
                      )}
                      {activeOpticalInspector.visionPreprocessedGrid && (
                        <figure className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                          <img
                            src={activeOpticalInspector.visionPreprocessedGrid.dataUrl}
                            alt="Adaptive thresholded monochrome bubble grid"
                            className="w-full h-44 object-contain rounded bg-white border border-slate-100"
                          />
                          <figcaption className="text-[11px] font-semibold text-slate-600 text-center">
                            <span>
                              {isOr ? '୩. ଆଡାପ୍ଟିଭ୍ ମୋନୋକ୍ରୋମ୍' : '3. Adaptive Monochrome'}
                            </span>
                            <span className="block font-mono-tabular text-[10px] text-emerald-800">
                              {activeOpticalInspector.visionPreprocessedGrid.width}×
                              {activeOpticalInspector.visionPreprocessedGrid.height}px ·{' '}
                              {activeOpticalInspector.visionPreprocessedGrid.payloadKb}KB
                            </span>
                          </figcaption>
                        </figure>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 6-Metric Strict Boolean + Grace Tally Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="rounded-xl border border-slate-300 bg-slate-900 text-white p-3">
                  <p className="text-[11px] font-semibold text-slate-300">
                    {isOr ? 'ଫାଇନାଲ୍ ସ୍କୋର୍' : 'Final Score'}
                  </p>
                  <p className="text-xl font-bold font-mono-tabular mt-0.5">
                    {activeResult.score}/{activeResult.totalQuestions}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-[11px] font-semibold text-emerald-800">
                    {isOr ? 'ସଠିକ୍' : 'Correct'}
                  </p>
                  <p className="text-xl font-bold text-emerald-950 font-mono-tabular mt-0.5">
                    {activeResult.correctCount}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-[11px] font-semibold text-amber-800">
                    {isOr ? 'ଗ୍ରେସ୍ (+1)' : 'Grace (+1)'}
                  </p>
                  <p className="text-xl font-bold text-amber-950 font-mono-tabular mt-0.5">
                    {activeCounts.graceCount}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="text-[11px] font-semibold text-red-800">
                    {isOr ? 'ଭୁଲ୍' : 'Wrong'}
                  </p>
                  <p className="text-xl font-bold text-red-900 font-mono-tabular mt-0.5">
                    {activeResult.incorrectCount}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3">
                  <p className="text-[11px] font-semibold text-rose-800">
                    {isOr ? 'ଅବୈଧ (ଏକାଧିକ)' : 'Invalid Multi'}
                  </p>
                  <p className="text-xl font-bold text-rose-950 font-mono-tabular mt-0.5">
                    {activeCounts.invalidMultipleCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold text-slate-600">
                    {isOr ? 'ଖାଲି (0)' : 'Blank (0)'}
                  </p>
                  <p className="text-xl font-bold text-slate-700 font-mono-tabular mt-0.5">
                    {activeResult.unattemptedCount}
                  </p>
                </div>
              </div>

              {/* Filter controls for rapid teacher review */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(
                    [
                      { id: 'ALL', label: isOr ? 'ସମସ୍ତ' : 'All', count: activeResult.breakdown.length },
                      {
                        id: 'INCORRECT',
                        label: isOr ? 'ଭୁଲ୍' : 'Wrong',
                        count: activeResult.incorrectCount,
                      },
                      {
                        id: 'INVALID_MULTIPLE',
                        label: isOr ? 'ଏକାଧିକ' : 'Invalid Multi',
                        count: activeCounts.invalidMultipleCount,
                      },
                      {
                        id: 'UNATTEMPTED',
                        label: isOr ? 'ଖାଲି' : 'Blank',
                        count: activeResult.unattemptedCount,
                      },
                      {
                        id: 'GRACE',
                        label: isOr ? 'ଗ୍ରେସ୍' : 'Grace',
                        count: activeCounts.graceCount,
                      },
                      {
                        id: 'OVERRIDDEN',
                        label: isOr ? 'ଓଭରରାଇଡ୍' : 'Edited',
                        count: activeCounts.overriddenCount,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBreakdownFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        breakdownFilter === f.id
                          ? 'bg-emerald-800 text-white'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      {f.label} ({f.count})
                    </button>
                  ))}
                </div>
              </div>

              {/* Interactive Question-by-Question Override, Key Edit & Grace Table */}
              <div className="overflow-x-auto max-h-[460px] overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-2.5 px-3">{isOr ? 'ପ୍ରଶ୍ନ' : 'Q#'}</th>
                      <th className="py-2.5 px-3">
                        {isOr ? 'ଛାତ୍ର ଉତ୍ତର (ଓଭରରାଇଡ୍)' : 'Student Choice (Manual Override)'}
                      </th>
                      <th className="py-2.5 px-3">
                        {isOr ? 'ମାଷ୍ଟର କି (ଏଡିଟ୍)' : 'Master Key'}
                      </th>
                      <th className="py-2.5 px-3">{isOr ? 'ଗ୍ରେସ୍' : 'Grace'}</th>
                      <th className="py-2.5 px-3 text-right">{isOr ? 'ଫଳାଫଳ' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                    {filteredBreakdown.map((row) => {
                      const isExamWideGrace = examGraceSet.has(row.questionNumber);
                      const isSheetOnlyGrace = Boolean(row.isStudentGrace && !isExamWideGrace);

                      return (
                        <tr
                          key={row.questionNumber}
                          className={
                            row.status === 'GRACE'
                              ? 'bg-amber-50/40'
                              : row.status === 'INVALID_MULTIPLE'
                              ? 'bg-rose-50/40'
                              : 'bg-white'
                          }
                        >
                          {/* Q# */}
                          <td className="py-2.5 px-3 font-mono-tabular font-bold text-slate-900 whitespace-nowrap align-top">
                            Q{row.questionNumber}
                          </td>

                          {/* Manual Student Answer Override Controls */}
                          <td className="py-2.5 px-3 align-top">
                            <div className="flex flex-wrap items-center gap-1">
                              {OVERRIDE_CHOICES.map((opt) => {
                                const selected = row.markedOption === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() =>
                                      handleOverrideStudentAnswer(row.questionNumber, opt.value)
                                    }
                                    className={`px-2 py-1 rounded border text-xs font-mono-tabular font-semibold transition-colors cursor-pointer min-h-[30px] ${
                                      selected
                                        ? opt.value === 'MULTIPLE'
                                          ? 'bg-rose-700 text-white border-rose-700'
                                          : opt.value === 'BLANK'
                                          ? 'bg-slate-700 text-white border-slate-700'
                                          : 'bg-emerald-800 text-white border-emerald-800'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                            {row.isOverridden && (
                              <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-600">
                                <span>
                                  {isOr ? 'ପରିବର୍ତ୍ତିତ' : 'Edited'} (
                                  {isOr ? 'ପୂର୍ବରୁ' : 'scan'}:{' '}
                                  <strong className="font-mono-tabular">
                                    {row.originalMarkedOption || 'BLANK'}
                                  </strong>
                                  )
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRevertStudentAnswer(row.questionNumber)}
                                  className="inline-flex items-center gap-0.5 font-semibold text-emerald-800 hover:underline cursor-pointer"
                                >
                                  <Undo2 className="w-3 h-3" />
                                  <span>{isOr ? 'ପୂର୍ବବତ୍' : 'Revert'}</span>
                                </button>
                              </div>
                            )}
                          </td>

                          {/* Inline Post-Scan Answer Key Editor */}
                          <td className="py-2.5 px-3 align-top">
                            <div className="inline-flex items-center gap-1">
                              {OPTIONS.map((opt) => {
                                const active = row.correctOption === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      handleInlineMasterKeyChange(row.questionNumber, opt)
                                    }
                                    title={
                                      isOr
                                        ? `Q${row.questionNumber} ସଠିକ୍ ଉତ୍ତର ${opt} କରନ୍ତୁ (ସବୁ ପତ୍ର ଅପଡେଟ୍ ହେବ)`
                                        : `Set Master Key Q${row.questionNumber} = ${opt} (re-tallies all sheets)`
                                    }
                                    className={`w-7 h-7 rounded border text-xs font-mono-tabular font-bold transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-slate-900'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </td>

                          {/* Grace Mark Toggle (Per-Sheet & Exam-Wide) */}
                          <td className="py-2.5 px-3 align-top whitespace-nowrap">
                            {isExamWideGrace ? (
                              <button
                                type="button"
                                onClick={() => handleToggleExamGraceQuestion(row.questionNumber)}
                                title={
                                  isOr
                                    ? 'ସମସ୍ତ ଛାତ୍ରଙ୍କ ପାଇଁ ଗ୍ରେସ୍ ହଟାନ୍ତୁ'
                                    : 'Click to remove exam-wide grace on this question'
                                }
                                className="inline-flex items-center gap-1 rounded border border-amber-500 bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-200 cursor-pointer min-h-[30px]"
                              >
                                <Award className="w-3 h-3 shrink-0" />
                                <span>{isOr ? 'ସବୁ +1' : 'Exam +1'}</span>
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStudentOnlyGrace(row.questionNumber)}
                                  title={
                                    isOr
                                      ? 'କେବଳ ଏହି ଛାତ୍ରଙ୍କୁ +1 ଗ୍ରେସ୍ ଦିଅନ୍ତୁ'
                                      : 'Toggle +1 grace mark for this sheet only'
                                  }
                                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold cursor-pointer min-h-[30px] ${
                                    isSheetOnlyGrace
                                      ? 'border-amber-600 bg-amber-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-amber-50'
                                  }`}
                                >
                                  <Award className="w-3 h-3 shrink-0" />
                                  <span>{isSheetOnlyGrace ? '+1 Sheet' : '+1'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleExamGraceQuestion(row.questionNumber)}
                                  title={
                                    isOr
                                      ? 'ସମସ୍ତ ଛାତ୍ରଙ୍କ ପାଇଁ +1 ଗ୍ରେସ୍ କରନ୍ତୁ'
                                      : 'Award +1 grace to ALL students for this flawed question'
                                  }
                                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-amber-50 hover:text-amber-900 cursor-pointer min-h-[30px]"
                                >
                                  {isOr ? 'ସବୁ' : 'All'}
                                </button>
                              </div>
                            )}
                          </td>

                          {/* Dual-Coded Strict Boolean Status + Marks */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap align-top">
                            {row.status === 'CORRECT' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ସଠିକ୍' : 'Correct'}</span>
                                <span className="font-mono-tabular text-xs">(+1)</span>
                              </span>
                            ) : row.status === 'GRACE' ? (
                              <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                                <Award className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ଗ୍ରେସ୍' : 'Grace'}</span>
                                <span className="font-mono-tabular text-xs">(+1)</span>
                              </span>
                            ) : row.status === 'INVALID_MULTIPLE' ? (
                              <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                                <Ban className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ଅବୈଧ (ଏକାଧିକ)' : 'Invalid Multi'}</span>
                                <span className="font-mono-tabular text-xs">(0)</span>
                              </span>
                            ) : row.status === 'UNATTEMPTED' ? (
                              <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                                <MinusCircle className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ଖାଲି' : 'Blank'}</span>
                                <span className="font-mono-tabular text-xs">(0)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                                <XCircle className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ଭୁଲ୍' : 'Incorrect'}</span>
                                <span className="font-mono-tabular text-xs">(0)</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                          {isOr
                            ? 'ଏହି ଫିଲ୍ଟରରେ କୌଣସି ପ୍ରଶ୍ନ ନାହିଁ।'
                            : 'No questions match the selected filter.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <img
                src="/src/assets/images/module_learner_study_1795049035792.jpg"
                alt="Exam preparation and OMR grading desk"
                referrerPolicy="no-referrer"
                className="w-full h-48 object-cover"
              />
              <div className="p-5 sm:p-6 space-y-2 text-sm text-slate-700">
                <p className="font-bold text-slate-900">
                  {isOr
                    ? '୩ଟି ପଦକ୍ଷେପରେ ତ୍ରୁଟି-ମୁକ୍ତ OMR ମୂଲ୍ୟାୟନ:'
                    : 'Error-Free 3-Step Precision OMR Grading Workflow:'}
                </p>
                <ol className="list-decimal list-inside space-y-1 text-slate-600">
                  <li>
                    {isOr
                      ? 'ଫୁଲ୍-ସ୍କ୍ରିନ୍ ପ୍ରିସିଜନ୍ ଭ୍ୟୁଫାଇଣ୍ଡରରେ ୪ଟି କୋଣା ଚିହ୍ନ ମିଳାଇ ମାଷ୍ଟର ଉତ୍ତର ପତ୍ର ସ୍କାନ୍ କରନ୍ତୁ।'
                      : 'Launch the Full-Screen Precision Viewfinder to align fiducial marks with auto-crop, perspective correction, and adaptive thresholding.'}
                  </li>
                  <li>
                    {isOr
                      ? 'କଠୋର ବୁଲିଆନ୍ ଗ୍ରେଡିଂ: ଖାଲି ଉତ୍ତର ଶୂନ୍ୟ ପ୍ରଭାବ ଓ ଏକାଧିକ ବବଲ୍ ଅବୈଧ (0 ନମ୍ବର) ଭାବେ ଚିହ୍ନଟ ହୁଏ।'
                      : 'Strict boolean scoring automatically separates Strictly Blank (0 impact) from Invalid Multiple Bubbles (0 marks).'}
                  </li>
                  <li>
                    {isOr
                      ? 'ଫାଇନାଲ୍ ଟ୍ୟାଲି ପୂର୍ବରୁ ଛାତ୍ର ଉତ୍ତର ଓଭରରାଇଡ୍, ଉତ୍ତର ସୂଚୀ ସଂଶୋଧନ ଓ ଗ୍ରେସ୍ ମାର୍କ ଯୋଗ କରି Excel ଡାଉନଲୋଡ୍ କରନ୍ତୁ।'
                      : 'Override individual student answers, update the Master Answer Key post-scan, and allocate grace marks before exporting to Excel.'}
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
