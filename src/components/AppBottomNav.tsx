import {
  Building2,
  Home,
  Presentation,
  Settings,
} from 'lucide-react';
import type { Language, ModuleId } from '../types';
import { TRILINGUAL } from '../i18n/trilingual';

interface AppBottomNavProps {
  lang: Language;
  activeModule: ModuleId;
  showStudentsHub?: boolean;
  showTeachersHub?: boolean;
  onNavigate: (moduleId: ModuleId) => void;
}

/**
 * 4-item mobile bottom navigation bar for Teachers & Office Management (lg:hidden):
 * Home, School Setup, Teachers & Office, and Settings.
 */
export function AppBottomNav({
  lang,
  activeModule,
  onNavigate,
}: AppBottomNavProps) {
  const copy = TRILINGUAL[lang];
  const isOr = lang === 'or';

  const tabs: Array<{
    id: ModuleId;
    label: string;
    mobileLabel: string;
    icon: typeof Home;
    active: boolean;
    activeBg: string;
    activeBar: string;
  }> = [
    {
      id: 'home',
      label: copy.nav.home,
      mobileLabel: copy.nav.home,
      icon: Home,
      active: activeModule === 'home',
      activeBg: 'bg-emerald-800 text-white shadow-sm shadow-emerald-950/20',
      activeBar: 'bg-emerald-800',
    },
    {
      id: 'setup',
      label: isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup',
      mobileLabel: isOr ? 'ସେଟଅପ୍' : 'Setup',
      icon: Building2,
      active: activeModule === 'setup',
      activeBg: 'bg-teal-800 text-white shadow-sm shadow-teal-950/20',
      activeBar: 'bg-teal-800',
    },
    {
      id: 'teachers',
      label: isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ' : 'Teachers & Office',
      mobileLabel: isOr ? 'କାର୍ଯ୍ୟାଳୟ' : 'Office',
      icon: Presentation,
      active: activeModule === 'teachers',
      activeBg: 'bg-slate-900 text-white shadow-sm shadow-slate-950/20',
      activeBar: 'bg-slate-900',
    },
    {
      id: 'settings',
      label: copy.nav.settings,
      mobileLabel: copy.nav.settings,
      icon: Settings,
      active: activeModule === 'settings',
      activeBg: 'bg-emerald-800 text-white shadow-sm shadow-emerald-950/20',
      activeBar: 'bg-emerald-800',
    },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="no-print print:hidden lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200/90 dark:border-slate-800 shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.1)] pb-safe"
    >
      <div className="max-w-lg mx-auto px-1 grid grid-cols-4 items-center h-[64px]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              aria-current={tab.active ? 'page' : undefined}
              aria-label={tab.label}
              className="app-tactile group relative flex flex-col items-center justify-center min-h-[50px] w-full rounded-xl cursor-pointer focus-visible:outline-emerald-700"
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 h-[3px] w-7 rounded-b-full transition-opacity duration-150 ${tab.activeBar} ${
                  tab.active ? 'opacity-100' : 'opacity-0'
                }`}
              />

              <span
                className={`inline-flex items-center justify-center w-9 h-7 rounded-xl transition-all duration-150 ${
                  tab.active
                    ? tab.activeBg
                    : 'bg-transparent text-slate-600 dark:text-slate-300 group-hover:bg-slate-100 dark:group-hover:bg-slate-800'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={tab.active ? 2.4 : 2.1} />
              </span>

              <span
                className={`text-[10px] leading-tight mt-1 tracking-tight whitespace-nowrap truncate max-w-[72px] ${
                  tab.active
                    ? 'font-bold text-slate-950 dark:text-white'
                    : 'font-semibold text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.mobileLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
