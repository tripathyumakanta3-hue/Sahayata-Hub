import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  GraduationCap,
  Landmark,
  Mail,
  Phone,
  ShieldCheck,
  Sprout,
  Users,
} from 'lucide-react';
import type { Language, UserIdType, UserOnboardingProfile, UserRoleId } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import {
  getRoleDisplayLabel,
  mapLegacyRoleHint,
  saveOnboardingProfile,
  validateUserId,
} from '../utils/roleStorage';

interface RoleLandingScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  existingProfile: UserOnboardingProfile | null;
  isMandatory: boolean;
  onCompleteOnboarding: (profile: UserOnboardingProfile) => void;
  onCancelEdit?: () => void;
}

interface RoleOptionCard {
  id: UserRoleId;
  icon: typeof Sprout;
  iconBg: string;
  titleEn: string;
  titleOr: string;
  hubLabelEn: string;
  hubLabelOr: string;
  highlightsEn: string;
  highlightsOr: string;
}

const ROLE_OPTIONS: readonly RoleOptionCard[] = [
  {
    id: 'farmer',
    icon: Sprout,
    iconBg: 'bg-emerald-800 text-white shadow-emerald-950/20',
    titleEn: 'Farmer',
    titleOr: 'ଚାଷୀ (Farmer)',
    hubLabelEn: 'Krishi Mitra Hub',
    hubLabelOr: 'କୃଷି ମିତ୍ର ହବ୍',
    highlightsEn: 'Crop Disease Doctor · Soil & Fertilizer · Odisha Mandi MSP',
    highlightsOr: 'ଫସଲ ରୋଗ ଡାକ୍ତର · ମୃତ୍ତିକା ସାର · ଓଡ଼ିଶା ମଣ୍ଡି MSP',
  },
  {
    id: 'teacher',
    icon: Users,
    iconBg: 'bg-slate-900 text-white shadow-slate-950/20',
    titleEn: 'Teacher',
    titleOr: 'ଶିକ୍ଷକ (Teacher)',
    hubLabelEn: 'Learner Hub · Teacher Portal',
    hubLabelOr: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର · ଶିକ୍ଷକ ପୋର୍ଟାଲ୍',
    highlightsEn: 'Track Student & Attendance · OMR & Subjective · MDM & Timetable',
    highlightsOr: 'ଛାତ୍ର ଉପସ୍ଥାନ · OMR ଓ ଖାତା ମୂଲ୍ୟାଙ୍କନ · MDM ଓ ସମୟସାରଣୀ',
  },
  {
    id: 'student',
    icon: GraduationCap,
    iconBg: 'bg-indigo-700 text-white shadow-indigo-950/20',
    titleEn: 'Student',
    titleOr: 'ଛାତ୍ର (Student)',
    hubLabelEn: 'Learner Hub · Student Portal',
    hubLabelOr: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର · ଛାତ୍ର ପୋର୍ଟାଲ୍',
    highlightsEn: 'AI Doubt Solver · Study Studio · Digital Library & Career',
    highlightsOr: 'AI ସନ୍ଦେହ ସମାଧାନ · ଅଧ୍ୟୟନ ଷ୍ଟୁଡିଓ · ଡିଜିଟାଲ୍ ଲାଇବ୍ରେରୀ',
  },
  {
    id: 'citizen',
    icon: Landmark,
    iconBg: 'bg-teal-800 text-white shadow-teal-950/20',
    titleEn: 'Citizen',
    titleOr: 'ନାଗରିକ (Citizen)',
    hubLabelEn: 'Unified HELPDESK · 5 Services',
    hubLabelOr: 'ଏକୀକୃତ ହେଲ୍ପଡେସ୍କ · ୫ଟି ସେବା',
    highlightsEn: 'Kaushal Hub · Rojgar Seba · Civic Report · Jobs & Schemes',
    highlightsOr: 'କୌଶଳ ହବ୍ · ରୋଜଗାର ସେବା · ନାଗରିକ ରିପୋର୍ଟ · ଚାକିରି ଓ ଯୋଜନା',
  },
];

