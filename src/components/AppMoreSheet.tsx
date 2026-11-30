import { useEffect } from 'react';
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
  X,
  Repeat,
  Check,
  UserCircle2,
} from 'lucide-react';
import type { Language, ModuleId, UserRoleId } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { getRoleDisplayLabel } from '../utils/roleStorage';
import { PWAInstallButton } from './PWAInstallButton';

interface AppMoreSheetProps {
  open: boolean;
  lang: Language;
  activeModule: ModuleId;
  userRole: UserRoleId | null;
  onClose: () => void;
  onNavigate: (moduleId: ModuleId) => void;
  onSelectRole: (role: UserRoleId) => void;
  onOpenRoleLanding: () => void;
}

const ROLE_OPTIONS: UserRoleId[] = ['farmer', 'learner', 'elder', 'all'];

export interface AppLauncherItem {
  id: Exclude<ModuleId, 'home'>;
  labelKey: Exclude<ModuleId, 'home'>;
  icon: typeof Sprout;
  iconBg: string;
}

export const APP_LAUNCHER_META: AppLauncherItem[] = [
  { id: 'krishi', labelKey: 'krishi', icon: Sprout, iconBg: 'bg-emerald-800 text-white' },
  { id: 'learner', labelKey: 'learner', icon: GraduationCap, iconBg: 'bg-indigo-700 text-white' },
  { id: 'swasthya', labelKey: 'swasthya', icon: HeartPulse, iconBg: 'bg-rose-700 text-white' },
  { id: 'traffic', labelKey: 'traffic', icon: Car, iconBg: 'bg-cyan-700 text-white' },
  { id: 'kaushal', labelKey: 'kaushal', icon: Wrench, iconBg: 'bg-amber-800 text-white' },
  { id: 'weather', labelKey: 'weather', icon: CloudSunRain, iconBg: 'bg-sky-700 text-white' },
  { id: 'vision', labelKey: 'vision', icon: Eye, iconBg: 'bg-slate-900 text-white' },
  { id: 'calculator', labelKey: 'calculator', icon: Calculator, iconBg: 'bg-blue-700 text-white' },
  { id: 'sign', labelKey: 'sign', icon: Hand, iconBg: 'bg-teal-700 text-white' },
  { id: 'rojgar', labelKey: 'rojgar', icon: Tractor, iconBg: 'bg-amber-700 text-white' },
  { id: 'routine', labelKey: 'routine', icon: AlarmClock, iconBg: 'bg-violet-700 text-white' },
];

export function AppMoreSheet({
  open,
  lang,
  activeModule,
  userRole,
  onClose,
  onNavigate,
  onSelectRole,
  onOpenRoleLanding,
}: AppMoreSheetProps) {
  const isOr = lang === 'or';
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ସମସ୍ତ ସେବା ଓ ପ୍ରୋଫାଇଲ୍' : 'All Tools & Profile'}
      className="no-print print:hidden fixed inset-0 z-50 flex items-end justify-center"
    >
      {/* Dimmed Backdrop */}
      <button
        type="button"
        aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close drawer'}
        onClick={onClose}
        className="app-backdrop-enter absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Slide-Up Native Bottom Sheet */}
      <div className="app-sheet-enter relative w-full max-w-2xl rounded-t-3xl bg-white shadow-2xl border-t border-slate-200 max-h-[85vh] flex flex-col overflow-hidden">
        {/* Drag Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <span className="w-11 h-1.5 rounded-full bg-slate-300" aria-hidden="true" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 pb-3.5 pt-1 flex items-center justify-between gap-3 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-950">
              {isOr ? 'ସମସ୍ତ ସେବା ଓ ପ୍ରୋଫାଇଲ୍' : 'All Modules & Profile'}
            </h2>
            <p className="text-xs font-medium text-slate-500">
              {t.appName} · {userRole ? getRoleDisplayLabel(userRole, lang) : getRoleDisplayLabel('all', lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-100 text-slate-800 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={2.5} />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="p-5 overflow-y-auto space-y-6 pb-8">
          {/* App Launcher Icon Grid */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold tracking-wide text-slate-500">
              {isOr ? 'ଆପ୍ ମଡ୍ୟୁଲ୍' : 'App Modules'}
            </h3>
            <div className="grid grid-cols-3 gap-3">
              {APP_LAUNCHER_META.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                const label = t.nav[item.labelKey];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      onClose();
                    }}
                    className={`app-tactile flex flex-col items-center justify-center text-center p-3 rounded-2xl border min-h-[96px] cursor-pointer ${
                      isActive
                        ? 'bg-emerald-50 border-emerald-700 shadow-sm'
                        : 'bg-slate-50/80 border-slate-200/80 hover:bg-white hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm ${item.iconBg}`}
                    >
                      <Icon className="w-6 h-6" strokeWidth={2.3} fill="currentColor" fillOpacity={0.2} />
                    </span>
                    <span className="mt-2 text-xs font-bold text-slate-900 leading-tight line-clamp-2">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role Profile Switcher */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCircle2 className="w-4 h-4 text-emerald-800" />
                <h3 className="text-xs font-extrabold tracking-wide text-slate-500">
                  {isOr ? 'ପ୍ରୋଫାଇଲ୍ ବଦଳାନ୍ତୁ' : 'Switch Role Workspace'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRoleLanding();
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline cursor-pointer min-h-[36px]"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଭୂମିକା ସ୍କ୍ରିନ୍' : 'Role Welcome'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {ROLE_OPTIONS.map((roleId) => {
                const isCurrent = (userRole ?? 'all') === roleId;
                return (
                  <button
                    key={roleId}
                    type="button"
                    onClick={() => {
                      onSelectRole(roleId);
                      onClose();
                    }}
                    className={`app-tactile flex items-center justify-between gap-2 px-4 py-3 rounded-2xl text-sm font-bold border min-h-[50px] cursor-pointer ${
                      isCurrent
                        ? 'bg-emerald-800 text-white border-emerald-900 shadow-sm'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className="truncate">{getRoleDisplayLabel(roleId, lang)}</span>
                    {isCurrent && <Check className="w-4 h-4 shrink-0" strokeWidth={2.8} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional PWA Install Button */}
          <div className="pt-1 flex items-center justify-between gap-3">
            <PWAInstallButton lang={lang} variant="primary" />
          </div>
        </div>
      </div>
    </div>
  );
}
