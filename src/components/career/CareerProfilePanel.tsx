import { useState } from 'react';
import { Bell, Check, Plus, X, UserCheck, ShieldCheck } from 'lucide-react';
import type { Language } from '../../types';
import {
  CATEGORY_OPTIONS,
  CURATED_CERTIFICATIONS,
  CURATED_DOMAINS,
  CURATED_LOCATIONS,
  CURATED_SKILLS,
  EDUCATION_OPTIONS,
  computeProfileCompleteness,
  type CareerUserProfile,
  type JobEducationLevel,
  type SectorPreference,
  type SocialCategory,
  type WorkMode,
} from '../../utils/careerMatchingEngine';

interface CareerProfilePanelProps {
  lang: Language;
  profile: CareerUserProfile;
  strongMatchCount: number;
  goodMatchCount: number;
  onUpdateProfile: (next: CareerUserProfile) => void;
  onRequestBrowserPush: () => Promise<boolean>;
  onDoneNavigateToMatches: () => void;
}

export function CareerProfilePanel({
  lang,
  profile,
  strongMatchCount,
  goodMatchCount,
  onUpdateProfile,
  onRequestBrowserPush,
  onDoneNavigateToMatches,
}: CareerProfilePanelProps) {
  const isOr = lang === 'or';
  const [customSkill, setCustomSkill] = useState('');
  const [customCert, setCustomCert] = useState('');
  const [customLocation, setCustomLocation] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const completeness = computeProfileCompleteness(profile);

  const patch = (partial: Partial<CareerUserProfile>) => {
    onUpdateProfile({ ...profile, ...partial });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const toggleArrayItem = (
    field: 'skills' | 'certifications' | 'preferredLocations' | 'preferredDomains',
    value: string,
    maxLen: number
  ) => {
    const current = profile[field];
    const exists = current.includes(value);
    if (exists) {
      patch({ [field]: current.filter((item) => item !== value) });
    } else if (current.length < maxLen) {
      patch({ [field]: [...current, value] });
    }
  };

  const toggleWorkMode = (mode: WorkMode) => {
    const exists = profile.preferredWorkModes.includes(mode);
    if (exists && profile.preferredWorkModes.length === 1) return; // keep at least 1
    const next = exists
      ? profile.preferredWorkModes.filter((m) => m !== mode)
      : [...profile.preferredWorkModes, mode];
    patch({ preferredWorkModes: next });
  };

  const addCustomItem = (
    field: 'skills' | 'certifications' | 'preferredLocations',
    raw: string,
    maxLen: number,
    clearFn: () => void
  ) => {
    const cleaned = raw.trim().slice(0, 60);
    if (!cleaned) return;
    if (!profile[field].includes(cleaned) && profile[field].length < maxLen) {
      patch({ [field]: [...profile[field], cleaned] });
    }
    clearFn();
  };

  return (
    <div className="space-y-6">
      {/* Top Profile Completeness & Live Match Summary Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span>{isOr ? 'ପ୍ରୋଫାଇଲ୍ ମ୍ୟାଚିଂ ଇଞ୍ଜିନ୍' : 'Live Profile Matching Engine'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-700 font-bold">
              {completeness}% {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'complete'}
            </span>
            {savedNotice && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-semibold">
                  {isOr ? 'ସେଭ୍ ହୋଇଗଲା' : 'Saved automatically'}
                </span>
              </>
            )}
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-950">
            {isOr ? 'ଯୋଗ୍ୟତା, ଦକ୍ଷତା ଓ ଚାକିରି ପସନ୍ଦ' : 'Qualifications, Skills & Career Preferences'}
          </h2>
          <p className="text-sm text-slate-600 max-w-2xl">
            {isOr
              ? 'ପ୍ରତ୍ୟେକ ପରିବର୍ତ୍ତନ ତୁରନ୍ତ ସମସ୍ତ ସରକାରୀ ଓ ଘରୋଇ ଚାକିରି ତାଲିକାକୁ ପୁନଃ ମୂଲ୍ୟାଙ୍କନ କରେ।'
              : 'Every update instantly recalculates compatibility scores across all government and private vacancies and tunes real-time alerts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">
              {isOr ? 'ଉଚ୍ଚ ମ୍ୟାଚ୍ (≥75%)' : 'Strong Matches (≥75%)'}
            </p>
            <p className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
              {strongMatchCount}
              <span className="text-xs font-sans font-medium text-slate-500 ml-1.5">
                / +{goodMatchCount} {isOr ? 'ଭଲ' : 'good'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onDoneNavigateToMatches}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ମ୍ୟାଚ୍ ଦେଖନ୍ତୁ' : 'View Matched Jobs'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Personal, Qualifications & Certifications */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Education & Eligibility Basics */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-950">
                {isOr ? '୦୧. ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା ଓ ବ୍ୟକ୍ତିଗତ ବିବରଣୀ' : '01. Education & Eligibility Details'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ସରକାରୀ ଚାକିରି ବୟସ ସୀମା ଓ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା ଯାଞ୍ଚ ପାଇଁ ବ୍ୟବହୃତ'
                  : 'Used for education screening and government age-relaxation checks'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ପୂର୍ଣ୍ଣ ନାମ' : 'Full Name'}
                </span>
                <input
                  type="text"
                  value={profile.fullName}
                  maxLength={120}
                  onChange={(e) => patch({ fullName: e.target.value })}
                  placeholder={isOr ? 'ଆପଣଙ୍କ ନାମ ଲେଖନ୍ତୁ' : 'e.g., Subham Mohanty'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ଜିଲ୍ଲା / ସହର' : 'Home District / City'}
                </span>
                <input
                  type="text"
                  value={profile.district}
                  maxLength={80}
                  onChange={(e) => patch({ district: e.target.value })}
                  placeholder="e.g., Bhubaneswar, Cuttack, Puri"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ସର୍ବୋଚ୍ଚ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା' : 'Highest Education Level'}
                </span>
                <select
                  value={profile.educationLevel}
                  onChange={(e) => patch({ educationLevel: e.target.value as JobEducationLevel })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                >
                  {EDUCATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isOr ? opt.labelOr : opt.labelEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ବିଷୟ / ଷ୍ଟ୍ରିମ୍' : 'Degree Stream / Specialization'}
                </span>
                <input
                  type="text"
                  value={profile.stream}
                  maxLength={100}
                  onChange={(e) => patch({ stream: e.target.value })}
                  placeholder="e.g., B.Sc Computer Science, B.Com, Arts"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ବୟସ (ବର୍ଷ)' : 'Age (Years)'}
                </span>
                <input
                  type="number"
                  min={15}
                  max={70}
                  value={profile.age}
                  onChange={(e) =>
                    patch({ age: Math.max(15, Math.min(70, Number(e.target.value) || 18)) })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white font-mono tabular-nums focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ବର୍ଗ (ସରକାରୀ ବୟସ ଛାଡ଼ ପାଇଁ)' : 'Social Category (Govt Age Relaxation)'}
                </span>
                <select
                  value={profile.socialCategory}
                  onChange={(e) => patch({ socialCategory: e.target.value as SocialCategory })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[44px]"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isOr ? opt.labelOr : opt.labelEn}
                      {opt.govtAgeRelaxationYears > 0 ? ` (+${opt.govtAgeRelaxationYears} yrs)` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ଅଭିଜ୍ଞତା (ବର୍ଷ)' : 'Work Experience (Years)'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={profile.experienceYears}
                  onChange={(e) =>
                    patch({
                      experienceYears: Math.max(0, Math.min(45, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white font-mono tabular-nums focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ମାର୍କ / CGPA' : 'Percentage / CGPA'}
                </span>
                <input
                  type="text"
                  value={profile.percentageOrCgpa}
                  maxLength={24}
                  onChange={(e) => patch({ percentageOrCgpa: e.target.value })}
                  placeholder="e.g., 74% or 8.1 CGPA"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white font-mono tabular-nums focus:outline-none focus:border-emerald-700 min-h-[44px]"
                />
              </label>
            </div>
          </section>

          {/* Section 2: Skills & Certifications */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3 flex items-baseline justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-950">
                  {isOr ? '୦୨. ଦକ୍ଷତା ଓ ପ୍ରମାଣପତ୍ର' : '02. Core Skills & Certifications'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isOr
                    ? 'ସର୍ବାଧିକ ୨୫ଟି ଦକ୍ଷତା ବାଛନ୍ତୁ କିମ୍ବା ନିଜେ ଯୋଗ କରନ୍ତୁ'
                    : 'Select matching skills or add custom technical and regional skills'}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {profile.skills.length}/25
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {CURATED_SKILLS.map((skill) => {
                  const active = profile.skills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleArrayItem('skills', skill, 25)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>{skill}</span>
                    </button>
                  );
                })}
                {profile.skills
                  .filter((s) => !CURATED_SKILLS.includes(s))
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleArrayItem('skills', custom, 25)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-800 text-white border border-emerald-800 whitespace-nowrap cursor-pointer min-h-[36px]"
                    >
                      <span>{custom}</span>
                      <X className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customSkill}
                  maxLength={60}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomItem('skills', customSkill, 25, () => setCustomSkill(''));
                    }
                  }}
                  placeholder={isOr ? 'ନୂତନ ଦକ୍ଷତା ଯୋଗ କରନ୍ତୁ (ଯଥା: AutoCAD, Tally)...' : 'Add custom skill (e.g., Flutter, GIS, Stenography)...'}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={() => addCustomItem('skills', customSkill, 25, () => setCustomSkill(''))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ଯୋଗ କରନ୍ତୁ' : 'Add Skill'}</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-baseline justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ପ୍ରମାଣପତ୍ର ଓ ପରୀକ୍ଷା ଯୋଗ୍ୟତା' : 'Certifications & Exam Qualifications'}
                </p>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {profile.certifications.length}/15
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {CURATED_CERTIFICATIONS.map((cert) => {
                  const active = profile.certifications.includes(cert);
                  return (
                    <button
                      key={cert}
                      type="button"
                      onClick={() => toggleArrayItem('certifications', cert, 15)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>{cert}</span>
                    </button>
                  );
                })}
                {profile.certifications
                  .filter((c) => !CURATED_CERTIFICATIONS.includes(c))
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleArrayItem('certifications', custom, 15)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-800 text-white border border-emerald-800 whitespace-nowrap cursor-pointer min-h-[36px]"
                    >
                      <span>{custom}</span>
                      <X className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customCert}
                  maxLength={80}
                  onChange={(e) => setCustomCert(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomItem('certifications', customCert, 15, () => setCustomCert(''));
                    }
                  }}
                  placeholder={isOr ? 'ଅନ୍ୟ ପ୍ରମାଣପତ୍ର ଯୋଗ କରନ୍ତୁ...' : 'Add certification (e.g., CCC, DCA, IELTS)...'}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    addCustomItem('certifications', customCert, 15, () => setCustomCert(''))
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ଯୋଗ କରନ୍ତୁ' : 'Add'}</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Column 2: Sector, Locations, Domains & Real-Time Notification Settings */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-950">
                {isOr ? '୦୩. ଚାକିରି ପସନ୍ଦ ଓ ସ୍ଥାନ' : '03. Job Preferences & Locations'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ସରକାରୀ/ଘରୋଇ କ୍ଷେତ୍ର, କାର୍ଯ୍ୟ ମୋଡ୍ ଏବଂ ଦରମା ଲକ୍ଷ୍ୟ'
                  : 'Sector focus, work arrangement, target domains, and salary floor'}
              </p>
            </div>

            {/* Sector Preference */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 block">
                {isOr ? 'କ୍ଷେତ୍ର ପସନ୍ଦ' : 'Preferred Sector'}
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'both', en: 'Both', or: 'ଉଭୟ' },
                    { id: 'government', en: 'Government', or: 'ସରକାରୀ' },
                    { id: 'private', en: 'Private', or: 'ଘରୋଇ' },
                  ] as Array<{ id: SectorPreference; en: string; or: string }>
                ).map((item) => {
                  const active = profile.sectorPreference === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => patch({ sectorPreference: item.id })}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {isOr ? item.or : item.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Work Modes */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 block">
                {isOr ? 'କାର୍ଯ୍ୟ ମୋଡ୍' : 'Work Mode'}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'onsite', en: 'On-site', or: 'ଅଫିସ୍' },
                    { id: 'hybrid', en: 'Hybrid', or: 'ହାଇବ୍ରିଡ୍' },
                    { id: 'remote', en: 'Remote', or: 'ରିମୋଟ୍' },
                  ] as Array<{ id: WorkMode; en: string; or: string }>
                ).map((mode) => {
                  const active = profile.preferredWorkModes.includes(mode.id);
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => toggleWorkMode(mode.id)}
                      aria-pressed={active}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {isOr ? mode.or : mode.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Domains */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 block">
                {isOr ? 'ଲକ୍ଷ୍ୟ ବିଭାଗ / ଡୋମେନ୍' : 'Target Job Domains'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CURATED_DOMAINS.map((domain) => {
                  const active = profile.preferredDomains.includes(domain);
                  return (
                    <button
                      key={domain}
                      type="button"
                      onClick={() => toggleArrayItem('preferredDomains', domain, 12)}
                      aria-pressed={active}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[34px] ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {domain}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Preferred Locations */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 block">
                {isOr ? 'ପସନ୍ଦିତ ସ୍ଥାନ' : 'Preferred Work Locations'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CURATED_LOCATIONS.map((loc) => {
                  const active = profile.preferredLocations.includes(loc);
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => toggleArrayItem('preferredLocations', loc, 15)}
                      aria-pressed={active}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer min-h-[34px] ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {loc}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customLocation}
                  maxLength={50}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomItem('preferredLocations', customLocation, 15, () =>
                        setCustomLocation('')
                      );
                    }
                  }}
                  placeholder={isOr ? 'ଅନ୍ୟ ସହର ଯୋଗ କରନ୍ତୁ...' : 'Add city or state...'}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-emerald-700 min-h-[40px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    addCustomItem('preferredLocations', customLocation, 15, () =>
                      setCustomLocation('')
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                >
                  {isOr ? 'ଯୋଗ' : 'Add'}
                </button>
              </div>
            </div>

            {/* Minimum Expected Salary */}
            <label className="block space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {isOr ? 'ସର୍ବନିମ୍ନ ଆଶାକରା ମାସିକ ଦରମା' : 'Minimum Monthly Salary Floor'}
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-950">
                  ₹{profile.minSalaryMonthly.toLocaleString('en-IN')}/mo
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100000}
                step={2000}
                value={profile.minSalaryMonthly}
                onChange={(e) => patch({ minSalaryMonthly: Number(e.target.value) })}
                className="w-full accent-emerald-800 cursor-pointer"
              />
            </label>
          </section>

          {/* Section 4: Real-Time Alert Triggers */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-950">
                {isOr ? '୦୪. ରିଅଲ୍-ଟାଇମ୍ ବିଜ୍ଞପ୍ତି ନିୟନ୍ତ୍ରଣ' : '04. Real-Time Vacancy Alerts'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ନୂତନ ଯୋଗ୍ୟ ପଦବୀ ଆସିବା ମାତ୍ରେ ଡ୍ୟାଶବୋର୍ଡରେ ସୂଚନା ପାଆନ୍ତୁ'
                  : 'Automatically push newly ingested matches directly to your dashboard'}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {isOr ? 'ଡ୍ୟାଶବୋର୍ଡ ଲାଇଭ୍ ଆଲର୍ଟ' : 'Dashboard Push Alerts'}
                </p>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ପାଇପଲାଇନ୍ ନୂଆ ଚାକିରି ଆଣିଲେ ତୁରନ୍ତ ସୂଚନା ଦେଖାନ୍ତୁ'
                    : 'Notify immediately when new scraped jobs exceed your threshold'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.realtimeAlertsEnabled}
                onClick={() => patch({ realtimeAlertsEnabled: !profile.realtimeAlertsEnabled })}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                  profile.realtimeAlertsEnabled
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {profile.realtimeAlertsEnabled
                  ? isOr
                    ? 'ସକ୍ରିୟ'
                    : 'Enabled'
                  : isOr
                  ? 'ବନ୍ଦ'
                  : 'Paused'}
              </button>
            </div>

            <label className="block space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {isOr ? 'ସର୍ବନିମ୍ନ ମ୍ୟାଚ୍ % ସୀମା' : 'Alert Match Threshold'}
                </span>
                <span className="font-mono tabular-nums font-bold text-emerald-800">
                  ≥ {profile.minMatchAlertScore}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={90}
                step={5}
                value={profile.minMatchAlertScore}
                onChange={(e) => patch({ minMatchAlertScore: Number(e.target.value) })}
                className="w-full accent-emerald-800 cursor-pointer"
              />
            </label>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {isOr ? 'ବ୍ରାଉଜର୍ ନୋଟିଫିକେସନ୍' : 'Browser Push Notifications'}
                </p>
                <p className="text-xs text-slate-500">
                  {profile.browserPushEnabled
                    ? isOr
                      ? 'ଅନୁମତି ସକ୍ରିୟ ଅଛି'
                      : 'Active for high-match vacancies'
                    : isOr
                    ? 'ଅନ୍ୟ ଟ୍ୟାବ୍‌ରେ ଥିଲେ ମଧ୍ୟ ସୂଚନା ପାଆନ୍ତୁ'
                    : 'Receive desktop alerts even while viewing other tabs'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onRequestBrowserPush()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                {profile.browserPushEnabled ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{isOr ? 'ସକ୍ରିୟ' : 'Active'}</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4 shrink-0" />
                    <span>{isOr ? 'ଅନୁମତି ଦିଅନ୍ତୁ' : 'Enable Push'}</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
