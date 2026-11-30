import { useEffect, useState } from 'react';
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
  LayoutGrid,
  ChevronUp,
  Languages,
  Sunrise,
  Library,
  Compass,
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
import { SmartAttendance } from './SmartAttendance';
import { MdmCalculator } from './MdmCalculator';

interface LearnerHubProps {
  lang: Language;
}

type LearnerRoleTab = 'students' | 'teachers';
type StudentToolId =
  | 'doubt'
  | 'studio'
  | 'library'
  | 'career'
  | 'english'
  | 'planner';
type TeacherToolId =
  | 'assembly'
  | 'omr'
  | 'paper'
  | 'studykit'
  | 'mdm'
  | 'attendance'
  | 'reportcard'
  | 'timetable';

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

export function LearnerHub({ lang }: LearnerHubProps) {
  const t = TRANSLATIONS[lang];
  const isOr = lang === 'or';

  // Primary role-based sub-tab: Students vs Teachers
  const [roleTab, setRoleTab] = useState<LearnerRoleTab>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LEARNER_ROLE);
      if (saved === 'teachers' || saved === 'students') return saved;
    } catch {
      // ignore storage errors
    }
    return 'students';
  });

  // Independent active tool selection per role
  const [studentTool, setStudentTool] = useState<StudentToolId>('doubt');
  const [teacherTool, setTeacherTool] = useState<TeacherToolId>('omr');
  const [showToolDirectory, setShowToolDirectory] = useState(false);

  // Student shared Class & Subject browser state (syncs Quiz, Flashcards/Exam Prep & AI Tutor prompts)
  const [grade, setGrade] = useState('Class 10');
  const [subject, setSubject] = useState('Science');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LEARNER_ROLE, roleTab);
    } catch {
      // ignore storage errors
    }
  }, [roleTab]);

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
        ? 'Google Lens ତୁରନ୍ତ ସ୍କାନ୍ ଓ ଫଟୋ/ଟେକ୍ସଟ୍ ସୋପାନ-କ୍ରମେ ସମାଧାନ'
        : 'Instant Google Lens scan plus fast step-by-step text & photo doubt solver',
      icon: MessageSquareText,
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
    id: Extract<StudentToolId, 'english' | 'planner'>;
    label: string;
    desc: string;
    icon: typeof Languages;
  }> = [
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
      id: 'assembly',
      label: t.learner.tabMorningAssembly,
      desc: isOr
        ? 'ପ୍ରତିଦିନ ସକାଳ ୬:୦୦ ସ୍ୱୟଂଚାଳିତ ଦିନର ମହତ୍ତ୍ୱ, ଚିନ୍ତାଧାରା, ଶବ୍ଦ, ୫ କୁଇଜ୍ ଓ ଓଡ଼ିଶା-ଭାରତ-ବିଶ୍ୱ ଖବର'
        : 'Automated 6:00 AM daily script: Day Importance, Thought, Word, 5-Q Quiz & Odisha/India/World News',
      icon: Sunrise,
    },
    {
      id: 'omr',
      label: t.learner.tabOmr,
      desc: isOr
        ? 'ପରୀକ୍ଷା ପରିଚାଳନା, OMR ସ୍କାନ୍, ମାଷ୍ଟର୍ କି, ଶ୍ରେଣୀ ତାଲିକା ଓ A4 PDF'
        : 'Exams, auto-scan OMR grading, Set A–D Master Keys, rosters & A4 PDFs',
      icon: ScanLine,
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
      id: 'studykit',
      label: t.learner.tabStudyKit,
      desc: isOr
        ? 'ପାଠ୍ୟ ଯୋଜନା, ଶ୍ରେଣୀଗୃହ ସ୍ଲାଇଡ୍, ଶିକ୍ଷକ ନୋଟ୍ ଓ ଅଡିଓ ସହାୟକ'
        : 'Teacher lesson plans, classroom slides, speaker notes & printable teaching aids',
      icon: BookOpen,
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
      id: 'attendance',
      label: t.learner.tabAttendance,
      desc: isOr
        ? 'ଶ୍ରେଣୀଭିତ୍ତିକ ଦୈନିକ ଉପସ୍ଥାନ, D3 ଗ୍ରାଫ୍ ଓ ୭୫% ରୁ କମ୍ ସତର୍କତା'
        : 'Class-wise daily attendance tracker with D3 trends, <75% alerts & export',
      icon: UserCheck,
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
  ];

  const activeToolsList = roleTab === 'students' ? studentTools : teacherTools;
  const activeToolKey = roleTab === 'students' ? `student-${studentTool}` : `teacher-${teacherTool}`;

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
            aria-selected={roleTab === 'students'}
            onClick={() => {
              setRoleTab('students');
              setShowToolDirectory(false);
            }}
            className={`app-tactile flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-xl text-left transition-colors cursor-pointer min-h-[54px] ${
              roleTab === 'students'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/80 hover:text-slate-950'
            }`}
          >
            <span
              className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                roleTab === 'students'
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
                  roleTab === 'students' ? 'text-emerald-100' : 'text-slate-500'
                }`}
              >
                {t.learner.roleStudentsSub}
              </span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={roleTab === 'teachers'}
            onClick={() => {
              setRoleTab('teachers');
              setShowToolDirectory(false);
            }}
            className={`app-tactile flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-xl text-left transition-colors cursor-pointer min-h-[54px] ${
              roleTab === 'teachers'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/80 hover:text-slate-950'
            }`}
          >
            <span
              className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                roleTab === 'teachers'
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
                  roleTab === 'teachers' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {t.learner.roleTeachersSub}
              </span>
            </span>
          </button>
        </div>

        {/* Section Summary Line + Toggle All-Tools Card Grid */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs sm:text-sm font-semibold text-slate-600">
            {roleTab === 'students'
              ? isOr
                ? 'ଛାତ୍ର ଅଧ୍ୟୟନ କେନ୍ଦ୍ର · ୪ଟି ମୁଖ୍ୟ ସ୍ତମ୍ଭ'
                : 'Student Self-Learning Suite · 4 core pillars'
              : isOr
              ? `ଶିକ୍ଷକ ଓ ବିଦ୍ୟାଳୟ ପରିଚାଳନା · ${teacherTools.length}ଟି ସାଧନ`
              : `Classroom & School Administration · ${teacherTools.length} tools`}
          </p>

          <button
            type="button"
            onClick={() => setShowToolDirectory((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 hover:text-indigo-950 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 cursor-pointer min-h-[36px] whitespace-nowrap"
          >
            {showToolDirectory ? (
              <>
                <ChevronUp className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ସଂକ୍ଷିପ୍ତ ତାଲିକା' : 'Compact Strip'}</span>
              </>
            ) : (
              <>
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ସବୁ ସାଧନ କାର୍ଡ ଦେଖନ୍ତୁ' : 'All Tool Cards'}</span>
              </>
            )}
          </button>
        </div>

        {/* Inner Tool Navigation: Either Expanded Organized Cards Grid OR Compact Horizontal Strip */}
        {showToolDirectory ? (
          <div className="space-y-3 pt-1">
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                roleTab === 'students' ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
              } gap-3`}
            >
              {activeToolsList.map((tool) => {
                const Icon = tool.icon;
                const isActive =
                  roleTab === 'students' ? studentTool === tool.id : teacherTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      if (roleTab === 'students') {
                        setStudentTool(tool.id as StudentToolId);
                      } else {
                        setTeacherTool(tool.id as TeacherToolId);
                      }
                      setShowToolDirectory(false);
                    }}
                    className={`app-tactile text-left p-4 rounded-xl border flex items-start gap-3.5 transition-colors cursor-pointer ${
                      isActive
                        ? roleTab === 'students'
                          ? 'border-emerald-700 bg-emerald-50/70'
                          : 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 text-slate-900'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? roleTab === 'students'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-indigo-600 text-white'
                          : 'bg-white text-indigo-700 border border-slate-200/80'
                      }`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 space-y-1">
                      <span
                        className={`block text-sm font-bold leading-snug ${
                          isActive && roleTab === 'teachers' ? 'text-white' : 'text-slate-950'
                        }`}
                      >
                        {tool.label}
                      </span>
                      <span
                        className={`block text-xs leading-relaxed ${
                          isActive && roleTab === 'teachers' ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {tool.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {roleTab === 'students' && (
              <div className="pt-2 border-t border-slate-200/80">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-0.5">
                  {isOr ? 'ଅତିରିକ୍ତ ଅଭ୍ୟାସ ସାଧନ' : 'Quick Practice Utilities'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {studentUtilityTools.map((tool) => {
                    const Icon = tool.icon;
                    const isActive = studentTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setStudentTool(tool.id);
                          setShowToolDirectory(false);
                        }}
                        className={`app-tactile text-left p-3.5 rounded-xl border flex items-start gap-3 transition-colors cursor-pointer ${
                          isActive
                            ? 'border-emerald-700 bg-emerald-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-900'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                          }`}
                        >
                          <Icon className="w-4 h-4" strokeWidth={2.2} />
                        </span>
                        <span className="min-w-0 space-y-0.5">
                          <span className="block text-sm font-bold text-slate-950 leading-snug">
                            {tool.label}
                          </span>
                          <span className="block text-xs text-slate-600 leading-relaxed">
                            {tool.desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div
            role="tablist"
            aria-label={roleTab === 'students' ? t.learner.roleStudents : t.learner.roleTeachers}
            className={
              roleTab === 'students'
                ? 'grid grid-cols-2 lg:grid-cols-4 gap-2'
                : 'flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5'
            }
          >
            {activeToolsList.map((tool) => {
              const Icon = tool.icon;
              const active =
                roleTab === 'students' ? studentTool === tool.id : teacherTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (roleTab === 'students') {
                      setStudentTool(tool.id as StudentToolId);
                    } else {
                      setTeacherTool(tool.id as TeacherToolId);
                    }
                  }}
                  className={`app-tactile inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[46px] border ${
                    roleTab === 'students' ? 'justify-start w-full min-w-0' : ''
                  } ${
                    active
                      ? roleTab === 'students'
                        ? 'bg-emerald-800 text-white border-emerald-900 shadow-sm'
                        : 'bg-slate-950 text-white border-slate-950 shadow-sm'
                      : 'bg-slate-100/90 text-slate-800 border-slate-200/80 hover:bg-slate-200/70'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-xl inline-flex items-center justify-center shrink-0 ${
                      active
                        ? roleTab === 'students'
                          ? 'bg-white/15 text-white'
                          : 'bg-indigo-600 text-white'
                        : 'bg-white text-indigo-700 shadow-2xs'
                    }`}
                  >
                    <Icon
                      className="w-4 h-4 shrink-0"
                      strokeWidth={2.3}
                      fill="currentColor"
                      fillOpacity={0.18}
                    />
                  </span>
                  <span className="truncate">{tool.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* STUDENTS ONLY: Bilingual Class & Subject Context + Discreet Practice Utility Shortcuts */}
        {roleTab === 'students' && (
          <div className="pt-3 border-t border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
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

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
                {isOr ? 'ଅତିରିକ୍ତ:' : 'Tools:'}
              </span>
              {studentUtilityTools.map((util) => {
                const UtilIcon = util.icon;
                const active = studentTool === util.id;
                return (
                  <button
                    key={util.id}
                    type="button"
                    onClick={() => setStudentTool(util.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer min-h-[38px] whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-emerald-700 bg-emerald-800 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                    }`}
                  >
                    <UtilIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{util.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ACTIVE WORKSPACE VIEW */}
      <div key={activeToolKey} className="app-view-enter">
        {/* ================= STUDENTS SUB-TAB TOOLS (4 CORE PILLARS + 2 UTILITIES) ================= */}
        {roleTab === 'students' && (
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
          </>
        )}

        {/* ================= TEACHERS SUB-TAB TOOLS ================= */}
        {roleTab === 'teachers' && (
          <>
            {/* TEACHER TOOL 1: OMR SCANNER (FULL EXISTING MODULE INTACT) */}
            {teacherTool === 'omr' && <OmrEvaluator lang={lang} />}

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
              </div>
            )}

            {/* TEACHER TOOL 0: AUTOMATED MORNING ASSEMBLY GENERATOR (DAILY 6:00 AM IST) */}
            {teacherTool === 'assembly' && <MorningAssemblyGenerator lang={lang} />}

            {/* TEACHER TOOL 4: MDM CALCULATOR (SHARED LIVE STORAGE WITH CALCULATOR HUB) */}
            {teacherTool === 'mdm' && <MdmCalculator lang={lang} />}

            {/* TEACHER TOOL 5: DAILY SMART ATTENDANCE */}
            {teacherTool === 'attendance' && <SmartAttendance lang={lang} />}

            {/* TEACHER TOOL 6: PROGRESS CARD GENERATOR (EXCEL + OMR RESULTS SYNC + A4 PDF) */}
            {teacherTool === 'reportcard' && <ReportCardAnalysis lang={lang} />}

            {/* TEACHER TOOL 7: SCHOOL TIMETABLE & DAILY ADJUSTMENT */}
            {teacherTool === 'timetable' && <TimetableManager lang={lang} />}
          </>
        )}
      </div>
    </div>
  );
}
