import { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Flag,
  ExternalLink,
  Printer,
  Trash2,
  Cloud,
  CloudOff,
  LogIn,
  Eye,
  CheckSquare,
  Square,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  GOVERNMENT_SCHEMES,
  ODISHA_DISTRICTS,
  type CitizenEligibilityProfile,
  type CitizenGender,
  type CitizenOccupation,
  type CitizenResidence,
  type CitizenSocialCategory,
  type IncomeBracket,
  type SchemeMatchResult,
} from '../../data/governmentSchemes';
import type {
  InquiryContactChannel,
  SchemeHelpdeskInquiry,
  SchemeInquiryStatus,
} from '../../utils/schemeHelpdeskService';

interface AssistedInquiryPanelProps {
  lang: Language;
  profile: CitizenEligibilityProfile;
  onChangeProfile: (next: CitizenEligibilityProfile) => void;
  matchMap: Record<string, SchemeMatchResult>;
  selectedFlagSchemeIds: string[];
  onToggleFlagSchemeId: (schemeId: string) => void;
  inquiries: SchemeHelpdeskInquiry[];
  readyDocuments: Record<string, boolean>;
  isSignedIn: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSubmitFlaggedInquiry: (payload: {
    preferredChannel: InquiryContactChannel;
    notes: string;
    flaggedSchemeIds: string[];
  }) => Promise<void>;
  onUpdateInquiryStatus: (inquiryId: string, status: SchemeInquiryStatus) => Promise<void>;
  onDeleteInquiry: (inquiryId: string) => Promise<void>;
  onInspectScheme: (schemeId: string) => void;
}

const STATUS_LABELS: Record<SchemeInquiryStatus, { en: string; or: string }> = {
  FLAGGED_FOR_REVIEW: { en: 'Flagged for Review', or: 'ଯାଞ୍ଚ ପାଇଁ ଫ୍ଲାଗ୍ ହୋଇଛି' },
  ELIGIBILITY_MATCHED: { en: 'Eligibility Matched', or: 'ଯୋଗ୍ୟତା ମେଳ ହେଲା' },
  ASSISTANCE_SCHEDULED: { en: 'Assistance Scheduled', or: 'ସହାୟତା ସମୟ ସ୍ଥିର' },
  COMPLETED: { en: 'Completed', or: 'ସମ୍ପୂର୍ଣ୍ଣ ହେଲା' },
};

