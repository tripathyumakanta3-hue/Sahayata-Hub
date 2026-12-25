import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Eye,
  EyeOff,
  FileText,
  History,
  Loader2,
  Maximize2,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  Target,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { subscribeVaultIndexUpdates } from '../../utils/vaultIndexSync';
import { NumberedChapterTopicsList } from '../knowledge/NumberedChapterTopicsList';
import {
  cleanTopicList,
  filterRealChapters,
  formatNumberedChapterOption,
} from '../../utils/chapterDisplay';

interface StudentPracticeDiagnosticHubProps {
  lang: Language;
  grade: string;
  subject: string;
  onGradeChange: (next: string) => void;
  onSubjectChange: (next: string) => void;
  embedded?: boolean;
  onExpandFullScreen?: () => void;
}

type PracticeMode = 'objective' | 'subjective' | 'history';
type EvaluationTarget = 'ai' | 'teacher' | 'both';

interface VaultChapterOption {
  indexKey: string;
  className: string;
  subject: string;
  chapterName: string;
  chapterNumber?: number;
  chapter_number?: number;
  chapter_title?: string;
  chunkCount: number;
  topics: string[];
  pageRange?: string;
  ingestionStatus?: 'READY' | 'PENDING' | 'INDEXING' | 'PARTIAL' | 'QUEUED_QUOTA_PAUSED' | 'ERROR';
  isPartial?: boolean;
  locked?: boolean;
  topicsIndexed?: boolean;
  pyqCount: number;
}

interface VaultChaptersPayload {
  vaultReady: boolean;
  totalChapters: number;
  totalChunks: number;
  totalPyqs: number;
  classes: string[];
  chapters: VaultChapterOption[];
}

interface PracticeCitation {
  className: string;
  subject: string;
  chapterName: string;
  topic: string;
  pageHint: string;
  documentType: 'textbook' | 'pyq';
}

interface ObjectiveQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  topicTag: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  vaultCitation: PracticeCitation;
}

interface ObjectiveTestPaper {
  testId: string;
  testTitle: string;
  className: string;
  subject: string;
  chapterName: string;
  topicName: string;
  lang: Language;
  durationMinutes: number;
  difficulty: string;
  sourceStats: {
    chunksUsed: number;
    pyqsAvailable: number;
    matchedChapters: string[];
    availableTopics: string[];
  };
  questions: ObjectiveQuestion[];
  generatedAt: string;
}

interface TopicStat {
  topic: string;
  earned: number;
  max: number;
  percentage: number;
  level: 'Strong' | 'Developing' | 'Needs Revision';
  chapterName: string;
  pageHint: string;
}

interface ObjectiveResult {
  total: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  percentage: number;
  elapsedSeconds: number;
  autoSubmitted: boolean;
  topicDiagnosis: TopicStat[];
  weakTopics: string[];
  submittedAt: string;
}

interface SubjectiveRubricPoint {
  point: string;
  marks: number;
}

interface SubjectiveQuestion {
  id: string;
  questionNo: string;
  question: string;
  marks: number;
  questionType: 'Short Answer' | 'Long Answer' | 'Analytical';
  topicTag: string;
  expectedLength: string;
  modelAnswer: string;
  markingRubric: SubjectiveRubricPoint[];
  vaultCitation: PracticeCitation;
}

interface SubjectivePaper {
  paperId: string;
  paperTitle: string;
  className: string;
  subject: string;
  chapterName: string;
  topicName: string;
  lang: Language;
  durationMinutes: number;
  totalMarks: number;
  sourceStats: {
    chunksUsed: number;
    pyqsAvailable: number;
    matchedChapters: string[];
    availableTopics: string[];
  };
  questions: SubjectiveQuestion[];
  generatedAt: string;
}

interface UploadedSheet {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  previewDataUrl?: string;
}

interface GradedSubjectiveQuestion {
  questionId: string;
  questionNo: string;
  question: string;
  topicTag: string;
  studentAnswerSummary: string;
  marksAwarded: number;
  maxMarks: number;
  percentage: number;
  status: string;
  keyPointsCovered: string[];
  missingPoints: string[];
  mistakesHighlighted: string;
  remedialFeedback: string;
  improvedSampleAnswer: string;
  vaultCitation: PracticeCitation;
}

interface SubjectiveGradeResult {
  gradedAt: string;
  detectedScript: string;
  totalAwarded: number;
  totalMax: number;
  percentage: number;
  grade: string;
  overallSummary: string;
  strengths: string[];
  weakTopics: string[];
  nextStudySteps: string[];
  topicDiagnosis: TopicStat[];
  evaluations: GradedSubjectiveQuestion[];
  sourcePurged: boolean;
}

interface TeacherSubmissionRecord {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  className: string;
  subject: string;
  chapterName: string;
  topicName: string;
  paperTitle: string;
  totalMarks: number;
  durationMinutes: number;
  elapsedSeconds: number;
  lang: Language;
  attachmentNames: string[];
  attachmentPreviews: string[];
  aiScore?: number;
  aiPercentage?: number;
  aiSummary?: string;
  status: 'pending_teacher' | 'evaluated';
  teacherAwardedMarks?: number;
  teacherFeedback?: string;
  teacherReviewedBy?: string;
  submittedAt: string;
  reviewedAt?: string;
}

interface PracticeAttemptRecord {
  id: string;
  mode: 'objective' | 'subjective';
  title: string;
  className: string;
  subject: string;
  chapterName: string;
  topicName: string;
  score: number;
  maxScore: number;
  percentage: number;
  weakTopics: string[];
  completedAt: string;
}

const OBJECTIVE_PRESETS = [10, 20, 30, 40, 50] as const;
const SUBJECTIVE_MARK_PRESETS = [4, 8, 10, 15, 20, 25] as const;
const DURATION_PRESETS = [5, 10, 15, 30, 45, 60] as const;
const MAX_ATTACHMENTS = 6;
const MAX_HISTORY_ITEMS = 30;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const LANG_OPTIONS: Array<{ id: Language; label: string }> = [
  { id: 'or', label: 'ଓଡ଼ିଆ' },
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी' },
];

