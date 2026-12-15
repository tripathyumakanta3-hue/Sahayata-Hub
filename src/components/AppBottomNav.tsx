import {
  Home,
  Sprout,
  GraduationCap,
  HeartPulse,
  Landmark,
  LayoutGrid,
  MessagesSquare,
} from 'lucide-react';
import type { Language, ModuleId } from '../types';

interface AppBottomNavProps {
  lang: Language;
  activeModule: ModuleId;
  moreOpen: boolean;
  onNavigate: (moduleId: ModuleId) => void;
  onToggleMore: () => void;
}

const SECONDARY_MODULES: ReadonlySet<ModuleId> = new Set([
  'traffic',
  'vision',
  'weather',
  'sign',
  'calculator',
  'routine',
  'energy',
]);

export function AppBottomNav({
  lang,
  activeModule,
  moreOpen,
  onNavigate,
  onToggleMore,
}: AppBottomNavProps) {
  const isOr = lang === 'or';
  const isSecondaryActive = SECONDARY_MODULES.has(activeModule);

  const tabs: Array<{
    id: 'home' | 'regional' | 'helpdesk' | 'krishi' | 'learner' | 'swasthya' | 'more';
    label: string;
    icon: typeof Home;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: isOr ? 'ହୋମ୍' : 'Home',
      icon: Home,
      active: !moreOpen && activeModule === 'home',
      onClick: () => onNavigate('home'),
    },
    {
      id: 'helpdesk',
      label: isOr ? 'ହେଲ୍ପଡେସ୍କ' : 'HELPDESK',
      icon: Landmark,
      active: !moreOpen && activeModule === 'helpdesk',
      onClick: () => onNavigate('helpdesk'),
    },
    {
      id: 'krishi',
      label: isOr ? 'କୃଷି' : 'Krishi',
      icon: Sprout,
      active: !moreOpen && activeModule === 'krishi',
      onClick: () => onNavigate('krishi'),
    },
    {
      id: 'learner',
      label: isOr ? 'ଶିକ୍ଷା' : 'Learner',
      icon: GraduationCap,
      active: !moreOpen && activeModule === 'learner',
      onClick: () => onNavigate('learner'),
    },
    {
      id: 'swasthya',
      label: isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ' : 'Swasthya',
      icon: HeartPulse,
      active: !moreOpen && activeModule === 'swasthya',
      onClick: () => onNavigate('swasthya'),
    },
    {
      id: 'regional',
      label: isOr ? 'ସମାଜ ଓ ଚାଟ୍' : 'Samaj Chat',
      icon: MessagesSquare,
      active: !moreOpen && activeModule === 'regional',
      onClick: () => onNavigate('regional'),
    },
    {
      id: 'more',
      label: isOr ? 'ସବୁ' : 'All Tools',
      icon: LayoutGrid,
      active: moreOpen || isSecondaryActive,
      onClick: onToggleMore,
    },
  ];

  return (
    <nav
      aria-label={isOr ? 'ମୁଖ୍ୟ ଆପ୍ ନେଭିଗେସନ୍' : 'Primary app navigation'}
      className="no-print print:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200/90 shadow-[0_-6px_28px_-6px_rgba(15,23,42,0.12)] pb-safe"
    >
      <div className="max-w-4xl mx-auto px-0.5 sm:px-3 grid grid-cols-7 items-center h-[66px]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={tab.onClick}
              aria-current={tab.active ? 'page' : undefined}
              className="app-tactile group relative flex flex-col items-center justify-center min-h-[56px] w-full rounded-xl cursor-pointer focus-visible:outline-emerald-700"
            >
              {/* Active top indicator bar */}
              <span
                aria-hidden="true"
                className={`absolute top-0 h-[3px] w-6 rounded-b-full transition-opacity duration-150 ${
                  tab.active ? 'bg-emerald-800 opacity-100' : 'opacity-0'
                }`}
              />

              {/* Filled High-Contrast Icon Badge */}
              <span
                className={`inline-flex items-center justify-center w-9 h-8 rounded-xl transition-all duration-150 ${
                  tab.active
                    ? 'bg-emerald-800 text-white shadow-sm shadow-emerald-950/20'
                    : 'bg-transparent text-slate-600 group-hover:bg-slate-100 group-hover:text-slate-950'
                }`}
              >
                <Icon
                  className="w-[19px] h-[19px]"
                  strokeWidth={tab.active ? 2.4 : 2.1}
                  fill={tab.active ? 'currentColor' : 'none'}
                  fillOpacity={tab.active ? 0.22 : 0}
                />
              </span>

              <span
                className={`text-[9.5px] sm:text-[11px] leading-tight mt-1 tracking-tight whitespace-nowrap truncate max-w-[52px] sm:max-w-[74px] ${
                  tab.active
                    ? 'font-extrabold text-emerald-950'
                    : 'font-semibold text-slate-600 group-hover:text-slate-900'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
