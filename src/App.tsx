import { useEffect, useState } from 'react';
import {
  Sprout,
  GraduationCap,
  Eye,
  CloudSunRain,
  Hand,
  Tractor,
  Calculator,
  HeartPulse,
  AlarmClock,
  Car,
  Wrench,
  ChevronLeft,
  ChevronRight,
  UserCircle2,
  Repeat,
} from 'lucide-react';
import type { Language, ModuleId, UserRoleId } from './types';
import { TRANSLATIONS } from './i18n/translations';
import { stopSpeaking } from './utils/speech';
import {
  getDefaultModuleForRole,
  getRoleDisplayLabel,
  loadSavedUserRole,
  saveUserRole,
} from './utils/roleStorage';
import { KrishiMitra } from './modules/KrishiMitra';
import { LearnerHub } from './modules/LearnerHub';
import { SmartVision } from './modules/SmartVision';
import { WeatherAlert } from './modules/WeatherAlert';
import { SignBridge } from './modules/SignBridge';
import { SmartCalculatorHub } from './modules/SmartCalculatorHub';
import { Swasthya } from './modules/Swasthya';
import { SmartRoutine } from './modules/SmartRoutine';
import { TrafficAiHub } from './modules/TrafficAiHub';
import { KaushalHub } from './modules/KaushalHub';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { VoiceCommandBar } from './components/VoiceCommandBar';
import { RoleLandingScreen } from './components/RoleLandingScreen';
import { BrandSplashScreen } from './components/BrandSplashScreen';
import { AppBottomNav } from './components/AppBottomNav';
import { AppMoreSheet } from './components/AppMoreSheet';