export function RoleLandingScreen({
  lang,
  onChangeLang,
  existingProfile,
  isMandatory,
  onCompleteOnboarding,
  onCancelEdit,
}: RoleLandingScreenProps) {
  const isOr = lang === 'or';
  const t = TRANSLATIONS[lang];

  const [selectedRole, setSelectedRole] = useState<UserRoleId | null>(
    () => existingProfile?.role ?? mapLegacyRoleHint()
  );
  const [idMode, setIdMode] = useState<UserIdType>(
    () => existingProfile?.userIdType ?? 'mobile'
  );
  const [userIdInput, setUserIdInput] = useState<string>(
    () => existingProfile?.userId ?? ''
  );
  const [roleError, setRoleError] = useState<string | null>(null);
  const [idError, setIdError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const userIdInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-align visual icon if user types an email in mobile mode or digits in email mode
  useEffect(() => {
    const trimmed = userIdInput.trim();
    if (!trimmed) return;
    if (trimmed.includes('@') && idMode !== 'email') {
      setIdMode('email');
    } else if (/^[+\d\s\-()]{6,}$/.test(trimmed) && idMode !== 'mobile') {
      setIdMode('mobile');
    }
  }, [userIdInput, idMode]);

  const liveValidation = userIdInput.trim() ? validateUserId(userIdInput) : null;
  const isReadyToContinue = Boolean(selectedRole && liveValidation?.valid);

  const handleSelectRoleCard = (roleId: UserRoleId) => {
    setSelectedRole(roleId);
    setRoleError(null);
    // Smoothly guide focus to the User ID field on desktop/tablet if empty
    if (!userIdInput.trim() && userIdInputRef.current && window.innerWidth >= 1024) {
      userIdInputRef.current.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setRoleError(null);
    setIdError(null);

    if (!selectedRole) {
      setRoleError(
        isOr
          ? 'ଆଗକୁ ବଢ଼ିବା ପାଇଁ ଦୟାକରି ପ୍ରଥମେ ଆପଣଙ୍କର ଭୂମିକା (ଚାଷୀ, ଶିକ୍ଷକ, ଛାତ୍ର କିମ୍ବା ନାଗରିକ) ବାଛନ୍ତୁ।'
          : 'Please select your role (Farmer, Teacher, Student, or Citizen) to continue.'
      );
      return;
    }

    const check = validateUserId(userIdInput);
    if (!check.valid) {
      setIdError(isOr ? check.errorOr ?? 'ଅବୈଧ ID।' : check.errorEn ?? 'Invalid User ID.');
      userIdInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const saved = saveOnboardingProfile(selectedRole, userIdInput);
      if (!saved.profile) {
        setIdError(
          isOr
            ? saved.errorOr ?? 'ପ୍ରୋଫାଇଲ୍ ସଂରକ୍ଷଣ କରିହେଲା ନାହିଁ।'
            : saved.errorEn ?? 'Could not save your profile. Please try again.'
        );
        setSubmitting(false);
        return;
      }

      onCompleteOnboarding(saved.profile);
    } catch {
      setIdError(
        isOr
          ? 'ପ୍ରୋଫାଇଲ୍ ଆରମ୍ଭ କରିବାରେ ତ୍ରୁଟି ହେଲା। ଦୟାକରି ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Unable to initialize your profile right now. Please try again.'
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#eef2f6] text-slate-900">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-lg border-b border-slate-200/90 shadow-[0_2px_14px_-4px_rgba(15,23,42,0.08)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isMandatory && onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                aria-label={isOr ? 'ଫେରିଯାଆନ୍ତୁ' : 'Back to app'}
                className="app-tactile inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
              </button>
            )}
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

      <main className="app-view-enter flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
        {/* Welcome Banner */}
        <section className="relative rounded-3xl overflow-hidden bg-slate-950 text-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.26)]">
          <img
            src="/src/assets/images/hero_rural_odisha_1795049036629.jpg"
            alt="Green farmland in Odisha under soft morning light"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="relative z-10 p-6 sm:p-8 bg-gradient-to-r from-slate-950/92 via-slate-950/80 to-emerald-950/60 space-y-2">
            <p className="text-xs sm:text-sm font-semibold text-emerald-300">
              {t.appTagline} · English / ଓଡ଼ିଆ
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-[1.18] max-w-2xl [text-wrap:balance]">
              {existingProfile
                ? isOr
                  ? 'ଆପଣଙ୍କର ପ୍ରୋଫାଇଲ୍ ଓ ଭୂମିକା ଅପଡେଟ୍ କରନ୍ତୁ'
                  : 'Update Your Profile & Role'
                : isOr
                ? 'ସହାୟତା ହବ୍‌କୁ ସ୍ୱାଗତ — ପ୍ରୋଫାଇଲ୍ ସେଟ୍ କରନ୍ତୁ'
                : 'Welcome to Sahayata Hub'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-xl leading-relaxed">
              {isOr
                ? 'ଆରମ୍ଭ କରିବା ପାଇଁ ଆପଣଙ୍କର ଭୂମିକା ବାଛନ୍ତୁ ଏବଂ ଆପଣଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର କିମ୍ବା ଇମେଲ୍ ID ଦିଅନ୍ତୁ। ଏହା ଏହି ଡିଭାଇସ୍‌ରେ ସୁରକ୍ଷିତ ଭାବେ ସଂରକ୍ଷିତ ରହିବ।'
                : 'Select your role and enter your mobile number or email address to unlock your personalized workspace. Saved locally for instant launch in PWA mode.'}
            </p>
          </div>
        </section>

        {/* Mandatory 2-Step Onboarding Form */}
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* STEP 01: SELECT ROLE (4 ROLES) */}
          <section
            aria-labelledby="onboarding-step-role"
            className="lg:col-span-7 space-y-3.5"
          >
            <div className="flex items-baseline justify-between gap-2 px-0.5">
              <h2
                id="onboarding-step-role"
                className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950"
              >
                {isOr ? '01. ଆପଣଙ୍କର ଭୂମିକା ବାଛନ୍ତୁ' : '01. Select Your Role'}
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                {selectedRole
                  ? getRoleDisplayLabel(selectedRole, lang)
                  : isOr
                  ? 'ଆବଶ୍ୟକ'
                  : 'Required'}
              </span>
            </div>

            {roleError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2.5 text-red-900"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" strokeWidth={2.4} />
                <span className="text-xs sm:text-sm font-semibold leading-snug">{roleError}</span>
              </div>
            )}

            <div
              role="radiogroup"
              aria-labelledby="onboarding-step-role"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
            >
              {ROLE_OPTIONS.map((role) => {
                const Icon = role.icon;
                const isSelected = selectedRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectRoleCard(role.id)}
                    className={`app-tactile text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer min-h-[138px] flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'bg-white border-emerald-700 ring-2 ring-emerald-700 shadow-[0_10px_24px_-8px_rgba(6,95,70,0.22)]'
                        : 'bg-white border-slate-200/90 hover:border-emerald-600/70 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${role.iconBg}`}
                        >
                          <Icon
                            className="w-6 h-6"
                            strokeWidth={2.2}
                            fill="currentColor"
                            fillOpacity={0.2}
                          />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-base sm:text-lg font-extrabold tracking-tight text-slate-950 truncate">
                            {isOr ? role.titleOr : role.titleEn}
                          </span>
                          <span className="block text-xs font-semibold text-emerald-800 truncate mt-0.5">
                            {isOr ? role.hubLabelOr : role.hubLabelEn}
                          </span>
                        </div>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-emerald-800 text-white'
                            : 'border-2 border-slate-300 bg-slate-50'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-4 h-4" strokeWidth={2.6} />}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-slate-600 leading-relaxed">
                      {isOr ? role.highlightsOr : role.highlightsEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* STEP 02: UNIQUE USER ID (MOBILE OR EMAIL) & CONTINUE */}
          <section
            aria-labelledby="onboarding-step-id"
            className="lg:col-span-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2
                id="onboarding-step-id"
                className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950"
              >
                {isOr ? '02. ଆପଣଙ୍କର ସ୍ୱତନ୍ତ୍ର ID ଦିଅନ୍ତୁ' : '02. Enter Your Unique User ID'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isOr
                  ? 'ଆପଣଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର କିମ୍ବା ଇମେଲ୍ ଠିକଣା ବ୍ୟବହାର କରନ୍ତୁ ଯାହାଫଳରେ ଆପ୍ ଆପଣଙ୍କୁ ଅଫଲାଇନ୍ ଓ PWA ମୋଡ୍‌ରେ ମନେ ରଖିବ।'
                  : 'Use your mobile number or email address so Sahayata Hub recognizes your profile automatically in PWA mode.'}
              </p>
            </div>

            {/* Mode Helper Switch (Mobile / Email) */}
            <div
              role="group"
              aria-label={isOr ? 'ID ପ୍ରକାର ବାଛନ୍ତୁ' : 'Choose ID format'}
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80"
            >
              <button
                type="button"
                onClick={() => {
                  setIdMode('mobile');
                  setIdError(null);
                  userIdInputRef.current?.focus();
                }}
                aria-pressed={idMode === 'mobile'}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer min-h-[42px] whitespace-nowrap ${
                  idMode === 'mobile'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Phone className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span>{isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର' : 'Mobile Number'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIdMode('email');
                  setIdError(null);
                  userIdInputRef.current?.focus();
                }}
                aria-pressed={idMode === 'email'}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer min-h-[42px] whitespace-nowrap ${
                  idMode === 'email'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Mail className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span>{isOr ? 'ଇମେଲ୍ ଠିକଣା' : 'Email Address'}</span>
              </button>
            </div>

            {/* Unique User ID Input */}
            <div className="space-y-2">
              <label
                htmlFor="onboarding-user-id"
                className="block text-xs sm:text-sm font-bold text-slate-800"
              >
                {idMode === 'mobile'
                  ? isOr
                    ? '୧୦-ଅଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର (କିମ୍ବା ଇମେଲ୍)'
                    : '10-Digit Mobile Number (or Email)'
                  : isOr
                  ? 'ଇମେଲ୍ ଠିକଣା (କିମ୍ବା ମୋବାଇଲ୍ ନମ୍ବର)'
                  : 'Email Address (or Mobile Number)'}
              </label>

              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500"
                >
                  {idMode === 'email' ? (
                    <Mail className="w-5 h-5" strokeWidth={2.1} />
                  ) : (
                    <Phone className="w-5 h-5" strokeWidth={2.1} />
                  )}
                </span>
                <input
                  ref={userIdInputRef}
                  id="onboarding-user-id"
                  name="userId"
                  type="text"
                  inputMode={idMode === 'mobile' ? 'tel' : 'email'}
                  autoComplete={idMode === 'mobile' ? 'tel' : 'email'}
                  value={userIdInput}
                  onChange={(e) => {
                    setUserIdInput(e.target.value);
                    if (idError) setIdError(null);
                  }}
                  placeholder={
                    idMode === 'mobile'
                      ? isOr
                        ? 'ଯଥା: 9876543210'
                        : 'e.g., 9876543210'
                      : isOr
                      ? 'ଯଥା: ramesh@example.com'
                      : 'e.g., ramesh@example.com'
                  }
                  aria-invalid={Boolean(idError)}
                  aria-describedby={idError ? 'onboarding-id-error' : 'onboarding-id-help'}
                  className={`w-full rounded-2xl border bg-slate-50/70 focus:bg-white pl-11 pr-11 py-3.5 text-base font-semibold text-slate-950 placeholder:text-slate-400 min-h-[52px] transition-colors outline-none focus:ring-2 ${
                    idError
                      ? 'border-red-500 focus:border-red-600 focus:ring-red-200'
                      : liveValidation?.valid
                      ? 'border-emerald-600 focus:border-emerald-700 focus:ring-emerald-200'
                      : 'border-slate-300 focus:border-emerald-700 focus:ring-emerald-200'
                  }`}
                />
                {liveValidation?.valid && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 pr-3.5 flex items-center text-emerald-700"
                  >
                    <CheckCircle2 className="w-5 h-5" strokeWidth={2.4} />
                  </span>
                )}
              </div>

              {idError ? (
                <div
                  id="onboarding-id-error"
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-start gap-2 text-red-900"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" strokeWidth={2.4} />
                  <span className="text-xs sm:text-sm font-semibold leading-snug">{idError}</span>
                </div>
              ) : (
                <p id="onboarding-id-help" className="text-xs text-slate-500">
                  {liveValidation?.valid
                    ? isOr
                      ? `ସଠିକ୍ ID ଚିହ୍ନଟ ହୋଇଛି: ${liveValidation.normalized}`
                      : `Recognized ID: ${liveValidation.normalized}`
                    : isOr
                    ? 'କୌଣସି OTP କିମ୍ବା ପାସୱାର୍ଡ ଆବଶ୍ୟକ ନାହିଁ — ତୁରନ୍ତ ପ୍ରବେଶ।'
                    : 'No OTP or password needed — instant offline-ready setup.'}
                </p>
              )}
            </div>

            {/* Primary CTA Button */}
            <button
              type="submit"
              disabled={submitting}
              className={`app-tactile w-full min-h-[54px] rounded-2xl px-5 py-3.5 text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer shadow-sm whitespace-nowrap ${
                isReadyToContinue
                  ? 'bg-emerald-800 hover:bg-emerald-900 text-white shadow-emerald-950/20'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <span className="truncate">
                {selectedRole
                  ? isOr
                    ? `${getRoleDisplayLabel(selectedRole, 'or')} ଭାବେ ଆଗକୁ ବଢ଼ନ୍ତୁ`
                    : `Continue as ${getRoleDisplayLabel(selectedRole, 'en')}`
                  : isOr
                  ? 'ସହାୟତା ହବ୍ ଆରମ୍ଭ କରନ୍ତୁ'
                  : 'Continue to Sahayata Hub'}
              </span>
              <ArrowRight className="w-5 h-5 shrink-0" strokeWidth={2.5} />
            </button>

            {/* Local Privacy & PWA Persistence Note */}
            <div className="pt-3 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" strokeWidth={2.2} />
              <p className="leading-relaxed">
                {isOr
                  ? 'ଆପଣଙ୍କର ଭୂମିକା ଓ ID କେବଳ ଏହି ଡିଭାଇସ୍‌ରେ ସଂରକ୍ଷିତ ରହେ। PWA ମୋଡ୍‌ରେ ପରବର୍ତ୍ତୀ ଥର ଖୋଲିଲେ ସିଧାସଳଖ ଆପଣଙ୍କର ଡ୍ୟାଶବୋର୍ଡ ଖୋଲିବ।'
                  : 'Your role and ID are saved locally on this device so reopening Sahayata Hub in standalone PWA mode launches straight into your workspace.'}
              </p>
            </div>
          </section>
        </form>
      </main>
    </div>
  );
}
