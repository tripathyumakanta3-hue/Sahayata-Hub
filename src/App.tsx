import {
  Component,
  Suspense,
  lazy,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useTransition,
} from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBarChart2,
  Loader2,
  Megaphone,
  Menu,
  Presentation,
  RotateCcw,
  ScanLine,
  Settings,
  Users,
  Utensils,
} from 'lucide-react';
import type { Language, ModuleId, UserProfilePreferences } from './types';
import { TRANSLATIONS } from './i18n/translations';
import { LANGUAGE_OPTIONS, TRILINGUAL, readStoredLanguage, storeLanguage } from './i18n/trilingual';
import { stopSpeaking } from './utils/speech';
import { clearUserProfile, loadUserProfile } from './utils/roleStorage';
import { dispatchSubTabNavigation } from './utils/voiceCommands';
import { OfflineBanner } from './components/OfflineBanner';
import { VoiceAiAssistant } from './components/assistant/VoiceAiAssistant';
import { BrandSplashScreen } from './components/BrandSplashScreen';
import { AppBottomNav } from './components/AppBottomNav';
import { DesktopSidebarNav } from './components/DesktopSidebarNav';
import { SmartBellProvider } from './context/SmartBellContext';
import { SmartBellStatusBar } from './components/SmartBellStatusBar';
import { ParentReasonPortal } from './components/attendance/ParentReasonPortal';
import { PARENT_TOKEN_REGEX } from './utils/absenteeEcosystemClient';
import { loadSchoolNotices, subscribeSchoolStore, type SchoolNotice } from './utils/schoolDataStore';
import {
  AuthRbacProvider,
  useAuthRbac,
} from './context/AuthRbacContext';
import { TeacherSchoolAuthGate } from './components/auth/TeacherSchoolAuthGate';
import { ThemeProvider } from './context/ThemeContext';
import {
  MitraOnboardingModal,
  MITRA_ONBOARDING_STORAGE_KEY,
} from './components/assistant/MitraOnboardingModal';
import { useSharedClassRosters } from './contexts/SharedClassRosterContext';
import { startSchoolRealtimeBridge } from './utils/schoolRealtimeBridge';

const CHUNK_RELOAD_KEY = 'sahayata_chunk_reload_once';

function isDynamicImportError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  );
}

function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retryKey: string
) {
  return lazy(async () => {
    try {
      const mod = await importer();
      try {
        sessionStorage.removeItem(`${CHUNK_RELOAD_KEY}:${retryKey}`);
      } catch {
        // ignore storage errors
      }
      return mod;
    } catch (err) {
      if (isDynamicImportError(err) && typeof window !== 'undefined') {
        const storageKey = `${CHUNK_RELOAD_KEY}:${retryKey}`;
        let alreadyRetried = false;
        try {
          alreadyRetried = sessionStorage.getItem(storageKey) === '1';
          if (!alreadyRetried) sessionStorage.setItem(storageKey, '1');
        } catch {
          alreadyRetried = false;
        }
        if (!alreadyRetried) {
          await new Promise((r) => window.setTimeout(r, 250));
          try {
            return await importer();
          } catch {
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        }
      }
      throw err;
    }
  });
}

const SchoolSetupTab = lazyWithRetry(
  () => import('./components/teacher/SchoolSetupTab').then((m) => ({ default: m.SchoolSetupTab })),
  'SchoolSetupTab'
);
const TeachersHub = lazyWithRetry(
  () => import('./modules/TeachersHub').then((m) => ({ default: m.TeachersHub })),
  'TeachersHub'
);
const SettingsProfileView = lazyWithRetry(
  () =>
    import('./components/SettingsProfileView').then((m) => ({ default: m.SettingsProfileView })),
  'SettingsProfileView'
);

const MODULE_PATHS: Record<ModuleId, string> = {
  home: '/',
  setup: '/school-setup',
  teachers: '/office',
  settings: '/settings',
};

function resolveModuleFromPath(pathname: string): { moduleId: ModuleId; shouldReplacePath?: boolean } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/school-setup' || clean === '/setup' || clean === '/roster') {
    return { moduleId: 'setup', shouldReplacePath: clean !== '/school-setup' };
  }
  if (clean === '/office' || clean === '/dashboard/teacher' || clean === '/teachers-hub') {
    return { moduleId: 'teachers', shouldReplacePath: clean !== '/office' };
  }
  if (clean === '/settings') return { moduleId: 'settings' };
  if (clean === '/') return { moduleId: 'home' };
  return { moduleId: 'home', shouldReplacePath: true };
}