const ROLE_SWITCH_OPTIONS: UserRoleId[] = ['farmer', 'learner', 'elder', 'all'];

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [userRole, setUserRole] = useState<UserRoleId | null>(() => loadSavedUserRole());
  const [showRoleLanding, setShowRoleLanding] = useState<boolean>(() => loadSavedUserRole() === null);
  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    const saved = loadSavedUserRole();
    return saved ? getDefaultModuleForRole(saved) : 'home';
  });
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang === 'or' ? 'or' : 'en';
  }, [lang]);

  const navigateTo = (moduleId: ModuleId) => {
    stopSpeaking();
    setShowRoleLanding(false);
    setMoreSheetOpen(false);
    setActiveModule(moduleId);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleSelectRole = (role: UserRoleId) => {
    stopSpeaking();
    saveUserRole(role);
    setUserRole(role);
    setShowRoleLanding(false);
    setMoreSheetOpen(false);
    setActiveModule(getDefaultModuleForRole(role));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openRoleLanding = () => {
    stopSpeaking();
    setMoreSheetOpen(false);
    setShowRoleLanding(true);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const moduleCards: Array<{
    id: Exclude<ModuleId, 'home'>;
    title: string;
    subtitle: string;
    icon: typeof Sprout;
    iconBg: string;
  }> = [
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
      id: 'kaushal',
      title: t.modules.kaushal.title,
      subtitle: t.modules.kaushal.subtitle,
      icon: Wrench,
      iconBg: 'bg-amber-800 text-white shadow-amber-950/20',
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
      icon: Calculator,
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
      id: 'rojgar',
      title: t.modules.rojgar.title,
      subtitle: t.modules.rojgar.subtitle,
      icon: Tractor,
      iconBg: 'bg-amber-700 text-white shadow-amber-950/20',
    },
    {
      id: 'routine',
      title: t.modules.routine.title,
      subtitle: t.modules.routine.subtitle,
      icon: AlarmClock,
      iconBg: 'bg-violet-700 text-white shadow-violet-950/20',
    },
  ];

  const activeModuleMeta =
    activeModule === 'home' ? null : moduleCards.find((m) => m.id === activeModule) ?? null;

  if (showRoleLanding) {
    return (
      <>
        <BrandSplashScreen lang={lang} />
        <RoleLandingScreen
          lang={lang}
          onChangeLang={setLang}
          currentRole={userRole}
          onSelectRole={handleSelectRole}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#eef2f6] text-slate-900">
      <BrandSplashScreen lang={lang} />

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
              title={
                userRole
                  ? getRoleDisplayLabel(userRole, lang)
                  : getRoleDisplayLabel('all', lang)
              }
              className="app-tactile inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 shadow-xs shrink-0 cursor-pointer"
            >
              <UserCircle2 className="w-5 h-5" strokeWidth={2.3} />
            </button>
          </div>
        </div>
      </header>

      <div className="no-print print:hidden">
        <OfflineBanner lang={lang} />
      </div>

      {/* MAIN APP VIEWPORT (Generous bottom clearance for Fixed Bottom Nav + Voice FAB) */}
      <main className="app-shell-main flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 sm:pb-32">
        <div key={activeModule} className="app-view-enter">
          {activeModule === 'home' && (
            <div className="space-y-6">
              {/* COMPACT NATIVE APP LAUNCHER HERO CARD */}
              <section className="relative rounded-3xl overflow-hidden bg-slate-950 text-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.28)]">
                <img
                  src="/src/assets/images/hero_rural_odisha_1795049036629.jpg"
                  alt="Green rice paddy fields in Odisha under golden morning light"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="relative z-10 p-6 sm:p-8 lg:p-10 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-emerald-950/55 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2.5 max-w-xl">
                    <p className="text-xs sm:text-sm font-bold text-emerald-300">
                      {t.appTagline} ·{' '}
                      {userRole
                        ? getRoleDisplayLabel(userRole, lang)
                        : getRoleDisplayLabel('all', lang)}
                    </p>
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-[1.15]">
                      {t.hero.heading}
                    </h1>
                  </div>

                  {/* High-Contrast Maximized Touch Quick-Action CTAs */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigateTo('krishi')}
                      className="app-tactile inline-flex items-center gap-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-3.5 text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-950/40 whitespace-nowrap cursor-pointer min-h-[54px]"
                    >
                      <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                        <Sprout className="w-5 h-5" strokeWidth={2.4} fill="currentColor" fillOpacity={0.25} />
                      </span>
                      <span>{t.hero.primaryCta}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateTo('vision')}
                      className="app-tactile inline-flex items-center gap-3 rounded-2xl bg-white text-slate-950 hover:bg-slate-100 px-5 py-3.5 text-sm sm:text-base font-extrabold shadow-lg whitespace-nowrap cursor-pointer min-h-[54px]"
                    >
                      <span className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                        <Eye className="w-4 h-4" strokeWidth={2.4} />
                      </span>
                      <span>{t.hero.secondaryCta}</span>
                    </button>

                    <PWAInstallButton lang={lang} variant="primary" />
                  </div>
                </div>
              </section>

              {/* HORIZONTAL TACTILE ROLE WORKSPACE SWITCHER */}
              <div className="flex items-center justify-between gap-3">
                <div
                  role="group"
                  aria-label={lang === 'or' ? 'ପ୍ରୋଫାଇଲ୍ ବଦଳାନ୍ତୁ' : 'Switch role profile'}
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
                >
                  {ROLE_SWITCH_OPTIONS.map((roleId) => {
                    const isActive = (userRole ?? 'all') === roleId;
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
                  onClick={openRoleLanding}
                  className="app-tactile hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-200/90 text-xs font-bold text-emerald-900 shadow-xs hover:border-emerald-600 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <Repeat className="w-4 h-4 shrink-0" />
                  <span>{lang === 'or' ? 'ପ୍ରୋଫାଇଲ୍ ସ୍କ୍ରିନ୍' : 'Role Screen'}</span>
                </button>
              </div>

              {/* ELEVATED NATIVE APP LAUNCHER GRID (9 CORE MODULES) */}
              <section aria-label={t.hero.selectService} className="space-y-3.5">
                <div className="flex items-baseline justify-between gap-2 px-0.5">
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
                    {t.hero.selectService}
                  </h2>
                  <span className="text-xs font-bold text-slate-500 font-mono-tabular">
                    11 {lang === 'or' ? 'ସେବା' : 'apps'}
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

          {(activeModule === 'krishi' || activeModule === 'rojgar') && (
            <KrishiMitra lang={lang} initialTab={activeModule === 'rojgar' ? 'bazaar' : 'disease'} />
          )}
          {activeModule === 'learner' && <LearnerHub lang={lang} />}
          {activeModule === 'vision' && <SmartVision lang={lang} />}
          {activeModule === 'weather' && <WeatherAlert lang={lang} />}
          {activeModule === 'sign' && <SignBridge lang={lang} />}
          {activeModule === 'calculator' && <SmartCalculatorHub lang={lang} />}
          {activeModule === 'swasthya' && <Swasthya lang={lang} />}
          {activeModule === 'routine' && <SmartRoutine lang={lang} />}
          {activeModule === 'traffic' && <TrafficAiHub lang={lang} />}
          {activeModule === 'kaushal' && <KaushalHub lang={lang} />}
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
        userRole={userRole}
        onClose={() => setMoreSheetOpen(false)}
        onNavigate={navigateTo}
        onSelectRole={handleSelectRole}
        onOpenRoleLanding={openRoleLanding}
      />

      {/* Global Web Speech API Voice Command FAB (Positioned cleanly above Bottom Nav) */}
      <VoiceCommandBar
        lang={lang}
        activeModule={activeModule}
        onNavigate={navigateTo}
        onChangeLang={setLang}
      />
    </div>
  );
}