function pickText(lang: Language, en: string, hi: string, orText: string): string {
  if (lang === 'or') return orText;
  if (lang === 'hi') return hi;
  return en;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read file "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

async function createCompactImagePreview(dataUrl: string, mimeType: string): Promise<string | undefined> {
  if (!mimeType.startsWith('image/')) return undefined;
  if (dataUrl.length < 220_000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(undefined);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.65);
        resolve(compressed.length < 380_000 ? compressed : undefined);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

function getLevelBarClass(level: TopicStat['level']): string {
  if (level === 'Strong') return 'bg-emerald-600';
  if (level === 'Developing') return 'bg-amber-500';
  return 'bg-rose-600';
}

function getLevelTextClass(level: TopicStat['level']): string {
  if (level === 'Strong') return 'text-emerald-700';
  if (level === 'Developing') return 'text-amber-700';
  return 'text-rose-700';
}

function localizeLevel(lang: Language, level: TopicStat['level']): string {
  if (level === 'Strong') return pickText(lang, 'Strong', 'मज़बूत', 'ସୁଦୃଢ଼');
  if (level === 'Developing') return pickText(lang, 'Developing', 'प्रगति पर', 'ବିକାଶଶୀଳ');
  return pickText(lang, 'Needs Revision', 'पुनरावृत्ति आवश्यक', 'ପୁନରାବୃତ୍ତି ଆବଶ୍ୟକ');
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function StudentPracticeDiagnosticHub({
  lang,
  grade,
  subject,
  onGradeChange,
  onSubjectChange,
  embedded = false,
  onExpandFullScreen,
}: StudentPracticeDiagnosticHubProps) {
  const { activeStudent, activeRole, schoolId, studentId } = useAuthRbac();
  const effectiveStudentId = studentId || activeStudent.studentId || 'guest';
  const storageKey = `sss_practice_history_v2::${schoolId}::${effectiveStudentId}`;
  const isTeacherReviewer =
    activeRole === 'teacher' || activeRole === 'admin' || activeRole === 'developer';

  // Local trilingual selector synced with global app language
  const [practiceLang, setPracticeLang] = useState<Language>(lang);
  useEffect(() => {
    setPracticeLang(lang);
  }, [lang]);

  const [mode, setMode] = useState<PracticeMode>('objective');
  const [vaultLoading, setVaultLoading] = useState(true);
  const [vaultError, setVaultError] = useState('');
  const [vaultData, setVaultData] = useState<VaultChaptersPayload | null>(null);

  // Mandatory Hierarchical Scope: Class → Subject → Chapter → Topic
  const [selectedChapter, setSelectedChapter] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');

  // Objective Config (1..50 questions + custom duration)
  const [questionCount, setQuestionCount] = useState(10);
  const [questionCountText, setQuestionCountText] = useState('10');
  const [objectiveDurationMin, setObjectiveDurationMin] = useState(15);
  const [objectiveDurationText, setObjectiveDurationText] = useState('15');
  const [difficulty, setDifficulty] = useState<'Mixed' | 'Easy' | 'Medium' | 'Hard'>('Mixed');
  const [focusTopics, setFocusTopics] = useState<string[]>([]);

  // Subjective Config (4..25 marks + custom duration + evaluation target)
  const [subjectiveMarks, setSubjectiveMarks] = useState(10);
  const [subjectiveMarksText, setSubjectiveMarksText] = useState('10');
  const [subjQuestionCount, setSubjQuestionCount] = useState(3);
  const [subjectiveDurationMin, setSubjectiveDurationMin] = useState(20);
  const [subjectiveDurationText, setSubjectiveDurationText] = useState('20');
  const [evaluationTarget, setEvaluationTarget] = useState<EvaluationTarget>('both');

  // Objective Active Test & Live Countdown
  const [generatingObjective, setGeneratingObjective] = useState(false);
  const [objectiveError, setObjectiveError] = useState('');
  const [objectivePaper, setObjectivePaper] = useState<ObjectiveTestPaper | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [objectiveResult, setObjectiveResult] = useState<ObjectiveResult | null>(null);
  const [objRemainingSec, setObjRemainingSec] = useState(0);
  const [objTimerPaused, setObjTimerPaused] = useState(false);
  const autoSubmitTriggeredRef = useRef(false);

  // Subjective Active Practice & Live Countdown
  const [generatingSubjective, setGeneratingSubjective] = useState(false);
  const [subjectiveError, setSubjectiveError] = useState('');
  const [subjectivePaper, setSubjectivePaper] = useState<SubjectivePaper | null>(null);
  const [typedAnswers, setTypedAnswers] = useState<Record<string, string>>({});
  const [uploadedSheets, setUploadedSheets] = useState<UploadedSheet[]>([]);
  const [showModelAnswers, setShowModelAnswers] = useState<Record<string, boolean>>({});
  const [subjRemainingSec, setSubjRemainingSec] = useState(0);
  const [subjTimerPaused, setSubjTimerPaused] = useState(false);
  const [subjTimeUp, setSubjTimeUp] = useState(false);
  const [gradingSubjective, setGradingSubjective] = useState(false);
  const [submittingTeacher, setSubmittingTeacher] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [teacherSubmitNotice, setTeacherSubmitNotice] = useState('');
  const [subjectiveResult, setSubjectiveResult] = useState<SubjectiveGradeResult | null>(null);
  const [expandedEvalId, setExpandedEvalId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Scoped Diagnostic History + Server Teacher Evaluation Queue
  const [history, setHistory] = useState<PracticeAttemptRecord[]>([]);
  const [teacherSubmissions, setTeacherSubmissions] = useState<TeacherSubmissionRecord[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [reviewDraftMarks, setReviewDraftMarks] = useState<Record<string, string>>({});
  const [reviewDraftNotes, setReviewDraftNotes] = useState<Record<string, string>>({});
  const [savingReviewId, setSavingReviewId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setHistory([]);
        return;
      }
      const parsed = JSON.parse(raw) as PracticeAttemptRecord[];
      setHistory(Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : []);
    } catch {
      setHistory([]);
    }
  }, [storageKey]);

  const appendHistory = useCallback(
    (entry: PracticeAttemptRecord) => {
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, MAX_HISTORY_ITEMS);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore quota issues
        }
        return next;
      });
    },
    [storageKey]
  );

  const loadTeacherSubmissions = useCallback(async () => {
    setLoadingSubmissions(true);
    try {
      const params = new URLSearchParams({ schoolId });
      if (!isTeacherReviewer) {
        params.set('studentId', effectiveStudentId);
      }
      const res = await fetch(`/api/practice/teacher-submissions?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { submissions?: TeacherSubmissionRecord[] };
      setTeacherSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
    } catch {
      // Quiet fail for optional queue refresh
    } finally {
      setLoadingSubmissions(false);
    }
  }, [schoolId, effectiveStudentId, isTeacherReviewer]);

  useEffect(() => {
    if (mode === 'history') {
      void loadTeacherSubmissions();
    }
  }, [mode, loadTeacherSubmissions]);

  const loadVaultChapters = useCallback(async () => {
    setVaultLoading(true);
    setVaultError('');
    try {
      const res = await fetch('/api/practice/vault-chapters');
      const data = (await res.json()) as VaultChaptersPayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load indexed vault chapters.');
      }
      setVaultData(data);

      if (data.chapters.length > 0) {
        const classMatch = data.chapters.some(
          (c) => c.className.toLowerCase() === grade.toLowerCase()
        );
        const targetClass = classMatch ? grade : data.chapters[0].className;
        if (!classMatch) onGradeChange(targetClass);

        const classChapters = data.chapters.filter(
          (c) => c.className.toLowerCase() === targetClass.toLowerCase()
        );
        const subjMatch = classChapters.some(
          (c) => c.subject.toLowerCase() === subject.toLowerCase()
        );
        const targetSubject = subjMatch ? subject : classChapters[0].subject;
        if (!subjMatch) onSubjectChange(targetSubject);

        const subjChapters = classChapters.filter(
          (c) => c.subject.toLowerCase() === targetSubject.toLowerCase()
        );
        if (subjChapters.length > 0) {
          const validChapter = subjChapters.find((c) => c.chapterName === selectedChapter) ?? subjChapters[0];
          setSelectedChapter(validChapter.chapterName);
          const topics = validChapter.topics.length > 0 ? validChapter.topics : [validChapter.chapterName];
          setSelectedTopic((prev) => (prev && topics.includes(prev) ? prev : topics[0]));
        }
      }
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Unable to reach Google Sheet CMS.');
    } finally {
      setVaultLoading(false);
    }
  }, [grade, subject, selectedChapter, onGradeChange, onSubjectChange]);

  useEffect(() => {
    void loadVaultChapters();
    return subscribeVaultIndexUpdates(() => {
      void loadVaultChapters();
    });
    // Initial vault discovery + cross-module index sync subscription
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derived cascading vault options
  const indexedClasses = useMemo(() => vaultData?.classes ?? [], [vaultData]);

  const indexedSubjects = useMemo(() => {
    if (!vaultData) return [];
    const set = new Set<string>();
    for (const ch of vaultData.chapters) {
      if (ch.className.toLowerCase() === grade.toLowerCase()) set.add(ch.subject);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [vaultData, grade]);

  const indexedChapters = useMemo(() => {
    if (!vaultData) return [];
    return filterRealChapters(
      vaultData.chapters.filter(
        (ch) =>
          ch.className.toLowerCase() === grade.toLowerCase() &&
          ch.subject.toLowerCase() === subject.toLowerCase()
      ),
      subject
    );
  }, [vaultData, grade, subject]);

  const activeChapterObj = useMemo(
    () => indexedChapters.find((c) => c.chapterName === selectedChapter) ?? null,
    [indexedChapters, selectedChapter]
  );

  const indexedTopics = useMemo(() => {
    if (!activeChapterObj) return [];
    const cleaned = cleanTopicList(activeChapterObj.topics);
    return cleaned.length > 0 ? cleaned : [activeChapterObj.chapter_title || activeChapterObj.chapterName];
  }, [activeChapterObj]);

  const hierarchyReady = Boolean(grade && subject && selectedChapter && selectedTopic);

  const handleClassChange = (nextClass: string) => {
    onGradeChange(nextClass);
    setFocusTopics([]);
    const classChapters = vaultData?.chapters.filter(
      (c) => c.className.toLowerCase() === nextClass.toLowerCase()
    ) ?? [];
    const firstSubj = classChapters[0]?.subject ?? '';
    if (firstSubj) onSubjectChange(firstSubj);
    const firstCh = classChapters.find((c) => c.subject === firstSubj) ?? classChapters[0];
    setSelectedChapter(firstCh?.chapterName ?? '');
    setSelectedTopic(firstCh?.topics?.[0] ?? firstCh?.chapterName ?? '');
  };

  const handleSubjectChange = (nextSubject: string) => {
    onSubjectChange(nextSubject);
    setFocusTopics([]);
    const subjChapters = vaultData?.chapters.filter(
      (c) =>
        c.className.toLowerCase() === grade.toLowerCase() &&
        c.subject.toLowerCase() === nextSubject.toLowerCase()
    ) ?? [];
    const firstCh = subjChapters[0];
    setSelectedChapter(firstCh?.chapterName ?? '');
    setSelectedTopic(firstCh?.topics?.[0] ?? firstCh?.chapterName ?? '');
  };

  const handleChapterChange = (nextChapter: string) => {
    setSelectedChapter(nextChapter);
    setFocusTopics([]);
    const match = indexedChapters.find((c) => c.chapterName === nextChapter);
    setSelectedTopic(match?.topics?.[0] ?? match?.chapterName ?? '');
  };

  // Synced Objective Question Count setter (1..50)
  const applyObjectiveCount = (nextVal: number) => {
    const clamped = clampInt(nextVal, 1, 50, 10);
    setQuestionCount(clamped);
    setQuestionCountText(String(clamped));
  };

  const applyObjectiveDuration = (nextVal: number) => {
    const clamped = clampInt(nextVal, 1, 180, 15);
    setObjectiveDurationMin(clamped);
    setObjectiveDurationText(String(clamped));
  };

  const applySubjectiveMarks = (nextVal: number) => {
    const clamped = clampInt(nextVal, 4, 25, 10);
    setSubjectiveMarks(clamped);
    setSubjectiveMarksText(String(clamped));
    const maxQ = Math.min(8, Math.max(1, Math.floor(clamped / 2)));
    setSubjQuestionCount((prev) => Math.max(1, Math.min(maxQ, prev)));
  };

  const applySubjectiveDuration = (nextVal: number) => {
    const clamped = clampInt(nextVal, 5, 180, 20);
    setSubjectiveDurationMin(clamped);
    setSubjectiveDurationText(String(clamped));
  };

  // Instant Objective Grading + Topic Diagnosis
  const finalizeObjectiveTest = useCallback(
    (autoSubmitted = false) => {
      if (!objectivePaper || objectiveResult) return;
      let correct = 0;
      let incorrect = 0;
      let unattempted = 0;
      const topicAgg = new Map<
        string,
        { earned: number; max: number; chapterName: string; pageHint: string }
      >();

      for (const q of objectivePaper.questions) {
        const choice = selectedAnswers[q.id];
        const agg = topicAgg.get(q.topicTag) ?? {
          earned: 0,
          max: 0,
          chapterName: q.vaultCitation.chapterName,
          pageHint: q.vaultCitation.pageHint,
        };
        agg.max += 1;
        if (choice === undefined) {
          unattempted += 1;
        } else if (choice === q.correctIndex) {
          correct += 1;
          agg.earned += 1;
        } else {
          incorrect += 1;
        }
        topicAgg.set(q.topicTag, agg);
      }

      const total = objectivePaper.questions.length;
      const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
      const totalDurationSec = objectivePaper.durationMinutes * 60;
      const elapsedSeconds = Math.max(0, totalDurationSec - objRemainingSec);

      const topicDiagnosis: TopicStat[] = Array.from(topicAgg.entries())
        .map(([topic, stat]) => {
          const pct = stat.max > 0 ? Math.round((stat.earned / stat.max) * 100) : 0;
          const level: TopicStat['level'] =
            pct >= 80 ? 'Strong' : pct >= 50 ? 'Developing' : 'Needs Revision';
          return {
            topic,
            earned: stat.earned,
            max: stat.max,
            percentage: pct,
            level,
            chapterName: stat.chapterName,
            pageHint: stat.pageHint,
          };
        })
        .sort((a, b) => a.percentage - b.percentage);

      const weakTopics = topicDiagnosis.filter((t) => t.percentage < 70).map((t) => t.topic);

      const result: ObjectiveResult = {
        total,
        correct,
        incorrect,
        unattempted,
        percentage,
        elapsedSeconds,
        autoSubmitted,
        topicDiagnosis,
        weakTopics,
        submittedAt: new Date().toISOString(),
      };
      setObjectiveResult(result);

      appendHistory({
        id: `hist-obj-${Date.now()}`,
        mode: 'objective',
        title: objectivePaper.testTitle,
        className: objectivePaper.className,
        subject: objectivePaper.subject,
        chapterName: objectivePaper.chapterName,
        topicName: objectivePaper.topicName,
        score: correct,
        maxScore: total,
        percentage,
        weakTopics,
        completedAt: result.submittedAt,
      });
    },
    [objectivePaper, objectiveResult, selectedAnswers, objRemainingSec, appendHistory]
  );

  // Live Objective Countdown Timer
  useEffect(() => {
    if (!objectivePaper || objectiveResult || objTimerPaused) return;
    if (objRemainingSec <= 0) {
      if (!autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        finalizeObjectiveTest(true);
      }
      return;
    }
    const id = window.setInterval(() => {
      setObjRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [objectivePaper, objectiveResult, objTimerPaused, objRemainingSec, finalizeObjectiveTest]);

  // Live Subjective Countdown Timer
  useEffect(() => {
    if (!subjectivePaper || subjectiveResult || subjTimerPaused || subjTimeUp) return;
    if (subjRemainingSec <= 0) {
      setSubjTimeUp(true);
      return;
    }
    const id = window.setInterval(() => {
      setSubjRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [subjectivePaper, subjectiveResult, subjTimerPaused, subjTimeUp, subjRemainingSec]);

  // Generate Objective Mock Test (1..50 Qs)
  const handleStartObjective = async (overrideFocus?: string[]) => {
    if (!hierarchyReady) {
      setObjectiveError(
        pickText(
          practiceLang,
          'Please select Subject, Chapter, and Topic before starting.',
          'शुरू करने से पहले विषय, अध्याय और टॉपिक चुनें।',
          'ଆରମ୍ଭ କରିବା ପୂର୍ବରୁ ବିଷୟ, ଅଧ୍ୟାୟ ଓ ଟପିକ୍ ଚୟନ କରନ୍ତୁ।'
        )
      );
      return;
    }
    const activeFocus = overrideFocus ?? focusTopics;
    setGeneratingObjective(true);
    setObjectiveError('');
    setObjectivePaper(null);
    setSelectedAnswers({});
    setObjectiveResult(null);
    setObjTimerPaused(false);
    autoSubmitTriggeredRef.current = false;

    try {
      const res = await fetch('/api/practice/generate-objective', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          className: grade,
          subject,
          chapterName: selectedChapter,
          topicName: selectedTopic,
          questionCount,
          durationMinutes: objectiveDurationMin,
          difficulty,
          focusTopics: activeFocus,
          lang: practiceLang,
        }),
      });
      const data = (await res.json()) as ObjectiveTestPaper & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate mock test from Google Sheet CMS.');
      }
      setObjectivePaper(data);
      setObjRemainingSec(data.durationMinutes * 60);
      setMode('objective');
    } catch (err) {
      setObjectiveError(err instanceof Error ? err.message : 'Mock test generation failed.');
    } finally {
      setGeneratingObjective(false);
    }
  };

  // Generate Subjective Written Practice Paper (4..25 marks)
  const handleGenerateSubjective = async () => {
    if (!hierarchyReady) {
      setSubjectiveError(
        pickText(
          practiceLang,
          'Please select Subject, Chapter, and Topic before generating.',
          'बनाने से पहले विषय, अध्याय और टॉपिक चुनें।',
          'ତିଆରି କରିବା ପୂର୍ବରୁ ବିଷୟ, ଅଧ୍ୟାୟ ଓ ଟପିକ୍ ଚୟନ କରନ୍ତୁ।'
        )
      );
      return;
    }
    setGeneratingSubjective(true);
    setSubjectiveError('');
    setSubjectivePaper(null);
    setTypedAnswers({});
    setUploadedSheets([]);
    setShowModelAnswers({});
    setGradeError('');
    setTeacherSubmitNotice('');
    setSubjectiveResult(null);
    setExpandedEvalId(null);
    setSubjTimerPaused(false);
    setSubjTimeUp(false);

    try {
      const res = await fetch('/api/practice/generate-subjective', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          className: grade,
          subject,
          chapterName: selectedChapter,
          topicName: selectedTopic,
          questionCount: subjQuestionCount,
          totalMarks: subjectiveMarks,
          durationMinutes: subjectiveDurationMin,
          focusTopics,
          lang: practiceLang,
        }),
      });
      const data = (await res.json()) as SubjectivePaper & { error?: string };
      if (!res.ok) {
        throw new Error(
          data.error || 'Could not generate written practice paper from Google Sheet CMS.'
        );
      }
      setSubjectivePaper(data);
      setSubjRemainingSec(data.durationMinutes * 60);
      setMode('subjective');
    } catch (err) {
      setSubjectiveError(
        err instanceof Error ? err.message : 'Written practice generation failed.'
      );
    } finally {
      setGeneratingSubjective(false);
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setGradeError('');
    const next: UploadedSheet[] = [...uploadedSheets];
    for (let i = 0; i < files.length; i++) {
      if (next.length >= MAX_ATTACHMENTS) break;
      const f = files[i];
      if (f.size > 6 * 1024 * 1024) {
        setGradeError(
          pickText(
            practiceLang,
            `"${f.name}" exceeds 6 MB. Upload a smaller image or PDF.`,
            `"${f.name}" 6 MB से बड़ा है। कृपया छोटी फ़ाइल अपलोड करें।`,
            `"${f.name}" 6 MB ରୁ ବଡ଼ ଅଟେ। ଛୋଟ ଫାଇଲ୍ ଅପଲୋଡ୍ କରନ୍ତୁ।`
          )
        );
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(f);
        const mimeType = f.type || 'image/jpeg';
        const previewDataUrl = await createCompactImagePreview(dataUrl, mimeType);
        next.push({
          id: `sheet-${Date.now()}-${i}`,
          name: f.name,
          mimeType,
          dataUrl,
          previewDataUrl,
        });
      } catch (err) {
        setGradeError(err instanceof Error ? err.message : 'Could not read uploaded file.');
      }
    }
    setUploadedSheets(next);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const submitToTeacherQueue = async (
    paper: SubjectivePaper,
    aiResult?: SubjectiveGradeResult
  ): Promise<boolean> => {
    setSubmittingTeacher(true);
    try {
      const elapsedSeconds = Math.max(0, paper.durationMinutes * 60 - subjRemainingSec);
      const res = await fetch('/api/practice/teacher-submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId,
          studentId: effectiveStudentId,
          studentName: activeStudent.fullName,
          teacherId: activeStudent.teacherId,
          className: paper.className,
          subject: paper.subject,
          chapterName: paper.chapterName,
          topicName: paper.topicName,
          paperTitle: paper.paperTitle,
          totalMarks: paper.totalMarks,
          durationMinutes: paper.durationMinutes,
          elapsedSeconds,
          lang: paper.lang,
          questions: paper.questions.map((q) => ({
            questionId: q.id,
            questionNo: q.questionNo,
            question: q.question,
            marks: q.marks,
            studentTypedAnswer: typedAnswers[q.id] ?? '',
            modelAnswer: q.modelAnswer,
          })),
          attachmentNames: uploadedSheets.map((s) => s.name),
          attachmentPreviews: uploadedSheets
            .map((s) => s.previewDataUrl)
            .filter((p): p is string => Boolean(p)),
          aiScore: aiResult?.totalAwarded,
          aiPercentage: aiResult?.percentage,
          aiSummary: aiResult?.overallSummary,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        throw new Error(errData.error || 'Could not send submission to Teacher review queue.');
      }
      setTeacherSubmitNotice(
        pickText(
          practiceLang,
          'Submitted to your Teacher Evaluation Queue! Track feedback under History.',
          'आपके शिक्षक मूल्यांकन कतार में भेज दिया गया! इतिहास में फ़ीडबैक देखें।',
          'ଆପଣଙ୍କ ଶିକ୍ଷକ ମୂଲ୍ୟାଙ୍କନ ତାଲିକାରେ ପଠାଯାଇଛି! ଇତିହାସରେ ଫିଡବ୍ୟାକ୍ ଦେଖନ୍ତୁ।'
        )
      );
      return true;
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Teacher submission failed.');
      return false;
    } finally {
      setSubmittingTeacher(false);
    }
  };

  const handleEvaluateSubjective = async () => {
    if (!subjectivePaper) return;
    setGradeError('');
    setTeacherSubmitNotice('');

    const hasTyped = subjectivePaper.questions.some(
      (q) => (typedAnswers[q.id] ?? '').trim().length > 0
    );
    if (!hasTyped && uploadedSheets.length === 0) {
      setGradeError(
        pickText(
          practiceLang,
          'Type your answer(s) or upload an answer sheet image/PDF before submitting.',
          'जमा करने से पहले उत्तर लिखें या उत्तर पुस्तिका की फ़ोटो/PDF अपलोड करें।',
          'ଦାଖଲ କରିବା ପୂର୍ବରୁ ଉତ୍ତର ଲେଖନ୍ତୁ ବା ଫଟୋ/PDF ଅପଲୋଡ୍ କରନ୍ତୁ।'
        )
      );
      return;
    }

    let aiResult: SubjectiveGradeResult | undefined;

    if (evaluationTarget === 'ai' || evaluationTarget === 'both') {
      setGradingSubjective(true);
      try {
        const res = await fetch('/api/practice/grade-subjective', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            className: subjectivePaper.className,
            subject: subjectivePaper.subject,
            chapterName: subjectivePaper.chapterName,
            topicName: subjectivePaper.topicName,
            questions: subjectivePaper.questions,
            typedAnswers,
            uploadedFiles: uploadedSheets.map((s) => ({
              name: s.name,
              dataUrl: s.dataUrl,
            })),
            lang: practiceLang,
          }),
        });
        const data = (await res.json()) as SubjectiveGradeResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not grade subjective answers.');
        }
        aiResult = data;
        setSubjectiveResult(data);
        if (data.evaluations.length > 0) {
          setExpandedEvalId(data.evaluations[0].questionId);
        }
        appendHistory({
          id: `hist-subj-${Date.now()}`,
          mode: 'subjective',
          title: subjectivePaper.paperTitle,
          className: subjectivePaper.className,
          subject: subjectivePaper.subject,
          chapterName: subjectivePaper.chapterName,
          topicName: subjectivePaper.topicName,
          score: data.totalAwarded,
          maxScore: data.totalMax,
          percentage: data.percentage,
          weakTopics: data.weakTopics,
          completedAt: data.gradedAt,
        });
      } catch (err) {
        setGradeError(err instanceof Error ? err.message : 'AI grading failed.');
        setGradingSubjective(false);
        return;
      } finally {
        setGradingSubjective(false);
      }
    }

    if (evaluationTarget === 'teacher' || evaluationTarget === 'both') {
      await submitToTeacherQueue(subjectivePaper, aiResult);
    }
  };

  const handleSaveTeacherReview = async (item: TeacherSubmissionRecord) => {
    const marksRaw = Number(reviewDraftMarks[item.id] ?? item.aiScore ?? 0);
    if (Number.isNaN(marksRaw) || marksRaw < 0 || marksRaw > item.totalMarks) {
      return;
    }
    setSavingReviewId(item.id);
    try {
      const res = await fetch(`/api/practice/teacher-submissions/${item.id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherAwardedMarks: marksRaw,
          teacherFeedback: reviewDraftNotes[item.id] ?? '',
          reviewerName: activeStudent.fullName || 'Teacher',
        }),
      });
      if (res.ok) {
        await loadTeacherSubmissions();
      }
    } finally {
      setSavingReviewId(null);
    }
  };

  const shareDiagnosticOnWhatsApp = (summaryText: string) => {
    const link = document.createElement('a');
    link.href = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const vaultEmpty = !vaultLoading && vaultData !== null && !vaultData.vaultReady;
  const maxSubjQuestionsAllowed = Math.min(8, Math.max(1, Math.floor(subjectiveMarks / 2)));

  const objUrgentClass =
    objRemainingSec <= 30
      ? 'text-rose-700'
      : objRemainingSec <= 120
      ? 'text-amber-700'
      : 'text-emerald-900';
  const subjUrgentClass =
    subjRemainingSec <= 30
      ? 'text-rose-700'
      : subjRemainingSec <= 120
      ? 'text-amber-700'
      : 'text-emerald-900';

  const objProgressPct =
    objectivePaper && objectivePaper.durationMinutes > 0
      ? Math.max(0, Math.min(100, (objRemainingSec / (objectivePaper.durationMinutes * 60)) * 100))
      : 0;
  const subjProgressPct =
    subjectivePaper && subjectivePaper.durationMinutes > 0
      ? Math.max(0, Math.min(100, (subjRemainingSec / (subjectivePaper.durationMinutes * 60)) * 100))
      : 0;

  return (
    <div className="space-y-4">
      {/* Main Header, Trilingual Switcher & Mandatory Hierarchical Scope */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-900 text-white inline-flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-extrabold text-slate-950 leading-tight">
                {pickText(
                  practiceLang,
                  'Student Practice & Diagnostic Engine',
                  'छात्र अभ्यास एवं निदान इंजन',
                  'ଛାତ୍ର ଅଭ୍ୟାସ ଓ ନିଦାନ ଇଞ୍ଜିନ୍'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {pickText(
                  practiceLang,
                  'Pre-indexed BSE Odisha textbook vault · Odia, English & Hindi · Timed practice',
                  'पूर्व-अनुक्रमित BSE ओडिशा पाठ्यपुस्तक वॉल्ट · उड़िया, अंग्रेज़ी एवं हिन्दी · समय-सीमित अभ्यास',
                  'ପୂର୍ବ-ସୂଚୀବଦ୍ଧ BSE ଓଡ଼ିଶା ପାଠ୍ୟପୁସ୍ତକ ଭଲ୍ଟ · ଓଡ଼ିଆ, ଇଂରାଜୀ ଓ ହିନ୍ଦୀ · ସମୟବଦ୍ଧ ଅଭ୍ୟାସ'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Inline Trilingual Switcher */}
            <div
              role="group"
              aria-label="Practice Language"
              className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-0.5"
            >
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPracticeLang(opt.id)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    practiceLang === opt.id
                      ? 'bg-emerald-900 text-white'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {embedded && onExpandFullScreen && (
              <button
                type="button"
                onClick={onExpandFullScreen}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                title={pickText(practiceLang, 'Open Full Screen', 'फ़ुल स्क्रीन खोलें', 'ଫୁଲ୍ ସ୍କ୍ରିନ୍ ଖୋଲନ୍ତୁ')}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {pickText(practiceLang, 'Expand', 'विस्तार', 'ବଡ଼ କରନ୍ତୁ')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadVaultChapters()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${vaultLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {pickText(practiceLang, 'Refresh', 'रिफ़्रेश', 'ରିଫ୍ରେସ୍')}
              </span>
            </button>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div
          role="tablist"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3"
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'objective'}
              onClick={() => setMode('objective')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                mode === 'objective'
                  ? 'bg-emerald-900 text-white'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <BookOpenCheck className="w-4 h-4 shrink-0" />
              <span>
                {pickText(practiceLang, 'Objective Mock Tests', 'वस्तुनिष्ठ मॉक टेस्ट', 'ଅବଜେକ୍ଟିଭ୍ ମକ୍ ଟେଷ୍ଟ୍')}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'subjective'}
              onClick={() => setMode('subjective')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                mode === 'subjective'
                  ? 'bg-emerald-900 text-white'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <PenTool className="w-4 h-4 shrink-0" />
              <span>
                {pickText(practiceLang, 'Subjective Written (4–25m)', 'लिखित अभ्यास (4–25 अंक)', 'ଲିଖିତ ଅଭ୍ୟାସ (4–25 ନମ୍ବର)')}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'history'}
              onClick={() => setMode('history')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                mode === 'history'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span>
                {pickText(
                  practiceLang,
                  'Student Activity & Teacher Review',
                  'छात्र गतिविधि एवं शिक्षक समीक्षा',
                  'ଶିକ୍ଷା ଓ ଅଭ୍ୟାସ ସମୀକ୍ଷା (Student Activity & Teacher Review)'
                )}
              </span>
            </button>
          </div>

          {!vaultLoading && vaultData && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
              <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              {vaultData.totalChapters} {pickText(practiceLang, 'ch', 'अध्याय', 'ଅଧ୍ୟାୟ')} ·{' '}
              {vaultData.totalChunks} {pickText(practiceLang, 'chunks', 'खंड', 'ଖଣ୍ଡ')}
            </span>
          )}
        </div>

        {/* Vault Empty / Error Banners */}
        {vaultError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{vaultError}</span>
          </div>
        )}

        {vaultEmpty && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
            <p>
              {pickText(
                practiceLang,
                'No chapters found in Google Sheet CMS yet. Sync a public Google Sheet URL in Developer Mode → Google Sheet CMS, then click Refresh.',
                'Google Sheet CMS में अभी कोई अध्याय नहीं मिला। कृपया डेवलपर मोड में पब्लिक Google Sheet URL सिंक करें और रिफ़्रेश करें।',
                'ଗୁଗଲ୍ ସିଟ୍ CMS ରେ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅଧ୍ୟାୟ ମିଳିନାହିଁ। ଡେଭଲପର୍ ମୋଡ୍‌ରେ ପବ୍ଲିକ୍ ଗୁଗଲ୍ ସିଟ୍ URL ସିଙ୍କ୍ କରାଇ ରିଫ୍ରେସ୍ କରନ୍ତୁ।'
              )}
            </p>
          </div>
        )}

        {/* Mandatory Hierarchical Scope Filter (Class → Subject* → Chapter* → Topic*) */}
        {mode !== 'history' && !vaultEmpty && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {pickText(practiceLang, 'Class', 'कक्षा', 'ଶ୍ରେଣୀ')} <span className="text-rose-600">*</span>
              </label>
              <select
                value={grade}
                onChange={(e) => handleClassChange(e.target.value)}
                disabled={vaultLoading || indexedClasses.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
              >
                {indexedClasses.length === 0 ? (
                  <option value={grade}>{grade}</option>
                ) : (
                  indexedClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {pickText(practiceLang, 'Subject', 'विषय', 'ବିଷୟ')} <span className="text-rose-600">*</span>
              </label>
              <select
                value={subject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                disabled={vaultLoading || indexedSubjects.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px]"
              >
                {indexedSubjects.length === 0 ? (
                  <option value="">
                    {pickText(practiceLang, 'Select Subject', 'विषय चुनें', 'ବିଷୟ ବାଛନ୍ତୁ')}
                  </option>
                ) : (
                  indexedSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {pickText(practiceLang, 'Chapter', 'अध्याय', 'ଅଧ୍ୟାୟ')} <span className="text-rose-600">*</span>
              </label>
              <select
                value={selectedChapter}
                onChange={(e) => handleChapterChange(e.target.value)}
                disabled={vaultLoading || indexedChapters.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px] font-odia"
              >
                <option value="">
                  {pickText(practiceLang, 'Select Chapter...', 'अध्याय चुनें...', 'ଅଧ୍ୟାୟ ବାଛନ୍ତୁ...')}
                </option>
                {indexedChapters.map((ch, idx) => (
                  <option key={ch.indexKey} value={ch.chapterName}>
                    {formatNumberedChapterOption(
                      ch.chapter_number ?? ch.chapterNumber,
                      ch.chapter_title || ch.chapterName,
                      idx
                    )}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {pickText(practiceLang, 'Topic', 'टॉपिक', 'ଟପିକ୍')} <span className="text-rose-600">*</span>
              </label>
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                disabled={vaultLoading || indexedTopics.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 min-h-[42px] font-odia"
              >
                <option value="">
                  {pickText(practiceLang, 'Select Topic...', 'टॉपिक चुनें...', 'ଟପିକ୍ ବାଛନ୍ତୁ...')}
                </option>
                {indexedTopics.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {grade && subject && indexedChapters.length > 0 && (
          <div className="pt-3">
            <NumberedChapterTopicsList
              chapters={indexedChapters.map((ch, idx) => ({
                id: ch.chapterName,
                chapterNumber: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
                chapter_number: ch.chapter_number ?? ch.chapterNumber ?? idx + 1,
                chapter_title: ch.chapter_title || ch.chapterName,
                titleEn: ch.chapter_title || ch.chapterName,
                titleOr: ch.chapter_title || ch.chapterName,
                topics: cleanTopicList(ch.topics),
                pageRange: ch.pageRange,
                ingestionStatus: ch.ingestionStatus,
                isPartial: ch.isPartial,
                locked: ch.locked,
                topicsIndexed: ch.topicsIndexed,
              }))}
              isOr={practiceLang === 'or'}
              heading={pickText(
                practiceLang,
                `${grade} · ${subject} — Chapters & Topics (${indexedChapters.length})`,
                `${grade} · ${subject} — अध्याय व टॉपिक (${indexedChapters.length})`,
                `${grade} · ${subject} — ଅଧ୍ୟାୟ ଓ ଟପିକ୍ (${indexedChapters.length})`
              )}
              selectedChapterId={selectedChapter}
              selectedTopic={selectedTopic}
              onSelectChapter={(ch) => handleChapterChange(ch.id)}
              onSelectTopic={(ch, topic) => {
                if (ch.id !== selectedChapter) {
                  handleChapterChange(ch.id);
                }
                setSelectedTopic(topic);
              }}
              maxHeightClass="max-h-60"
              compact
            />
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* MODE 1: OBJECTIVE MOCK TESTS (UP TO 50 Qs + LIVE COUNTDOWN)         */}
      {/* =================================================================== */}
      {mode === 'objective' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Custom Question Count (1–50): Presets + Slider + Free-Text */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    {pickText(
                      practiceLang,
                      'Question Count (1–50)',
                      'प्रश्नों की संख्या (1–50)',
                      'ପ୍ରଶ୍ନ ସଂଖ୍ୟା (1–50)'
                    )}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={questionCountText}
                    onChange={(e) => {
                      setQuestionCountText(e.target.value);
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 50) {
                        setQuestionCount(Math.round(parsed));
                      }
                    }}
                    onBlur={() => applyObjectiveCount(Number(questionCountText))}
                    aria-label="Custom question count"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-extrabold text-slate-950 text-center tabular-nums"
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={questionCount}
                  onChange={(e) => applyObjectiveCount(Number(e.target.value))}
                  className="w-full accent-emerald-800 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5">
                  {OBJECTIVE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyObjectiveCount(preset)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums cursor-pointer ${
                        questionCount === preset
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {preset} Q
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Duration (1–180 min): Presets + Slider + Free-Text */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    {pickText(
                      practiceLang,
                      'Time Limit (minutes)',
                      'समय सीमा (मिनट)',
                      'ସମୟ ସୀମା (ମିନିଟ୍)'
                    )}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={objectiveDurationText}
                    onChange={(e) => {
                      setObjectiveDurationText(e.target.value);
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 180) {
                        setObjectiveDurationMin(Math.round(parsed));
                      }
                    }}
                    onBlur={() => applyObjectiveDuration(Number(objectiveDurationText))}
                    aria-label="Custom objective duration minutes"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-extrabold text-slate-950 text-center tabular-nums"
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={120}
                  value={Math.min(120, objectiveDurationMin)}
                  onChange={(e) => applyObjectiveDuration(Number(e.target.value))}
                  className="w-full accent-emerald-800 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyObjectiveDuration(m)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums cursor-pointer ${
                        objectiveDurationMin === m
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-700">
                  {pickText(practiceLang, 'Difficulty:', 'कठिनाई:', 'କଠିନତା:')}
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="Mixed">{pickText(practiceLang, 'Mixed', 'मिश्रित', 'ମିଶ୍ରିତ')}</option>
                  <option value="Easy">{pickText(practiceLang, 'Easy', 'आसान', 'ସହଜ')}</option>
                  <option value="Medium">{pickText(practiceLang, 'Medium', 'मध्यम', 'ମଧ୍ୟମ')}</option>
                  <option value="Hard">{pickText(practiceLang, 'Hard', 'कठिन', 'କଠିନ')}</option>
                </select>
              </div>

              <button
                type="button"
                disabled={generatingObjective || vaultLoading || vaultEmpty || !hierarchyReady}
                onClick={() => void handleStartObjective()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-900 hover:bg-emerald-950 disabled:bg-slate-300 text-white px-5 py-2.5 text-sm font-bold cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {generatingObjective ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {pickText(
                        practiceLang,
                        `Generating ${questionCount} MCQs...`,
                        `${questionCount} प्रश्न बन रहे हैं...`,
                        `${questionCount} ପ୍ରଶ୍ନ ପ୍ରସ୍ତୁତ ହେଉଛି...`
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <BookOpenCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {pickText(
                        practiceLang,
                        `Start Timed Test (${questionCount} Q · ${objectiveDurationMin}m)`,
                        `टेस्ट शुरू करें (${questionCount} प्र · ${objectiveDurationMin} मि)`,
                        `ଟେଷ୍ଟ୍ ଆରମ୍ଭ (${questionCount} ପ୍ର · ${objectiveDurationMin} ମି)`
                      )}
                    </span>
                  </>
                )}
              </button>
            </div>

            {objectiveError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{objectiveError}</span>
              </div>
            )}
          </section>

          {/* Objective Results & Topic Diagnosis */}
          {objectivePaper && objectiveResult && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                    {pickText(
                      practiceLang,
                      'Instant Score & Topic Diagnosis',
                      'तत्काल स्कोर और विषय निदान',
                      'ତୁରନ୍ତ ସ୍କୋର୍ ଓ ବିଷୟ ନିଦାନ'
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {objectivePaper.testTitle}
                    {objectiveResult.autoSubmitted
                      ? ` · ${pickText(practiceLang, "Time's Up (Auto-submitted)", 'समय समाप्त (स्वतः जमा)', 'ସମୟ ଶେଷ (ସ୍ୱୟଂ ଦାଖଲ)')}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {objectiveResult.weakTopics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFocusTopics(objectiveResult.weakTopics);
                        void handleStartObjective(objectiveResult.weakTopics);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {pickText(practiceLang, 'Retry Weak Topics', 'कमज़ोर विषय दोहराएँ', 'ଦୁର୍ବଳ ବିଷୟ ଅଭ୍ୟାସ')}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      shareDiagnosticOnWhatsApp(
                        `School Sahayak — Objective Mock Test\n` +
                          `Student: ${activeStudent.fullName} (${effectiveStudentId})\n` +
                          `${objectivePaper.testTitle}\n` +
                          `Score: ${objectiveResult.correct}/${objectiveResult.total} (${objectiveResult.percentage}%)\n` +
                          `Time: ${formatTimer(objectiveResult.elapsedSeconds)}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 px-3 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{pickText(practiceLang, 'Share', 'शेयर', 'ସେୟାର୍')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl bg-slate-50">
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Score', 'अंक', 'ସ୍କୋର୍')}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-0.5">
                    {objectiveResult.correct}/{objectiveResult.total}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Accuracy', 'सटीकता', 'ସଠିକତା')}
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
                    {objectiveResult.percentage}%
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Wrong / Skipped', 'गलत / छूटे', 'ଭୁଲ୍ / ବାଦ')}
                  </p>
                  <p className="text-2xl font-extrabold text-rose-700 tabular-nums mt-0.5">
                    {objectiveResult.incorrect} / {objectiveResult.unattempted}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Time Used', 'लगा समय', 'ସମୟ')}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-0.5">
                    {formatTimer(objectiveResult.elapsedSeconds)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {pickText(practiceLang, 'Topic-by-Topic Diagnosis', 'विषय-वार निदान', 'ବିଷୟ-ୱାରି ନିଦାନ')}
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {objectiveResult.topicDiagnosis.map((stat) => (
                    <div key={stat.topic} className="p-3 sm:px-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-bold text-slate-950">{stat.topic}</span>
                        <span className="flex items-center gap-3 tabular-nums">
                          <span className={`font-bold ${getLevelTextClass(stat.level)}`}>
                            {localizeLevel(practiceLang, stat.level)}
                          </span>
                          <span className="font-extrabold text-slate-800">
                            {stat.earned}/{stat.max} ({stat.percentage}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getLevelBarClass(stat.level)}`}
                          style={{ width: `${stat.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Active Objective Question Sheet + Live Countdown Header */}
          {objectivePaper && (
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
                      {objectivePaper.testTitle}
                    </h3>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {Object.keys(selectedAnswers).length}/{objectivePaper.questions.length}{' '}
                      {pickText(practiceLang, 'answered', 'उत्तरित', 'ଉତ୍ତର ଦିଆଯାଇଛି')}
                    </p>
                  </div>

                  {!objectiveResult && (
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-base font-extrabold tabular-nums ${objUrgentClass}`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>{formatTimer(objRemainingSec)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setObjTimerPaused((p) => !p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {objTimerPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        <span>
                          {objTimerPaused
                            ? pickText(practiceLang, 'Resume', 'जारी', 'ଚାଲୁ')
                            : pickText(practiceLang, 'Pause', 'रोकें', 'ଅଟକ')}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
                {!objectiveResult && (
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-1000 ${
                        objRemainingSec <= 30
                          ? 'bg-rose-600'
                          : objRemainingSec <= 120
                          ? 'bg-amber-500'
                          : 'bg-emerald-700'
                      }`}
                      style={{ width: `${objProgressPct}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-200">
                {objectivePaper.questions.map((q, qIdx) => {
                  const chosen = selectedAnswers[q.id];
                  const isCorrect = objectiveResult !== null && chosen === q.correctIndex;
                  const isWrong =
                    objectiveResult !== null && chosen !== undefined && chosen !== q.correctIndex;
                  return (
                    <div key={q.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm sm:text-base font-bold text-slate-950 leading-snug flex-1">
                          <span className="tabular-nums text-emerald-800 mr-1.5">Q{qIdx + 1}.</span>
                          {q.question}
                        </p>
                        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                          {q.topicTag} · {q.difficulty}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const selected = chosen === oIdx;
                          const revealCorrect = objectiveResult !== null && oIdx === q.correctIndex;
                          const revealWrong =
                            objectiveResult !== null && selected && oIdx !== q.correctIndex;
                          let cls = 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50';
                          if (revealCorrect) cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold';
                          else if (revealWrong) cls = 'border-rose-600 bg-rose-50 text-rose-950 font-bold';
                          else if (selected) cls = 'border-emerald-900 bg-emerald-900 text-white font-bold';

                          return (
                            <button
                              key={`${q.id}-opt-${oIdx}`}
                              type="button"
                              disabled={objectiveResult !== null}
                              onClick={() =>
                                setSelectedAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`text-left rounded-xl border px-3.5 py-2.5 text-sm flex items-start gap-2.5 cursor-pointer disabled:cursor-default ${cls}`}
                            >
                              <span className="font-extrabold tabular-nums shrink-0">
                                {OPTION_LETTERS[oIdx]}.
                              </span>
                              <span className="flex-1">{opt}</span>
                              {revealCorrect && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                              )}
                              {revealWrong && (
                                <XCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {objectiveResult !== null && (
                        <div
                          className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm space-y-1 ${
                            isCorrect
                              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                              : isWrong
                              ? 'border-rose-200 bg-rose-50/70 text-rose-950'
                              : 'border-slate-200 bg-slate-50 text-slate-900'
                          }`}
                        >
                          <p className="font-bold">
                            {isCorrect
                              ? pickText(practiceLang, 'Correct!', 'सही उत्तर!', 'ସଠିକ୍ ଉତ୍ତର!')
                              : pickText(
                                  practiceLang,
                                  `Correct Answer: ${OPTION_LETTERS[q.correctIndex]}`,
                                  `सही उत्तर: ${OPTION_LETTERS[q.correctIndex]}`,
                                  `ସଠିକ୍ ଉତ୍ତର: ${OPTION_LETTERS[q.correctIndex]}`
                                )}
                          </p>
                          <p>{q.explanation}</p>
                          <p className="text-[11px] opacity-80">
                            {q.vaultCitation.chapterName} · {q.vaultCitation.topic} ({q.vaultCitation.pageHint})
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!objectiveResult && (
                <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {Object.keys(selectedAnswers).length}/{objectivePaper.questions.length}{' '}
                    {pickText(practiceLang, 'attempted', 'हल किए गए', 'ଉତ୍ତର')}
                  </span>
                  <button
                    type="button"
                    onClick={() => finalizeObjectiveTest(false)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-900 hover:bg-emerald-950 text-white px-5 py-2.5 text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {pickText(
                        practiceLang,
                        'Submit & Grade Instantly',
                        'जमा करें और तुरंत जांचें',
                        'ଦାଖଲ ଓ ତୁରନ୍ତ ଯାଞ୍ଚ'
                      )}
                    </span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE 2: SUBJECTIVE WRITTEN PRACTICE (4–25 MARKS + AI / TEACHER)     */}
      {/* =================================================================== */}
      {mode === 'subjective' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Marks 4..25: Presets + Slider + Free-Text */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    {pickText(
                      practiceLang,
                      'Total Marks (4–25)',
                      'कुल अंक (4–25)',
                      'ମୋଟ ନମ୍ବର (4–25)'
                    )}
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={25}
                    value={subjectiveMarksText}
                    onChange={(e) => {
                      setSubjectiveMarksText(e.target.value);
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed) && parsed >= 4 && parsed <= 25) {
                        setSubjectiveMarks(Math.round(parsed));
                      }
                    }}
                    onBlur={() => applySubjectiveMarks(Number(subjectiveMarksText))}
                    aria-label="Custom subjective marks 4 to 25"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-extrabold text-slate-950 text-center tabular-nums"
                  />
                </div>
                <input
                  type="range"
                  min={4}
                  max={25}
                  value={subjectiveMarks}
                  onChange={(e) => applySubjectiveMarks(Number(e.target.value))}
                  className="w-full accent-emerald-800 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5">
                  {SUBJECTIVE_MARK_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applySubjectiveMarks(m)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums cursor-pointer ${
                        subjectiveMarks === m
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration 5..180 min: Presets + Slider + Free-Text */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    {pickText(
                      practiceLang,
                      'Time Limit (minutes)',
                      'समय सीमा (मिनट)',
                      'ସମୟ ସୀମା (ମିନିଟ୍)'
                    )}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={subjectiveDurationText}
                    onChange={(e) => {
                      setSubjectiveDurationText(e.target.value);
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 180) {
                        setSubjectiveDurationMin(Math.round(parsed));
                      }
                    }}
                    onBlur={() => applySubjectiveDuration(Number(subjectiveDurationText))}
                    aria-label="Custom subjective duration minutes"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-extrabold text-slate-950 text-center tabular-nums"
                  />
                </div>
                <input
                  type="range"
                  min={5}
                  max={120}
                  value={Math.min(120, subjectiveDurationMin)}
                  onChange={(e) => applySubjectiveDuration(Number(e.target.value))}
                  className="w-full accent-emerald-800 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applySubjectiveDuration(m)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums cursor-pointer ${
                        subjectiveDurationMin === m
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    {pickText(practiceLang, 'Questions:', 'प्रश्न:', 'ପ୍ରଶ୍ନ:')}
                  </label>
                  <select
                    value={Math.min(subjQuestionCount, maxSubjQuestionsAllowed)}
                    onChange={(e) => setSubjQuestionCount(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 tabular-nums"
                  >
                    {Array.from({ length: maxSubjQuestionsAllowed }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    {pickText(practiceLang, 'Evaluate via:', 'मूल्यांकन:', 'ମୂଲ୍ୟାଙ୍କନ:')}
                  </label>
                  <select
                    value={evaluationTarget}
                    onChange={(e) => setEvaluationTarget(e.target.value as EvaluationTarget)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    <option value="both">
                      {pickText(practiceLang, 'AI + Teacher Review', 'AI + शिक्षक समीक्षा', 'AI + ଶିକ୍ଷକ ସମୀକ୍ଷା')}
                    </option>
                    <option value="ai">
                      {pickText(practiceLang, 'AI Evaluation Only', 'केवल AI मूल्यांकन', 'କେବଳ AI ମୂଲ୍ୟାଙ୍କନ')}
                    </option>
                    <option value="teacher">
                      {pickText(practiceLang, 'Teacher Evaluation Only', 'केवल शिक्षक मूल्यांकन', 'କେବଳ ଶିକ୍ଷକ ମୂଲ୍ୟାଙ୍କନ')}
                    </option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={generatingSubjective || vaultLoading || vaultEmpty || !hierarchyReady}
                onClick={() => void handleGenerateSubjective()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-900 hover:bg-emerald-950 disabled:bg-slate-300 text-white px-5 py-2.5 text-sm font-bold cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {generatingSubjective ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {pickText(practiceLang, 'Preparing Paper...', 'प्रश्नपत्र बन रहा है...', 'ପ୍ରଶ୍ନପତ୍ର ପ୍ରସ୍ତୁତ...')}
                    </span>
                  </>
                ) : (
                  <>
                    <PenTool className="w-4 h-4 shrink-0" />
                    <span>
                      {pickText(
                        practiceLang,
                        `Start Written Paper (${subjectiveMarks}m · ${subjectiveDurationMin}m)`,
                        `लिखित अभ्यास (${subjectiveMarks} अंक · ${subjectiveDurationMin} मि)`,
                        `ଲିଖିତ ଆରମ୍ଭ (${subjectiveMarks} ନ · ${subjectiveDurationMin} ମି)`
                      )}
                    </span>
                  </>
                )}
              </button>
            </div>

            {subjectiveError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{subjectiveError}</span>
              </div>
            )}
          </section>

          {/* Written Paper Sheet + Live Countdown Timer */}
          {subjectivePaper && (
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
                      {subjectivePaper.paperTitle}
                    </h3>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {subjectivePaper.questions.length} {pickText(practiceLang, 'questions', 'प्रश्न', 'ପ୍ରଶ୍ନ')} ·{' '}
                      {subjectivePaper.totalMarks} {pickText(practiceLang, 'marks', 'अंक', 'ନମ୍ବର')}
                    </p>
                  </div>

                  {!subjectiveResult && (
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-base font-extrabold tabular-nums ${subjUrgentClass}`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>{formatTimer(subjRemainingSec)}</span>
                      </span>
                      {!subjTimeUp && (
                        <button
                          type="button"
                          onClick={() => setSubjTimerPaused((p) => !p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800 cursor-pointer"
                        >
                          {subjTimerPaused ? (
                            <Play className="w-3.5 h-3.5" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {subjTimerPaused
                              ? pickText(practiceLang, 'Resume', 'जारी', 'ଚାଲୁ')
                              : pickText(practiceLang, 'Pause', 'रोकें', 'ଅଟକ')}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {!subjectiveResult && (
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-1000 ${
                        subjTimeUp || subjRemainingSec <= 30
                          ? 'bg-rose-600'
                          : subjRemainingSec <= 120
                          ? 'bg-amber-500'
                          : 'bg-emerald-700'
                      }`}
                      style={{ width: `${subjProgressPct}%` }}
                    />
                  </div>
                )}

                {subjTimeUp && !subjectiveResult && (
                  <p className="text-xs font-bold text-rose-700">
                    {pickText(
                      practiceLang,
                      "Time's up! Typing is locked — upload your handwritten answer sheet photo/PDF below and submit for evaluation.",
                      'समय समाप्त! टाइपिंग लॉक हो गई है — नीचे अपनी हस्तलिखित उत्तर की फ़ोटो/PDF अपलोड करके जमा करें।',
                      'ସମୟ ଶେଷ! ଟାଇପିଂ ବନ୍ଦ ହୋଇଛି — ତଳେ ହାତଲେଖା ଉତ୍ତରର ଫଟୋ/PDF ଅପଲୋଡ୍ କରି ଦାଖଲ କରନ୍ତୁ।'
                    )}
                  </p>
                )}
              </div>

              <div className="divide-y divide-slate-200">
                {subjectivePaper.questions.map((q) => {
                  const modelVisible = Boolean(showModelAnswers[q.id]);
                  return (
                    <div key={q.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm sm:text-base font-bold text-slate-950 flex-1 leading-snug">
                          <span className="text-emerald-800 mr-1.5">{q.questionNo}.</span>
                          {q.question}
                        </p>
                        <span className="text-xs font-extrabold text-slate-800 tabular-nums whitespace-nowrap">
                          {q.marks} {pickText(practiceLang, 'marks', 'अंक', 'ନମ୍ବର')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {q.questionType} · {q.topicTag} · {q.expectedLength} ·{' '}
                        {q.vaultCitation.chapterName} ({q.vaultCitation.pageHint})
                      </p>

                      <textarea
                        rows={4}
                        disabled={subjTimeUp}
                        value={typedAnswers[q.id] ?? ''}
                        onChange={(e) =>
                          setTypedAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder={pickText(
                          practiceLang,
                          'Write your answer here (Odia, English, or Hindi) — or upload a photo/PDF below.',
                          'यहाँ उत्तर लिखें (उड़िया, अंग्रेज़ी या हिन्दी) — या नीचे फ़ोटो/PDF अपलोड करें।',
                          'ଏଠାରେ ଉତ୍ତର ଲେଖନ୍ତୁ (ଓଡ଼ିଆ, ଇଂରାଜୀ ବା ହିନ୍ଦୀ) — କିମ୍ବା ତଳେ ଫଟୋ/PDF ଅପଲୋଡ୍ କରନ୍ତୁ।'
                        )}
                        className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowModelAnswers((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                      >
                        {modelVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>
                          {modelVisible
                            ? pickText(practiceLang, 'Hide Model Answer', 'आदर्श उत्तर छिपाएँ', 'ଆଦର୍ଶ ଉତ୍ତର ଲୁଚାନ୍ତୁ')
                            : pickText(practiceLang, 'Peek Vault Model Answer', 'आदर्श उत्तर देखें', 'ଆଦର୍ଶ ଉତ୍ତର ଦେଖନ୍ତୁ')}
                        </span>
                      </button>

                      {modelVisible && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:text-sm space-y-2">
                          <p className="font-bold text-slate-900">
                            {pickText(practiceLang, 'BSE Vault Model Answer', 'BSE वॉल्ट आदर्श उत्तर', 'BSE ଭଲ୍ଟ ଆଦର୍ଶ ଉତ୍ତର')}
                          </p>
                          <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">{q.modelAnswer}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Upload Handwritten Image/PDF + Submit for AI / Teacher Evaluation */}
              <div className="px-4 sm:px-5 py-4 border-t border-slate-200 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-950">
                      {pickText(
                        practiceLang,
                        'Upload Answer Sheet Image / PDF',
                        'उत्तर पुस्तिका की फ़ोटो / PDF अपलोड करें',
                        'ଉତ୍ତର ଫର୍ଦ୍ଦର ଫଟୋ / PDF ଅପଲୋଡ୍ କରନ୍ତୁ'
                      )}
                    </p>
                    <p className="text-xs text-slate-600">
                      {pickText(
                        practiceLang,
                        `JPG, PNG, WebP, HEIC or PDF · Up to ${MAX_ATTACHMENTS} files (6 MB each)`,
                        `JPG, PNG, WebP, HEIC या PDF · अधिकतम ${MAX_ATTACHMENTS} फ़ाइलें`,
                        `JPG, PNG, WebP, HEIC ବା PDF · ସର୍ବାଧିକ ${MAX_ATTACHMENTS} ଫାଇଲ୍`
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => void handleFilesSelected(e.target.files)}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => void handleFilesSelected(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={uploadedSheets.length >= MAX_ATTACHMENTS}
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 px-3 py-2 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{pickText(practiceLang, 'Camera', 'कैमरा', 'କ୍ୟାମେରା')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadedSheets.length >= MAX_ATTACHMENTS}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 px-3 py-2 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{pickText(practiceLang, 'Upload', 'अपलोड', 'ଅପଲୋଡ୍')}</span>
                    </button>
                  </div>
                </div>

                {uploadedSheets.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {uploadedSheets.map((s) => (
                      <div
                        key={s.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="max-w-[160px] truncate">{s.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setUploadedSheets((prev) => prev.filter((item) => item.id !== s.id))
                          }
                          className="text-slate-400 hover:text-rose-700 cursor-pointer"
                          aria-label="Remove attachment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {gradeError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{gradeError}</span>
                  </div>
                )}

                {teacherSubmitNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950 flex items-start gap-2">
                    <UserCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
                    <span>{teacherSubmitNotice}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={gradingSubjective || submittingTeacher}
                    onClick={() => void handleEvaluateSubjective()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-900 hover:bg-emerald-950 disabled:bg-slate-400 text-white px-5 py-2.5 text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    {gradingSubjective || submittingTeacher ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {pickText(practiceLang, 'Evaluating...', 'मूल्यांकन हो रहा है...', 'ମୂଲ୍ୟାଙ୍କନ ହେଉଛି...')}
                        </span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>
                          {evaluationTarget === 'teacher'
                            ? pickText(practiceLang, 'Submit for Teacher Review', 'शिक्षक समीक्षा के लिए भेजें', 'ଶିକ୍ଷକ ସମୀକ୍ଷା ପାଇଁ ପଠାନ୍ତୁ')
                            : evaluationTarget === 'both'
                            ? pickText(practiceLang, 'AI Grade + Send to Teacher', 'AI जांच + शिक्षक को भेजें', 'AI ଯାଞ୍ଚ + ଶିକ୍ଷକଙ୍କୁ ପଠାନ୍ତୁ')
                            : pickText(practiceLang, 'Submit for AI Evaluation', 'AI मूल्यांकन के लिए जमा करें', 'AI ମୂଲ୍ୟାଙ୍କନ ପାଇଁ ଦାଖଲ')}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Subjective AI Evaluation Report */}
          {subjectiveResult && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                    {pickText(
                      practiceLang,
                      'AI Evaluation & Remedial Feedback',
                      'AI मूल्यांकन एवं सुधारात्मक फ़ीडबैक',
                      'AI ମୂଲ୍ୟାଙ୍କନ ଓ ସୁଧାର ପରାମର୍ଶ'
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {pickText(practiceLang, 'Script:', 'लिपि:', 'ଲିପି:')} {subjectiveResult.detectedScript}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    shareDiagnosticOnWhatsApp(
                      `School Sahayak — Subjective Practice\n` +
                        `Student: ${activeStudent.fullName} (${effectiveStudentId})\n` +
                        `Marks: ${subjectiveResult.totalAwarded}/${subjectiveResult.totalMax} (${subjectiveResult.percentage}%, Grade ${subjectiveResult.grade})\n` +
                        `Summary: ${subjectiveResult.overallSummary}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{pickText(practiceLang, 'Share', 'शेयर', 'ସେୟାର୍')}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-200 border border-slate-200 rounded-xl bg-slate-50">
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Marks', 'अंक', 'ନମ୍ବର')}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-950 tabular-nums mt-0.5">
                    {subjectiveResult.totalAwarded}/{subjectiveResult.totalMax}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Score %', 'प्रतिशत', 'ପ୍ରତିଶତ')}
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
                    {subjectiveResult.percentage}%
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {pickText(practiceLang, 'Grade', 'ग्रेड', 'ଗ୍ରେଡ୍')}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-950 mt-0.5">
                    {subjectiveResult.grade}
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-800 leading-relaxed">{subjectiveResult.overallSummary}</p>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {subjectiveResult.evaluations.map((ev) => {
                  const open = expandedEvalId === ev.questionId;
                  return (
                    <div key={ev.questionId}>
                      <button
                        type="button"
                        onClick={() => setExpandedEvalId(open ? null : ev.questionId)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-950 truncate">
                            {ev.questionNo}. {ev.topicTag}
                          </p>
                          <p className="text-xs text-slate-500">{ev.status}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-sm font-extrabold text-slate-950">
                            {ev.marksAwarded}/{ev.maxMarks}
                          </span>
                          {open ? (
                            <ChevronUp className="w-4 h-4 text-slate-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500" />
                          )}
                        </div>
                      </button>
                      {open && (
                        <div className="px-4 pb-4 pt-1 space-y-2.5 text-xs sm:text-sm border-t border-slate-100">
                          <p className="text-slate-800">{ev.remedialFeedback}</p>
                          {ev.missingPoints.length > 0 && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
                              <p className="font-bold mb-1">
                                {pickText(practiceLang, 'Missing Points:', 'छूटे बिंदु:', 'ଛାଡ଼ିଯାଇଥିବା ବିନ୍ଦୁ:')}
                              </p>
                              <ul className="space-y-0.5">
                                {ev.missingPoints.map((pt, i) => (
                                  <li key={i}>• {pt}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-slate-800">
                            <p className="font-bold text-slate-900 mb-1">
                              {pickText(practiceLang, 'Full-Marks Vault Answer:', 'पूर्ण अंक आदर्श उत्तर:', 'ପୂର୍ଣ୍ଣ ନମ୍ବର ଆଦର୍ଶ ଉତ୍ତର:')}
                            </p>
                            <p className="whitespace-pre-wrap">{ev.improvedSampleAnswer}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE 3: HISTORY & TEACHER EVALUATION QUEUE                          */}
      {/* =================================================================== */}
      {mode === 'history' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-950">
                {pickText(
                  practiceLang,
                  'Teacher Evaluation Submissions',
                  'शिक्षक मूल्यांकन सबमिशन',
                  'ଶିକ୍ଷକ ମୂଲ୍ୟାଙ୍କନ ଦାଖଲ'
                )}
              </h3>
              <button
                type="button"
                onClick={() => void loadTeacherSubmissions()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSubmissions ? 'animate-spin' : ''}`} />
                <span>{pickText(practiceLang, 'Refresh', 'रिफ़्रेश', 'ରିଫ୍ରେସ୍')}</span>
              </button>
            </div>

            {teacherSubmissions.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500 py-4 text-center">
                {pickText(
                  practiceLang,
                  'No subjective sheets submitted for teacher review yet.',
                  'अभी तक शिक्षक समीक्षा के लिए कोई लिखित उत्तर नहीं भेजा गया है।',
                  'ଏପର୍ଯ୍ୟନ୍ତ ଶିକ୍ଷକ ସମୀକ୍ଷା ପାଇଁ କୌଣସି ଲିଖିତ ଉତ୍ତର ପଠାଯାଇନାହିଁ।'
                )}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {teacherSubmissions.map((sub) => (
                  <div key={sub.id} className="p-3.5 sm:p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-950">{sub.paperTitle}</p>
                        <p className="text-xs text-slate-500">
                          {sub.studentName} ({sub.studentId}) · {sub.className} · {sub.subject} ·{' '}
                          {sub.topicName}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          sub.status === 'evaluated' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {sub.status === 'evaluated'
                          ? `${sub.teacherAwardedMarks}/${sub.totalMarks} (${pickText(practiceLang, 'Evaluated', 'मूल्यांकित', 'ମୂଲ୍ୟାଙ୍କିତ')})`
                          : pickText(practiceLang, 'Pending Teacher Review', 'शिक्षक समीक्षा लंबित', 'ଶିକ୍ଷକ ସମୀକ୍ଷା ବାକି')}
                      </span>
                    </div>

                    {sub.aiScore !== undefined && (
                      <p className="text-xs text-slate-600 tabular-nums">
                        {pickText(practiceLang, 'AI Pre-score:', 'AI प्रारंभिक अंक:', 'AI ପ୍ରାରମ୍ଭିକ ନମ୍ବର:')}{' '}
                        {sub.aiScore}/{sub.totalMarks} ({sub.aiPercentage}%)
                      </p>
                    )}

                    {sub.attachmentPreviews.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {sub.attachmentPreviews.map((src, idx) => (
                          <img
                            key={`${sub.id}-img-${idx}`}
                            src={src}
                            alt={`Answer sheet ${idx + 1}`}
                            className="w-20 h-20 rounded-lg border border-slate-200 object-cover"
                          />
                        ))}
                      </div>
                    )}

                    {sub.status === 'evaluated' && sub.teacherFeedback && (
                      <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-950">
                        <span className="font-bold">
                          {sub.teacherReviewedBy || 'Teacher'}:{' '}
                        </span>
                        {sub.teacherFeedback}
                      </p>
                    )}

                    {isTeacherReviewer && sub.status === 'pending_teacher' && (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={sub.totalMarks}
                          step={0.5}
                          placeholder={`0–${sub.totalMarks}`}
                          value={reviewDraftMarks[sub.id] ?? (sub.aiScore !== undefined ? String(sub.aiScore) : '')}
                          onChange={(e) =>
                            setReviewDraftMarks((prev) => ({ ...prev, [sub.id]: e.target.value }))
                          }
                          className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums"
                        />
                        <input
                          type="text"
                          placeholder={pickText(practiceLang, 'Teacher feedback...', 'शिक्षक टिप्पणी...', 'ଶିକ୍ଷକ ମତାମତ...')}
                          value={reviewDraftNotes[sub.id] ?? ''}
                          onChange={(e) =>
                            setReviewDraftNotes((prev) => ({ ...prev, [sub.id]: e.target.value }))
                          }
                          className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={savingReviewId === sub.id}
                          onClick={() => void handleSaveTeacherReview(sub)}
                          className="rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          {savingReviewId === sub.id
                            ? '...'
                            : pickText(practiceLang, 'Save Review', 'समीक्षा सहेजें', 'ସମୀକ୍ଷା ସଞ୍ଚୟ')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <h3 className="text-base font-extrabold text-slate-950">
              {pickText(practiceLang, 'Recent Practice Attempts', 'हाल के अभ्यास प्रयास', 'ସମ୍ପ୍ରତି ଅଭ୍ୟାସ ପ୍ରୟାସ')}
            </h3>
            {history.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500 py-4 text-center">
                {pickText(
                  practiceLang,
                  'No practice attempts recorded yet.',
                  'अभी तक कोई अभ्यास प्रयास दर्ज नहीं है।',
                  'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଅଭ୍ୟାସ ପ୍ରୟାସ ନଥିଭୁକ୍ତ ହୋଇନାହିଁ।'
                )}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-950 truncate">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        {item.mode === 'objective'
                          ? pickText(practiceLang, 'Objective', 'वस्तुनिष्ठ', 'ଅବଜେକ୍ଟିଭ୍')
                          : pickText(practiceLang, 'Subjective', 'लिखित', 'ଲିଖିତ')}{' '}
                        · {item.className} · {item.subject} · {item.topicName}
                      </p>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="text-sm font-extrabold text-slate-950">
                        {item.score}/{item.maxScore}
                      </p>
                      <p
                        className={`text-xs font-bold ${
                          item.percentage >= 80
                            ? 'text-emerald-700'
                            : item.percentage >= 50
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {item.percentage}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
