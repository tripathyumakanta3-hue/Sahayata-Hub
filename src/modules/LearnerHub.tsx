import { useCallback, useEffect, useState, useTransition } from 'react';
import {
  MessageSquareText,
  ListChecks,
  BookOpen,
  ScanLine,
  Loader2,
  Download,
  CheckCircle2,
  XCircle,
  Presentation,
  Headphones,
  CalendarDays,
  AlarmClockCheck,
  FileText,
  FileSpreadsheet,
  UserCheck,
  GraduationCap,
  Users,
  UtensilsCrossed,
  Languages,
  Sunrise,
  Library,
  Compass,
  ClipboardCheck,
  BellRing,
  ScanFace,
  Zap,
  Megaphone,
  Gamepad2,
} from 'lucide-react';
import type { Language, QuizQuestion, StudyKitResult } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { CameraUploadBox } from '../components/CameraUploadBox';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { EnglishSpeakingTutor } from '../components/learner/EnglishSpeakingTutor';
import { MorningAssemblyGenerator } from '../components/learner/MorningAssemblyGenerator';
import { AiDoubtSolver } from '../components/learner/AiDoubtSolver';
import { MultimediaStudyGenerator } from '../components/learner/MultimediaStudyGenerator';
import { DigitalLibraryHub } from '../components/learner/DigitalLibraryHub';
import { CareerCounsellingHub } from '../components/learner/CareerCounsellingHub';
import { downloadPlayablePresentation } from '../utils/learnerExports';
import { TimetableManager } from './TimetableManager';
import { StudentPlanner } from './StudentPlanner';
import { QuestionPaperGenerator } from './QuestionPaperGenerator';
import { OmrEvaluator } from './OmrEvaluator';
import { ReportCardAnalysis } from './ReportCardAnalysis';
import { TrackStudentHub, type TrackStudentSectionId } from './TrackStudentHub';
import { MdmCalculator, type MdmMainView } from './MdmCalculator';
import { SmartGateAttendance, type UnifiedAttendanceMode } from './SmartGateAttendance';
import { EnergyConservationHub } from './EnergyConservationHub';
import { SubjectiveEvaluator } from '../components/learner/SubjectiveEvaluator';
import {
  SmartBellScheduler,
  type SmartBellOperatingMode,
} from '../components/timetable/SmartBellScheduler';
import type { QuickStudyKitPrefill } from '../components/timetable/ClassroomSmartPanelMode';
import { StudyKitSchedulerCard } from '../components/learner/StudyKitSchedulerCard';
import { TeacherPortalErrorBoundary } from '../components/learner/TeacherPortalErrorBoundary';
import { SchoolCircularBoard } from '../components/learner/SchoolCircularBoard';
import { JoyfulSocialLearningHub } from '../components/learner/JoyfulSocialLearningHub';
import { SubTabGrid, type SubTabGridItem } from '../components/SubTabGrid';

interface LearnerHubProps {
  lang: Language;
  preferredRoleTab?: LearnerRoleTab;
}

type LearnerRoleTab = 'students' | 'teachers';
type StudentToolId =
  | 'doubt'
  | 'joyful'
  | 'studio'
  | 'library'
  | 'career'
  | 'english'
  | 'planner'
  | 'circulars';
type TeacherToolId =
  | 'smartgate'
  | 'track'
  | 'omr'
  | 'subjective'
  | 'paper'
  | 'mdm'
  | 'assembly'
  | 'studykit'
  | 'reportcard'
  | 'timetable'
  | 'smartbell'
  | 'energy'
  | 'circulars';

const STORAGE_KEY_LEARNER_ROLE = 'sahayata_hub_learner_role_v1';

const STUDENT_CLASSES = [
  { id: 'Class 6', en: 'Class 6', or: 'ଷଷ୍ଠ ଶ୍ରେଣୀ (Class 6)' },
  { id: 'Class 7', en: 'Class 7', or: 'ସପ୍ତମ ଶ୍ରେଣୀ (Class 7)' },
  { id: 'Class 8', en: 'Class 8', or: 'ଅଷ୍ଟମ ଶ୍ରେଣୀ (Class 8)' },
  { id: 'Class 9', en: 'Class 9', or: 'ନବମ ଶ୍ରେଣୀ (Class 9)' },
  { id: 'Class 10', en: 'Class 10', or: 'ଦଶମ ଶ୍ରେଣୀ (Class 10)' },
  { id: 'Class 11', en: 'Class 11', or: 'ଏକାଦଶ ଶ୍ରେଣୀ (Class 11)' },
  { id: 'Class 12', en: 'Class 12', or: 'ଦ୍ୱାଦଶ ଶ୍ରେଣୀ (Class 12)' },
] as const;

