import { useEffect, useState, useTransition } from 'react';
import {
  ArrowLeft,
  ScanLine,
  Loader2,
  Presentation,
  CalendarDays,
  CalendarRange,
  FileText,
  FileSpreadsheet,
  UtensilsCrossed,
  ClipboardCheck,
  BellRing,
  Library,
  Megaphone,
  ScrollText,
  Sparkles,
  GraduationCap,
  BarChart3,
  Building2,
  Users,
} from 'lucide-react';
import type { Language } from '../types';
import { MorningAssemblyGenerator } from '../components/learner/MorningAssemblyGenerator';
import { TimetableManager } from './TimetableManager';
import { QuestionPaperGenerator } from './QuestionPaperGenerator';
import { OmrEvaluator } from './OmrEvaluator';
import { ReportCardAnalysis } from './ReportCardAnalysis';
import { TrackStudentHub, type TrackStudentSectionId } from './TrackStudentHub';
import { MdmCalculator, type MdmMainView } from './MdmCalculator';
import { SubjectiveEvaluator } from '../components/learner/SubjectiveEvaluator';
import {
  SmartBellScheduler,
  type SmartBellOperatingMode,
} from '../components/timetable/SmartBellScheduler';
import { TeacherPortalErrorBoundary } from '../components/learner/TeacherPortalErrorBoundary';
import { SchoolCircularBoard } from '../components/learner/SchoolCircularBoard';
import { subscribeSubTabNavigation } from '../utils/voiceCommands';
import { PanchapadiLessonPlanGenerator } from '../components/learner/PanchapadiLessonPlanGenerator';
import { DigitalLibraryTlmModule } from '../components/teacher/DigitalLibraryTlmModule';
import { LiveActivityWidgets } from '../components/teacher/LiveActivityWidgets';
import { SchoolSetupTab } from '../components/teacher/SchoolSetupTab';
import { OPEN_MASTER_ROSTER_EVENT } from '../utils/schoolMasterSync';
import { useAuthRbac } from '../context/AuthRbacContext';
import {
  HubCategoryColumnCard,
  HubHeaderCard,
  type HubCategoryDefinition,
} from '../components/HubCardSystem';
import liquidGlassBg from '../assets/images/student_liquid_glass_bg_1798126548496.jpg';

interface TeachersHubProps {
  lang: Language;
  onReturnHome: () => void;
}

export type TeacherToolId =
  | 'roster'
  | 'tlm'
  | 'library'
  | 'panchapadi'
  | 'omr'
  | 'subjective'
  | 'paper'
  | 'reportcard'
  | 'mdm'
  | 'timetable'
  | 'adjustment'
  | 'smartbell'
  | 'circulars'
  | 'track'
  | 'assembly';

const TEACHER_TOOL_IDS: TeacherToolId[] = [
  'roster',
  'tlm',
  'library',
  'panchapadi',
  'omr',
  'subjective',
  'paper',
  'reportcard',
  'mdm',
  'timetable',
  'adjustment',
  'smartbell',
  'circulars',
  'track',
  'assembly',
];

interface CategoryToolItem {
  id: TeacherToolId;
  label: string;
  desc: string;
  icon: typeof ScanLine;
  iconBg: string;
  cardTint: string;
}

interface ToolCategoryColumn {
  id: 'pedagogy' | 'assessment' | 'administration';
  titleEn: string;
  titleOr: string;
  icon: typeof GraduationCap;
  accentHeader: string;
  accentIcon: string;
  tools: CategoryToolItem[];
}

