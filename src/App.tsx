import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useState, useTransition } from 'react';
import {
  Sprout,
  GraduationCap,
  Eye,
  CloudSunRain,
  Hand,
  Wallet,
  HeartPulse,
  AlarmClock,
  Car,
  Landmark,
  ChevronLeft,
  ChevronRight,
  UserCircle2,
  Repeat,
  AlertTriangle,
  RotateCcw,
  Zap,
  MessagesSquare,
} from 'lucide-react';
import type { Language, ModuleId, UserOnboardingProfile, UserRoleId } from './types';
import { TRANSLATIONS } from './i18n/translations';
import { stopSpeaking } from './utils/speech';
import {
  CORE_USER_ROLES,
  clearOnboardingProfile,
  getDefaultModuleForRole,
  getRoleDisplayLabel,
  loadOnboardingProfile,
  updateSavedUserRole,
} from './utils/roleStorage';
import { KrishiMitra } from './modules/KrishiMitra';
import { LearnerHub } from './modules/LearnerHub';
import { SmartVision } from './modules/SmartVision';
import { WeatherAlert } from './modules/WeatherAlert';
import { SignBridge } from './modules/SignBridge';
import { FinanceCalculatorsHub } from './modules/FinanceCalculatorsHub';
import { Swasthya } from './modules/Swasthya';
import { SmartRoutine } from './modules/SmartRoutine';
import { TrafficAiHub } from './modules/TrafficAiHub';
import { HelpdeskHub, type HelpdeskSubTab } from './modules/HelpdeskHub';
import { EnergyConservationHub } from './modules/EnergyConservationHub';
import { RegionalCommunityHub } from './modules/RegionalCommunityHub';
import { OfflineBanner } from './components/OfflineBanner';
import { HomeHeroCarousel } from './components/HomeHeroCarousel';
import { VoiceAiAssistant } from './components/assistant/VoiceAiAssistant';
import { RoleLandingScreen } from './components/RoleLandingScreen';
import { BrandSplashScreen } from './components/BrandSplashScreen';
import { AppBottomNav } from './components/AppBottomNav';
import { AppMoreSheet } from './components/AppMoreSheet';
import { SmartBellProvider } from './context/SmartBellContext';
import { SmartBellStatusBar } from './components/SmartBellStatusBar';
import { SmartRoutineProvider } from './context/SmartRoutineContext';
import { GlobalRoutineAlertBanner } from './components/GlobalRoutineAlertBanner';
import { CareerOpportunityProvider } from './context/CareerOpportunityContext';
import { CareerRealtimeToast } from './components/career/CareerRealtimeToast';
import { CivicIssuesProvider } from './context/CivicIssuesContext';
import { CivicStatusToast } from './components/civic/CivicStatusToast';
import { ParentReasonPortal } from './components/attendance/ParentReasonPortal';
import { PARENT_TOKEN_REGEX } from './utils/absenteeEcosystemClient';

function isHelpdeskSubTab(id: string | null): id is HelpdeskSubTab {
  return (
    id === 'kaushal' ||
    id === 'rojgar' ||
    id === 'civic' ||
    id === 'career' ||
    id === 'schemes'
  );
}

function safeReadRequestedModule(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('module');
  } catch {
    return null;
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
}