function replaceUrlPath(moduleId: ModuleId): void {
  try {
    if (typeof window === 'undefined') return;
    const nextPath = MODULE_PATHS[moduleId];
    if (window.location.pathname !== nextPath) {
      window.history.replaceState({}, '', `${nextPath}${window.location.search}${window.location.hash}`);
    }
  } catch {
    // ignore history errors inside restricted iframes
  }
}

function pushUrlPath(moduleId: ModuleId): void {
  try {
    if (typeof window === 'undefined') return;
    const nextPath = MODULE_PATHS[moduleId];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', `${nextPath}${window.location.search}${window.location.hash}`);
    }
  } catch {
    // ignore history errors inside restricted iframes
  }
}

function safeReadParentReasonToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('parent_reason');
    if (!raw) return null;
    const trimmed = raw.trim();
    return PARENT_TOKEN_REGEX.test(trimmed) ? trimmed : null;
  } catch {
    return null;
  }
}

interface AppRootErrorBoundaryProps {
  lang: Language;
  onResetProfile?: () => void;
  children: ReactNode;
}

interface AppRootErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

class AppRootErrorBoundary extends Component<AppRootErrorBoundaryProps, AppRootErrorBoundaryState> {
  state: AppRootErrorBoundaryState = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: unknown): AppRootErrorBoundaryState {
    return { hasError: true, isChunkError: isDynamicImportError(error) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('School Sahayak error caught:', error, info.componentStack);
  }

  private handleReload = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(`${CHUNK_RELOAD_KEY}:SchoolSetupTab`);
        sessionStorage.removeItem(`${CHUNK_RELOAD_KEY}:TeachersHub`);
        sessionStorage.removeItem(`${CHUNK_RELOAD_KEY}:SettingsProfileView`);
      } catch {
        // ignore storage errors
      }
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  private handleResetAndReload = () => {
    clearUserProfile();
    this.props.onResetProfile?.();
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isOr = this.props.lang === 'or';
    return (
      <div className="min-h-screen bg-[#eef2f6] text-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 inline-flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" strokeWidth={2.2} />
            </span>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-950">
                {isOr ? 'ଆପ୍ ପୁନଃ ଆରମ୍ଭ କରନ୍ତୁ' : 'Recover School Sahayak'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isOr
                  ? 'ଆପ୍ ଖୋଲିବା ସମୟରେ ଏକ ଅସ୍ଥାୟୀ ତ୍ରୁଟି ଦେଖାଦେଇଛି। ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
                  : 'Something went wrong while loading this screen. Try reloading or resetting local preferences.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[46px] rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold inline-flex items-center justify-center gap-2 px-4 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isOr ? 'ପୁନଃ ଚେଷ୍ଟା' : 'Try Again'}</span>
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="flex-1 min-h-[46px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2 px-4 cursor-pointer whitespace-nowrap"
            >
              <span>{isOr ? 'ସେଟିଂସ୍ ରିସେଟ୍' : 'Reset Settings'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

function ModuleFallback() {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex items-center justify-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
      <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
      <span>Loading workspace...</span>
    </div>
  );
}

function AuthenticatedShell({
  lang,
  setLang,
  userProfile,
  onUpdateProfile,
}: {
  lang: Language;
  setLang: (next: Language) => void;
  userProfile: UserProfilePreferences;
  onUpdateProfile: (profile: UserProfilePreferences) => void;
}) {
  const {
    session,
    schoolUdiseCode,
    schoolStaff,
    schoolConfig,
    featureFlags,
    logout,
  } = useAuthRbac();
  const { rosters, totalStudentsCount } = useSharedClassRosters();
  const [, startNavTransition] = useTransition();
  const copy = TRILINGUAL[lang];
  const t = TRANSLATIONS[lang];
  const isOr = lang === 'or';

  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const resolved = resolveModuleFromPath(pathname);
    if (resolved.shouldReplacePath) {
      replaceUrlPath(resolved.moduleId);
    }
    return resolved.moduleId;
  });

  const [homeNotices, setHomeNotices] = useState<SchoolNotice[]>(() =>
    loadSchoolNotices().slice(0, 3)
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sahayataOnboardingOpen, setSahayataOnboardingOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MITRA_ONBOARDING_STORAGE_KEY) !== 'done';
    } catch {
      return false;
    }
  });

  // Start real-time Firestore sync across all teachers in the same UDISE school
  useEffect(() => {
    if (!schoolUdiseCode || !session?.uid) return;
    return startSchoolRealtimeBridge(schoolUdiseCode, session.uid);
  }, [schoolUdiseCode, session?.uid]);

  // Listen to legacy open-master-roster events and route directly to the new School Setup tab
  useEffect(() => {
    const onOpenSetup = () => {
      pushUrlPath('setup');
      startNavTransition(() => setActiveModule('setup'));
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('sahayata-open-master-roster', onOpenSetup);
    return () => window.removeEventListener('sahayata-open-master-roster', onOpenSetup);
  }, [startNavTransition]);

  useEffect(() => {
    const handlePopState = () => {
      const resolved = resolveModuleFromPath(window.location.pathname);
      if (resolved.shouldReplacePath) replaceUrlPath(resolved.moduleId);
      startNavTransition(() => {
        setActiveModule(resolved.moduleId);
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [startNavTransition]);

  useEffect(() => {
    return subscribeSchoolStore(() => {
      setHomeNotices(
        [...loadSchoolNotices()].sort((a, b) => Number(b.pinned) - Number(a.pinned)).slice(0, 3)
      );
    });
  }, []);

  const navigateTo = useCallback(
    (moduleId: ModuleId, options?: { preserveSpeech?: boolean }) => {
      if (!options?.preserveSpeech) {
        stopSpeaking();
      }
      pushUrlPath(moduleId);
      startNavTransition(() => {
        setActiveModule(moduleId);
      });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [startNavTransition]
  );

  const openTeacherSubTab = useCallback(
    (subTab: string) => {
      pushUrlPath('teachers');
      startNavTransition(() => {
        setActiveModule('teachers');
      });
      window.setTimeout(() => {
        dispatchSubTabNavigation('teachers', subTab);
      }, 0);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [startNavTransition]
  );

  const openSmartBellScheduler = useCallback(() => {
    if (!featureFlags.smartBell) return;
    try {
      sessionStorage.setItem('sahayata_open_smart_bell', '1');
    } catch {
      // ignore
    }
    openTeacherSubTab('smartbell');
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('sahayata-open-smart-bell'));
    }, 0);
  }, [featureFlags.smartBell, openTeacherSubTab]);

  const schoolDisplayName = (isOr ? schoolConfig.nameOr : schoolConfig.nameEn) || schoolConfig.nameEn;

  const activeTitle =
    activeModule === 'setup'
      ? isOr
        ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍'
        : 'School Setup'
      : activeModule === 'teachers'
        ? isOr
          ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ'
          : 'Teachers & Office'
        : activeModule === 'settings'
          ? copy.nav.settings
          : schoolDisplayName;

  const ActiveIcon =
    activeModule === 'setup'
      ? Building2
      : activeModule === 'teachers'
        ? Presentation
        : Settings;

  const quickTools = [
    {
      id: 'mdm',
      label: isOr ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ (MDM)' : 'Mid-Day Meal (MDM)',
      desc: isOr ? 'ମାନୁଆଲ୍ ଦୈନିକ ଉପସ୍ଥାନ ଓ ଛୁଟି ଟଗଲ୍' : 'Manual daily entry & holiday toggle',
      icon: Utensils,
      color: 'bg-amber-600 text-white',
    },
    {
      id: 'omr',
      label: isOr ? 'OMR ସ୍କାନର୍' : 'OMR Scanner',
      desc: isOr ? 'ତୁରନ୍ତ ମୂଲ୍ୟାଙ୍କନ ଓ ଫଳାଫଳ' : 'Instant sheet scanning & grading',
      icon: ScanLine,
      color: 'bg-indigo-700 text-white',
    },
    {
      id: 'reportcard',
      label: isOr ? 'ପ୍ରଗତି ପତ୍ର' : 'Progress Cards',
      desc: isOr ? 'ଛାତ୍ର ଫଳାଫଳ ଓ ବିଶ୍ଳେଷଣ' : 'Term scores & report cards',
      icon: FileBarChart2,
      color: 'bg-sky-700 text-white',
    },
    {
      id: 'timetable',
      label: isOr ? 'ସମୟସାରଣୀ' : 'Time Table',
      desc: isOr ? 'ଦୈନିକ ଶ୍ରେଣୀ ସୂଚୀ' : 'Class & teacher schedules',
      icon: CalendarClock,
      color: 'bg-teal-700 text-white',
    },
    {
      id: 'adjustment',
      label: isOr ? 'ବିକଳ୍ପ ଶ୍ରେଣୀ' : 'Substitution Class',
      desc: isOr ? 'ଅନୁପସ୍ଥିତ ଶିକ୍ଷକଙ୍କ ପରିବର୍ତ୍ତନ' : 'Multi-select absent teacher plans',
      icon: Users,
      color: 'bg-rose-700 text-white',
    },
  ];

  return (
    <div className="min-h-screen flex bg-[#eef2f6] dark:bg-[#07111a] text-slate-900 dark:text-slate-100 transition-colors">
      <DesktopSidebarNav
        lang={lang}
        onChangeLang={setLang}
        activeModule={activeModule}
        accountName={session?.displayName || 'Teacher'}
        designation={session?.designation}
        schoolId={schoolUdiseCode}
        schoolConfig={schoolConfig}
        onNavigate={navigateTo}
        onOpenSahayataGuide={() => setSahayataOnboardingOpen(true)}
        onSignOut={() => void logout()}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print print:hidden sticky top-0 z-30 bg-white/95 dark:bg-slate-900/90 backdrop-blur-lg border-b border-slate-200/90 dark:border-white/10 shadow-[0_2px_14px_-4px_rgba(15,23,42,0.08)]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[60px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-white/20 shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" strokeWidth={2.3} />
              </button>
              {activeModule !== 'home' ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigateTo('home')}
                    aria-label={t.backToDashboard}
                    className="app-tactile inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-200 shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
                  </button>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-teal-800 dark:text-teal-300 leading-none truncate">
                      {schoolDisplayName}
                    </p>
                    <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-950 dark:text-white truncate leading-tight mt-0.5">
                      {activeTitle}
                    </h1>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="app-tactile inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <span className="w-9 h-9 rounded-xl bg-teal-800 text-white inline-flex items-center justify-center shadow-sm shrink-0 lg:hidden">
                    <ActiveIcon className="w-5 h-5" strokeWidth={2.3} />
                  </span>
                  <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 dark:text-white truncate max-w-[200px] sm:max-w-md">
                    {schoolDisplayName}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {schoolUdiseCode && (
                <span className="hidden md:inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">UDISE</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tracking-wider">
                    {schoolUdiseCode}
                  </span>
                </span>
              )}

              <div className="hidden sm:flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLang(opt.code)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      lang === opt.code
                        ? 'bg-teal-800 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </header>

        <OfflineBanner lang={lang} />
        <SmartBellStatusBar lang={lang} onOpenScheduler={openSmartBellScheduler} />

        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-10">
          {activeModule === 'home' && (
            <div className="space-y-6">
              {/* Primary Workspace Hero */}
              <section className="rounded-3xl bg-gradient-to-br from-teal-900 via-teal-800 to-emerald-800 text-white p-6 sm:p-7 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-teal-200">
                      {isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପରିଚାଳନା' : 'Teachers & Office Management'}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      {schoolDisplayName}
                    </h2>
                    <p className="text-xs sm:text-sm text-teal-100">
                      {session?.displayName || 'Teacher'} · {schoolConfig.academicYear}
                      {schoolUdiseCode ? ` · UDISE ${schoolUdiseCode}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-center">
                      <p className="text-xl font-extrabold font-mono-tabular">{rosters.length}</p>
                      <p className="text-[11px] text-teal-100 font-semibold">Classes</p>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-center">
                      <p className="text-xl font-extrabold font-mono-tabular">{totalStudentsCount}</p>
                      <p className="text-[11px] text-teal-100 font-semibold">Students</p>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-center">
                      <p className="text-xl font-extrabold font-mono-tabular">
                        {Math.max(1, schoolStaff.length)}
                      </p>
                      <p className="text-[11px] text-teal-100 font-semibold">Teachers</p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Two Primary Entry Cards */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => navigateTo('setup')}
                  className="app-tactile group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-teal-700 transition-colors flex flex-col justify-between gap-4 cursor-pointer min-h-[168px]"
                >
                  <div className="space-y-3">
                    <span className="w-11 h-11 rounded-xl bg-teal-800 text-white inline-flex items-center justify-center">
                      <Building2 className="w-6 h-6" strokeWidth={2.2} />
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-lg font-extrabold text-slate-950 dark:text-white">
                        {isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup'}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {isOr
                          ? 'ବିଦ୍ୟାଳୟ ନାମ, UDISE କୋଡ୍, ଶ୍ରେଣୀ ସଂଖ୍ୟା ଓ ଛାତ୍ର ତାଲିକା। ପ୍ରତ୍ୟେକ ପରିବର୍ତ୍ତନ ତୁରନ୍ତ ସମସ୍ତ ଶିକ୍ଷକଙ୍କ ପାଖରେ ସିଙ୍କ୍ ହୁଏ।'
                          : 'Manage school profile, UDISE code, total classes, and class-wise student rosters as your real-time single source of truth.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-bold text-teal-800 dark:text-teal-300">
                    <span>{isOr ? 'ସେଟଅପ୍ ଖୋଲନ୍ତୁ' : 'Open School Setup'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('teachers')}
                  className="app-tactile group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-slate-900 dark:hover:border-teal-500 transition-colors flex flex-col justify-between gap-4 cursor-pointer min-h-[168px]"
                >
                  <div className="space-y-3">
                    <span className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white inline-flex items-center justify-center">
                      <Presentation className="w-6 h-6" strokeWidth={2.2} />
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-lg font-extrabold text-slate-950 dark:text-white">
                        {isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ' : 'Teachers & Office Workspace'}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {isOr
                          ? 'ପଞ୍ଚପଦୀ ଯୋଜନା, ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ / TLM, ଉପସ୍ଥାନ, MDM, OMR, ମୂଲ୍ୟାଙ୍କନ ଓ ସମୟସାରଣୀ।'
                          : 'Panchapadi Planner, Digital Library / TLM, Online Attendance, MDM, OMR Scanner, Evaluations, Progress Cards & Smart Bell.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-200">
                    <span>{isOr ? 'କାର୍ଯ୍ୟାଳୟ ଖୋଲନ୍ତୁ' : 'Open Teachers & Office'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              </section>

              {/* Quick Launch Grid */}
              <section className="space-y-3">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isOr ? 'ଦ୍ରୁତ କାର୍ଯ୍ୟାଳୟ ଟୁଲ୍ସ' : 'Quick Office Tools'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {quickTools.map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => openTeacherSubTab(tool.id)}
                        className="app-tactile text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-teal-700 transition flex items-start gap-3.5 cursor-pointer"
                      >
                        <span className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 ${tool.color}`}>
                          <Icon className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-950 dark:text-white leading-tight">
                            {tool.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {tool.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {homeNotices.length > 0 && (
                <section
                  aria-label="School announcements"
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800"
                >
                  {homeNotices.map((notice) => (
                    <div
                      key={notice.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Megaphone className="w-4 h-4 text-teal-800 dark:text-teal-300 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {notice.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            {notice.priority === 'Urgent' ? 'Urgent · ' : ''}
                            {notice.category} · {notice.audience}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </div>
          )}

          <Suspense fallback={<ModuleFallback />}>
            {activeModule === 'setup' && <SchoolSetupTab lang={lang} />}
            {activeModule === 'teachers' && (
              <TeachersHub lang={lang} onReturnHome={() => navigateTo('home')} />
            )}
            {activeModule === 'settings' && (
              <SettingsProfileView
                lang={lang}
                onChangeLang={setLang}
                profile={userProfile}
                onUpdateProfile={onUpdateProfile}
                onNavigate={navigateTo}
              />
            )}
          </Suspense>
        </main>

        <AppBottomNav lang={lang} activeModule={activeModule} onNavigate={navigateTo} />

        <VoiceAiAssistant
          lang={lang}
          activeModule={activeModule}
          onNavigate={navigateTo}
          onChangeLang={setLang}
          onOpenSmartBell={openSmartBellScheduler}
        />

        <MitraOnboardingModal
          open={sahayataOnboardingOpen}
          lang={lang}
          onComplete={() => setSahayataOnboardingOpen(false)}
          onDismiss={() => setSahayataOnboardingOpen(false)}
        />
      </div>
    </div>
  );
}

function AppGateRouter({
  lang,
  setLang,
  userProfile,
  onUpdateProfile,
}: {
  lang: Language;
  setLang: (next: Language) => void;
  userProfile: UserProfilePreferences;
  onUpdateProfile: (profile: UserProfilePreferences) => void;
}) {
  const {
    authLoading,
    isAuthenticated,
    needsSchoolLink,
    session,
    syncPreferredLanguage,
  } = useAuthRbac();

  const handleLanguageChange = useCallback(
    (next: Language) => {
      setLang(next);
      storeLanguage(next);
      void syncPreferredLanguage(next);
    },
    [setLang, syncPreferredLanguage]
  );

  useEffect(() => {
    if (session?.preferredLanguage && session.preferredLanguage !== lang) {
      setLang(session.preferredLanguage);
      storeLanguage(session.preferredLanguage);
    }
  }, [session?.preferredLanguage, lang, setLang]);

  if (authLoading) {
    return (
      <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-teal-700" />
        <p className="text-sm font-semibold">Loading school workspace…</p>
      </div>
    );
  }

  if (!isAuthenticated || needsSchoolLink) {
    return <TeacherSchoolAuthGate lang={lang} onChangeLang={handleLanguageChange} />;
  }

  return (
    <SmartBellProvider>
      <AuthenticatedShell
        lang={lang}
        setLang={handleLanguageChange}
        userProfile={userProfile}
        onUpdateProfile={onUpdateProfile}
      />
    </SmartBellProvider>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => readStoredLanguage());
  const [parentReasonToken, setParentReasonToken] = useState<string | null>(() =>
    safeReadParentReasonToken()
  );
  const [userProfile, setUserProfile] = useState<UserProfilePreferences>(() =>
    loadUserProfile()
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    storeLanguage(lang);
  }, [lang]);

  const handleResetProfile = useCallback(() => {
    stopSpeaking();
    clearUserProfile();
    setUserProfile(loadUserProfile());
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleExitParentPortal = useCallback(() => {
    setParentReasonToken(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('parent_reason');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore history errors
    }
  }, []);

  if (parentReasonToken) {
    return (
      <AppRootErrorBoundary lang={lang} onResetProfile={handleResetProfile}>
        <ParentReasonPortal
          token={parentReasonToken}
          lang={lang}
          onChangeLang={setLang}
          onClose={handleExitParentPortal}
        />
      </AppRootErrorBoundary>
    );
  }

  return (
    <ThemeProvider>
      <AppRootErrorBoundary lang={lang} onResetProfile={handleResetProfile}>
        <BrandSplashScreen lang={lang} />
        <AuthRbacProvider>
          <AppGateRouter
            lang={lang}
            setLang={setLang}
            userProfile={userProfile}
            onUpdateProfile={setUserProfile}
          />
        </AuthRbacProvider>
      </AppRootErrorBoundary>
    </ThemeProvider>
  );
}