export function AssistedInquiryPanel({
  lang,
  profile,
  onChangeProfile,
  matchMap,
  selectedFlagSchemeIds,
  onToggleFlagSchemeId,
  inquiries,
  readyDocuments,
  isSignedIn,
  signingIn,
  onSignIn,
  onSubmitFlaggedInquiry,
  onUpdateInquiryStatus,
  onDeleteInquiry,
  onInspectScheme,
}: AssistedInquiryPanelProps) {
  const isOr = lang === 'or';
  const [preferredChannel, setPreferredChannel] = useState<InquiryContactChannel>('PHONE_CALL');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const rankedSchemes = [...GOVERNMENT_SCHEMES].sort((a, b) => {
    const ma = matchMap[a.id];
    const mb = matchMap[b.id];
    const rank = (v?: SchemeMatchResult['verdict']) =>
      v === 'LIKELY_ELIGIBLE' ? 2 : v === 'NEEDS_VERIFICATION' ? 1 : 0;
    const diff = rank(mb?.verdict) - rank(ma?.verdict);
    if (diff !== 0) return diff;
    return (mb?.matchPercent ?? 0) - (ma?.matchPercent ?? 0);
  });

  const likelyEligibleSchemes = rankedSchemes.filter(
    (s) => matchMap[s.id]?.verdict === 'LIKELY_ELIGIBLE'
  );
  const verifySchemes = rankedSchemes.filter(
    (s) => matchMap[s.id]?.verdict === 'NEEDS_VERIFICATION'
  );

  const readyDocsTotalCount = Object.values(readyDocuments).filter(Boolean).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setConfirmationMsg(null);

    if (!profile.fullName.trim()) {
      setValidationError(
        isOr
          ? 'ଦୟାକରି ଆବେଦନକାରୀଙ୍କ ନାମ ଲେଖନ୍ତୁ।'
          : 'Please enter the applicant or household head name before flagging.'
      );
      return;
    }

    const effectiveSchemes =
      selectedFlagSchemeIds.length > 0
        ? selectedFlagSchemeIds
        : likelyEligibleSchemes.map((s) => s.id);

    if (effectiveSchemes.length === 0) {
      setValidationError(
        isOr
          ? 'ଅତି କମରେ ଗୋଟିଏ ଯୋଜନା ବାଛନ୍ତୁ କିମ୍ବା ପ୍ରୋଫାଇଲ୍ ବିବରଣୀ ଯାଞ୍ଚ କରନ୍ତୁ।'
          : 'Select at least one welfare scheme from the matched list to flag for inquiry.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitFlaggedInquiry({
        preferredChannel,
        notes: notes.trim(),
        flaggedSchemeIds: effectiveSchemes,
      });
      setNotes('');
      setConfirmationMsg(
        isOr
          ? 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ଯୋଗ୍ୟତା ଯାଞ୍ଚ ପାଇଁ ସଫଳତାର ସହ ଫ୍ଲାଗ୍ ହୋଇଗଲା।'
          : 'Your profile has been flagged for assisted eligibility matching and saved below.'
      );
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : isOr
            ? 'ଫ୍ଲାଗ୍ ସେଭ୍ କରିପାରିଲା ନାହିଁ।'
            : 'Could not save flagged inquiry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cloud Sync Banner (Honest, compact, zero clutter) */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
          {isSignedIn ? (
            <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <CloudOff className="w-4 h-4 text-slate-500 shrink-0" />
          )}
          <span>
            {isSignedIn
              ? isOr
                ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍ ସକ୍ରିୟ — ଆପଣଙ୍କ ଫ୍ଲାଗ୍ ହୋଇଥିବା ଯୋଗ୍ୟତା ପ୍ରୋଫାଇଲ୍ ସୁରକ୍ଷିତ ଭାବେ ସଂରକ୍ଷିତ ହେଉଛି।'
                : 'Cloud sync active — your flagged inquiries and document readiness sync securely to your account.'
              : isOr
                ? 'ଅଫଲାଇନ୍ ଡିଭାଇସ୍ ସେଭ୍ ସକ୍ରିୟ। ସବୁ ଡିଭାଇସ୍‌ରେ ସିଙ୍କ୍ କରିବାକୁ ଗୁଗଲ୍ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ।'
                : 'Saved locally on this device. Sign in with Google to back up flagged inquiries across devices.'}
          </span>
        </div>

        {!isSignedIn && (
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span>{signingIn ? (isOr ? 'ସାଇନ୍ ଇନ୍...' : 'Signing in...') : isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍ କରନ୍ତୁ' : 'Sign in to Sync'}</span>
          </button>
        )}
      </div>

      {/* Main 2-Column Split: Citizen Eligibility Profile Form + Instant Matched Schemes & Flag Action */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Citizen Eligibility Profile */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-200 pb-3.5">
            <h2 className="text-lg font-extrabold text-slate-950">
              {isOr
                ? 'ନାଗରିକ ଯୋଗ୍ୟତା ପ୍ରୋଫାଇଲ୍ (Assisted Matcher)'
                : 'Citizen Eligibility Profile'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ଆପଣଙ୍କ ପରିବାରର ତଥ୍ୟ ଭରନ୍ତୁ — ସିଷ୍ଟମ୍ ତୁରନ୍ତ ଯୋଗ୍ୟ ସରକାରୀ ଯୋଜନା ଖୋଜିଦେବ ଏବଂ ହେଲ୍ପଡେସ୍କ ଯାଞ୍ଚ ପାଇଁ ଫ୍ଲାଗ୍ କରିପାରିବେ।'
                : 'Enter household details to match welfare programs instantly and flag your profile for helpdesk assistance.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ଆବେଦନକାରୀ / ପରିବାର ମୁଖ୍ୟଙ୍କ ନାମ *' : 'Applicant / Household Head Name *'}
              </span>
              <input
                type="text"
                maxLength={120}
                value={profile.fullName}
                onChange={(e) => onChangeProfile({ ...profile, fullName: e.target.value })}
                placeholder={isOr ? 'ଯଥା: ସୁନୀତା ପ୍ରଧାନ' : 'e.g., Sunita Pradhan'}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ମୋବାଇଲ୍ / ହ୍ୱାଟ୍ସଆପ୍ ନମ୍ବର' : 'Mobile / WhatsApp Number'}
              </span>
              <input
                type="tel"
                maxLength={20}
                value={profile.phone}
                onChange={(e) => onChangeProfile({ ...profile, phone: e.target.value })}
                placeholder="+91 98610 XXXXX"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono-tabular text-slate-950 focus:border-emerald-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ଜିଲ୍ଲା (ଓଡ଼ିଶା)' : 'District (Odisha)'}
              </span>
              <select
                value={profile.district}
                onChange={(e) => onChangeProfile({ ...profile, district: e.target.value })}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              >
                {ODISHA_DISTRICTS.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ବ୍ଲକ୍ / ଗ୍ରାମ ପଞ୍ଚାୟତ / ସହର' : 'Block / Gram Panchayat / Town'}
              </span>
              <input
                type="text"
                maxLength={100}
                value={profile.blockOrTown}
                onChange={(e) => onChangeProfile({ ...profile, blockOrTown: e.target.value })}
                placeholder={isOr ? 'ଯଥା: ଜଟଣୀ ବ୍ଲକ୍' : 'e.g., Jatni Block'}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ବୟସ (ବର୍ଷ)' : 'Age (Years)'}
              </span>
              <input
                type="number"
                min={1}
                max={110}
                value={profile.age}
                onChange={(e) =>
                  onChangeProfile({
                    ...profile,
                    age: Math.max(1, Math.min(110, Number(e.target.value) || 18)),
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono-tabular text-slate-950 focus:border-emerald-700 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ଲିଙ୍ଗ' : 'Gender'}
              </span>
              <select
                value={profile.gender}
                onChange={(e) =>
                  onChangeProfile({ ...profile, gender: e.target.value as CitizenGender })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              >
                <option value="female">{isOr ? 'ମହିଳା (Female)' : 'Female'}</option>
                <option value="male">{isOr ? 'ପୁରୁଷ (Male)' : 'Male'}</option>
                <option value="other">{isOr ? 'ଅନ୍ୟାନ୍ୟ (Other)' : 'Other'}</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ମୁଖ୍ୟ ବୃତ୍ତି / ଭୂମିକା' : 'Primary Occupation / Role'}
              </span>
              <select
                value={profile.occupation}
                onChange={(e) =>
                  onChangeProfile({
                    ...profile,
                    occupation: e.target.value as CitizenOccupation,
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              >
                <option value="farmer">{isOr ? 'ଚାଷୀ (Farmer)' : 'Farmer (Cultivator)'}</option>
                <option value="landless_agri_worker">
                  {isOr ? 'ଭୂମିହୀନ କୃଷି ଶ୍ରମିକ' : 'Landless Agricultural Worker'}
                </option>
                <option value="student">{isOr ? 'ଛାତ୍ର / ଛାତ୍ରୀ' : 'Student'}</option>
                <option value="artisan_worker">
                  {isOr ? 'କାରିଗର / ଦକ୍ଷ ଶ୍ରମିକ' : 'Artisan / Skilled Worker'}
                </option>
                <option value="homemaker">{isOr ? 'ଗୃହିଣୀ' : 'Homemaker'}</option>
                <option value="senior_retired">
                  {isOr ? 'ବରିଷ୍ଠ ନାଗରିକ / ଅବସରପ୍ରାପ୍ତ' : 'Senior Citizen / Retired'}
                </option>
                <option value="salaried_private">
                  {isOr ? 'ବେସରକାରୀ ଚାକିରି / ବ୍ୟବସାୟ' : 'Salaried / Small Business'}
                </option>
                <option value="unemployed">{isOr ? 'କର୍ମସଂସ୍ଥାନ ଖୋଜୁଛନ୍ତି' : 'Job Seeker / Unemployed'}</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ଅଞ୍ଚଳ (ଗ୍ରାମୀଣ / ସହରୀ)' : 'Residence Area'}
              </span>
              <select
                value={profile.residence}
                onChange={(e) =>
                  onChangeProfile({
                    ...profile,
                    residence: e.target.value as CitizenResidence,
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              >
                <option value="rural">{isOr ? 'ଗ୍ରାମୀଣ (Rural / Gram Panchayat)' : 'Rural (Gram Panchayat)'}</option>
                <option value="urban">{isOr ? 'ସହରୀ (Urban / ULB)' : 'Urban (Municipality / NAC)'}</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ପରିବାରର ବାର୍ଷିକ ଆୟ' : 'Annual Household Income'}
              </span>
              <select
                value={profile.incomeBracket}
                onChange={(e) =>
                  onChangeProfile({
                    ...profile,
                    incomeBracket: e.target.value as IncomeBracket,
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              >
                <option value="below_1l">{isOr ? '₹1 ଲକ୍ଷରୁ କମ୍' : 'Below ₹1,00,000'}</option>
                <option value="1l_to_2_5l">{isOr ? '₹1 – ₹2.50 ଲକ୍ଷ' : '₹1,00,000 – ₹2,50,000'}</option>
                <option value="2_5l_to_5l">{isOr ? '₹2.50 – ₹5 ଲକ୍ଷ' : '₹2,50,000 – ₹5,00,000'}</option>
                <option value="above_5l">{isOr ? '₹5 ଲକ୍ଷରୁ ଅଧିକ' : 'Above ₹5,00,000'}</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ସାମାଜିକ ବର୍ଗ' : 'Social Category'}
              </span>
              <select
                value={profile.socialCategory}
                onChange={(e) =>
                  onChangeProfile({
                    ...profile,
                    socialCategory: e.target.value as CitizenSocialCategory,
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              >
                <option value="general">{isOr ? 'ସାଧାରଣ (General)' : 'General'}</option>
                <option value="obc_sebc">{isOr ? 'OBC / SEBC' : 'OBC / SEBC'}</option>
                <option value="sc">{isOr ? 'ଅନୁସୂଚିତ ଜାତି (SC)' : 'Scheduled Caste (SC)'}</option>
                <option value="st">{isOr ? 'ଅନୁସୂଚିତ ଜନଜାତି (ST)' : 'Scheduled Tribe (ST)'}</option>
                <option value="minority">{isOr ? 'ସଂଖ୍ୟାଲଘୁ (Minority)' : 'Minority'}</option>
              </select>
            </label>
          </div>

          {/* Household Qualifying Flags */}
          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <p className="text-xs font-bold text-slate-700">
              {isOr ? 'ଅତିରିକ୍ତ ପରିବାର ବିବରଣୀ (ସଠିକ୍ ମେଳ ପାଇଁ)' : 'Additional Household Indicators'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'hasRationCardOrBpl',
                    en: 'Holds NFSA / SFSS Ration Card or BPL',
                    or: 'NFSA / SFSS ରାସନ୍ କାର୍ଡ କିମ୍ବା BPL ଅଛି',
                  },
                  {
                    key: 'ownsAgriculturalLand',
                    en: 'Owns cultivable agricultural land (RoR)',
                    or: 'ଚାଷଜମି ପଟ୍ଟା (RoR) ଅଛି',
                  },
                  {
                    key: 'hasGirlChildUnder10',
                    en: 'Has girl child under 10 years',
                    or: '୧୦ ବର୍ଷରୁ କମ୍ କନ୍ୟା ସନ୍ତାନ ଅଛନ୍ତି',
                  },
                  {
                    key: 'isPregnantOrLactating',
                    en: 'Pregnant or lactating mother in family',
                    or: 'ଗର୍ଭବତୀ କିମ୍ବା ପ୍ରସୂତି ମହିଳା ଅଛନ୍ତି',
                  },
                  {
                    key: 'isWidowOrPwD',
                    en: 'Widow or Person with Disability (40%+)',
                    or: 'ବିଧବା କିମ୍ବା ଦିବ୍ୟାଙ୍ଗ (୪୦%+)',
                  },
                  {
                    key: 'isIncomeTaxPayer',
                    en: 'Family member pays Income Tax',
                    or: 'ପରିବାର ସଦସ୍ୟ ଆୟକର ଦାତା ଅଟନ୍ତି',
                  },
                ] as const
              ).map((item) => {
                const checked = Boolean(profile[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() =>
                      onChangeProfile({ ...profile, [item.key]: !checked })
                    }
                    className={`text-left rounded-xl border px-3 py-2.5 min-h-[44px] flex items-center gap-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                      checked
                        ? 'bg-emerald-50/70 border-emerald-700 text-emerald-950'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>{isOr ? item.or : item.en}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right 5 Columns: Live Matched Schemes & Flag Submission */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-slate-200 pb-3.5 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                {isOr ? 'ଯୋଗ୍ୟତା ମେଳ ଓ ପ୍ରୋଫାଇଲ୍ ଫ୍ଲାଗ୍' : 'Live Match & Flag Profile'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                {likelyEligibleSchemes.length} {isOr ? 'ସମ୍ଭାବ୍ୟ ଯୋଗ୍ୟ' : 'likely eligible'} ·{' '}
                {verifySchemes.length} {isOr ? 'ଯାଞ୍ଚ ଯୋଗ୍ୟ' : 'to verify'} ·{' '}
                {readyDocsTotalCount} {isOr ? 'କାଗଜପତ୍ର ଟିକ୍' : 'docs checked'}
              </p>
            </div>
          </div>

          {/* Select Schemes to Flag */}
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {rankedSchemes.map((scheme) => {
              const m = matchMap[scheme.id];
              const isSelected = selectedFlagSchemeIds.includes(scheme.id);
              const isEligible = m?.verdict === 'LIKELY_ELIGIBLE';
              const isVerify = m?.verdict === 'NEEDS_VERIFICATION';
              return (
                <div
                  key={scheme.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={isOr ? scheme.nameOr : scheme.nameEn}
                      onClick={() => onToggleFlagSchemeId(scheme.id)}
                      className="mt-0.5 shrink-0 cursor-pointer min-w-[24px] min-h-[24px] flex items-center justify-center"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-slate-950 leading-snug">
                          {isOr ? scheme.nameOr : scheme.nameEn}
                        </p>
                        <span className="text-xs font-mono-tabular font-bold text-slate-700 shrink-0">
                          {m?.matchPercent ?? 0}%
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            isEligible
                              ? 'text-emerald-800'
                              : isVerify
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {isEligible ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {isEligible
                              ? isOr
                                ? 'ସମ୍ଭାବ୍ୟ ଯୋଗ୍ୟ'
                                : 'Likely Eligible'
                              : isVerify
                                ? isOr
                                  ? 'ଯାଞ୍ଚ ଆବଶ୍ୟକ'
                                  : 'Needs Verification'
                                : isOr
                                  ? 'ମେଳ ନୁହେଁ'
                                  : 'Not Matched'}
                          </span>
                        </span>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onInspectScheme(scheme.id)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>{isOr ? 'ବିବରଣୀ' : 'Details'}</span>
                          </button>
                          <a
                            href={scheme.officialPortalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                          >
                            <span>{isOr ? 'ପୋର୍ଟାଲ୍' : 'Portal'}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Preferred Assistance Mode & Notes */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ସହାୟତା ଯୋଗାଯୋଗ ମାଧ୍ୟମ' : 'Preferred Helpdesk Follow-Up'}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'PHONE_CALL', en: 'Phone Call', or: 'ଫୋନ୍ କଲ୍' },
                    { id: 'WHATSAPP', en: 'WhatsApp', or: 'ହ୍ୱାଟ୍ସଆପ୍' },
                    { id: 'CSC_VISIT', en: 'CSC / Kendra', or: 'ମୋ ସେବା କେନ୍ଦ୍ର' },
                  ] as const
                ).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setPreferredChannel(ch.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                      preferredChannel === ch.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {isOr ? ch.or : ch.en}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">
                {isOr ? 'ସହାୟତା ପାଇଁ ଅତିରିକ୍ତ ପ୍ରଶ୍ନ / ଟିପ୍ପଣୀ' : 'Inquiry Notes (Optional)'}
              </span>
              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isOr
                    ? 'ଯଥା: ଆଧାର e-KYC କିମ୍ବା ଆୟ ପ୍ରମାଣପତ୍ର ସହାୟତା ଦରକାର...'
                    : 'e.g., Need assistance verifying Ration Card or completing DBT e-KYC...'
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-emerald-700 focus:outline-none"
              />
            </label>

            {validationError && (
              <p role="alert" className="text-xs font-bold text-rose-700">
                {validationError}
              </p>
            )}

            {confirmationMsg && (
              <p role="status" className="text-xs font-bold text-emerald-800">
                {confirmationMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="app-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-3 text-sm font-extrabold min-h-[48px] whitespace-nowrap cursor-pointer disabled:opacity-60 transition-colors"
            >
              <Flag className="w-4 h-4 shrink-0" />
              <span>
                {submitting
                  ? isOr
                    ? 'ସଂରକ୍ଷଣ ହେଉଛି...'
                    : 'Flagging Profile...'
                  : isOr
                    ? 'ଯୋଗ୍ୟତା ମେଳ ପାଇଁ ପ୍ରୋଫାଇଲ୍ ଫ୍ଲାଗ୍ କରନ୍ତୁ'
                    : 'Flag Profile for Eligibility Matching'}
              </span>
            </button>
          </div>
        </section>
      </form>

      {/* Flagged Profile Inquiries Tracker Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-950">
              {isOr
                ? 'ଫ୍ଲାଗ୍ ହୋଇଥିବା ଯୋଗ୍ୟତା ଅନୁରୋଧ ତାଲିକା'
                : 'Flagged Eligibility Inquiries'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isOr
                ? 'ପ୍ରତ୍ୟେକ ଫ୍ଲାଗ୍ ହୋଇଥିବା ପ୍ରୋଫାଇଲର ସ୍ଥିତି, ଯୋଗ୍ୟ ଯୋଜନା ଓ କାଗଜପତ୍ର ପ୍ରସ୍ତୁତି ଟ୍ରାକ୍ କରନ୍ତୁ।'
                : 'Track every flagged citizen profile, matched schemes, and document verification status.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-tabular font-bold text-slate-600">
              {inquiries.length} {isOr ? 'ଅନୁରୋଧ' : 'flagged'}
            </span>
            {inquiries.length > 0 && (
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold min-h-[40px] whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>{isOr ? 'ସ୍ଲିପ୍ ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print Summary Slip'}</span>
              </button>
            )}
          </div>
        </div>

        {inquiries.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-slate-800">
              {isOr
                ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ପ୍ରୋଫାଇଲ୍ ଫ୍ଲାଗ୍ ହୋଇନାହିଁ'
                : 'No profiles flagged for eligibility matching yet'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isOr
                ? 'ଉପରେ ନାଗରିକ ବିବରଣୀ ଭରି "ପ୍ରୋଫାଇଲ୍ ଫ୍ଲାଗ୍ କରନ୍ତୁ" କ୍ଲିକ୍ କରନ୍ତୁ କିମ୍ବା ଯେକୌଣସି ଯୋଜନା ବିବରଣୀରୁ ଫ୍ଲାଗ୍ କରନ୍ତୁ।'
                : 'Complete the Citizen Eligibility Profile above and click "Flag Profile for Eligibility Matching" to log your assisted inquiry.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">{isOr ? 'ରେଫରେନ୍ସ ID' : 'Reference ID'}</th>
                  <th className="py-3 px-4">{isOr ? 'ଆବେଦନକାରୀ ଓ ଜିଲ୍ଲା' : 'Applicant & District'}</th>
                  <th className="py-3 px-4">{isOr ? 'ଫ୍ଲାଗ୍ ଯୋଜନା' : 'Flagged Schemes'}</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">{isOr ? 'କାଗଜପତ୍ର' : 'Docs Ready'}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{isOr ? 'ସ୍ଥିତି (Status)' : 'Status'}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap no-print">{isOr ? 'କାର୍ଯ୍ୟ' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {inquiries.map((inq) => {
                  const schemeNames = inq.flaggedSchemeIds
                    .map((id) => {
                      const found = GOVERNMENT_SCHEMES.find((s) => s.id === id);
                      return found ? (isOr ? found.nameOr : found.nameEn) : id;
                    })
                    .slice(0, 3);
                  const extraCount = Math.max(0, inq.flaggedSchemeIds.length - 3);
                  return (
                    <tr key={inq.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-mono-tabular text-xs font-extrabold text-slate-900 whitespace-nowrap">
                        <div>{inq.referenceCode}</div>
                        <div className="font-normal text-slate-500 mt-0.5">
                          {inq.flaggedAt.slice(0, 10)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 min-w-[180px]">
                        <div className="font-bold text-slate-950">{inq.applicantName}</div>
                        <div className="text-xs text-slate-500">
                          {inq.district}
                          {inq.blockOrTown ? ` · ${inq.blockOrTown}` : ''}
                          {inq.phone ? ` · ${inq.phone}` : ''}
                        </div>
                        {inq.notes && (
                          <div className="text-xs text-slate-600 mt-1 line-clamp-1">
                            {inq.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <div className="text-xs font-semibold text-slate-800 leading-relaxed">
                          {schemeNames.join(' · ')}
                          {extraCount > 0 ? ` (+${extraCount})` : ''}
                        </div>
                        <div className="text-xs text-emerald-800 font-mono-tabular mt-0.5">
                          {inq.matchedSchemeIds.length}{' '}
                          {isOr ? 'ସମ୍ଭାବ୍ୟ ଯୋଗ୍ୟ ମେଳ' : 'likely eligible matched'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-bold text-slate-800 whitespace-nowrap">
                        {inq.readyDocumentIds.length}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          aria-label={isOr ? 'ଅନୁରୋଧ ସ୍ଥିତି' : 'Inquiry status'}
                          value={inq.status}
                          disabled={inq.status === 'COMPLETED'}
                          onChange={(e) =>
                            void onUpdateInquiryStatus(
                              inq.id,
                              e.target.value as SchemeInquiryStatus
                            )
                          }
                          className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 focus:border-emerald-700 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                        >
                          {(Object.keys(STATUS_LABELS) as SchemeInquiryStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {isOr ? STATUS_LABELS[st].or : STATUS_LABELS[st].en}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => void onDeleteInquiry(inq.id)}
                          aria-label={isOr ? 'ଫ୍ଲାଗ୍ ହଟାନ୍ତୁ' : 'Remove flagged inquiry'}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