class AppRootErrorBoundary extends Component<AppRootErrorBoundaryProps, AppRootErrorBoundaryState> {
  state: AppRootErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppRootErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Sahayata Hub initialization error caught:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
  };

  private handleResetAndReload = () => {
    clearOnboardingProfile();
    this.props.onResetProfile?.();
    this.setState({ hasError: false });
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
                {isOr ? 'ଆପ୍ ପୁନଃ ଆରମ୍ଭ କରନ୍ତୁ' : 'Recover Sahayata Hub'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isOr
                  ? 'ଆପ୍ ଖୋଲିବା ସମୟରେ ଏକ ଅସ୍ଥାୟୀ ତ୍ରୁଟି ଦେଖାଦେଇଛି। ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ କିମ୍ବା ପ୍ରୋଫାଇଲ୍ ପୁନଃ ସେଟ୍ କରନ୍ତୁ।'
                  : 'Something went wrong while initializing the app. Try reloading the view or resetting your local profile.'}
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
              <span>{isOr ? 'ପ୍ରୋଫାଇଲ୍ ରିସେଟ୍' : 'Reset Profile'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

function AppContent({
  lang,
  setLang,
  userProfile,
  onUpdateProfile,
  onOpenProfileEditor,
  onResetProfile,
}: {
  lang: Language;
  setLang: (next: Language) => void;
  userProfile: UserOnboardingProfile;
  onUpdateProfile: (profile: UserOnboardingProfile) => void;
  onOpenProfileEditor: () => void;
  onResetProfile: () => void;
}) {
  const [, startNavTransition] = useTransition();

  const [helpdeskSubTab, setHelpdeskSubTab] = useState<HelpdeskSubTab>(() => {
    const requested = safeReadRequestedModule();
    return isHelpdeskSubTab(requested) ? requested : 'kaushal';
  });

  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    const requested = safeReadRequestedModule();
    if (requested === 'routine') return 'routine';
    if (requested === 'energy') return 'energy';
    if (requested === 'regional') return 'regional';
    if (requested === 'helpdesk' || isHelpdeskSubTab(requested)) return 'helpdesk';
    return getDefaultModuleForRole(userProfile.role);
  });

  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [careerFocusJobId, setCareerFocusJobId] = useState<string | null>(null);
  const [civicFocusReportId, setCivicFocusReportId] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    const handleOpenRoutine = () => {
      setMoreSheetOpen(false);
      startNavTransition(() => {
        setActiveModule('routine');
      });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('sahayata-open-routine', handleOpenRoutine);
    return () => window.removeEventListener('sahayata-open-routine', handleOpenRoutine);
  }, [startNavTransition]);

  const navigateTo = useCallback(
    (moduleId: ModuleId, options?: { preserveSpeech?: boolean }) => {
      if (!options?.preserveSpeech) {
        stopSpeaking();
      }
      setMoreSheetOpen(false);
      startNavTransition(() => {
        if (isHelpdeskSubTab(moduleId)) {
          setHelpdeskSubTab(moduleId);
          setActiveModule('helpdesk');
        } else {
          setActiveModule(moduleId);
        }
      });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [startNavTransition]
  );

  const openSmartBellScheduler = useCallback(() => {
    try {
      sessionStorage.setItem('sahayata_open_smart_bell', '1');
    } catch {
      // Ignore
    }
    setMoreSheetOpen(false);
    startNavTransition(() => {
      setActiveModule('learner');
    });
    window.dispatchEvent(new CustomEvent('sahayata-open-smart-bell'));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [startNavTransition]);

  const handleSelectRole = useCallback(
    (role: UserRoleId) => {
      stopSpeaking();
      const updated = updateSavedUserRole(role);
      if (updated) {
        onUpdateProfile(updated);
      }
      setMoreSheetOpen(false);
      startNavTransition(() => {
        setActiveModule(getDefaultModuleForRole(role));
      });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [onUpdateProfile, startNavTransition]
  );

  const preferredLearnerTab: 'teachers' | 'students' | undefined =
    userProfile.role === 'teacher'
      ? 'teachers'
      : userProfile.role === 'student'
      ? 'students'
      : undefined;

  const moduleCards: Array<{
    id: Exclude<ModuleId, 'home'>;
    title: string;
    subtitle: string;
    icon: typeof Sprout;
    iconBg: string;
  }> = [
    {
      id: 'regional',
      title: t.modules.regional.title,
      subtitle: t.modules.regional.subtitle,
      icon: MessagesSquare,
      iconBg: 'bg-[#8B1E24] text-white shadow-rose-950/25',
    },
    {
      id: 'helpdesk',
      title: t.modules.helpdesk.title,
      subtitle: t.modules.helpdesk.subtitle,
      icon: Landmark,
      iconBg: 'bg-teal-800 text-white shadow-teal-950/20',
    },
    {
      id: 'krishi',
      title: t.modules.krishi.title,
      subtitle: t.modules.krishi.subtitle,
      icon: Sprout,
      iconBg: 'bg-emerald-800 text-white shadow-emerald-950/20',
    },
    {
      id: 'learner',
      title: t.modules.learner.title,
      subtitle: t.modules.learner.subtitle,
      icon: GraduationCap,
      iconBg: 'bg-indigo-700 text-white shadow-indigo-950/20',
    },
    {
      id: 'swasthya',
      title: t.modules.swasthya.title,
      subtitle: t.modules.swasthya.subtitle,
      icon: HeartPulse,
      iconBg: 'bg-rose-700 text-white shadow-rose-950/20',
    },
    {
      id: 'traffic',
      title: t.modules.traffic.title,
      subtitle: t.modules.traffic.subtitle,
      icon: Car,
      iconBg: 'bg-cyan-700 text-white shadow-cyan-950/20',
    },
    {
      id: 'weather',
      title: t.modules.weather.title,
      subtitle: t.modules.weather.subtitle,
      icon: CloudSunRain,
      iconBg: 'bg-sky-700 text-white shadow-sky-950/20',
    },
    {
      id: 'vision',
      title: t.modules.vision.title,
      subtitle: t.modules.vision.subtitle,
      icon: Eye,
      iconBg: 'bg-slate-900 text-white shadow-slate-950/20',
    },
    {
      id: 'calculator',
      title: t.modules.calculator.title,
      subtitle: t.modules.calculator.subtitle,
      icon: Wallet,
      iconBg: 'bg-blue-700 text-white shadow-blue-950/20',
    },
    {
      id: 'sign',
      title: t.modules.sign.title,
      subtitle: t.modules.sign.subtitle,
      icon: Hand,
      iconBg: 'bg-teal-700 text-white shadow-teal-950/20',
    },
    {
      id: 'routine',
      title: t.modules.routine.title,
      subtitle: t.modules.routine.subtitle,
      icon: AlarmClock,
      iconBg: 'bg-violet-700 text-white shadow-violet-950/20',
    },
    {
      id: 'energy',
      title: t.modules.energy.title,
      subtitle: t.modules.energy.subtitle,
      icon: Zap,
      iconBg: 'bg-amber-600 text-white shadow-amber-950/20',
    },
  ];

  const activeModuleMeta =
    activeModule === 'home' ? null : moduleCards.find((m) => m.id === activeModule) ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#eef2f6] text-slate-900">
      {/* NATIVE STICKY TOP APP HEADER (Compact 56px, Bold High-Contrast Branding & Quick Controls) */}
      <header className="no-print print:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-lg border-b border-slate-200/90 shadow-[0_2px_14px_-4px_rgba(15,23,42,0.08)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[60px] flex items-center justify-between gap-3">
          {/* Left Slot: Home Brand Lockup OR Native Back + Active Module Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            {activeModule !== 'home' && activeModuleMeta ? (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  aria-label={t.backToDashboard}
                  className="app-tactile inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-100 text-slate-900 hover:bg-slate-200 shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" strokeWidth={2.6} />
                </button>
                <span
                  className={`hidden xs:inline-flex sm:inline-flex w-9 h-9 rounded-xl items-center justify-center shrink-0 shadow-xs ${activeModuleMeta.iconBg}`}
                >
                  <activeModuleMeta.icon
                    className="w-5 h-5"
                    strokeWidth={2.3}
                    fill="currentColor"
                    fillOpacity={0.2}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-800 leading-none truncate">
                    {t.appName}
                  </p>
                  <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 truncate leading-tight mt-0.5">
                    {activeModuleMeta.title}
                  </h1>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="app-tactile inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                <img
                  src="/icon.svg"
                  alt=""
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl shadow-sm shrink-0"
                />
                <span className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
                  {t.appName}
                </span>
              </button>
            )}
          </div>

          {/* Right Slot: High-Contrast Bilingual Switch + Profile/Tools Sheet Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language switch"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`app-tactile px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[36px] ${
                  lang === 'en'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('or')}
                aria-pressed={lang === 'or'}
                className={`app-tactile px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[36px] ${
                  lang === 'or'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                ଓଡ଼ିଆ
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMoreSheetOpen(true)}
              aria-label={lang === 'or' ? 'ପ୍ରୋଫାଇଲ୍ ଓ ସମସ୍ତ ସେବା' : 'Profile & All Tools'}
              title={`${getRoleDisplayLabel(userProfile.role, lang)} · ${userProfile.userId}`}
              className="app-tactile inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 shadow-xs shrink-0 cursor-pointer"
            >
              <UserCircle2 className="w-5 h-5" strokeWidth={2.3} />
            </button>
          </div>
        </div>
      </header>

      <div className="no-print print:hidden">
        <SmartBellStatusBar lang={lang} onOpenScheduler={openSmartBellScheduler} />
        <GlobalRoutineAlertBanner
          lang={lang}
          activeModule={activeModule}
          onOpenRoutine={() => navigateTo('routine')}
        />
        <OfflineBanner lang={lang} />
      </div>

      {/* MAIN APP VIEWPORT (Generous bottom clearance for Fixed Bottom Nav + Voice FAB) */}
      <main className="app-shell-main flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 sm:pb-32">
        <div key={activeModule} className="app-view-enter">
          {activeModule === 'home' && (
            <div className="space-y-6">
              {/* AUTO-ROTATING 3-SLIDE HERO BANNER CAROUSEL */}
              <HomeHeroCarousel lang={lang} />

              {/* HORIZONTAL TACTILE ROLE WORKSPACE SWITCHER */}
              <div className="flex items-center justify-between gap-3">
                <div
                  role="group"
                  aria-label={lang === 'or' ? 'ପ୍ରୋଫାଇଲ୍ ବଦଳାନ୍ତୁ' : 'Switch role profile'}
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
                >
                  {CORE_USER_ROLES.map((roleId) => {
                    const isActive = userProfile.role === roleId;
                    return (
                      <button
                        key={roleId}
                        type="button"
                        onClick={() => handleSelectRole(roleId)}
                        aria-pressed={isActive}
                        className={`app-tactile px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                          isActive
                            ? 'bg-slate-950 text-white shadow-md shadow-slate-950/15'
                            : 'bg-white text-slate-800 border border-slate-200/90 shadow-xs hover:border-emerald-600'
                        }`}
                      >
                        {getRoleDisplayLabel(roleId, lang)}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onOpenProfileEditor}
                  className="app-tactile hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-200/90 text-xs font-bold text-emerald-900 shadow-xs hover:border-emerald-600 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <Repeat className="w-4 h-4 shrink-0" />
                  <span>{lang === 'or' ? 'ପ୍ରୋଫାଇଲ୍ ଏଡିଟ୍' : 'Edit Profile'}</span>
                </button>
              </div>

              {/* ELEVATED NATIVE APP LAUNCHER GRID (10 CORE MODULES) */}
              <section aria-label={t.hero.selectService} className="space-y-3.5">
                <div className="flex items-baseline justify-between gap-2 px-0.5">
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
                    {t.hero.selectService}
                  </h2>
                  <span className="text-xs font-bold text-slate-500 font-mono-tabular">
                    {moduleCards.length} {lang === 'or' ? 'ସେବା' : 'apps'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {moduleCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => navigateTo(card.id)}
                        className="app-elevated-card app-tactile group text-left p-4 sm:p-5 flex items-center justify-between gap-4 hover:border-emerald-600/70 hover:shadow-[0_10px_28px_-6px_rgba(15,23,42,0.13)] cursor-pointer min-h-[96px]"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${card.iconBg}`}
                          >
                            <Icon
                              className="w-7 h-7"
                              strokeWidth={2.3}
                              fill="currentColor"
                              fillOpacity={0.22}
                            />
                          </span>
                          <div className="min-w-0 space-y-0.5">
                            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 group-hover:text-emerald-900 truncate">
                              {card.title}
                            </h3>
                            <p className="text-xs sm:text-sm font-medium text-slate-600 line-clamp-2 leading-snug">
                              {card.subtitle}
                            </p>
                          </div>
                        </div>

                        <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 group-hover:bg-emerald-800 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                          <ChevronRight className="w-5 h-5" strokeWidth={2.6} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeModule === 'helpdesk' && (
            <HelpdeskHub
              lang={lang}
              initialSubTab={helpdeskSubTab}
              initialFocusJobId={careerFocusJobId}
              initialFocusReportId={civicFocusReportId}
            />
          )}
          {activeModule === 'krishi' && <KrishiMitra lang={lang} />}
          {activeModule === 'learner' && (
            <LearnerHub lang={lang} preferredRoleTab={preferredLearnerTab} />
          )}
          {activeModule === 'vision' && <SmartVision lang={lang} />}
          {activeModule === 'weather' && <WeatherAlert lang={lang} />}
          {activeModule === 'sign' && <SignBridge lang={lang} />}
          {activeModule === 'calculator' && <FinanceCalculatorsHub lang={lang} />}
          {activeModule === 'swasthya' && <Swasthya lang={lang} />}
          {activeModule === 'routine' && <SmartRoutine lang={lang} />}
          {activeModule === 'traffic' && <TrafficAiHub lang={lang} />}
          {activeModule === 'energy' && <EnergyConservationHub lang={lang} />}
          {activeModule === 'regional' && (
            <RegionalCommunityHub lang={lang} onNavigateModule={navigateTo} />
          )}
        </div>
      </main>

      {/* FIXED BOTTOM NAVIGATION BAR (5 Thumb-Zone Core Destinations) */}
      <AppBottomNav
        lang={lang}
        activeModule={activeModule}
        moreOpen={moreSheetOpen}
        onNavigate={navigateTo}
        onToggleMore={() => setMoreSheetOpen((prev) => !prev)}
      />

      {/* SLIDE-UP ALL TOOLS & PROFILE BOTTOM SHEET */}
      <AppMoreSheet
        open={moreSheetOpen}
        lang={lang}
        activeModule={activeModule}
        userProfile={userProfile}
        onClose={() => setMoreSheetOpen(false)}
        onNavigate={navigateTo}
        onSelectRole={handleSelectRole}
        onOpenRoleLanding={onOpenProfileEditor}
        onResetProfile={onResetProfile}
      />

      {/* Global Multilingual Visual-Avatar Voice AI Assistant (Positioned cleanly above Bottom Nav) */}
      <VoiceAiAssistant
        lang={lang}
        activeModule={activeModule}
        onNavigate={navigateTo}
        onChangeLang={setLang}
        onOpenSmartBell={openSmartBellScheduler}
      />

      {/* Real-time Career & Opportunity Match Notification Toast */}
      <CareerRealtimeToast
        lang={lang}
        onOpenCareerMatch={(jobId) => {
          setCareerFocusJobId(jobId);
          navigateTo('career');
        }}
      />

      {/* Real-time Civic Grievance Status Notification Toast */}
      <CivicStatusToast
        lang={lang}
        onOpenCivicReport={(reportId) => {
          setCivicFocusReportId(reportId);
          navigateTo('civic');
        }}
      />
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [parentReasonToken, setParentReasonToken] = useState<string | null>(() =>
    safeReadParentReasonToken()
  );
  const [userProfile, setUserProfile] = useState<UserOnboardingProfile | null>(() =>
    loadOnboardingProfile()
  );
  const [editingProfile, setEditingProfile] = useState(false);
  const [, startProfileTransition] = useTransition();

  useEffect(() => {
    document.documentElement.lang = lang === 'or' ? 'or' : 'en';
  }, [lang]);

  const handleCompleteOnboarding = useCallback(
    (profile: UserOnboardingProfile) => {
      stopSpeaking();
      startProfileTransition(() => {
        setUserProfile(profile);
        setEditingProfile(false);
      });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [startProfileTransition]
  );

  const handleOpenProfileEditor = useCallback(() => {
    stopSpeaking();
    setEditingProfile(true);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleResetProfile = useCallback(() => {
    stopSpeaking();
    clearOnboardingProfile();
    setUserProfile(null);
    setEditingProfile(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleExitParentPortal = useCallback(() => {
    setParentReasonToken(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('parent_reason');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore history errors in sandboxed iframes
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

  // Mandatory onboarding gate: strictly restrict access until both a valid Role
  // (Farmer, Teacher, Student, or Citizen) and a unique User ID (email/mobile) exist.
  const isGateActive = !userProfile || editingProfile;

  return (
    <AppRootErrorBoundary lang={lang} onResetProfile={handleResetProfile}>
      <BrandSplashScreen lang={lang} />
      {isGateActive ? (
        <RoleLandingScreen
          lang={lang}
          onChangeLang={setLang}
          existingProfile={userProfile}
          isMandatory={!userProfile}
          onCompleteOnboarding={handleCompleteOnboarding}
          onCancelEdit={userProfile ? () => setEditingProfile(false) : undefined}
        />
      ) : (
        <SmartBellProvider>
          <SmartRoutineProvider
            lang={lang}
            onOpenRoutine={() => window.dispatchEvent(new CustomEvent('sahayata-open-routine'))}
          >
            <CareerOpportunityProvider>
              <CivicIssuesProvider>
                <AppContent
                  lang={lang}
                  setLang={setLang}
                  userProfile={userProfile}
                  onUpdateProfile={setUserProfile}
                  onOpenProfileEditor={handleOpenProfileEditor}
                  onResetProfile={handleResetProfile}
                />
              </CivicIssuesProvider>
            </CareerOpportunityProvider>
          </SmartRoutineProvider>
        </SmartBellProvider>
      )}
    </AppRootErrorBoundary>
  );
}
