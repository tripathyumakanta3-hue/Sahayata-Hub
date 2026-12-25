import { useState } from 'react';
import {
  Building2,
  ChevronDown,
  Home,
  LogOut,
  Moon,
  Presentation,
  School,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { Language, ModuleId } from '../types';
import { LANGUAGE_OPTIONS, TRILINGUAL } from '../i18n/trilingual';
import { dispatchSubTabNavigation } from '../utils/voiceCommands';
import { useTheme } from '../context/ThemeContext';
import type {
  ActiveStudentIdentity,
  RbacRole,
  SchoolConfig,
} from '../context/AuthRbacContext';

interface DesktopSidebarNavProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  activeModule: ModuleId;
  activeRole?: RbacRole;
  accountName: string;
  designation?: string;
  schoolId: string;
  teacherId?: string;
  schoolConfig: SchoolConfig;
  activeStudent?: ActiveStudentIdentity;
  showStudentsHub?: boolean;
  showTeachersHub?: boolean;
  onNavigate: (moduleId: ModuleId) => void;
  onOpenSahayataGuide: () => void;
  onSignOut?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface SidebarSubMenuItem {
  id: string;
  label: string;
  module: ModuleId;
}

/**
 * Glassmorphic Sidebar for the Teachers & Office Management platform.
 * Features dedicated primary navigation: Home, School Setup, Teachers & Office Workspace, and Settings.
 */
export function DesktopSidebarNav({
  lang,
  onChangeLang,
  activeModule,
  accountName,
  designation,
  schoolId,
  schoolConfig,
  onNavigate,
  onOpenSahayataGuide,
  onSignOut,
  mobileOpen = false,
  onCloseMobile,
}: DesktopSidebarNavProps) {
  const isOr = lang === 'or';
  const copy = TRILINGUAL[lang];
  const { isDark, toggleTheme } = useTheme();
  const schoolName = (isOr ? schoolConfig.nameOr : schoolConfig.nameEn) || schoolConfig.nameEn || 'School Sahayak';

  const [workspaceExpanded, setWorkspaceExpanded] = useState(true);

  const workspaceSubItems: SidebarSubMenuItem[] = [
    { id: 'panchapadi', label: isOr ? 'ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଯୋଜନା' : 'Panchapadi Lesson Plan', module: 'teachers' },
    { id: 'library', label: isOr ? 'ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ / TLM' : 'Digital Library / TLM', module: 'teachers' },
    { id: 'mdm', label: isOr ? 'MDM ରାସନ୍' : 'Mid-Day Meal (MDM)', module: 'teachers' },
    { id: 'timetable', label: isOr ? 'ସମୟସାରଣୀ' : 'Time Table', module: 'teachers' },
    { id: 'adjustment', label: isOr ? 'ବିକଳ୍ପ ଶ୍ରେଣୀ' : 'Substitution Class', module: 'teachers' },
    { id: 'omr', label: isOr ? 'OMR ସ୍କାନର୍' : 'OMR Scanner', module: 'teachers' },
    { id: 'subjective', label: isOr ? 'ବିଷୟ ମୂଲ୍ୟାଙ୍କନ' : 'Subject Evaluation', module: 'teachers' },
    { id: 'reportcard', label: isOr ? 'ପ୍ରଗତି ପତ୍ର' : 'Progress Cards', module: 'teachers' },
    { id: 'smartbell', label: isOr ? 'ସ୍ମାର୍ଟ ବେଲ୍' : 'Smart Bell', module: 'teachers' },
  ];

  const resolvedDisplayName = accountName || 'Teacher';
  const avatarInitial = (resolvedDisplayName.trim().charAt(0) || 'T').toUpperCase();

  const handleModuleClick = (moduleId: ModuleId) => {
    onNavigate(moduleId);
    onCloseMobile?.();
  };

  const handleSubMenuClick = (item: SidebarSubMenuItem) => {
    onNavigate(item.module);
    window.setTimeout(() => {
      dispatchSubTabNavigation(item.module, item.id);
    }, 0);
    onCloseMobile?.();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleModuleClick('home')}
          className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
        >
          {schoolConfig.logoDataUrl ? (
            <img
              src={schoolConfig.logoDataUrl}
              alt={schoolName}
              className="w-9 h-9 rounded-xl object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
            />
          ) : (
            <span className="w-9 h-9 rounded-xl bg-teal-800 dark:bg-teal-600 text-white inline-flex items-center justify-center shrink-0 shadow-xs">
              <School className="w-5 h-5" strokeWidth={2.2} />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-950 dark:text-slate-100 leading-tight truncate">
              {schoolName}
            </p>
            <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300 truncate mt-0.5">
              {isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ' : 'Teachers & Office'}
            </p>
          </div>
        </button>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden w-8 h-8 rounded-xl bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Account Name Card */}
      <div className="px-3.5 pt-3.5">
        <div className="rounded-2xl bg-white/60 dark:bg-white/6 border border-white/80 dark:border-white/12 p-3 space-y-2 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-700 to-emerald-600 text-white font-extrabold text-sm inline-flex items-center justify-center shrink-0">
              {avatarInitial}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                {designation || (isOr ? 'ଶିକ୍ଷକ / କର୍ମଚାରୀ' : 'Teacher / Staff')}
              </p>
              <p className="text-xs font-extrabold text-slate-950 dark:text-white truncate">
                {resolvedDisplayName}
              </p>
              {schoolId && (
                <p className="text-[10px] font-mono text-teal-700 dark:text-teal-300 truncate">
                  UDISE: {schoolId}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenSahayataGuide();
              onCloseMobile?.();
            }}
            className="w-full min-h-[34px] rounded-xl bg-teal-800/90 hover:bg-teal-900 dark:bg-teal-600/80 dark:hover:bg-teal-600 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-200" />
            <span>{isOr ? 'ସହାୟକ AI ଗାଇଡ୍' : 'Sahayak AI Guide'}</span>
          </button>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary menu" className="flex-1 px-3 py-3.5 space-y-1 overflow-y-auto">
        <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isOr ? 'ମୁଖ୍ୟ ମେନୁ' : 'Menu'}
        </p>

        {/* Home */}
        <button
          type="button"
          onClick={() => handleModuleClick('home')}
          aria-current={activeModule === 'home' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            activeModule === 'home'
              ? 'bg-teal-800 dark:bg-teal-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
          }`}
        >
          <Home className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
          <span className="truncate">{copy.nav.home}</span>
        </button>

        {/* School Setup (Dedicated Primary Tab) */}
        <button
          type="button"
          onClick={() => handleModuleClick('setup')}
          aria-current={activeModule === 'setup' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            activeModule === 'setup'
              ? 'bg-teal-800 dark:bg-teal-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
          }`}
        >
          <Building2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
          <span className="truncate">{isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup'}</span>
        </button>

        {/* Teachers & Office Management Workspace */}
        <div className="space-y-0.5 pt-0.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleModuleClick('teachers')}
              aria-current={activeModule === 'teachers' ? 'page' : undefined}
              className={`flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer min-w-0 ${
                activeModule === 'teachers'
                  ? 'bg-teal-800 dark:bg-teal-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
            >
              <Presentation className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
              <span className="truncate">{isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ' : 'Teachers & Office'}</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceExpanded((prev) => !prev)}
              aria-label={workspaceExpanded ? 'Collapse sub-menu' : 'Expand sub-menu'}
              aria-expanded={workspaceExpanded}
              className="w-8 h-9 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${workspaceExpanded ? 'rotate-0' : '-rotate-90'}`}
              />
            </button>
          </div>

          {workspaceExpanded && (
            <div className="pl-7 pr-1 pt-0.5 space-y-0.5">
              {workspaceSubItems.map((sub) => (
                <button
                  key={`${sub.module}-${sub.id}`}
                  type="button"
                  onClick={() => handleSubMenuClick(sub)}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-teal-900 dark:hover:text-teal-200 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer truncate transition-colors"
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="px-2.5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isOr ? 'ଆକାଉଣ୍ଟ' : 'Account'}
        </p>

        {/* Settings */}
        <button
          type="button"
          onClick={() => handleModuleClick('settings')}
          aria-current={activeModule === 'settings' ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            activeModule === 'settings'
              ? 'bg-teal-800 dark:bg-teal-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
          }`}
        >
          <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
          <span className="truncate">{copy.nav.settings}</span>
        </button>
      </nav>

      {/* Bottom Controls: Night Mode Toggle + Language + Sign Out */}
      <div className="p-3.5 border-t border-slate-900/8 dark:border-white/10 space-y-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-pressed={isDark}
          className="w-full min-h-[40px] px-3 rounded-xl bg-white/65 dark:bg-white/8 border border-white/80 dark:border-white/15 flex items-center justify-between gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-white/85 dark:hover:bg-white/14 cursor-pointer transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            {isDark ? (
              <Moon className="w-4 h-4 text-teal-300 shrink-0" />
            ) : (
              <Sun className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{isDark ? (isOr ? 'ନାଇଟ୍ ମୋଡ୍ ଅନ୍' : 'Night Mode') : isOr ? 'ଲାଇଟ୍ ମୋଡ୍' : 'Light Mode'}</span>
          </span>
          <span
            className={`w-9 h-5 rounded-full p-0.5 transition-colors inline-flex items-center ${
              isDark ? 'bg-teal-500 justify-end' : 'bg-slate-300 justify-start'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
          </span>
        </button>

        <div
          role="group"
          aria-label="Sidebar language switch"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/55 dark:bg-white/6 border border-white/75 dark:border-white/12"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => onChangeLang(opt.code)}
              aria-pressed={lang === opt.code}
              className={`py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                lang === opt.code
                  ? 'bg-teal-800 dark:bg-teal-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[36px] px-3 rounded-xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/80 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isOr ? 'ସାଇନ୍ ଆଉଟ୍' : 'Sign Out'}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Desktop primary navigation"
        className="no-print print:hidden hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 sticky top-0 h-screen glass-sidebar z-30"
      >
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="no-print print:hidden lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation menu"
            className="relative w-72 max-w-[85vw] h-full glass-sidebar shadow-2xl z-10 flex flex-col"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