export function TeachersHub({ lang, onReturnHome }: TeachersHubProps) {
  const isOr = lang === 'or';
  const { featureFlags, teacherId, schoolId } = useAuthRbac();

  const [isTransitioning, startToolTransition] = useTransition();
  // null = main 3-column launcher; non-null = full-screen isolated tool workspace with single Back button
  const [teacherTool, setTeacherTool] = useState<TeacherToolId | null>(null);
  const [trackInitialSection, setTrackInitialSection] = useState<TrackStudentSectionId>('analytics');
  const [mdmInitialView, setMdmInitialView] = useState<MdmMainView | undefined>(undefined);
  const [smartBellMode] = useState<SmartBellOperatingMode | undefined>(undefined);

  useEffect(() => {
    const openSmartBell = () => {
      try {
        sessionStorage.removeItem('sahayata_open_smart_bell');
      } catch {
        // Ignore
      }
      startToolTransition(() => {
        setTeacherTool('smartbell');
      });
    };

    const openMasterRoster = () => {
      try {
        sessionStorage.removeItem('sahayata_open_master_roster');
      } catch {
        // Ignore
      }
      startToolTransition(() => {
        setTeacherTool('roster');
      });
    };

    try {
      if (sessionStorage.getItem('sahayata_open_smart_bell') === '1') {
        openSmartBell();
      } else if (sessionStorage.getItem('sahayata_open_master_roster') === '1') {
        openMasterRoster();
      }
    } catch {
      // Ignore
    }

    window.addEventListener('sahayata-open-smart-bell', openSmartBell);
    window.addEventListener(OPEN_MASTER_ROSTER_EVENT, openMasterRoster);
    const unsubTeachers = subscribeSubTabNavigation('teachers', (subTab) => {
      if (TEACHER_TOOL_IDS.includes(subTab as TeacherToolId)) {
        startToolTransition(() => {
          setTeacherTool(subTab as TeacherToolId);
        });
      }
    });

    return () => {
      window.removeEventListener('sahayata-open-smart-bell', openSmartBell);
      window.removeEventListener(OPEN_MASTER_ROSTER_EVENT, openMasterRoster);
      unsubTeachers();
    };
  }, [startToolTransition]);

  const isToolVisible = (id: TeacherToolId): boolean => {
    if (id === 'panchapadi' && !featureFlags.panchpadiPlans) return false;
    if (id === 'omr' && !featureFlags.omrScanner) return false;
    if (id === 'mdm' && !featureFlags.mdmCalculator) return false;
    if (id === 'smartbell' && !featureFlags.smartBell) return false;
    return true;
  };

  const categories: HubCategoryDefinition<TeacherToolId>[] = [
    {
      id: 'pedagogy',
      title: isOr ? 'ଶିକ୍ଷାଦାନ' : 'Pedagogy',
      subtitle: isOr ? 'ପାଠ୍ୟ ଯୋଜନା ଓ TLM' : 'Planning & library',
      icon: GraduationCap,
      accentHeader: 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-200/70 dark:border-teal-800/40',
      accentIcon: 'bg-teal-700 text-white',
      tools: [
        {
          id: 'panchapadi',
          label: isOr ? 'ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଯୋଜନା' : 'Panchapadi Lesson Plan',
          desc: '',
          icon: ScrollText,
          iconBg: 'bg-emerald-700 text-white',
          featured: true,
        },
        {
          id: 'library',
          label: isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ' : 'Digital Library',
          desc: isOr ? 'PDF, PPT, ଭିଡିଓ, କୁଇଜ୍' : 'PDF, PPT, Video & Quiz',
          icon: Library,
          iconBg: 'bg-cyan-700 text-white',
        },
        {
          id: 'tlm',
          label: isOr ? 'TLM ପ୍ରସ୍ତୁତି' : 'TLM Preparation',
          desc: isOr ? 'ଅଧ୍ୟାୟ-ଭିତ୍ତିକ TLM ତିଆରି' : 'Chapter TLM generator',
          icon: Sparkles,
          iconBg: 'bg-teal-700 text-white',
        },
      ],
    },
    {
      id: 'assessment',
      title: isOr ? 'ମୂଲ୍ୟାଙ୍କନ' : 'Assessment',
      subtitle: isOr ? 'OMR, ଖାତା ଯାଞ୍ଚ ଓ ଫଳ' : 'Grading & reports',
      icon: BarChart3,
      accentHeader: 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200/70 dark:border-indigo-800/40',
      accentIcon: 'bg-indigo-700 text-white',
      tools: [
        {
          id: 'omr',
          label: isOr ? 'OMR ସ୍କାନର୍' : 'OMR Scanner',
          desc: isOr ? 'ଅଟୋ MCQ ଗ୍ରେଡିଂ' : 'Auto MCQ grading',
          icon: ScanLine,
          iconBg: 'bg-indigo-600 text-white',
        },
        {
          id: 'subjective',
          label: isOr ? 'ଲିଖିତ ମୂଲ୍ୟାଙ୍କନ' : 'Subjective Eval',
          desc: isOr ? 'AI ଖାତା ଯାଞ୍ଚ' : 'AI paper grading',
          icon: ClipboardCheck,
          iconBg: 'bg-violet-600 text-white',
        },
        {
          id: 'paper',
          label: isOr ? 'ପ୍ରଶ୍ନପତ୍ର' : 'Question Papers',
          desc: isOr ? 'A4 ପରୀକ୍ଷା PDF' : 'Exam paper PDF',
          icon: FileText,
          iconBg: 'bg-sky-600 text-white',
        },
        {
          id: 'reportcard',
          label: isOr ? 'ପ୍ରଗତି ପତ୍ର' : 'Progress Cards',
          desc: isOr ? 'ମାର୍କସିଟ୍ ରିପୋର୍ଟ' : 'A4 report cards',
          icon: FileSpreadsheet,
          iconBg: 'bg-rose-600 text-white',
        },
      ],
    },
    {
      id: 'administration',
      title: isOr ? 'ବିଦ୍ୟାଳୟ ପ୍ରଶାସନ' : 'School Administration',
      subtitle: isOr ? 'ଉପସ୍ଥାନ, MDM ଓ ସମୟସାରଣୀ' : 'Daily ops & routine',
      icon: Building2,
      accentHeader: 'bg-amber-50/75 dark:bg-amber-950/35 border-amber-200/70 dark:border-amber-800/40',
      accentIcon: 'bg-slate-800 text-white',
      tools: [
        {
          id: 'roster',
          label: isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup',
          desc: isOr ? 'ବିଦ୍ୟାଳୟ, ଶ୍ରେଣୀ ଓ ଛାତ୍ର ତାଲିକା' : 'School, classes & students',
          icon: Users,
          iconBg: 'bg-teal-800 text-white',
          featured: true,
          featuredTag: isOr ? 'ମୁଖ୍ୟ' : 'Source',
        },
        {
          id: 'mdm',
          label: isOr ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ' : 'MDM Ration',
          desc: isOr ? 'ଦୈନିକ ହିସାବ' : 'Daily calculator',
          icon: UtensilsCrossed,
          iconBg: 'bg-amber-600 text-white',
        },
        {
          id: 'timetable',
          label: isOr ? 'ସମୟସାରଣୀ' : 'Time Table',
          desc: isOr ? 'କ୍ଲାସ୍ ରୁଟିନ୍' : 'Class schedule',
          icon: CalendarDays,
          iconBg: 'bg-cyan-700 text-white',
        },
        {
          id: 'adjustment',
          label: isOr ? 'ବିକଳ୍ପ ଶ୍ରେଣୀ' : 'Substitution Class',
          desc: isOr ? 'ଅନୁପସ୍ଥିତ ଶିକ୍ଷକ ଚିହ୍ନଟ' : 'Mark absent teachers',
          icon: CalendarRange,
          iconBg: 'bg-orange-600 text-white',
        },
        {
          id: 'smartbell',
          label: isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍' : 'Smart Bell',
          desc: isOr ? 'ଅଟୋ ଘଣ୍ଟି ଓ PA' : 'Auto bell & PA',
          icon: BellRing,
          iconBg: 'bg-slate-800 text-white',
        },
        {
          id: 'circulars',
          label: isOr ? 'ସୂଚନା ପଟ୍ଟ' : 'Circulars',
          desc: isOr ? 'ସ୍କୁଲ୍ ନୋଟିସ୍' : 'School notices',
          icon: Megaphone,
          iconBg: 'bg-blue-700 text-white',
        },
      ],
    },
  ];

  const visibleCategories = categories.map((category) => ({
    ...category,
    tools: category.tools.filter((tool) => isToolVisible(tool.id)),
  }));

  const totalVisibleTools = visibleCategories.reduce(
    (sum, category) => sum + category.tools.length,
    0
  );

  const activeToolLabel = (() => {
    if (!teacherTool) return '';
    if (teacherTool === 'tlm' || teacherTool === 'library') {
      return isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ/TLM' : 'Digital Library/TLM';
    }
    for (const cat of categories) {
      const found = cat.tools.find((t) => t.id === teacherTool);
      if (found) return found.label;
    }
    if (teacherTool === 'roster') return isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup';
    if (teacherTool === 'track') return isOr ? 'ଛାତ୍ର ଟ୍ରାକିଂ' : 'Track Student';
    if (teacherTool === 'assembly') return isOr ? 'ପ୍ରାର୍ଥନା ସଭା' : 'Morning Assembly';
    return isOr ? 'ଶିକ୍ଷକ କେନ୍ଦ୍ର' : 'Teachers Hub';
  })();

  const handleSelectTool = (nextTool: TeacherToolId) => {
    startToolTransition(() => {
      setTeacherTool(nextTool);
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleBackToMain = () => {
    startToolTransition(() => {
      setTeacherTool(null);
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  // Full-Screen Isolated Workspace matching Students Hub glass aesthetic
  if (teacherTool !== null) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto liquid-glass-backdrop">
        <div
          aria-hidden="true"
          className="fixed inset-0 -z-10 bg-cover bg-center opacity-50 pointer-events-none"
          style={{ backgroundImage: `url(${liquidGlassBg})` }}
        />
        <header className="no-print print:hidden sticky top-0 z-30 bg-white/75 backdrop-blur-xl border-b border-white/80 px-3 sm:px-6 h-14 flex items-center justify-between gap-3 shadow-xs">
          <button
            type="button"
            onClick={handleBackToMain}
            className="inline-flex items-center gap-2 rounded-xl liquid-glass-control hover:bg-white text-slate-950 px-3.5 py-2 text-sm font-bold cursor-pointer min-h-[40px] shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <span>{isOr ? 'ପଛକୁ' : 'Back'}</span>
          </button>
          <h1 className="text-sm sm:text-base font-extrabold text-slate-950 truncate flex-1 text-right">
            {activeToolLabel}
          </h1>
        </header>

        <div
          className={
            teacherTool === 'omr'
              ? 'max-w-7xl mx-auto px-0 sm:px-6 lg:px-8 py-0 sm:py-6'
              : 'max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6'
          }
        >
          {isTransitioning && (
            <div
              role="status"
              className="mb-4 rounded-2xl liquid-glass-card px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-slate-700"
            >
              <Loader2 className="w-4 h-4 animate-spin text-teal-800 shrink-0" />
              <span>{isOr ? 'ଡ୍ୟାଶବୋର୍ଡ ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Opening teacher tool...'}</span>
            </div>
          )}

          <div key={`teacher-${teacherTool}`} className="app-view-enter">
            <TeacherPortalErrorBoundary
              lang={lang}
              resetKey={teacherTool}
              onReturnToStudents={handleBackToMain}
            >
              {teacherTool === 'roster' && <SchoolSetupTab lang={lang} />}

              {(teacherTool === 'library' || teacherTool === 'tlm') && (
                <DigitalLibraryTlmModule
                  lang={lang}
                  initialTab={teacherTool === 'tlm' ? 'tlm' : 'library'}
                />
              )}

              {teacherTool === 'panchapadi' && <PanchapadiLessonPlanGenerator lang={lang} />}

              {teacherTool === 'omr' && <OmrEvaluator lang={lang} />}

              {teacherTool === 'subjective' && <SubjectiveEvaluator lang={lang} />}

              {teacherTool === 'paper' && <QuestionPaperGenerator lang={lang} />}

              {teacherTool === 'reportcard' && <ReportCardAnalysis lang={lang} />}

              {teacherTool === 'mdm' && (
                <MdmCalculator
                  lang={lang}
                  initialView={mdmInitialView}
                />
              )}

              {(teacherTool === 'timetable' || teacherTool === 'adjustment') && (
                <TimetableManager
                  lang={lang}
                  initialView={teacherTool === 'adjustment' ? 'adjustment' : 'classGrid'}
                />
              )}

              {teacherTool === 'smartbell' && (
                <SmartBellScheduler
                  lang={lang}
                  initialMode={smartBellMode}
                />
              )}

              {teacherTool === 'circulars' && (
                <SchoolCircularBoard lang={lang} mode="teacher" />
              )}

              {teacherTool === 'track' && (
                <TrackStudentHub
                  lang={lang}
                  initialSection={trackInitialSection}
                  onJumpToOmr={() => setTeacherTool('omr')}
                />
              )}

              {teacherTool === 'assembly' && <MorningAssemblyGenerator lang={lang} />}
            </TeacherPortalErrorBoundary>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-[2rem] p-2 sm:p-4 overflow-hidden">
      {/* Unified Liquid Glass Ambient Backdrop matching Student Hub */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-cover bg-center opacity-70"
        style={{ backgroundImage: `url(${liquidGlassBg})` }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 liquid-glass-backdrop opacity-75"
      />

      <div className="no-print print:hidden space-y-5">
        <HubHeaderCard
          icon={Presentation}
          iconBg="bg-slate-900 text-white"
          title={isOr ? 'ଶିକ୍ଷକ କେନ୍ଦ୍ର' : 'Teachers Hub'}
          subtitle={isOr ? `${totalVisibleTools}ଟି ଉପକରଣ` : `${totalVisibleTools} ready tools`}
          rightSlot={
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSelectTool('roster')}
                className="inline-flex items-center gap-2 rounded-xl border border-teal-800 bg-teal-800 hover:bg-teal-900 text-white px-3.5 py-2.5 text-xs sm:text-sm font-bold shadow-xs cursor-pointer transition-colors min-h-[42px]"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>
                  {isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup'}
                </span>
              </button>
              <div className="hidden sm:block text-right font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                <p className="text-slate-950 dark:text-white font-bold">{teacherId}</p>
                <p>{schoolId}</p>
              </div>
            </div>
          }
        />

        {/* Real-Time Live Activity Widgets */}
        <LiveActivityWidgets
          lang={lang}
          onOpenTool={(tool) => handleSelectTool(tool)}
        />

        {/* Standardized 3-Column Categorized Cards (matches Student Hub identically) */}
        <div
          role="navigation"
          aria-label={isOr ? 'ଶିକ୍ଷକ କେନ୍ଦ୍ର ବିଭାଗ' : 'Teachers Hub Categories'}
          className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch"
        >
          {visibleCategories.map((category) => (
            <HubCategoryColumnCard
              key={category.id}
              category={category}
              headingId={`teacher-cat-${category.id}`}
              onSelectTool={handleSelectTool}
            />
          ))}
        </div>
      </div>

      {/* Keep onReturnHome referenced cleanly for compatibility */}
      <span className="sr-only" onClick={onReturnHome} />
    </div>
  );
}
