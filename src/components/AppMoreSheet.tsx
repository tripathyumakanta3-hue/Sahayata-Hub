import { useEffect } from 'react';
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
  X,
  Repeat,
  Check,
  UserCircle2,
  LogOut,
  Mail,
  Phone,
  Zap,
  MessagesSquare,
} from 'lucide-react';
import type { Language, ModuleId, UserOnboardingProfile, UserRoleId } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { CORE_USER_ROLES, getRoleDisplayLabel } from '../utils/roleStorage';
import { PWAInstallButton } from './PWAInstallButton';

interface AppMoreSheetProps {
  open: boolean;
  lang: Language;
  activeModule: ModuleId;
  userProfile: UserOnboardingProfile;
  onClose: () => void;
  onNavigate: (moduleId: ModuleId) => void;
  onSelectRole: (role: UserRoleId) => void;
  onOpenRoleLanding: () => void;
  onResetProfile: () => void;
}

export interface AppLauncherItem {
  id: Exclude<ModuleId, 'home'>;
  labelKey: Exclude<ModuleId, 'home'>;
  icon: typeof Sprout;
  iconBg: string;
}

export const APP_LAUNCHER_META: AppLauncherItem[] = [
  { id: 'regional', labelKey: 'regional', icon: MessagesSquare, iconBg: 'bg-[#8B1E24] text-white' },
  { id: 'helpdesk', labelKey: 'helpdesk', icon: Landmark, iconBg: 'bg-teal-800 text-white' },
  { id: 'krishi', labelKey: 'krishi', icon: Sprout, iconBg: 'bg-emerald-800 text-white' },
  { id: 'learner', labelKey: 'learner', icon: GraduationCap, iconBg: 'bg-indigo-700 text-white' },
  { id: 'swasthya', labelKey: 'swasthya', icon: HeartPulse, iconBg: 'bg-rose-700 text-white' },
  { id: 'traffic', labelKey: 'traffic', icon: Car, iconBg: 'bg-cyan-700 text-white' },
  { id: 'weather', labelKey: 'weather', icon: CloudSunRain, iconBg: 'bg-sky-700 text-white' },
  { id: 'vision', labelKey: 'vision', icon: Eye, iconBg: 'bg-slate-900 text-white' },
  { id: 'calculator', labelKey: 'calculator', icon: Wallet, iconBg: 'bg-blue-700 text-white' },
  { id: 'sign', labelKey: 'sign', icon: Hand, iconBg: 'bg-teal-700 text-white' },
  { id: 'routine', labelKey: 'routine', icon: AlarmClock, iconBg: 'bg-violet-700 text-white' },
  { id: 'energy', labelKey: 'energy', icon: Zap, iconBg: 'bg-amber-600 text-white' },
];

export function AppMoreSheet({
  open,
  lang,
  activeModule,
  userProfile,
  onClose,
  onNavigate,
  onSelectRole,
  onOpenRoleLanding,
  onResetProfile,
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
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-950 truncate">
              {isOr ? 'ସମସ୍ତ ସେବା ଓ ପ୍ରୋଫାଇଲ୍' : 'All Modules & Profile'}
            </h2>
            <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5 truncate mt-0.5">
              <span>{getRoleDisplayLabel(userProfile.role, lang)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-slate-700 truncate">
                {userProfile.userIdType === 'email' ? (
                  <Mail className="w-3 h-3 shrink-0" />
                ) : (
                  <Phone className="w-3 h-3 shrink-0" />
                )}
                <span className="truncate">{userProfile.userId}</span>
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-100 text-slate-800 hover:bg-slate-200 shrink-0 cursor-pointer"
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
                  {isOr ? 'ଭୂମିକା ବଦଳାନ୍ତୁ' : 'Switch Role Workspace'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRoleLanding();
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline cursor-pointer min-h-[36px] whitespace-nowrap"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>{isOr ? 'ID ଓ ପ୍ରୋଫାଇଲ୍ ଏଡିଟ୍' : 'Edit Profile & ID'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {CORE_USER_ROLES.map((roleId) => {
                const isCurrent = userProfile.role === roleId;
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

          {/* PWA Install & Switch User Account Actions */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <PWAInstallButton lang={lang} variant="primary" />
            <button
              type="button"
              onClick={() => {
                onClose();
                onResetProfile();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-red-50 hover:border-red-200 text-xs font-bold text-slate-700 hover:text-red-800 min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ପ୍ରୋଫାଇଲ୍ ବଦଳାନ୍ତୁ / ଲଗଆଉଟ୍' : 'Switch User'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