const STUDENT_SUBJECTS = [
  {
    id: 'Science',
    en: 'Science',
    or: 'ବିଜ୍ଞାନ',
    defaultChapterEn: 'Light - Reflection and Refraction',
    defaultChapterOr: 'ଆଲୋକ - ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ',
    promptEn: 'Explain Photosynthesis with the balanced equation and a simple daily-life example.',
    promptOr: 'ଆଲୋକ ସଂଶ୍ଳେଷଣର ସନ୍ତୁଳିତ ସମୀକରଣ ଓ ଏକ ସହଜ ଉଦାହରଣ ବୁଝାନ୍ତୁ।',
  },
  {
    id: 'Mathematics',
    en: 'Mathematics',
    or: 'ଗଣିତ',
    defaultChapterEn: 'Quadratic Equations',
    defaultChapterOr: 'ଦ୍ୱିଘାତ ସମୀକରଣ',
    promptEn: 'Solve x² - 5x + 6 = 0 step by step using factorization and verify both roots.',
    promptOr: 'x² - 5x + 6 = 0 କୁ ଗୁଣନୀୟକ ପଦ୍ଧତିରେ ସୋପାନ କ୍ରମେ ସମାଧାନ କରନ୍ତୁ।',
  },
  {
    id: 'Social Studies',
    en: 'Social Studies',
    or: 'ସାମାଜିକ ବିଜ୍ଞାନ',
    defaultChapterEn: 'Freedom Movement & Odisha Formation',
    defaultChapterOr: 'ସ୍ୱାଧୀନତା ଆନ୍ଦୋଳନ ଓ ଓଡ଼ିଶା ଗଠନ',
    promptEn: 'Summarize the role of Utkala Gourab Madhusudan Das in forming separate Odisha province.',
    promptOr: 'ସ୍ୱତନ୍ତ୍ର ଓଡ଼ିଶା ପ୍ରଦେଶ ଗଠନରେ ଉତ୍କଳ ଗୌରବ ମଧୁସୂଦନ ଦାସଙ୍କ ଭୂମିକା ସଂକ୍ଷେପରେ ଲେଖନ୍ତୁ।',
  },
  {
    id: 'English',
    en: 'English',
    or: 'ଇଂରାଜୀ',
    defaultChapterEn: 'Tenses & Active-Passive Voice',
    defaultChapterOr: 'Tenses ଓ Active-Passive Voice',
    promptEn: 'Explain Active and Passive Voice rules with 4 easy examples for board exams.',
    promptOr: 'ବୋର୍ଡ ପରୀକ୍ଷା ପାଇଁ Active ଓ Passive Voice ର ନିୟମ ୪ଟି ସହଜ ଉଦାହରଣ ସହ ବୁଝାନ୍ତୁ।',
  },
  {
    id: 'Odia Literature',
    en: 'Odia Literature',
    or: 'ଓଡ଼ିଆ ସାହିତ୍ୟ',
    defaultChapterEn: 'Odia Grammar & Essay Writing',
    defaultChapterOr: 'ଓଡ଼ିଆ ବ୍ୟାକରଣ ଓ ପ୍ରବନ୍ଧ ରଚନା',
    promptEn: 'Explain Samasa (ସମାସ) types in Odia grammar with clear examples.',
    promptOr: 'ଓଡ଼ିଆ ବ୍ୟାକରଣରେ ସମାସର ପ୍ରକାରଭେଦ ସହଜ ଉଦାହରଣ ସହ ବୁଝାନ୍ତୁ।',
  },
  {
    id: 'General Knowledge',
    en: 'General Knowledge',
    or: 'ସାଧାରଣ ଜ୍ଞାନ',
    defaultChapterEn: 'Odisha Geography, Science & India GK',
    defaultChapterOr: 'ଓଡ଼ିଶା ଭୂଗୋଳ, ବିଜ୍ଞାନ ଓ ଭାରତ ସାଧାରଣ ଜ୍ଞାନ',
    promptEn: 'Give 5 important facts about Odisha rivers, Hirakud Dam, and Chilika Lake for exams.',
    promptOr: 'ପରୀକ୍ଷା ପାଇଁ ଓଡ଼ିଶାର ନଦୀ, ହୀରାକୁଦ ବନ୍ଧ ଓ ଚିଲିକା ହ୍ରଦ ବିଷୟରେ ୫ଟି ମୁଖ୍ୟ ତଥ୍ୟ ଦିଅନ୍ତୁ।',
  },
] as const;

