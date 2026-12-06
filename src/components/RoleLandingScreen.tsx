import {
  Sprout,
  GraduationCap,
  HeartPulse,
  Landmark,
  LayoutGrid,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import type { Language, UserRoleId } from '../types';
import { TRANSLATIONS } from '../i18n/translations';

interface RoleLandingScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  currentRole: UserRoleId | null;
  onSelectRole: (role: UserRoleId) => void;
}

interface RoleOptionCard {
  id: UserRoleId;
  icon: typeof Sprout;
  iconBg: string;
  titleEn: string;
  titleOr: string;
  hubLabelEn: string;
  hubLabelOr: string;
  highlightsEn: string[];
  highlightsOr: string[];
  ctaEn: string;
  ctaOr: string;
}

const ROLE_OPTIONS: RoleOptionCard[] = [
  {
    id: 'citizen',
    icon: Landmark,
    iconBg: 'bg-teal-800 text-white shadow-teal-950/25',
    titleEn: 'Citizens',
    titleOr: 'ନାଗରିକ (Citizens)',
    hubLabelEn: 'HELPDESK · 5 Citizen Services',
    hubLabelOr: 'ହେଲ୍ପଡେସ୍କ · ୫ଟି ନାଗରିକ ସେବା',
    highlightsEn: ['Kaushal Hub & Rojgar Seba', 'Civic Report & Career Jobs', 'Govt Scheme Helpdesk'],
    highlightsOr: ['କୌଶଳ ହବ୍ ଓ ରୋଜଗାର ସେବା', 'ନାଗରିକ ରିପୋର୍ଟ ଓ ଚାକିରି', 'ସରକାରୀ ଯୋଜନା ହେଲ୍ପଡେସ୍କ'],
    ctaEn: 'Open HELPDESK',
    ctaOr: 'ହେଲ୍ପଡେସ୍କ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'farmer',
    icon: Sprout,
    iconBg: 'bg-emerald-800 text-white shadow-emerald-950/25',
    titleEn: 'Farmer',
    titleOr: 'ଚାଷୀ (Farmer)',
    hubLabelEn: 'Krishi Mitra · Mandi & Crop Care',
    hubLabelOr: 'କୃଷି ମିତ୍ର · ମଣ୍ଡି ଦର ଓ ଫସଲ ସେବା',
    highlightsEn: ['Crop Disease Doctor', 'Soil Fertilizer Plan', 'Odisha Mandi Prices & MSP'],
    highlightsOr: ['ଫସଲ ରୋଗ ଡାକ୍ତର', 'ମୃତ୍ତିକା ସାର ହିସାବ', 'ଓଡ଼ିଶା ମଣ୍ଡି ଦର ଓ MSP'],
    ctaEn: 'Open Farmer Hub',
    ctaOr: 'ଚାଷୀ ହବ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'learner',
    icon: GraduationCap,
    iconBg: 'bg-indigo-700 text-white shadow-indigo-950/25',
    titleEn: 'Teacher & Student',
    titleOr: 'ଶିକ୍ଷକ ଓ ଛାତ୍ର',
    hubLabelEn: 'Learner Hub · Classroom Suite',
    hubLabelOr: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର · ପରୀକ୍ଷା ସୁଟ୍',
    highlightsEn: ['OMR Scanner & Track Student', 'Timetable & Question Papers', 'Photo Solver & Notes'],
    highlightsOr: ['OMR ସ୍କାନର୍ ଓ ଛାତ୍ର ଟ୍ରାକିଂ', 'ସମୟସାରଣୀ ଓ ପ୍ରଶ୍ନପତ୍ର', 'ଫଟୋ ସଲ୍ଭର୍ ଓ ନୋଟ୍ସ'],
    ctaEn: 'Open Learner Hub',
    ctaOr: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର ଖୋଲନ୍ତୁ',
  },
  {
    id: 'elder',
    icon: HeartPulse,
    iconBg: 'bg-rose-700 text-white shadow-rose-950/25',
    titleEn: 'Citizen Elder',
    titleOr: 'ବୟସ୍କ ନାଗରିକ',
    hubLabelEn: 'Swasthya Care · Offline Alarms',
    hubLabelOr: 'ସ୍ୱାସ୍ଥ୍ୟ ସେବା · ଅଫଲାଇନ୍ ଆଲାର୍ମ',
    highlightsEn: ['Audio Pill Alarms', 'Hydration & Steps', 'Medical ID & 108/104 Dial'],
    highlightsOr: ['ଅଡିଓ ଔଷଧ ଆଲାର୍ମ', 'ଜଳ ଓ ପାଦ ଟ୍ରାକର୍', 'ମେଡିକାଲ୍ ID ଓ 108/104'],
    ctaEn: 'Open Swasthya Care',
    ctaOr: 'ସ୍ୱାସ୍ଥ୍ୟ ସେବା ଖୋଲନ୍ତୁ',
  },
  {
    id: 'all',
    icon: LayoutGrid,
    iconBg: 'bg-slate-900 text-white shadow-slate-950/25',
    titleEn: 'All Features',
    titleOr: 'ସମସ୍ତ ସେବା',
    hubLabelEn: 'Complete App Launcher · 10 Modules',
    hubLabelOr: 'ସମ୍ପୂର୍ଣ୍ଣ ଆପ୍ · ସମସ୍ତ ୧୦ଟି ସେବା',
    highlightsEn: ['HELPDESK & Krishi Mitra', 'Learner Hub & Swasthya', 'Traffic AI, Weather & Smart Vision'],
    highlightsOr: ['ହେଲ୍ପଡେସ୍କ ଓ କୃଷି ମିତ୍ର', 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର ଓ ସ୍ୱାସ୍ଥ୍ୟ', 'ଟ୍ରାଫିକ୍ AI, ପାଣିପାଗ ଓ ଦିବ୍ୟ ଦୃଷ୍ଟି'],
    ctaEn: 'Open App Launcher',
    ctaOr: 'ସମ୍ପୂର୍ଣ୍ଣ ଆପ୍ ଖୋଲନ୍ତୁ',
  },
];

export function RoleLandingScreen({
  lang,
  onChangeLang,
  currentRole,
  onSelectRole,
}: RoleLandingScreenProps) {
  const isOr = lang === 'or';
  const t = TRANSLATIONS[lang];

  return (
    <div className="min-h-screen flex flex-col bg-[#eef2f6] text-slate-900">
      {/* Compact Sticky App Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-lg border-b border-slate-200/90 shadow-[0_2px_14px_-4px_rgba(15,23,42,0.08)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              className="w-9 h-9 rounded-xl shadow-sm shrink-0"
            />
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
              {t.appName}
            </span>
          </div>

          <div
            role="group"
            aria-label="Language switch"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0"
          >
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              aria-pressed={lang === 'en'}
              className={`app-tactile px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[36px] ${
                lang === 'en'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('or')}
              aria-pressed={lang === 'or'}
              className={`app-tactile px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer min-h-[36px] ${
                lang === 'or'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              ଓଡ଼ିଆ
            </button>
          </div>
        </div>
      </header>

      <main className="app-view-enter flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Compact Native App Welcome Header */}
        <section className="relative rounded-3xl overflow-hidden bg-slate-950 text-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.28)]">
          <img
            src="/src/assets/images/hero_rural_odisha_1795049036629.jpg"
            alt="Green farmland in Odisha under soft morning light"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="relative z-10 p-6 sm:p-8 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-emerald-950/55 space-y-2">
            <p className="text-xs sm:text-sm font-bold text-emerald-300">
              {t.appTagline} · English / ଓଡ଼ିଆ
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-[1.15] max-w-xl">
              {isOr
                ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ବାଛନ୍ତୁ'
                : 'Choose Your Workspace'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-lg">
              {isOr
                ? 'ଏହି ଡିଭାଇସ୍‌ରେ ଅଟୋ-ସେଭ୍ ହେବ — ଯେକୌଣସି ସମୟରେ ବଦଳାଇପାରିବେ।'
                : 'Saved locally for instant app launch. Switch workspaces anytime from the bottom bar.'}
            </p>
          </div>
        </section>

        {/* 5 Elevated Tactile Role Cards */}
        <section aria-label="Select your profile" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ROLE_OPTIONS.map((role) => {
            const Icon = role.icon;
            const isCurrent = currentRole === role.id;
            const highlights = isOr ? role.highlightsOr : role.highlightsEn;

            return (
              <button
                key={role.id}
                type="button"
                onClick={() => onSelectRole(role.id)}
                className={`app-elevated-card app-tactile group text-left p-5 sm:p-6 flex flex-col justify-between gap-5 cursor-pointer min-h-[196px] ${
                  role.id === 'all' ? 'md:col-span-2' : ''
                } ${
                  isCurrent
                    ? 'ring-2 ring-emerald-700 border-emerald-700'
                    : 'hover:border-emerald-600/80 hover:shadow-[0_12px_28px_-6px_rgba(15,23,42,0.13)]'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${role.iconBg}`}
                      >
                        <Icon
                          className="w-7 h-7"
                          strokeWidth={2.3}
                          fill="currentColor"
                          fillOpacity={0.22}
                        />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-xl font-extrabold tracking-tight text-slate-950 group-hover:text-emerald-900 truncate">
                          {isOr ? role.titleOr : role.titleEn}
                        </h2>
                        <p className="text-xs font-bold text-emerald-800 truncate mt-0.5">
                          {isOr ? role.hubLabelOr : role.hubLabelEn}
                        </p>
                      </div>
                    </div>

                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-800 shrink-0">
                        <CheckCircle2 className="w-4 h-4" strokeWidth={2.5} />
                        <span>{isOr ? 'ସକ୍ରିୟ' : 'Active'}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                    {highlights.join(' · ')}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-emerald-900">
                    {isOr ? role.ctaOr : role.ctaEn}
                  </span>
                  <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 group-hover:bg-emerald-800 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                    <ChevronRight className="w-5 h-5" strokeWidth={2.6} />
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      </main>
    </div>
  );
}