function QuizRunner({
  questions,
  lang,
}: {
  questions: QuizQuestion[];
  lang: Language;
}) {
  const t = TRANSLATIONS[lang];
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const score = questions.reduce(
    (acc, q, idx) => (selected[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  const handleReset = () => {
    setSelected({});
    setSubmitted(false);
  };

  return (
    <div className="space-y-6">
      {submitted && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-900">{t.learner.yourScore}</p>
            <p className="text-3xl font-bold text-slate-900 font-mono-tabular">
              {score} / {questions.length}{' '}
              <span className="text-base font-semibold text-emerald-800">
                ({Math.round((score / Math.max(1, questions.length)) * 100)}%)
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ReadAloudButton
              text={`${t.learner.yourScore}: ${score} / ${questions.length}`}
              lang={lang}
            />
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              {t.learner.resetQuiz}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-5">
        {questions.map((q, qIdx) => {
          const picked = selected[qIdx];
          const isCorrect = submitted && picked === q.correctIndex;
          const isWrong = submitted && picked !== undefined && picked !== q.correctIndex;

          return (
            <div key={qIdx} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  <span className="font-mono-tabular text-emerald-800 mr-2">{qIdx + 1}.</span>
                  {q.question}
                </h3>
                <ReadAloudButton
                  text={`${q.question}. ${q.options.join('. ')}${
                    submitted ? `. ${t.learner.explanation}: ${q.explanation}` : ''
                  }`}
                  lang={lang}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {q.options.map((opt, oIdx) => {
                  const isPicked = picked === oIdx;
                  const isRightOpt = submitted && oIdx === q.correctIndex;
                  const isWrongPick = submitted && isPicked && oIdx !== q.correctIndex;

                  let btnClass =
                    'border-slate-300 bg-white text-slate-900 hover:bg-slate-50';
                  if (isRightOpt) {
                    btnClass = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                  } else if (isWrongPick) {
                    btnClass = 'border-red-500 bg-red-50 text-red-950 font-semibold';
                  } else if (isPicked) {
                    btnClass = 'border-emerald-700 bg-emerald-50/70 text-slate-900 font-semibold';
                  }

                  return (
                    <button
                      key={oIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() => setSelected((prev) => ({ ...prev, [qIdx]: oIdx }))}
                      className={`text-left px-4 py-3.5 rounded-lg border text-base transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default min-h-[48px] ${btnClass}`}
                    >
                      <span>
                        <span className="font-mono-tabular font-bold mr-2">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        {opt}
                      </span>
                      {isRightOpt && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}
                      {isWrongPick && <XCircle className="w-5 h-5 text-red-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div
                  className={`rounded-lg p-4 text-sm sm:text-base ${
                    isCorrect
                      ? 'bg-emerald-50 text-emerald-950 border border-emerald-200'
                      : isWrong
                      ? 'bg-amber-50 text-amber-950 border border-amber-200'
                      : 'bg-slate-50 text-slate-800 border border-slate-200'
                  }`}
                >
                  <p className="font-semibold mb-1">
                    {t.learner.correctAnswer}: {String.fromCharCode(65 + q.correctIndex)}
                  </p>
                  <p>{q.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!submitted && (
        <button
          type="button"
          onClick={() => setSubmitted(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-4 text-base font-semibold hover:bg-emerald-900 cursor-pointer min-h-[52px]"
        >
          <CheckCircle2 className="w-5 h-5" />
          <span>{t.learner.submitQuiz}</span>
        </button>
      )}
    </div>
  );
}

export function LearnerHub({ lang, preferredRoleTab }: LearnerHubProps) {
  const t = TRANSLATIONS[lang];
  const isOr = lang === 'or';

  const [isTransitioningRole, startRoleTransition] = useTransition();

  // Primary role-based sub-tab: Students vs Teachers (direct access, no PIN lock)
  const [roleTab, setRoleTab] = useState<LearnerRoleTab>(() => {
    if (preferredRoleTab === 'teachers' || preferredRoleTab === 'students') {
      return preferredRoleTab;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LEARNER_ROLE);
      if (saved === 'teachers') return 'teachers';
    } catch {
      // ignore storage errors
    }
    return 'students';
  });

  useEffect(() => {
    if (preferredRoleTab === 'teachers' || preferredRoleTab === 'students') {
      setRoleTab(preferredRoleTab);
    }
  }, [preferredRoleTab]);

  // Independent active tool selection per role
  const [studentTool, setStudentTool] = useState<StudentToolId>('doubt');
  const [teacherTool, setTeacherTool] = useState<TeacherToolId>('smartgate');
  const [attendanceInitialMode, setAttendanceInitialMode] = useState<UnifiedAttendanceMode>('gate');
  const [trackInitialSection, setTrackInitialSection] = useState<TrackStudentSectionId>('analytics');
  const [mdmInitialView, setMdmInitialView] = useState<MdmMainView | undefined>(undefined);
  const [smartBellMode, setSmartBellMode] = useState<SmartBellOperatingMode | undefined>(undefined);
  const [studyKitPrefill, setStudyKitPrefill] = useState<QuickStudyKitPrefill | null>(null);

  // Student shared Class & Subject browser state (syncs Quiz, Flashcards/Exam Prep & AI Tutor prompts)
  const [grade, setGrade] = useState('Class 10');
  const [subject, setSubject] = useState('Science');

  // Clean up any legacy Teacher PIN keys from previous app versions so PWA storage stays tidy
  useEffect(() => {
    try {
      localStorage.removeItem('sahayata_teacher_pin_v1');
      localStorage.removeItem('sahayata_teacher_portal_unlock_state_v2');
      sessionStorage.removeItem('sahayata_teacher_portal_unlocked_session_v1');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LEARNER_ROLE, roleTab);
    } catch {
      // ignore storage errors
    }
  }, [roleTab]);

  useEffect(() => {
    const openSmartBell = () => {
      try {
        sessionStorage.removeItem('sahayata_open_smart_bell');
      } catch {
        // Ignore
      }
      startRoleTransition(() => {
        setRoleTab('teachers');
        setTeacherTool('smartbell');
      });
    };

    try {
      if (sessionStorage.getItem('sahayata_open_smart_bell') === '1') {
        openSmartBell();
      }
    } catch {
      // Ignore
    }

    window.addEventListener('sahayata-open-smart-bell', openSmartBell);
    return () => window.removeEventListener('sahayata-open-smart-bell', openSmartBell);
  }, [startRoleTransition]);

  const handleRequestStudentsTab = useCallback(() => {
    startRoleTransition(() => {
      setRoleTab('students');
    });
  }, [startRoleTransition]);

  const handleRequestTeachersTab = useCallback(() => {
    startRoleTransition(() => {
      setRoleTab('teachers');
    });
  }, [startRoleTransition]);

  // Teacher Study Kit state
  const [kitNotes, setKitNotes] = useState('');
  const [kitFileData, setKitFileData] = useState<string | null>(null);
  const [kitFileName, setKitFileName] = useState<string | null>(null);
  const [generatingKit, setGeneratingKit] = useState(false);
  const [kitResult, setKitResult] = useState<StudyKitResult | null>(null);
  const [kitSubTab, setKitSubTab] = useState<'slides' | 'quiz' | 'audio'>('slides');
  const [kitError, setKitError] = useState<string | null>(null);

  const selectedSubjectMeta =
    STUDENT_SUBJECTS.find((s) => s.id === subject) ?? STUDENT_SUBJECTS[0];

  const handleSelectStudentSubject = (nextSubject: string) => {
    setSubject(nextSubject);
  };

  const handleGenerateStudyKit = async () => {
    if (!kitNotes.trim() && !kitFileData) return;
    setGeneratingKit(true);
    setKitError(null);
    setKitResult(null);

    try {
      const resp = await fetch('/api/learner/study-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notesText: kitNotes,
          fileData: kitFileData,
          fileName: kitFileName,
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate study kit');
      setKitResult(data as StudyKitResult);
      setKitSubTab('slides');
    } catch (err) {
      setKitError(err instanceof Error ? err.message : 'Study Kit generation failed.');
    } finally {
      setGeneratingKit(false);
    }
  };

  const handleExportSlides = () => {
    if (!kitResult) return;
    const lines: string[] = [
      `====================================================`,
      `${kitResult.kitTitle}`,
      `====================================================`,
      `${kitResult.summary}`,
      ``,
    ];
    for (const slide of kitResult.slides) {
      lines.push(`--- SLIDE ${slide.slideNumber}: ${slide.title} ---`);
      for (const b of slide.bullets) {
        lines.push(`  • ${b}`);
      }
      lines.push(`  [Speaker Notes]: ${slide.speakerNotes}`);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${kitResult.kitTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'study-slides'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const audioOverviewSpeech = kitResult
    ? `${kitResult.audioScript.title}. ${kitResult.audioScript.dialogue
        .map((d) => `${d.speaker}: ${d.line}`)
        .join('. ')}`
    : '';

  const studentTools: Array<{
    id: StudentToolId;
    label: string;
    desc: string;
    icon: typeof MessageSquareText;
  }> = [
    {
      id: 'doubt',
      label: isOr ? 'AI ସନ୍ଦେହ ସମାଧାନ' : 'AI Doubt Solver',
      desc: isOr
        ? 'ଫଟୋ ଓ ଟେକ୍ସଟ୍ ମାଧ୍ୟମରେ ଦ୍ରୁତ ସୋପାନ-କ୍ରମେ ପାଠ୍ୟପୁସ୍ତକ ସନ୍ଦେହ ସମାଧାନ'
        : 'Fast step-by-step text & photo textbook doubt solver',
      icon: MessageSquareText,
    },
    {
      id: 'joyful',
      label: isOr ? 'ଆନନ୍ଦଦାୟକ ଓ ସାମାଜିକ ଶିକ୍ଷା' : 'Joyful & Social Learning',
      desc: isOr
        ? 'ଦଳଗତ ବିଜ୍ଞାନ ଅଭିଯାନ, ବିଜ୍ଞାନ ସୂତ୍ର କୁଏଷ୍ଟ୍, ପ୍ରଶ୍ନ-ସଂଯୁକ୍ତ ଚାଟ୍ ରୁମ୍, ବ୍ୟାଜ୍ ଓ ଭର୍ଚୁଆଲ୍ ଲ୍ୟାବ୍'
        : 'Team Science Quest, Science Expressions, Quest-linked Chat Rooms, Badges & Virtual Labs',
      icon: Gamepad2,
    },
    {
      id: 'studio',
      label: isOr ? 'ମଲ୍ଟିମିଡ଼ିଆ ଅଧ୍ୟୟନ ଜେନେରେଟର' : 'Multimedia Study Generator',
      desc: isOr
        ? 'PDF, ଫଟୋ ବା ବିଷୟରୁ ସ୍ଲାଇଡ୍, ନୋଟ୍ସ, ଫ୍ଲାସ୍‌କାର୍ଡ, କୁଇଜ୍ ଓ ପ୍ରଶ୍ନପତ୍ର ତିଆରି କରନ୍ତୁ'
        : 'Create Slides with voice narration, Revision Notes, Flashcards, Quizzes & Test Papers on demand',
      icon: Presentation,
    },
    {
      id: 'library',
      label: isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ' : 'Digital Library',
      desc: isOr
        ? 'ଷଷ୍ଠ–ଦଶମ ଶ୍ରେଣୀ ଅଧ୍ୟାୟ ସ୍ଲାଇଡ୍, ନୋଟ୍ସ, ଅଡିଓ, ଭିଡିଓ ଓ ଅଫଲାଇନ୍ ସଂରକ୍ଷଣ'
        : 'Class 6–10 chapter Slides, Notes, Flashcards, Quizzes, Audio & Video — Online & Offline',
      icon: Library,
    },
    {
      id: 'career',
      label: isOr ? 'କ୍ୟାରିୟର୍ ପରାମର୍ଶ' : 'Career Counselling',
      desc: isOr
        ? 'ଦଶମ ଓ ଦ୍ୱାଦଶ ପରେ ପଥ, ଓଡ଼ିଶା ଓ ଜାତୀୟ ବୃତ୍ତି ତାଲିକା ଏବଂ AI କ୍ୟାରିୟର୍ ପରାମର୍ଶଦାତା'
        : 'After Class 10 & 12 pathways, Odisha & National Scholarship checklists & AI Career Advisor',
      icon: Compass,
    },
  ];

  const studentUtilityTools: Array<{
    id: Extract<StudentToolId, 'english' | 'planner' | 'circulars'>;
    label: string;
    desc: string;
    icon: typeof Languages;
  }> = [
    {
      id: 'circulars',
      label: isOr ? 'ବିଦ୍ୟାଳୟ ସୂଚନା ପଟ୍ଟ' : 'School Circulars & Alerts',
      desc: isOr
        ? 'ବିଦ୍ୟାଳୟର ସମସ୍ତ ସର୍କୁଲାର୍, ଛୁଟି, ପରୀକ୍ଷା ସୂଚନା ଓ ୧୦:୩୦ AM ଅଭିଭାବକ ଉପସ୍ଥାନ ଆଲର୍ଟ'
        : 'All official school circulars, notices & 10:30 AM parent attendance alerts',
      icon: Megaphone,
    },
    {
      id: 'english',
      label: isOr ? 'ଇଂରାଜୀ କଥୋପକଥନ' : 'English Speaking',
      desc: isOr
        ? 'ଓଡ଼ିଆରୁ ଇଂରାଜୀ ଭଏସ୍ ଅନୁବାଦ ଓ ପରିସ୍ଥିତି ଅଭ୍ୟାସ'
        : 'Odia-to-English voice translation & role-play practice',
      icon: Languages,
    },
    {
      id: 'planner',
      label: isOr ? 'ଅଧ୍ୟୟନ ଯୋଜନା' : 'Study Planner',
      desc: isOr
        ? 'ଦୈନିକ ତାଲିକା, ପରୀକ୍ଷା ଗଣନା ଓ ପୋମୋଡୋରୋ ଟାଇମର୍'
        : 'Daily tasks, exam countdowns & Pomodoro timer',
      icon: AlarmClockCheck,
    },
  ];

  const teacherTools: Array<{
    id: TeacherToolId;
    label: string;
    desc: string;
    icon: typeof ScanLine;
  }> = [
    {
      id: 'smartgate',
      label: isOr ? 'ସ୍ମାର୍ଟ ଉପସ୍ଥାନ (MDM ସିଙ୍କ୍)' : 'Smart Attendance & MDM Sync',
      desc: isOr
        ? 'ମୁଖ୍ୟ: ଲାଇଭ୍ ସ୍ମାର୍ଟ ଗେଟ୍ ଫଟୋ ସ୍କାନ୍ · ବିକଳ୍ପ: ମାନୁଆଲ୍ ଉପସ୍ଥାନ ଓ ଖାତା OCR ସ୍କାନ୍ — ସିଧାସଳଖ PM POSHAN (MDM) ବିଲ୍ ସିଙ୍କ୍'
        : 'Default Smart Gate Photo Scan + Backup Modes (Manual Roll Call & Register OCR) synced to PM POSHAN (MDM) Bill',
      icon: ScanFace,
    },
    {
      id: 'track',
      label: isOr ? 'ଛାତ୍ର ଟ୍ରାକିଂ (Track Student)' : 'Track Student',
      desc: isOr
        ? 'ଏକକ ମାଷ୍ଟର୍ ଛାତ୍ର ତାଲିକା ସହ OMR + Subjective ମାର୍କ ବିଶ୍ଳେଷଣ, ଗୃହକାର୍ଯ୍ୟ ଏବଂ WhatsApp/SMS ଅଭିଭାବକ ସତର୍କତା'
        : 'Master Student Roster, OMR + Subjective Marks Analytics, Homework & WhatsApp/SMS Parent Alerts',
      icon: UserCheck,
    },
    {
      id: 'omr',
      label: t.learner.tabOmr,
      desc: isOr
        ? 'ପରୀକ୍ଷା ପରିଚାଳନା, OMR ସ୍କାନ୍, ମାଷ୍ଟର୍ କି, ଶ୍ରେଣୀ ତାଲିକା ଓ A4 PDF'
        : 'Exams, auto-scan OMR grading, Set A–D Master Keys, shared roster & A4 PDFs',
      icon: ScanLine,
    },
    {
      id: 'subjective',
      label: isOr ? 'ବିଷୟଭିତ୍ତିକ ଖାତା ମୂଲ୍ୟାଙ୍କନ' : 'Subjective Evaluation',
      desc: isOr
        ? 'ଆଦର୍ଶ ଉତ୍ତର ସୂଚୀ ସହ ଛାତ୍ରଙ୍କ ଲିଖିତ ଖାତା AI ମୂଲ୍ୟାଙ୍କନ, ପ୍ରଶ୍ନ-ଭିତ୍ତିକ ମାର୍କ, ଉନ୍ନତି ପରାମର୍ଶ ଓ Excel/CSV'
        : 'AI evaluation of subjective answer sheets against an answer key connected to the shared class roster',
      icon: ClipboardCheck,
    },
    {
      id: 'paper',
      label: t.learner.tabQuestionPaper,
      desc: isOr
        ? 'ଶ୍ରେଣୀ, ବିଷୟ ଓ କଠିନତା ଅନୁସାରେ ପ୍ରିଣ୍ଟ ଯୋଗ୍ୟ ପ୍ରଶ୍ନପତ୍ର ଓ ଉତ୍ତର ସୂଚୀ'
        : 'AI quiz, MCQ & formal A4 exam paper generator by class, subject & difficulty',
      icon: FileText,
    },
    {
      id: 'mdm',
      label: t.learner.tabMdm,
      desc: isOr
        ? 'ଉପସ୍ଥାନ ଅନୁସାରେ ଦୈନିକ ଚାଉଳ, ଡାଲି, ତେଲ, ଅଣ୍ଡା ଓ MDCF ମାସିକ ବିଲ୍'
        : 'Mid-Day Meal daily ration, rice/dal/oil quantity & monthly cost calculator',
      icon: UtensilsCrossed,
    },
    {
      id: 'assembly',
      label: t.learner.tabMorningAssembly,
      desc: isOr
        ? 'ଅନ-ଡିମାଣ୍ଡ ପ୍ରାର୍ଥନା ସଭା ସ୍କ୍ରିପ୍ଟ: ଦିନର ମହତ୍ତ୍ୱ, ସୁବିଚାର, ଶବ୍ଦ, ୫ କୁଇଜ୍ ଓ ଓଡ଼ିଶା-ଭାରତ-ବିଶ୍ୱ ଖବର'
        : 'On-demand prayer assembly script: Day Importance, Thought, Word, 5-Q Quiz & Odisha/India/World News',
      icon: Sunrise,
    },
    {
      id: 'studykit',
      label: t.learner.tabStudyKit,
      desc: isOr
        ? 'ପାଠ୍ୟ ଯୋଜନା, ଶ୍ରେଣୀଗୃହ ସ୍ଲାଇଡ୍, ଶିକ୍ଷକ ନୋଟ୍ ଓ ଅଡିଓ ସହାୟକ'
        : 'Teacher lesson plans, classroom slides, speaker notes & printable teaching aids',
      icon: BookOpen,
    },
    {
      id: 'reportcard',
      label: t.learner.tabReportCard,
      desc: isOr
        ? 'OMR କିମ୍ବା Excel ମାର୍କରୁ ପ୍ରିଣ୍ଟ ଯୋଗ୍ୟ A4 ପ୍ରଗତି ପତ୍ର ଓ ବିଶ୍ଳେଷଣ'
        : 'Automated A4 student report cards from Excel or saved OMR exam results',
      icon: FileSpreadsheet,
    },
    {
      id: 'timetable',
      label: t.learner.tabTimetable,
      desc: isOr
        ? 'ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ ଓ ଅନୁପସ୍ଥିତ ଶିକ୍ଷକଙ୍କ ଦୈନିକ ବଦଳି ବ୍ୟବସ୍ଥା'
        : 'School timetable scheduling and daily substitute teacher adjustment',
      icon: CalendarDays,
    },
    {
      id: 'smartbell',
      label: isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍ ଓ ଘୋଷଣା' : 'Smart Bell & PA',
      desc: isOr
        ? 'ମାଷ୍ଟର୍ ସମୟସାରଣୀ ସହ ସଂଯୁକ୍ତ ସ୍ୱୟଂଚାଳିତ ବେଲ୍, କ୍ରମିକ ଚାଇମ୍ ଓ ଦ୍ୱିଭାଷୀ ଘୋଷଣା (Bluetooth / Aux)'
        : 'Automated timetable-synced school bell, sequential chimes & bilingual PA announcements (Bluetooth / Aux)',
      icon: BellRing,
    },
    {
      id: 'energy',
      label: isOr ? 'ଶକ୍ତି ସଞ୍ଚୟ ସତର୍କତା' : 'Energy Conservation Alert',
      desc: isOr
        ? 'ଶ୍ରେଣୀଗୃହ ଓ ଘର ପାଇଁ ୱେବ୍‌କ୍ୟାମ୍ ବ୍ୟକ୍ତି ଚିହ୍ନଟ, ବିଦ୍ୟାଳୟ ବେଲ୍ ସିଙ୍କ୍, ଓଡ଼ିଆ ଭଏସ୍ ଓ WhatsApp/SMS ସତର୍କତା'
        : 'Webcam person detection, school bell sync, Odia/English voice alerts, WhatsApp/SMS & live Watts/₹ savings tracker',
      icon: Zap,
    },
    {
      id: 'circulars',
      label: isOr ? 'ବିଦ୍ୟାଳୟ ସୂଚନା ପଟ୍ଟ' : 'School Circular Board',
      desc: isOr
        ? 'ଅଭିଭାବକ ଓ ଛାତ୍ର ପୋର୍ଟାଲ୍ ପାଇଁ ସରକାରୀ ବିଦ୍ୟାଳୟ ସର୍କୁଲାର୍ ଓ ଜରୁରୀ ସୂଚନା ପ୍ରକାଶ କରନ୍ତୁ'
        : 'Publish official school circulars & urgent notices directly to the Student/Parent Portal',
      icon: Megaphone,
    },
  ];

  const effectiveRoleTab: LearnerRoleTab = roleTab;
  const activeToolKey =
    effectiveRoleTab === 'students' ? `student-${studentTool}` : `teacher-${teacherTool}`;

  const STUDENT_ICON_COLORS: Record<StudentToolId, string> = {
    doubt: 'bg-emerald-600 text-white',
    joyful: 'bg-teal-700 text-white',
    studio: 'bg-violet-600 text-white',
    library: 'bg-sky-600 text-white',
    career: 'bg-amber-600 text-white',
    english: 'bg-teal-600 text-white',
    planner: 'bg-indigo-600 text-white',
    circulars: 'bg-rose-600 text-white',
  };

  const TEACHER_ICON_COLORS: Record<TeacherToolId, string> = {
    smartgate: 'bg-teal-700 text-white',
    track: 'bg-emerald-600 text-white',
    omr: 'bg-indigo-600 text-white',
    subjective: 'bg-violet-600 text-white',
    paper: 'bg-sky-600 text-white',
    mdm: 'bg-amber-600 text-white',
    assembly: 'bg-orange-600 text-white',
    studykit: 'bg-teal-600 text-white',
    reportcard: 'bg-rose-600 text-white',
    timetable: 'bg-cyan-700 text-white',
    smartbell: 'bg-slate-800 text-white',
    energy: 'bg-amber-600 text-white',
    circulars: 'bg-blue-700 text-white',
  };

  const allStudentGridItems: SubTabGridItem<StudentToolId>[] = [
    ...studentTools,
    ...studentUtilityTools,
  ].map((tool) => ({
    id: tool.id,
    label: tool.label,
    subtitle: tool.desc,
    icon: tool.icon,
    iconBg: STUDENT_ICON_COLORS[tool.id],
    activeCardClass:
      'bg-emerald-900 text-white border-emerald-950 shadow-md shadow-emerald-950/15',
  }));

  const allTeacherGridItems: SubTabGridItem<TeacherToolId>[] = teacherTools.map((tool) => ({
    id: tool.id,
    label: tool.label,
    subtitle: tool.desc,
    icon: tool.icon,
    iconBg: TEACHER_ICON_COLORS[tool.id],
    activeCardClass:
      'bg-slate-950 text-white border-slate-950 shadow-md shadow-slate-950/20',
  }));

  return (
    <div className="space-y-5">
      {/* PRIMARY ROLE-BASED SUB-TABS (Students vs Teachers) + TOOL SWITCHER (Hidden in Print) */}
      <div className="no-print print:hidden app-elevated-card p-3.5 sm:p-5 space-y-4">
        {/* Top Row: Two Clean Primary Role Sub-Tabs */}
        <div
          role="tablist"
          aria-label={isOr ? 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର ଭୂମିକା' : 'Learner Hub Role Switcher'}
          className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200/90"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveRoleTab === 'students'}
            onClick={handleRequestStudentsTab}
            className={`app-tactile flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-xl text-left transition-colors cursor-pointer min-h-[54px] ${
              effectiveRoleTab === 'students'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/80 hover:text-slate-950'
            }`}
          >
            <span
              className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                effectiveRoleTab === 'students'
                  ? 'bg-white/15 text-white'
                  : 'bg-white text-emerald-800 border border-slate-200/80'
              }`}
            >
              <GraduationCap className="w-5 h-5" strokeWidth={2.3} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm sm:text-base font-extrabold leading-tight whitespace-nowrap truncate">
                {t.learner.roleStudents}
              </span>
              <span
                className={`hidden sm:block text-xs mt-0.5 truncate ${
                  effectiveRoleTab === 'students' ? 'text-emerald-100' : 'text-slate-500'
                }`}
              >
                {t.learner.roleStudentsSub}
              </span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={effectiveRoleTab === 'teachers'}
            onClick={handleRequestTeachersTab}
            className={`app-tactile flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-xl text-left transition-colors cursor-pointer min-h-[54px] ${
              effectiveRoleTab === 'teachers'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/80 hover:text-slate-950'
            }`}
          >
            <span
              className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                effectiveRoleTab === 'teachers'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-indigo-700 border border-slate-200/80'
              }`}
            >
              <Users className="w-5 h-5" strokeWidth={2.3} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm sm:text-base font-extrabold leading-tight whitespace-nowrap truncate">
                {t.learner.roleTeachers}
              </span>
              <span
                className={`hidden sm:block text-xs mt-0.5 truncate ${
                  effectiveRoleTab === 'teachers' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {t.learner.roleTeachersSub}
              </span>
            </span>
          </button>
        </div>

        {/* Section Summary Line */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs sm:text-sm font-semibold text-slate-600">
            {effectiveRoleTab === 'students'
              ? isOr
                ? `ଛାତ୍ର ଅଧ୍ୟୟନ କେନ୍ଦ୍ର · ${allStudentGridItems.length}ଟି ସାଧନ`
                : `Student Self-Learning Suite · ${allStudentGridItems.length} tools`
              : isOr
              ? `ଶିକ୍ଷକ ଓ ବିଦ୍ୟାଳୟ ପରିଚାଳନା · ${allTeacherGridItems.length}ଟି ସାଧନ`
              : `Classroom & School Administration · ${allTeacherGridItems.length} tools`}
          </p>
        </div>

        {/* Simultaneous Structured Grid for ALL Student or Teacher Sub-Tabs */}
        {effectiveRoleTab === 'students' ? (
          <SubTabGrid
            items={allStudentGridItems}
            activeId={studentTool}
            onSelect={setStudentTool}
            ariaLabel={t.learner.roleStudents}
          />
        ) : (
          <SubTabGrid
            items={allTeacherGridItems}
            activeId={teacherTool}
            onSelect={(nextTool) =>
              startRoleTransition(() => {
                if (nextTool === 'smartgate') {
                  setAttendanceInitialMode('gate');
                }
                setTeacherTool(nextTool);
              })
            }
            ariaLabel={t.learner.roleTeachers}
            compact
          />
        )}

        {/* STUDENTS ONLY: Bilingual Class & Subject Context */}
        {effectiveRoleTab === 'students' && (
          <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2.5">
            <label className="text-xs font-bold text-slate-600 whitespace-nowrap">
              {isOr ? 'ଶ୍ରେଣୀ ଓ ବିଷୟ:' : 'Class & Subject:'}
            </label>
            <select
              aria-label={t.learner.classLabel}
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 min-h-[40px]"
            >
              {STUDENT_CLASSES.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {isOr ? cls.or : cls.en}
                </option>
              ))}
            </select>

            <select
              aria-label={t.learner.subjectLabel}
              value={subject}
              onChange={(e) => handleSelectStudentSubject(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 min-h-[40px]"
            >
              {STUDENT_SUBJECTS.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {isOr ? subj.or : subj.en}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* ACTIVE WORKSPACE VIEW */}
      {isTransitioningRole && (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-slate-700"
        >
          <Loader2 className="w-4 h-4 animate-spin text-indigo-700 shrink-0" />
          <span>
            {isOr ? 'ଡ୍ୟାଶବୋର୍ଡ ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Opening dashboard view...'}
          </span>
        </div>
      )}
      <div key={activeToolKey} className="app-view-enter">
        {/* ================= STUDENTS SUB-TAB TOOLS (4 CORE PILLARS + 2 UTILITIES) ================= */}
        {effectiveRoleTab === 'students' && (
          <>
            {/* PILLAR 1: AI DOUBT SOLVER (MERGED WITH PHOTO SOLVER + GOOGLE LENS) */}
            {studentTool === 'doubt' && (
              <AiDoubtSolver
                lang={lang}
                grade={grade}
                subject={subject}
                selectedSubjectMeta={selectedSubjectMeta}
              />
            )}

            {/* JOYFUL & SOCIAL LEARNING (TEAM SCIENCE QUEST, EXPRESSIONS, CHAT & VIRTUAL LABS) */}
            {studentTool === 'joyful' && <JoyfulSocialLearningHub lang={lang} />}

            {/* PILLAR 2: MULTIMEDIA STUDY GENERATOR (ON-DEMAND SLIDES, NOTES, FLASHCARDS, QUIZ, TEST PAPER) */}
            {studentTool === 'studio' && (
              <MultimediaStudyGenerator
                lang={lang}
                selectedClass={grade}
                selectedSubject={subject}
              />
            )}

            {/* PILLAR 3: DIGITAL LIBRARY (CLASS 6-10 REPOSITORY WITH ADMIN MANAGE & OFFLINE SAVE) */}
            {studentTool === 'library' && (
              <DigitalLibraryHub
                lang={lang}
                selectedClass={grade}
                selectedSubject={subject}
              />
            )}

            {/* PILLAR 4: CAREER COUNSELLING (AFTER 10TH/12TH PATHWAYS, SCHOLARSHIPS & AI ADVISOR) */}
            {studentTool === 'career' && (
              <CareerCounsellingHub
                lang={lang}
                selectedClass={grade}
                selectedSubject={subject}
              />
            )}

            {/* QUICK UTILITY 1: ENGLISH SPEAKING & TRANSLATION TUTOR */}
            {studentTool === 'english' && <EnglishSpeakingTutor lang={lang} />}

            {/* QUICK UTILITY 2: DAILY STUDY PLANNER & POMODORO */}
            {studentTool === 'planner' && <StudentPlanner lang={lang} />}

            {/* SCHOOL CIRCULARS & PARENT ATTENDANCE ALERTS */}
            {studentTool === 'circulars' && (
              <SchoolCircularBoard lang={lang} mode="student-parent" studentClass={grade} />
            )}
          </>
        )}

        {/* ================= TEACHERS SUB-TAB TOOLS (DIRECT ACCESS & ERROR-BOUNDARY PROTECTED) ================= */}
        {effectiveRoleTab === 'teachers' && (
          <TeacherPortalErrorBoundary
            lang={lang}
            resetKey={teacherTool}
            onReturnToStudents={handleRequestStudentsTab}
          >
            {/* TEACHER TOOL 1: OMR SCANNER (FULL EXISTING MODULE INTACT) */}
            {teacherTool === 'omr' && <OmrEvaluator lang={lang} />}

            {/* TEACHER TOOL 1B: AI SUBJECTIVE PAPER EVALUATION (CSV / EXCEL EXPORT) */}
            {teacherTool === 'subjective' && <SubjectiveEvaluator lang={lang} />}

            {/* TEACHER TOOL 2: QUESTION GENERATOR (BY CLASS, SUBJECT & DIFFICULTY) */}
            {teacherTool === 'paper' && <QuestionPaperGenerator lang={lang} />}

            {/* TEACHER TOOL 3: STUDY KITS (LESSON PLANS, TEACHING AIDS & PRINTABLE SLIDES) */}
            {teacherTool === 'studykit' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                  <div className="space-y-1">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      {isOr
                        ? 'ଶିକ୍ଷକ ଅଧ୍ୟୟନ କିଟ୍ ଓ ପାଠ୍ୟ ଯୋଜନା ନିର୍ମାତା'
                        : 'Teacher Study Kits & Classroom Lesson Aids'}
                    </h2>
                    <p className="text-sm text-slate-600">
                      {isOr
                        ? 'ଅଧ୍ୟାୟ ନୋଟ୍ସ, PDF କିମ୍ବା ବହି ଫଟୋରୁ ଶ୍ରେଣୀଗୃହ ସ୍ଲାଇଡ୍, ଶିକ୍ଷକ ବକ୍ତବ୍ୟ ନୋଟ୍, ଅଭ୍ୟାସ କୁଇଜ୍ ଏବଂ ଅଡିଓ ସାରାଂଶ ତିଆରି କରନ୍ତୁ।'
                        : 'Upload textbook pages, PDFs, or paste lesson notes to generate slide-by-slide teaching aids, speaker notes, classroom practice quizzes, and printable handouts.'}
                    </p>
                  </div>

                  <CameraUploadBox
                    lang={lang}
                    value={kitFileData}
                    fileName={kitFileName}
                    onChange={(d, n) => {
                      setKitFileData(d);
                      setKitFileName(n || null);
                    }}
                    accept="image/*,application/pdf,.txt"
                  />

                  <textarea
                    rows={5}
                    value={kitNotes}
                    onChange={(e) => setKitNotes(e.target.value)}
                    placeholder={t.learner.studyKitNotesPlaceholder}
                    className="w-full rounded-xl border border-slate-300 p-4 text-base text-slate-900"
                  />

                  <button
                    type="button"
                    disabled={generatingKit || (!kitNotes.trim() && !kitFileData)}
                    onClick={handleGenerateStudyKit}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-4 text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[52px]"
                  >
                    {generatingKit ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>{t.learner.generatingKit}</span>
                      </>
                    ) : (
                      <>
                        <BookOpen className="w-5 h-5" />
                        <span>{t.learner.generateKitBtn}</span>
                      </>
                    )}
                  </button>

                  {kitError && (
                    <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900">
                      {t.errorPrefix} {kitError}
                    </div>
                  )}
                </div>

                {kitResult && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                      <div>
                        <h2 className="text-2xl font-bold text-slate-900">{kitResult.kitTitle}</h2>
                        <p className="text-base text-slate-600 mt-1">{kitResult.summary}</p>
                      </div>
                      <ReadAloudButton
                        text={`${kitResult.kitTitle}. ${kitResult.summary}`}
                        lang={lang}
                      />
                    </div>

                    {/* Three Tabbed Outputs */}
                    <div className="flex flex-wrap gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200 w-fit">
                      <button
                        type="button"
                        onClick={() => setKitSubTab('slides')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold cursor-pointer min-h-[44px] ${
                          kitSubTab === 'slides'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Presentation className="w-4 h-4" />
                        <span>{t.learner.kitTabSlides}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setKitSubTab('quiz')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold cursor-pointer min-h-[44px] ${
                          kitSubTab === 'quiz'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ListChecks className="w-4 h-4" />
                        <span>{t.learner.kitTabQuiz}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setKitSubTab('audio')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold cursor-pointer min-h-[44px] ${
                          kitSubTab === 'audio'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Headphones className="w-4 h-4" />
                        <span>{t.learner.kitTabAudio}</span>
                      </button>
                    </div>

                    {kitSubTab === 'slides' && (
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => downloadPlayablePresentation(kitResult, lang)}
                            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
                          >
                            <Presentation className="w-4 h-4 shrink-0" />
                            <span>{t.learner.exportSlidesHtmlBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleExportSlides}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
                          >
                            <Download className="w-4 h-4 shrink-0" />
                            <span>{t.learner.exportSlidesBtn}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          {kitResult.slides.map((slide) => (
                            <div
                              key={slide.slideNumber}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between space-y-4"
                            >
                              <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono-tabular font-semibold text-emerald-800">
                                    {t.learner.slideLabel} {slide.slideNumber}
                                  </span>
                                  <ReadAloudButton
                                    text={`${slide.title}. ${slide.bullets.join('. ')}. ${slide.speakerNotes}`}
                                    lang={lang}
                                  />
                                </div>
                                <h3 className="text-lg font-bold text-slate-900">{slide.title}</h3>
                                <ul className="space-y-2 text-sm sm:text-base text-slate-800">
                                  {slide.bullets.map((b, bi) => (
                                    <li key={bi} className="flex gap-2">
                                      <span className="text-emerald-700 font-bold">•</span>
                                      <span>{b}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div className="border-t border-slate-200 pt-3 text-sm text-slate-600">
                                <span className="font-semibold text-slate-800">
                                  {t.learner.speakerNotes}:{' '}
                                </span>
                                {slide.speakerNotes}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {kitSubTab === 'quiz' && <QuizRunner questions={kitResult.quiz} lang={lang} />}

                    {kitSubTab === 'audio' && (
                      <div className="space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                          <div>
                            <p className="text-xs font-semibold text-emerald-800">
                              {t.learner.audioOverviewTitle} · {kitResult.audioScript.durationEstimate}
                            </p>
                            <h3 className="text-xl font-bold text-slate-900 mt-1">
                              {kitResult.audioScript.title}
                            </h3>
                          </div>
                          <ReadAloudButton text={audioOverviewSpeech} lang={lang} size="large" />
                        </div>

                        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                          {kitResult.audioScript.dialogue.map((turn, idx) => (
                            <div key={idx} className="p-4 sm:p-5 bg-white">
                              <p className="text-sm font-bold text-emerald-900 mb-1">
                                {turn.speaker}
                              </p>
                              <p className="text-base text-slate-800 leading-relaxed">{turn.line}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* SCHEDULE STUDY KIT / PPT / PDF FOR CLASS & PERIOD (AUTO-LAUNCH ON SMART PANEL) */}
                <StudyKitSchedulerCard
                  lang={lang}
                  kitResult={kitResult}
                  prefill={studyKitPrefill}
                  onOpenSmartPanel={() => {
                    setSmartBellMode('panel');
                    setTeacherTool('smartbell');
                  }}
                />
              </div>
            )}

            {/* TEACHER TOOL 0: AUTOMATED MORNING ASSEMBLY GENERATOR (DAILY 6:00 AM IST) */}
            {teacherTool === 'assembly' && <MorningAssemblyGenerator lang={lang} />}

            {/* UNIFIED SMART ATTENDANCE & MDM SYNC (DEFAULT: SMART GATE PHOTO SCAN + BACKUP MODES: MANUAL & OCR) */}
            {teacherTool === 'smartgate' && (
              <SmartGateAttendance
                lang={lang}
                initialMode={attendanceInitialMode}
                onOpenMdmToday={() => {
                  setMdmInitialView('today');
                  setTeacherTool('mdm');
                }}
                onOpenAnalytics={() => {
                  setTrackInitialSection('analytics');
                  setTeacherTool('track');
                }}
                onOpenParentAlerts={() => {
                  setTrackInitialSection('alerts');
                  setTeacherTool('track');
                }}
              />
            )}

            {/* TEACHER TOOL 4: MDM CALCULATOR (SHARED LIVE STORAGE WITH CALCULATOR HUB) */}
            {teacherTool === 'mdm' && (
              <MdmCalculator
                lang={lang}
                initialView={mdmInitialView}
                onOpenSmartGate={() => {
                  setAttendanceInitialMode('gate');
                  setTeacherTool('smartgate');
                }}
              />
            )}

            {/* CONSOLIDATED TRACK STUDENT SUB-TAB: AI ANALYTICS + HOMEWORK + PARENT ALERTS + MASTER ROSTER */}
            {teacherTool === 'track' && (
              <TrackStudentHub
                lang={lang}
                initialSection={trackInitialSection}
                onJumpToOmr={() => setTeacherTool('omr')}
                onOpenSmartAttendance={(mode = 'gate') => {
                  setAttendanceInitialMode(mode);
                  setTeacherTool('smartgate');
                }}
              />
            )}

            {/* TEACHER TOOL 6: PROGRESS CARD GENERATOR (EXCEL + OMR RESULTS SYNC + A4 PDF) */}
            {teacherTool === 'reportcard' && <ReportCardAnalysis lang={lang} />}

            {/* TEACHER TOOL 7: SCHOOL TIMETABLE & DAILY ADJUSTMENT */}
            {teacherTool === 'timetable' && <TimetableManager lang={lang} />}

            {/* TEACHER TOOL 8: AUTOMATED SMART BELL, CLASSROOM SMART PANEL & TEACHER COMPANION */}
            {teacherTool === 'smartbell' && (
              <SmartBellScheduler
                lang={lang}
                initialMode={smartBellMode}
                onQuickAiLessonKit={(prefill) => {
                  setStudyKitPrefill(prefill);
                  setKitNotes(
                    isOr
                      ? `${prefill.className} — ${prefill.subject} (ପିରିୟଡ୍ ${prefill.periodNumber}) ପାଇଁ ସଂକ୍ଷିପ୍ତ ଶ୍ରେଣୀଗୃହ ପାଠ୍ୟ ଯୋଜନା, ମୁଖ୍ୟ ସୂତ୍ର ଓ ଅଭ୍ୟାସ ପ୍ରଶ୍ନ ତିଆରି କରନ୍ତୁ।`
                      : `Create a classroom lesson deck, speaker notes, and 4 practice quiz questions for ${prefill.className} ${prefill.subject} (Period ${prefill.periodNumber}).`
                  );
                  setTeacherTool('studykit');
                }}
              />
            )}

            {/* TEACHER TOOL 9: ENERGY CONSERVATION ALERT SYSTEM (CLASSROOM & HOME DEMO) */}
            {teacherTool === 'energy' && (
              <EnergyConservationHub lang={lang} initialMode="classroom" />
            )}

            {/* TEACHER TOOL 10: SCHOOL CIRCULAR / NOTICE BOARD PUBLISHER */}
            {teacherTool === 'circulars' && (
              <SchoolCircularBoard lang={lang} mode="teacher" />
            )}
          </TeacherPortalErrorBoundary>
        )}
      </div>
    </div>
  );
}
